import fs from 'node:fs';
import path from 'node:path';
import type { Request } from 'express';
import {
  readCentralConfig,
  type CentralAppConfig,
  type SubscriptionTierId,
  type TierFeatureEntitlements,
} from './catalog.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

export type EntitlementReason =
  | 'yemen_free_access'
  | 'yemen_travel_grace'
  | 'travel_grace_expired'
  | 'google_play_subscription'
  | 'standard_free';

export interface StoredUserEntitlementRecord {
  userId: string;
  verifiedOriginCountry: string | null;
  lastObservedCountry: string;
  lastVerifiedInFreeRegionAt: number | null;
  travelGraceUntil: number | null;
  anomalyScore: number;
  lastSignalNote: string;
  activeSubscription?: {
    tier: SubscriptionTierId;
    billingCycle: 'monthly' | 'yearly';
    productId: string;
    purchaseTokenHash: string;
    expiresAt: number;
    autoRenewing: boolean;
    source: 'google_play';
    updatedAt: number;
  };
  updatedAt: number;
}

export interface RegionSignals {
  networkCountry: string; // Authoritative CDN/Cloud Run/AppEngine geo header or 'ZZ'
  declaredTimezone?: string;
  playCountry?: string;
  simCountry?: string;
  trustedEdgeSignal: boolean;
}

export interface CountryBillingAvailability {
  countryCode: string;
  countryNameEn: string;
  currency: string;
  playBillingAvailable: boolean;
  freeAccessPolicyActive: boolean;
  supportedPaymentRails: string[];
  note: string;
}

export interface ResolvedUserEntitlement {
  userId: string;
  countryCode: string;
  countrySource: 'edge_geo_header' | 'verified_origin_grace' | 'fallback_global';
  effectiveTier: SubscriptionTierId;
  reason: EntitlementReason;
  yemenFreeAccessActive: boolean;
  travelGraceActive: boolean;
  travelGraceDaysRemaining: number;
  travelGraceUntilIso: string | null;
  verifiedOriginCountry: string | null;
  tamperRiskFlag: boolean;
  dailyAiLimit: number;
  dailyCostUnitLimit: number;
  maxMcqCount: number;
  maxFlashcardsCount: number;
  allowedFeatures: TierFeatureEntitlements;
  billingAvailability: CountryBillingAvailability;
  activeSubscription: StoredUserEntitlementRecord['activeSubscription'] | null;
}

const COUNTRY_CURRENCY_MAP: Record<
  string,
  {
    nameEn: string;
    currency: string;
    playBillingAvailable: boolean;
    rails: string[];
    note: string;
  }
> = {
  YE: {
    nameEn: 'Yemen',
    currency: 'YER',
    playBillingAvailable: false,
    rails: [],
    note: 'Yemen Free Access Policy active — all paid MedAI tiers are unlocked free for eligible Yemen users.',
  },
  US: {
    nameEn: 'United States',
    currency: 'USD',
    playBillingAvailable: true,
    rails: ['Google Play Billing', 'Credit/Debit Cards'],
    note: 'Google Play Billing and international cards supported.',
  },
  GB: {
    nameEn: 'United Kingdom',
    currency: 'GBP',
    playBillingAvailable: true,
    rails: ['Google Play Billing', 'Credit/Debit Cards'],
    note: 'Google Play Billing supported in GBP.',
  },
  FR: {
    nameEn: 'France',
    currency: 'EUR',
    playBillingAvailable: true,
    rails: ['Google Play Billing', 'SEPA / Cards'],
    note: 'Google Play Billing supported in EUR.',
  },
  DE: {
    nameEn: 'Germany',
    currency: 'EUR',
    playBillingAvailable: true,
    rails: ['Google Play Billing', 'SEPA / Cards'],
    note: 'Google Play Billing supported in EUR.',
  },
  ES: {
    nameEn: 'Spain',
    currency: 'EUR',
    playBillingAvailable: true,
    rails: ['Google Play Billing', 'Cards'],
    note: 'Google Play Billing supported in EUR.',
  },
  SA: {
    nameEn: 'Saudi Arabia',
    currency: 'SAR',
    playBillingAvailable: true,
    rails: ['Google Play Billing', 'Mada / Cards', 'STC Pay'],
    note: 'Google Play Billing supported in SAR.',
  },
  AE: {
    nameEn: 'United Arab Emirates',
    currency: 'AED',
    playBillingAvailable: true,
    rails: ['Google Play Billing', 'Cards', 'Carrier Billing'],
    note: 'Google Play Billing supported in AED.',
  },
  EG: {
    nameEn: 'Egypt',
    currency: 'EGP',
    playBillingAvailable: true,
    rails: ['Google Play Billing', 'Cards', 'Carrier Billing'],
    note: 'Google Play Billing supported in EGP.',
  },
  CN: {
    nameEn: 'China',
    currency: 'CNY',
    playBillingAvailable: false,
    rails: ['Web Checkout Required'],
    note: 'Google Play Billing is restricted in mainland China; requires compliant web/local payment rails before paid launch.',
  },
};

function getEntitlementsFile(): string {
  return path.join(path.resolve(process.cwd(), '.data'), 'user_entitlements.json');
}

