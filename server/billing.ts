import crypto from 'node:crypto';
import { readCentralConfig, type SubscriptionTierId } from './catalog.ts';
import {
  getUserEntitlementRecord,
  saveUserEntitlementRecord,
} from './entitlements.ts';

export interface PlayVerifyInput {
  userId: string;
  packageName?: string;
  productId: string;
  purchaseToken: string;
}

export interface PlaySubscriptionApiResult {
  subscriptionState:
    | 'SUBSCRIPTION_STATE_ACTIVE'
    | 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD'
    | 'SUBSCRIPTION_STATE_CANCELED'
    | 'SUBSCRIPTION_STATE_EXPIRED'
    | 'SUBSCRIPTION_STATE_ON_HOLD';
  expiryTimeMillis: number;
  autoRenewing: boolean;
}

export interface PlayVerifyOutcome {
  verified: boolean;
  status:
    | 'VERIFIED'
    | 'EXPIRED_OR_CANCELED'
    | 'INVALID_PRODUCT'
    | 'NOT_CONFIGURED';
  tier?: SubscriptionTierId;
  billingCycle?: 'monthly' | 'yearly';
  expiresAt?: number;
  message: string;
}

interface ServiceAccountCreds {
  client_email: string;
  private_key: string;
}

function mapProductToPlan(productId: string): {
  tier: SubscriptionTierId;
  billingCycle: 'monthly' | 'yearly';
} | null {
  const config = readCentralConfig();
  for (const plan of config.subscriptionPlans) {
    if (plan.playProductIds.monthly && plan.playProductIds.monthly === productId) {
      return { tier: plan.id, billingCycle: 'monthly' };
    }
    if (plan.playProductIds.yearly && plan.playProductIds.yearly === productId) {
      return { tier: plan.id, billingCycle: 'yearly' };
    }
  }
  return null;
}

function base64Url(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function fetchGoogleServiceAccessToken(creds: ServiceAccountCreds): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64Url(
    JSON.stringify({
      iss: creds.client_email,
      scope: 'https://www.googleapis.com/auth/androidpublisher',
      aud: 'https://oauth2.googleapis.com/token',
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );
  const signInput = `${header}.${claim}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signInput);
  const signature = base64Url(signer.sign(creds.private_key));
  const assertion = `${signInput}.${signature}`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  if (!tokenRes.ok) {
    throw new Error(`OAuth token exchange failed (${tokenRes.status})`);
  }
  const tokenJson = (await tokenRes.json()) as { access_token?: string };
  if (!tokenJson.access_token) {
    throw new Error('Missing access_token in Google OAuth response');
  }
  return tokenJson.access_token;
}

async function defaultPlaySubscriptionFetcher(
  packageName: string,
  purchaseToken: string
): Promise<PlaySubscriptionApiResult> {
  const rawCreds = process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON || '';
  const creds = JSON.parse(rawCreds) as ServiceAccountCreds;
  const accessToken = await fetchGoogleServiceAccessToken(creds);
  const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(
    packageName
  )}/purchases/subscriptionsv2/tokens/${encodeURIComponent(purchaseToken)}`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`Google Play API error (${res.status})`);
  }
  const data = (await res.json()) as {
    subscriptionState?: PlaySubscriptionApiResult['subscriptionState'];
    lineItems?: Array<{
      expiryTime?: string;
      autoRenewingPlan?: { autoRenewEnabled?: boolean };
    }>;
  };

  const firstItem = data.lineItems?.[0];
  const expiryMs = firstItem?.expiryTime ? Date.parse(firstItem.expiryTime) : 0;

  return {
    subscriptionState: data.subscriptionState || 'SUBSCRIPTION_STATE_EXPIRED',
    expiryTimeMillis: Number.isFinite(expiryMs) ? expiryMs : 0,
    autoRenewing: Boolean(firstItem?.autoRenewingPlan?.autoRenewEnabled),
  };
}

/**
 * Verifies a Google Play Billing subscription purchase token server-side.
 * Never returns a fake positive result when credentials are not configured!
 */
