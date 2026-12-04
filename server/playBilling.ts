import crypto from 'crypto';
import {
  activateOrRenewSubscriptionFromVerifiedPayment,
  cancelUserSubscription,
  getEconomyConfig,
  getPremiumPlanConfig,
  normalizeSubscriptionPlanId,
  recordSubscriptionPaymentFailure,
  refundSubscriptionTransaction,
} from './store';
import type { SubscriptionPlanId } from '../src/types/vybe';

export interface PlayServiceAccountCredentials {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

export interface GooglePlayConfigInspection {
  configured: boolean;
  packageName: string;
  reason: 'ok' | 'missing_package_name' | 'missing_service_account' | 'invalid_service_account';
}

export interface PlayBillingRuntimeDeps {
  fetchFn?: typeof fetch;
}

function parseServiceAccountJson(raw?: string): PlayServiceAccountCredentials | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  let candidate = trimmed;
  if (!trimmed.startsWith('{')) {
    try {
      candidate = Buffer.from(trimmed, 'base64').toString('utf8');
    } catch {
      return null;
    }
  }
  try {
    const parsed = JSON.parse(candidate) as Partial<PlayServiceAccountCredentials>;
    if (
      typeof parsed.client_email === 'string' &&
      parsed.client_email.includes('@') &&
      typeof parsed.private_key === 'string' &&
      parsed.private_key.includes('BEGIN')
    ) {
      return {
        client_email: parsed.client_email.trim(),
        private_key: parsed.private_key.replace(/\\n/g, '\n'),
        token_uri:
          typeof parsed.token_uri === 'string' && parsed.token_uri.startsWith('https://')
            ? parsed.token_uri
            : 'https://oauth2.googleapis.com/token',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function inspectGooglePlayConfig(
  env: NodeJS.ProcessEnv = process.env
): GooglePlayConfigInspection {
  const packageName = String(env.GOOGLE_PLAY_PACKAGE_NAME || '').trim();
  if (!packageName) {
    return {
      configured: false,
      packageName: '',
      reason: 'missing_package_name',
    };
  }
  const rawSa = env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON;
  if (!rawSa || !rawSa.trim()) {
    return {
      configured: false,
      packageName,
      reason: 'missing_service_account',
    };
  }
  const sa = parseServiceAccountJson(rawSa);
  if (!sa) {
    return {
      configured: false,
      packageName,
      reason: 'invalid_service_account',
    };
  }
  return {
    configured: true,
    packageName,
    reason: 'ok',
  };
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

async function fetchGooglePlayAccessToken(
  sa: PlayServiceAccountCredentials,
  fetchImpl: typeof fetch
): Promise<string | null> {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/androidpublisher',
      aud: sa.token_uri || 'https://oauth2.googleapis.com/token',
      exp: nowSec + 3600,
      iat: nowSec,
    })
  );
  const signingInput = `${header}.${claim}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = base64UrlEncode(signer.sign(sa.private_key));
  const assertion = `${signingInput}.${signature}`;

  const tokenRes = await fetchImpl(sa.token_uri || 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }).toString(),
    signal: AbortSignal.timeout(15_000),
  });
  if (!tokenRes.ok) return null;
  const parsed = (await tokenRes.json()) as { access_token?: string };
  return typeof parsed.access_token === 'string' ? parsed.access_token : null;
}

export async function verifyGooglePlaySubscriptionPurchase(params: {
  uid: string;
  handle: string;
  sku?: string;
  purchaseToken: string;
  orderId?: string;
  deps?: PlayBillingRuntimeDeps;
}): Promise<{ httpStatus: number; body: Record<string, unknown> }> {
  const inspection = inspectGooglePlayConfig();
  if (!inspection.configured) {
    return {
      httpStatus: 422,
      body: {
        verified: false,
        configured: false,
        reason: inspection.reason,
        error:
          'Google Play Billing server verification requires GOOGLE_PLAY_PACKAGE_NAME and GOOGLE_PLAY_SERVICE_ACCOUNT_JSON to be configured.',
      },
    };
  }

  const cleanToken = String(params.purchaseToken || '').trim();
  if (!cleanToken || cleanToken.length < 12) {
    return {
      httpStatus: 400,
      body: { verified: false, error: 'Valid Google Play purchaseToken is required.' },
    };
  }

  const planConfig = getPremiumPlanConfig();
  if (!planConfig.enabled) {
    return {
      httpStatus: 400,
      body: { verified: false, error: 'VYBE PREMIUM memberships are currently paused.' },
    };
  }

  const sa = parseServiceAccountJson(process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON);
  if (!sa) {
    return {
      httpStatus: 422,
      body: { verified: false, error: 'Google Play service account configuration is invalid.' },
    };
  }

  const fetchImpl = params.deps?.fetchFn ?? fetch;
  try {
    const accessToken = await fetchGooglePlayAccessToken(sa, fetchImpl);
    if (!accessToken) {
      return {
        httpStatus: 502,
        body: { verified: false, error: 'Unable to authenticate with Google Play Developer API.' },
      };
    }

    const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(
      inspection.packageName
    )}/purchases/subscriptionsv2/tokens/${encodeURIComponent(cleanToken)}`;

    const playRes = await fetchImpl(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(15_000),
    });

    const playPayload = (await playRes.json()) as {
      subscriptionState?: string;
      latestOrderId?: string;
      acknowledgementState?: string;
      lineItems?: Array<{
        productId?: string;
        expiryTime?: string;
        autoRenewingPlan?: { autoRenewEnabled?: boolean };
      }>;
      error?: { message?: string };
    };

    if (!playRes.ok) {
      return {
        httpStatus: 400,
        body: {
          verified: false,
          error:
            playPayload.error?.message ||
            `Google Play purchase verification failed (HTTP ${playRes.status}).`,
        },
      };
    }

    const state = String(playPayload.subscriptionState || '').toUpperCase();
    const firstItem = playPayload.lineItems?.[0];
    const verifiedProductId = String(firstItem?.productId || params.sku || '');
    const planId: SubscriptionPlanId =
      verifiedProductId === planConfig.googlePlayAnnualSku ||
      verifiedProductId === 'vybe_plus_annual'
        ? 'vybe_plus_annual'
        : normalizeSubscriptionPlanId(verifiedProductId);

    const amountKes =
      planId === 'vybe_plus_annual' ? planConfig.annualPriceKes : planConfig.monthlyPriceKes;
    const kesPerUsd = Math.max(1, getEconomyConfig().kesPerUsd || 130);
    const usdAmount = Math.max(0.5, Math.round((amountKes / kesPerUsd) * 100) / 100);
    const reference =
      String(playPayload.latestOrderId || params.orderId || `GP_${cleanToken.slice(0, 24)}`);

    if (
      state === 'SUBSCRIPTION_STATE_ACTIVE' ||
      state === 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD'
    ) {
      const settled = activateOrRenewSubscriptionFromVerifiedPayment({
        uid: params.uid,
        handle: params.handle,
        planId,
        provider: 'google_play',
        reference,
        gatewayOrderId: playPayload.latestOrderId,
        playPurchaseToken: cleanToken,
        amountKes,
        usdAmount,
        currency: 'KES',
        explicitExpirationIso: firstItem?.expiryTime,
      });

      return {
        httpStatus: 200,
        body: {
          verified: true,
          duplicate: settled.duplicate,
          reference,
          subscriptionState: state,
          premiumState: settled.state,
        },
      };
    }

    if (state === 'SUBSCRIPTION_STATE_CANCELED') {
      const canceled = cancelUserSubscription({
        uid: params.uid,
        reason: 'Canceled via Google Play Store',
        actorUid: 'google_play',
        actorRole: 'provider_webhook',
      });
      return {
        httpStatus: 200,
        body: {
          verified: true,
          canceled: true,
          subscriptionState: state,
          premiumState: canceled.state,
        },
      };
    }

    if (state === 'SUBSCRIPTION_STATE_EXPIRED' || state === 'SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED') {
      refundSubscriptionTransaction({
        reference,
        actorUid: 'google_play',
        actorRole: 'provider_webhook',
        reason: `Google Play state ${state}`,
      });
      return {
        httpStatus: 400,
        body: {
          verified: false,
          subscriptionState: state,
          error: `Google Play subscription is ${state.replace('SUBSCRIPTION_STATE_', '').toLowerCase()}.`,
        },
      };
    }

    recordSubscriptionPaymentFailure({
      uid: params.uid,
      reference,
      provider: 'google_play',
      planId,
      amountKes,
      usdAmount,
      currency: 'KES',
      reason: `Google Play returned ${state || 'UNVERIFIED'}`,
    });

    return {
      httpStatus: 400,
      body: {
        verified: false,
        subscriptionState: state,
        error: `Google Play purchase is not active (${state || 'unknown state'}).`,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Google Play verification error.';
    return {
      httpStatus: 502,
      body: { verified: false, error: msg },
    };
  }
}
