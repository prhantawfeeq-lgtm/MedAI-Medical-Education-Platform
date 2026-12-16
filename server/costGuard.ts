import fs from 'node:fs';
import path from 'node:path';
import type { Request } from 'express';
import { readCentralConfig, type TierFeatureEntitlements } from './catalog.ts';
import type { ResolvedUserEntitlement } from './entitlements.ts';

export interface DailyUsageRecord {
  dateKey: string; // YYYY-MM-DD UTC
  requestsToday: number;
  costUnitsToday: number;
  estimatedUsdToday: number;
  byFeature: Record<string, number>;
  recentTimestamps: number[];
}

export interface UsageQuotaSnapshot {
  dateKey: string;
  requestsToday: number;
  dailyLimit: number;
  remainingToday: number;
  costUnitsToday: number;
  dailyCostUnitLimit: number;
  estimatedUsdToday: number;
  resetAtIso: string;
}

export interface CostGuardResult {
  allowed: boolean;
  httpStatus?: 402 | 429;
  code?: 'FEATURE_LOCKED' | 'BURST_LIMIT' | 'DAILY_QUOTA_EXCEEDED' | 'COST_BUDGET_CAP';
  messageArabic?: string;
  messageEnglish?: string;
  quota: UsageQuotaSnapshot;
}

function getLedgerFile(): string {
  return path.join(path.resolve(process.cwd(), '.data'), 'usage_ledger.json');
}

function getTodayKey(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

function getNextMidnightIso(nowMs: number): string {
  const d = new Date(nowMs);
  d.setUTCHours(24, 0, 0, 0);
  return d.toISOString();
}

function readLedger(): Record<string, DailyUsageRecord> {
  const file = getLedgerFile();
  const dir = path.dirname(file);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(file)) {
    return {};
  }
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf-8'));
    return raw && typeof raw === 'object' ? (raw as Record<string, DailyUsageRecord>) : {};
  } catch {
    return {};
  }
}

function writeLedger(ledger: Record<string, DailyUsageRecord>): void {
  const file = getLedgerFile();
  const dir = path.dirname(file);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(file, JSON.stringify(ledger, null, 2), 'utf-8');
}

export function getQuotaSnapshot(
  userId: string,
  entitlement: ResolvedUserEntitlement,
  nowMs = Date.now()
): UsageQuotaSnapshot {
  const dateKey = getTodayKey(nowMs);
  const ledger = readLedger();
  const existing = ledger[userId];
  const record =
    existing && existing.dateKey === dateKey
      ? existing
      : {
          dateKey,
          requestsToday: 0,
          costUnitsToday: 0,
          estimatedUsdToday: 0,
          byFeature: {},
          recentTimestamps: [],
        };

  return {
    dateKey,
    requestsToday: record.requestsToday,
    dailyLimit: entitlement.dailyAiLimit,
    remainingToday: Math.max(0, entitlement.dailyAiLimit - record.requestsToday),
    costUnitsToday: record.costUnitsToday,
    dailyCostUnitLimit: entitlement.dailyCostUnitLimit,
    estimatedUsdToday: Number(record.estimatedUsdToday.toFixed(4)),
    resetAtIso: getNextMidnightIso(nowMs),
  };
}