function readAllRecords(): Record<string, StoredUserEntitlementRecord> {
  const file = getEntitlementsFile();
  const dir = path.dirname(file);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(file)) {
    return {};
  }
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf-8'));
    return raw && typeof raw === 'object' ? (raw as Record<string, StoredUserEntitlementRecord>) : {};
  } catch {
    return {};
  }
}

function writeAllRecords(records: Record<string, StoredUserEntitlementRecord>): void {
  const file = getEntitlementsFile();
  const dir = path.dirname(file);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(file, JSON.stringify(records, null, 2), 'utf-8');
}

export function getUserEntitlementRecord(userId: string): StoredUserEntitlementRecord | undefined {
  return readAllRecords()[userId];
}

export function saveUserEntitlementRecord(record: StoredUserEntitlementRecord): void {
  const all = readAllRecords();
  all[record.userId] = record;
  writeAllRecords(all);
}

/**
 * Extracts authoritative country signals strictly from trusted infrastructure geo headers.
 * Deliberately ignores client-forgeable headers or query params for Yemen free access!
 */
export function extractServerRegionSignals(req: Request): RegionSignals {
  const candidates = [
    req.header('cf-ipcountry'),
    req.header('x-appengine-country'),
    req.header('x-vercel-ip-country'),
    req.header('x-cloud-geo-country'),
  ];

  const validEdge = candidates
    .map((v) => String(v || '').trim().toUpperCase())
    .find((code) => /^[A-Z]{2}$/.test(code) && code !== 'XX' && code !== 'ZZ' && code !== 'T1');

  const declaredTimezone = String(req.header('x-medai-timezone') || '').trim();
  const simCountry = String(req.header('x-medai-sim-country') || '').trim().toUpperCase();
  const playCountry = String(req.header('x-medai-play-country') || '').trim().toUpperCase();

  return {
    networkCountry: validEdge || 'ZZ',
    declaredTimezone,
    simCountry: /^[A-Z]{2}$/.test(simCountry) ? simCountry : undefined,
    playCountry: /^[A-Z]{2}$/.test(playCountry) ? playCountry : undefined,
    trustedEdgeSignal: Boolean(validEdge),
  };
}

export function checkCountryBillingAvailability(
  countryCode: string,
  config: CentralAppConfig = readCentralConfig()
): CountryBillingAvailability {
  const upper = String(countryCode || 'US').trim().toUpperCase();
  const freeCountries = new Set(config.regionalPolicy.freeAccessCountries.map((c) => c.toUpperCase()));
  const meta = COUNTRY_CURRENCY_MAP[upper];

  if (freeCountries.has(upper)) {
    return {
      countryCode: upper,
      countryNameEn: meta?.nameEn || upper,
      currency: meta?.currency || 'USD',
      playBillingAvailable: false,
      freeAccessPolicyActive: true,
      supportedPaymentRails: [],
      note:
        meta?.note ||
        'Regional Free Access Policy active — paid features unlocked at zero charge.',
    };
  }

  if (meta) {
    return {
      countryCode: upper,
      countryNameEn: meta.nameEn,
      currency: meta.currency,
      playBillingAvailable: meta.playBillingAvailable,
      freeAccessPolicyActive: false,
      supportedPaymentRails: meta.rails,
      note: meta.note,
    };
  }

  return {
    countryCode: upper === 'ZZ' ? 'GLOBAL' : upper,
    countryNameEn: upper === 'ZZ' ? 'Global' : upper,
    currency: 'USD',
    playBillingAvailable: true,
    freeAccessPolicyActive: false,
    supportedPaymentRails: ['Google Play Billing (USD)', 'International Cards'],
    note: 'Standard global Google Play Billing pricing in USD applies unless restricted locally.',
  };
}

/**
 * Pure deterministic policy engine for Yemen Free Access, Travel Grace, Tamper Resistance, and Subscriptions.
 */
