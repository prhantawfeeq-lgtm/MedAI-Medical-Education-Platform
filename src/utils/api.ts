export class ApiError extends Error {
  status: number;
  retryable: boolean;
  constructor(message: string, status: number, retryable = false) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.retryable = retryable;
  }
}

export interface ApiPostOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  onRetry?: (attempt: number, maxAttempts: number, status: number) => void;
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 502 || status === 503 || status === 504;
}

function computeJitteredDelay(attempt: number, baseDelayMs: number): number {
  const exp = baseDelayMs * Math.pow(2, attempt);
  const jitter = Math.floor(Math.random() * 250);
  return Math.min(exp + jitter, 8000);
}

export async function apiPost<TResponse>(
  url: string,
  body: unknown,
  options: ApiPostOptions = {}
): Promise<TResponse> {
  const isAiOrRetryEndpoint =
    url.includes('/api/tutor') ||
    url.includes('/api/pdf') ||
    url.includes('/api/image') ||
    url.includes('/api/mcq') ||
    url.includes('/api/summarize') ||
    url.includes('/api/flashcards/generate') ||
    url.includes('/api/voice') ||
    url.includes('/api/smart-memory');

  const maxRetries = options.maxRetries ?? (isAiOrRetryEndpoint ? 2 : 0);
  const baseDelayMs = options.baseDelayMs ?? 900;

  let lastError: ApiError | null = null;

  let preparedBody: unknown = body;
  if (
    isAiOrRetryEndpoint &&
    body &&
    typeof body === 'object' &&
    !Array.isArray(body)
  ) {
    try {
      const rawPrefs = localStorage.getItem('medai_language_preferences_v1');
      if (rawPrefs) {
        const parsed = JSON.parse(rawPrefs) as {
          explanationLanguage?: string;
          termLanguage?: string;
          bilingualTerms?: boolean;
        };
        const record = body as Record<string, unknown>;
        preparedBody = {
          explanationLanguage: parsed.explanationLanguage || 'ar',
          termLanguage: parsed.termLanguage || 'en',
          bilingualTerms: parsed.bilingualTerms !== false,
          ...record,
        };
      }
    } catch {
      preparedBody = body;
    }
  }

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (attempt > 0 && lastError) {
      options.onRetry?.(attempt, maxRetries, lastError.status);
      await new Promise((resolve) => setTimeout(resolve, computeJitteredDelay(attempt - 1, baseDelayMs)));
    }

    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-medai-user-id': getClientUserId(),
        },
        body: JSON.stringify(preparedBody),
      });
    } catch {
      lastError = new ApiError(
        'تعذر الاتصال بالخادم. يرجى التحقق من اتصال الإنترنت ثم إعادة المحاولة.',
        503,
        true
      );
      if (attempt < maxRetries) continue;
      throw lastError;
    }

    const data = await res.json().catch(() => ({}));
    if (data && typeof data === 'object' && 'quota' in data && data.quota) {
      window.dispatchEvent(new CustomEvent('medai-quota-updated', { detail: data.quota }));
    }
    if (res.ok) {
      return data as TResponse;
    }

    const defaultMsg =
      res.status === 429
        ? 'تم الوصول للحد المؤقت للطلبات (429). يرجى الانتظار قليلاً ثم إعادة المحاولة.'
        : res.status === 503
          ? 'الخدمة مشغولة أو غير متاحة مؤقتاً (503). يرجى إعادة المحاولة بعد لحظات.'
          : `تعذر إتمام الطلب (${res.status})`;

    const err = new ApiError(data.error || defaultMsg, res.status, Boolean(data.retryable || isRetryableStatus(res.status)));
    lastError = err;

    if (isRetryableStatus(res.status) && attempt < maxRetries) {
      continue;
    }
    throw err;
  }

  throw lastError ?? new ApiError('تعذر إتمام الطلب بعد عدة محاولات.', 503, true);
}

export async function apiGet<TResponse>(url: string): Promise<TResponse> {
  const res = await fetch(url, {
    headers: {
      'x-medai-user-id': getClientUserId(),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data.error || `Request failed (${res.status})`, res.status);
  }
  return data as TResponse;
}

export async function apiPatch<TResponse>(url: string, body: unknown): Promise<TResponse> {
  const res = await fetch(url, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'x-medai-user-id': getClientUserId(),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data.error || `Request failed (${res.status})`, res.status);
  }
  return data as TResponse;
}

export async function apiPut<TResponse>(url: string, body: unknown): Promise<TResponse> {
  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'x-medai-user-id': getClientUserId(),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data.error || `Request failed (${res.status})`, res.status);
  }
  return data as TResponse;
}

export async function apiDelete<TResponse>(url: string): Promise<TResponse> {
  const res = await fetch(url, {
    method: 'DELETE',
    headers: {
      'x-medai-user-id': getClientUserId(),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data.error || `Request failed (${res.status})`, res.status);
  }
  return data as TResponse;
}

export function getClientUserId(): string {
  const key = 'medai_student_id';
  let existing = localStorage.getItem(key);
  if (!existing) {
    existing = 'student-' + Math.random().toString(36).slice(2, 10);
    localStorage.setItem(key, existing);
  }
  return existing;
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIndex = result.indexOf(',');
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.onerror = () => reject(new Error('تعذر قراءة الملف المحدد.'));
    reader.readAsDataURL(file);
  });
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIndex = result.indexOf(',');
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.onerror = () => reject(new Error('تعذر تحويل التسجيل الصوتي.'));
    reader.readAsDataURL(blob);
  });
}