export function checkAndConsumeAiUsage(params: {
  userId: string;
  featureKey: keyof TierFeatureEntitlements | 'aiTutor' | 'pdfReader' | 'imageAnalyzer' | 'mcqGenerator' | 'summarizer' | 'flashcardsSm2' | 'voiceLearning' | 'smartMemory' | 'clinicalConnection' | 'pdfMcqAndFlashcards';
  weightOverride?: number;
  entitlement: ResolvedUserEntitlement;
  nowMs?: number;
}): CostGuardResult {
  const now = params.nowMs ?? Date.now();
  const dateKey = getTodayKey(now);
  const config = readCentralConfig();
  const { userId, featureKey, entitlement } = params;

  const featureAllowed = Boolean(entitlement.allowedFeatures[featureKey as keyof TierFeatureEntitlements]);
  if (!featureAllowed) {
    return {
      allowed: false,
      httpStatus: 402,
      code: 'FEATURE_LOCKED',
      messageArabic: 'هذه الميزة تتطلب باقة Pro أو Premium (متاحة مجاناً للمؤهلين في اليمن).',
      messageEnglish: 'This capability requires MedAI Pro or Premium (unlocked free for eligible Yemen users).',
      quota: getQuotaSnapshot(userId, entitlement, now),
    };
  }

  const ledger = readLedger();
  const current: DailyUsageRecord =
    ledger[userId] && ledger[userId].dateKey === dateKey
      ? ledger[userId]
      : {
          dateKey,
          requestsToday: 0,
          costUnitsToday: 0,
          estimatedUsdToday: 0,
          byFeature: {},
          recentTimestamps: [],
        };

  // Prune sliding 60s window
  const oneMinuteAgo = now - 60_000;
  const recent = (current.recentTimestamps || []).filter((ts) => ts >= oneMinuteAgo);
  const burstLimit = Math.max(3, config.costLimits.burstRequestsPerMinute);
  if (recent.length >= burstLimit) {
    return {
      allowed: false,
      httpStatus: 429,
      code: 'BURST_LIMIT',
      messageArabic: 'تم تجاوز حد الطلبات السريعة خلال الدقيقة لحماية الاستقرار. انتظر بضع ثوانٍ ثم أعد المحاولة.',
      messageEnglish: 'Per-minute burst limit reached. Please wait a few seconds before retrying.',
      quota: getQuotaSnapshot(userId, entitlement, now),
    };
  }

  const weight = params.weightOverride ?? config.costLimits.featureWeights[featureKey] ?? 1;
  if (
    current.requestsToday + 1 > entitlement.dailyAiLimit ||
    current.costUnitsToday + weight > entitlement.dailyCostUnitLimit
  ) {
    return {
      allowed: false,
      httpStatus: 429,
      code: 'DAILY_QUOTA_EXCEEDED',
      messageArabic: `بلغت الحد اليومي المسموح لباقتك (${entitlement.dailyAiLimit} طلب). يتجدد الرصيد تلقائياً عند منتصف الليل UTC.`,
      messageEnglish: `Daily fair-use AI quota reached (${entitlement.dailyAiLimit} requests). Resets at midnight UTC.`,
      quota: getQuotaSnapshot(userId, entitlement, now),
    };
  }

  // Record consumption
  const addedUsd = weight * config.costLimits.estimatedUsdPerUnit;
  const updated: DailyUsageRecord = {
    dateKey,
    requestsToday: current.requestsToday + 1,
    costUnitsToday: current.costUnitsToday + weight,
    estimatedUsdToday: Number((current.estimatedUsdToday + addedUsd).toFixed(5)),
    byFeature: {
      ...current.byFeature,
      [featureKey]: (current.byFeature[featureKey] || 0) + 1,
    },
    recentTimestamps: [...recent, now],
  };

  ledger[userId] = updated;
  writeLedger(ledger);

  return {
    allowed: true,
    quota: {
      dateKey,
      requestsToday: updated.requestsToday,
      dailyLimit: entitlement.dailyAiLimit,
      remainingToday: Math.max(0, entitlement.dailyAiLimit - updated.requestsToday),
      costUnitsToday: updated.costUnitsToday,
      dailyCostUnitLimit: entitlement.dailyCostUnitLimit,
      estimatedUsdToday: Number(updated.estimatedUsdToday.toFixed(4)),
      resetAtIso: getNextMidnightIso(now),
    },
  };
}

export function getCostTelemetrySummary(nowMs = Date.now()): {
  dateKey: string;
  activeUsersToday: number;
  totalRequestsToday: number;
  totalCostUnitsToday: number;
  estimatedUsdToday: number;
  dailyBudgetUsd: number;
} {
  const dateKey = getTodayKey(nowMs);
  const config = readCentralConfig();
  const ledger = readLedger();
  let activeUsersToday = 0;
  let totalRequestsToday = 0;
  let totalCostUnitsToday = 0;
  let estimatedUsdToday = 0;

  for (const rec of Object.values(ledger)) {
    if (rec && rec.dateKey === dateKey) {
      activeUsersToday += 1;
      totalRequestsToday += rec.requestsToday || 0;
      totalCostUnitsToday += rec.costUnitsToday || 0;
      estimatedUsdToday += rec.estimatedUsdToday || 0;
    }
  }

  return {
    dateKey,
    activeUsersToday,
    totalRequestsToday,
    totalCostUnitsToday,
    estimatedUsdToday: Number(estimatedUsdToday.toFixed(4)),
    dailyBudgetUsd: config.costLimits.dailyGlobalBudgetUsd,
  };
}

export function buildIpAwareUserKey(req: Request, userId: string): string {
  return userId && userId !== 'default-student'
    ? userId
    : `anon:${req.ip || 'local'}`;
}