export function evaluateRegionalEntitlement(params: {
  userId: string;
  signals: RegionSignals;
  existingRecord?: StoredUserEntitlementRecord;
  config: CentralAppConfig;
  nowMs?: number;
}): { entitlement: ResolvedUserEntitlement; updatedRecord: StoredUserEntitlementRecord } {
  const now = params.nowMs ?? Date.now();
  const { userId, signals, existingRecord, config } = params;
  const freeSet = new Set(config.regionalPolicy.freeAccessCountries.map((c) => c.toUpperCase()));
  const graceDurationMs = Math.max(1, config.regionalPolicy.travelGraceDays) * DAY_MS;

  const networkCode = signals.networkCountry.toUpperCase();
  const inFreeRegionNow = signals.trustedEdgeSignal && freeSet.has(networkCode);

  // Detect suspicious spoofing mismatch: e.g. edge IP is non-free region, yet client claims Yemen SIM/TZ repeatedly without prior verified origin
  const clientHintsYemen =
    signals.simCountry === 'YE' || signals.declaredTimezone === 'Asia/Aden';
  const suspiciousConflict =
    signals.trustedEdgeSignal &&
    !inFreeRegionNow &&
    clientHintsYemen &&
    !existingRecord?.verifiedOriginCountry;

  let anomalyScore = existingRecord?.anomalyScore ?? 0;
  if (suspiciousConflict) {
    anomalyScore += 1;
  }

  // Determine country classification
  let verifiedOrigin = existingRecord?.verifiedOriginCountry || null;
  let lastVerifiedAt = existingRecord?.lastVerifiedInFreeRegionAt || null;
  let travelGraceUntil = existingRecord?.travelGraceUntil || null;

  if (inFreeRegionNow) {
    verifiedOrigin = networkCode;
    lastVerifiedAt = now;
    travelGraceUntil = now + graceDurationMs;
  }

  // Active verified Play subscription?
  const activeSub =
    existingRecord?.activeSubscription && existingRecord.activeSubscription.expiresAt > now
      ? existingRecord.activeSubscription
      : undefined;

  let effectiveTier: SubscriptionTierId = 'free';
  let reason: EntitlementReason = 'standard_free';
  let yemenFreeAccessActive = false;
  let travelGraceActive = false;
  let travelGraceDaysRemaining = 0;

  if (inFreeRegionNow) {
    effectiveTier = config.regionalPolicy.yemenUnlockedTier;
    reason = 'yemen_free_access';
    yemenFreeAccessActive = true;
  } else if (
    verifiedOrigin &&
    freeSet.has(verifiedOrigin) &&
    travelGraceUntil &&
    now <= travelGraceUntil
  ) {
    // Verified Yemen student traveling abroad retains free access during grace period
    effectiveTier = config.regionalPolicy.yemenUnlockedTier;
    reason = 'yemen_travel_grace';
    yemenFreeAccessActive = true;
    travelGraceActive = true;
    travelGraceDaysRemaining = Math.max(1, Math.ceil((travelGraceUntil - now) / DAY_MS));
  } else if (activeSub) {
    effectiveTier = activeSub.tier;
    reason = 'google_play_subscription';
  } else if (verifiedOrigin && freeSet.has(verifiedOrigin) && travelGraceUntil && now > travelGraceUntil) {
    effectiveTier = 'free';
    reason = 'travel_grace_expired';
  }

  const plan =
    config.subscriptionPlans.find((p) => p.id === effectiveTier) ||
    config.subscriptionPlans[0];

  const effectiveCountry =
    inFreeRegionNow
      ? networkCode
      : signals.trustedEdgeSignal
        ? networkCode
        : verifiedOrigin || 'GLOBAL';

  const dailyAiLimit = yemenFreeAccessActive
    ? Math.min(plan.dailyAiLimit, config.regionalPolicy.yemenDailyAiCap)
    : plan.dailyAiLimit;
  const dailyCostUnitLimit = yemenFreeAccessActive
    ? Math.min(plan.dailyCostUnitLimit, config.regionalPolicy.yemenDailyCostUnitCap)
    : plan.dailyCostUnitLimit;

  const updatedRecord: StoredUserEntitlementRecord = {
    userId,
    verifiedOriginCountry: verifiedOrigin,
    lastObservedCountry: effectiveCountry,
    lastVerifiedInFreeRegionAt: lastVerifiedAt,
    travelGraceUntil,
    anomalyScore,
    lastSignalNote: suspiciousConflict
      ? 'Client timezone/SIM declared YE while trusted network geo reported non-YE without prior verification'
      : inFreeRegionNow
        ? 'Verified inside Yemen/Free region via trusted server geo'
        : travelGraceActive
          ? `Yemen travel grace active (${travelGraceDaysRemaining}d remaining)`
          : 'Standard regional evaluation',
    activeSubscription: activeSub,
    updatedAt: now,
  };

  const entitlement: ResolvedUserEntitlement = {
    userId,
    countryCode: effectiveCountry,
    countrySource: inFreeRegionNow
      ? 'edge_geo_header'
      : travelGraceActive
        ? 'verified_origin_grace'
        : 'fallback_global',
    effectiveTier,
    reason,
    yemenFreeAccessActive,
    travelGraceActive,
    travelGraceDaysRemaining,
    travelGraceUntilIso: travelGraceUntil ? new Date(travelGraceUntil).toISOString() : null,
    verifiedOriginCountry: verifiedOrigin,
    tamperRiskFlag: anomalyScore >= 3,
    dailyAiLimit,
    dailyCostUnitLimit,
    maxMcqCount: plan.maxMcqCount,
    maxFlashcardsCount: plan.maxFlashcardsCount,
    allowedFeatures: plan.features,
    billingAvailability: checkCountryBillingAvailability(effectiveCountry, config),
    activeSubscription: activeSub || null,
  };

  return { entitlement, updatedRecord };
}

export function resolveRequestEntitlement(req: Request, userId: string): ResolvedUserEntitlement {
  const config = readCentralConfig();
  const signals = extractServerRegionSignals(req);
  const existing = getUserEntitlementRecord(userId);
  const { entitlement, updatedRecord } = evaluateRegionalEntitlement({
    userId,
    signals,
    existingRecord: existing,
    config,
  });
  saveUserEntitlementRecord(updatedRecord);
  return entitlement;
}
