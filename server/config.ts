import crypto from 'node:crypto';
import path from 'node:path';
import { STORE_BRANDING, STORE_DEFAULTS } from '../store.config.ts';

const runtimeFallbackSecret = crypto.randomBytes(32).toString('hex');

function cleanEnv(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function intEnv(value: string | undefined, fallback: number): number {
  const cleaned = cleanEnv(value);
  if (!cleaned) return fallback;
  const parsed = Number.parseInt(cleaned, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

const DEFAULT_DEV_EMAIL_FROM = 'onboarding@resend.dev';

const paymentProvider = (cleanEnv(process.env.PAYMENT_PROVIDER) || 'disabled').toLowerCase();
const safepayEnv =
  (cleanEnv(process.env.SAFEPAY_ENV) || 'sandbox').toLowerCase() === 'production'
    ? 'production'
    : 'sandbox';

export const config = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  appUrl:
    cleanEnv(process.env.APP_URL) ||
    cleanEnv(process.env.APP_BASE_URL) ||
    'http://localhost:3000',
  databasePath:
    cleanEnv(process.env.DATABASE_URL) ||
    path.resolve(process.cwd(), 'data', 'storefront.db'),
  uploadsDir: path.resolve(process.cwd(), 'uploads', 'returns'),
  sessionSecret: cleanEnv(process.env.SESSION_SECRET) || runtimeFallbackSecret,
  sessionCookieName: 'am_session',
  guestCartCookieName: 'am_cart',
  sessionTtlDays: 30,
  email: {
    provider: (cleanEnv(process.env.EMAIL_PROVIDER) || 'resend').toLowerCase(),
    apiKey: cleanEnv(process.env.EMAIL_API_KEY),
    // Default to onboarding@resend.dev for development/testing with Resend until a custom domain is verified
    fromAddress:
      cleanEnv(process.env.EMAIL_FROM) ||
      cleanEnv(process.env.EMAIL_FROM_ADDRESS) ||
      DEFAULT_DEV_EMAIL_FROM,
    // Defaults to the store owner's existing business Gmail; override via SUPPORT_EMAIL once a custom domain is active
    supportEmail: cleanEnv(process.env.SUPPORT_EMAIL) || STORE_DEFAULTS.supportEmail,
  },
  payment: {
    provider: paymentProvider,
    safepay: {
      env: safepayEnv as 'sandbox' | 'production',
      apiKey: cleanEnv(process.env.SAFEPAY_API_KEY),
      secretKey:
        cleanEnv(process.env.SAFEPAY_SECRET_KEY) ||
        cleanEnv(process.env.PAYMENT_SECRET_KEY),
      webhookSecret:
        cleanEnv(process.env.SAFEPAY_WEBHOOK_SECRET) ||
        cleanEnv(process.env.PAYMENT_WEBHOOK_SECRET),
    },
  },
  currency: cleanEnv(process.env.DEFAULT_CURRENCY) || STORE_DEFAULTS.currency,
  storeName: cleanEnv(process.env.STORE_NAME) || STORE_BRANDING.storeName,
  announcement: cleanEnv(process.env.ANNOUNCEMENT_BAR) || STORE_BRANDING.announcement,
  pricingDefaults: {
    freeShippingThresholdCents: intEnv(
      process.env.FREE_SHIPPING_THRESHOLD_CENTS,
      STORE_DEFAULTS.freeShippingThresholdCents,
    ),
    standardShippingCents: intEnv(
      process.env.STANDARD_SHIPPING_CENTS,
      STORE_DEFAULTS.standardShippingCents,
    ),
    taxRateBps: intEnv(process.env.TAX_RATE_BPS, STORE_DEFAULTS.taxRateBps),
    returnWindowDays: intEnv(
      process.env.RETURN_WINDOW_DAYS,
      STORE_DEFAULTS.returnWindowDays,
    ),
    codEnabled: STORE_DEFAULTS.codEnabled,
  },
};

export function isResendSandboxSender(): boolean {
  const from = config.email.fromAddress.toLowerCase();
  return from.includes('onboarding@resend.dev') || from.endsWith('@resend.dev');
}

export function isEmailConfigured(): boolean {
  return Boolean(
    config.email.provider === 'resend' &&
      config.email.apiKey &&
      config.email.fromAddress,
  );
}

/**
 * Online prepaid payments remain disabled until PAYMENT_PROVIDER=safepay
 * AND real merchant credentials are supplied via environment variables.
 */
export function isPrepaidConfigured(): boolean {
  if (config.payment.provider !== 'safepay') return false;
  return Boolean(
    config.payment.safepay.apiKey &&
      config.payment.safepay.secretKey &&
      config.payment.safepay.webhookSecret,
  );
}
