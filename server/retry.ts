export interface RetryOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  rateLimitBaseDelayMs?: number;
  maxDelayMs?: number;
  onRetry?: (attempt: number, status: number, delayMs: number) => void;
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function extractHttpStatus(err: unknown): number | null {
  if (!err || typeof err !== 'object') return null;
  const obj = err as { status?: unknown; statusCode?: unknown; code?: unknown; message?: unknown };
  if (typeof obj.status === 'number') return obj.status;
  if (typeof obj.statusCode === 'number') return obj.statusCode;
  if (typeof obj.code === 'number') return obj.code;

  const msg = (err instanceof Error ? err.message : String(obj.message ?? err)).toLowerCase();
  if (msg.includes('429') || msg.includes('resource_exhausted') || msg.includes('too many requests') || msg.includes('rate limit')) {
    return 429;
  }
  if (
    msg.includes('503') ||
    msg.includes('unavailable') ||
    msg.includes('service unavailable') ||
    msg.includes('overloaded') ||
    msg.includes('502') ||
    msg.includes('504')
  ) {
    return 503;
  }
  if (msg.includes('403') || msg.includes('permission_denied')) {
    return 403;
  }
  return null;
}

export function isRetryableAiError(err: unknown): boolean {
  const status = extractHttpStatus(err);
  if (status === 429 || status === 503 || status === 502 || status === 504) {
    return true;
  }
  const rawMessage = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    rawMessage.includes('econnreset') ||
    rawMessage.includes('etimedout') ||
    rawMessage.includes('econnrefused') ||
    rawMessage.includes('fetch failed') ||
    rawMessage.includes('socket hang up') ||
    rawMessage.includes('network')
  );
}

export function parseRetryAfterMs(err: unknown): number | null {
  if (!err || typeof err !== 'object') return null;
  const obj = err as { retryAfterMs?: unknown; headers?: Record<string, string> };
  if (typeof obj.retryAfterMs === 'number' && obj.retryAfterMs > 0) {
    return obj.retryAfterMs;
  }
  const headerVal = obj.headers?.['retry-after'] ?? obj.headers?.['Retry-After'];
  if (headerVal) {
    const asSeconds = Number(headerVal);
    if (!Number.isNaN(asSeconds) && asSeconds > 0) {
      return asSeconds * 1000;
    }
  }
  return null;
}

export async function withResilientRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const maxRetries = options.maxRetries ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 800;
  const rateLimitBaseDelayMs = options.rateLimitBaseDelayMs ?? 1500;
  const maxDelayMs = options.maxDelayMs ?? 10000;
  const sleep = options.sleep ?? defaultSleep;

  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (!isRetryableAiError(err) || attempt === maxRetries) {
        throw err;
      }
      const status = extractHttpStatus(err) ?? 503;
      const retryAfter = parseRetryAfterMs(err);
      const base = status === 429 ? rateLimitBaseDelayMs : baseDelayMs;
      const exp = base * Math.pow(2, attempt);
      const jitter = Math.floor(Math.random() * 250);
      const delayMs = Math.min(retryAfter ?? exp + jitter, maxDelayMs);
      options.onRetry?.(attempt + 1, status, delayMs);
      await sleep(delayMs);
    }
  }
  throw lastError;
}

const inFlightMap = new Map<string, Promise<unknown>>();

export function coalesceInFlight<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const existing = inFlightMap.get(key) as Promise<T> | undefined;
  if (existing) {
    return existing;
  }
  const promise = fn().finally(() => {
    inFlightMap.delete(key);
  });
  inFlightMap.set(key, promise);
  return promise;
}

export function formatGeminiErrorResponse(err: unknown): {
  status: number;
  retryable: boolean;
  message: string;
} {
  const rawMessage = err instanceof Error ? err.message : String(err);
  if (!process.env.GEMINI_API_KEY) {
    return {
      status: 503,
      retryable: false,
      message: 'خدمة المعلم الطبي غير متاحة مؤقتاً (503). مفتاح التشغيل غير مهيأ على الخادم.',
    };
  }
  const status = extractHttpStatus(err);
  if (status === 429) {
    return {
      status: 429,
      retryable: true,
      message:
        'تم بلوغ الحد المؤقت للطلبات (429). أعد المحاولة بعد لحظات — جميع مدخلاتك محفوظة.',
    };
  }
  if (status === 503 || status === 502 || status === 504 || isRetryableAiError(err)) {
    return {
      status: 503,
      retryable: true,
      message:
        'الخدمة الطبية الذكية مشغولة أو غير متاحة مؤقتاً (503). تم الاحتفاظ بطلبك ويمكنك إعادة المحاولة.',
    };
  }
  if (status === 403) {
    return {
      status: 403,
      retryable: false,
      message: 'تعذر التحقق من صلاحية مفتاح الذكاء الاصطناعي في الإعدادات (Settings > Secrets).',
    };
  }
  return {
    status: 500,
    retryable: false,
    message: `حدث خطأ أثناء معالجة الطلب الطبي: ${rawMessage}`,
  };
}