export async function verifyGooglePlaySubscription(
  input: PlayVerifyInput,
  fetcher?: (packageName: string, purchaseToken: string) => Promise<PlaySubscriptionApiResult>
): Promise<PlayVerifyOutcome> {
  const planMatch = mapProductToPlan(input.productId);
  if (!planMatch || planMatch.tier === 'free') {
    return {
      verified: false,
      status: 'INVALID_PRODUCT',
      message: 'معرّف باقة Google Play غير معروف أو غير مفعّل.',
    };
  }

  if (!fetcher && !process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON) {
    return {
      verified: false,
      status: 'NOT_CONFIGURED',
      message:
        'التحقق المباشر من Google Play غير مفعّل على هذا الخادم بعد (GOOGLE_PLAY_SERVICE_ACCOUNT_JSON غير مضبوط في Secrets).',
    };
  }

  const pkg = input.packageName || 'com.medai.app';
  const apiResult = await (fetcher || defaultPlaySubscriptionFetcher)(pkg, input.purchaseToken);
  const isActive =
    (apiResult.subscriptionState === 'SUBSCRIPTION_STATE_ACTIVE' ||
      apiResult.subscriptionState === 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD') &&
    apiResult.expiryTimeMillis > Date.now();

  if (!isActive) {
    return {
      verified: false,
      status: 'EXPIRED_OR_CANCELED',
      message: 'انتهت صلاحية الاشتراك أو تم إلغاؤه على Google Play.',
    };
  }

  const existing = getUserEntitlementRecord(input.userId) || {
    userId: input.userId,
    verifiedOriginCountry: null,
    lastObservedCountry: 'GLOBAL',
    lastVerifiedInFreeRegionAt: null,
    travelGraceUntil: null,
    anomalyScore: 0,
    lastSignalNote: 'Google Play subscription verified',
    updatedAt: Date.now(),
  };

  const tokenHash = crypto.createHash('sha256').update(input.purchaseToken).digest('hex');
  saveUserEntitlementRecord({
    ...existing,
    activeSubscription: {
      tier: planMatch.tier,
      billingCycle: planMatch.billingCycle,
      productId: input.productId,
      purchaseTokenHash: tokenHash,
      expiresAt: apiResult.expiryTimeMillis,
      autoRenewing: apiResult.autoRenewing,
      source: 'google_play',
      updatedAt: Date.now(),
    },
    updatedAt: Date.now(),
  });

  return {
    verified: true,
    status: 'VERIFIED',
    tier: planMatch.tier,
    billingCycle: planMatch.billingCycle,
    expiresAt: apiResult.expiryTimeMillis,
    message: 'تم التحقق من اشتراك Google Play وتفعيل المزايا على الخادم.',
  };
}

/**
 * Handles Google Play Real-Time Developer Notifications (RTDN Pub/Sub push)
 * for renewals, cancellations, holds, and revocations.
 */
export function processPlayRtdnEvent(payload: {
  notificationType?: number;
  purchaseToken?: string;
  subscriptionId?: string;
  userId?: string;
}): { handled: boolean; action: string } {
  const token = String(payload.purchaseToken || '').trim();
  const userId = String(payload.userId || '').trim();
  if (!token || !userId) {
    return { handled: false, action: 'ignored_missing_token_or_user' };
  }

  const record = getUserEntitlementRecord(userId);
  if (!record?.activeSubscription) {
    return { handled: false, action: 'no_matching_subscription' };
  }

  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  if (record.activeSubscription.purchaseTokenHash !== tokenHash) {
    return { handled: false, action: 'token_mismatch' };
  }

  // Google Play notificationType: 3=CANCELED, 5=ON_HOLD, 12=REVOKED, 13=EXPIRED
  const type = Number(payload.notificationType || 0);
  if (type === 12 || type === 13 || type === 5) {
    saveUserEntitlementRecord({
      ...record,
      activeSubscription: {
        ...record.activeSubscription,
        autoRenewing: false,
        expiresAt: Math.min(record.activeSubscription.expiresAt, Date.now() - 1000),
        updatedAt: Date.now(),
      },
      updatedAt: Date.now(),
    });
    return { handled: true, action: 'revoked_or_expired' };
  }

  if (type === 3) {
    saveUserEntitlementRecord({
      ...record,
      activeSubscription: {
        ...record.activeSubscription,
        autoRenewing: false,
        updatedAt: Date.now(),
      },
      updatedAt: Date.now(),
    });
    return { handled: true, action: 'auto_renew_disabled_until_period_end' };
  }

  return { handled: true, action: 'acknowledged_renewal_event' };
}
