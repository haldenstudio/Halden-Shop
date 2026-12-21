import type Database from 'better-sqlite3';

export interface PricedLineInput {
  productId: number;
  variantId: number | null;
  productName: string;
  regularUnitCents: number;
  effectiveUnitCents: number;
  quantity: number;
}

export interface CouponRow {
  id: number;
  code: string;
  description: string;
  discount_type: 'percentage' | 'fixed';
  discount_value: number;
  min_subtotal_cents: number;
  max_discount_cents: number | null;
  usage_limit: number | null;
  used_count: number;
  starts_at: string | null;
  expires_at: string | null;
  is_active: number;
}

export interface TotalsBreakdown {
  currency: string;
  itemsCount: number;
  regularSubtotalCents: number;
  productDiscountCents: number;
  subtotalCents: number;
  couponCode: string | null;
  couponDescription: string | null;
  couponDiscountCents: number;
  couponError: string | null;
  shippingCents: number;
  freeShippingThresholdCents: number;
  amountUntilFreeShippingCents: number;
  taxRateBps: number;
  taxCents: number;
  grandTotalCents: number;
}

function getNumericSetting(db: Database.Database, key: string, fallback: number): number {
  const row = db
    .prepare('SELECT value_json FROM store_settings WHERE key = ?')
    .get(key) as { value_json: string } | undefined;
  if (!row) return fallback;
  try {
    const parsed = Number(JSON.parse(row.value_json));
    return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : fallback;
  } catch {
    return fallback;
  }
}

export function getStorePricingConfig(db: Database.Database) {
  const currencyRow = db
    .prepare('SELECT value_json FROM store_settings WHERE key = ?')
    .get('currency') as { value_json: string } | undefined;
  let currency = 'USD';
  if (currencyRow) {
    try {
      const parsed = JSON.parse(currencyRow.value_json);
      if (typeof parsed === 'string' && parsed.length === 3) {
        currency = parsed.toUpperCase();
      }
    } catch {
      currency = 'USD';
    }
  }

  return {
    currency,
    freeShippingThresholdCents: getNumericSetting(db, 'free_shipping_threshold_cents', 9500),
    standardShippingCents: getNumericSetting(db, 'standard_shipping_cents', 950),
    taxRateBps: getNumericSetting(db, 'tax_rate_bps', 0),
    returnWindowDays: getNumericSetting(db, 'return_window_days', 30),
  };
}

export function evaluateCoupon(
  db: Database.Database,
  rawCode: string | null | undefined,
  discountedSubtotalCents: number,
): { coupon: CouponRow | null; discountCents: number; error: string | null } {
  if (!rawCode || !rawCode.trim()) {
    return { coupon: null, discountCents: 0, error: null };
  }
  const normalized = rawCode.trim().toUpperCase();
  const coupon = db
    .prepare('SELECT * FROM coupons WHERE UPPER(code) = ?')
    .get(normalized) as CouponRow | undefined;

  if (!coupon || coupon.is_active !== 1) {
    return { coupon: null, discountCents: 0, error: `Coupon code "${normalized}" is not valid.` };
  }

  const nowIso = new Date().toISOString();
  if (coupon.starts_at && coupon.starts_at > nowIso) {
    return { coupon: null, discountCents: 0, error: `Coupon "${normalized}" is not active yet.` };
  }
  if (coupon.expires_at && coupon.expires_at < nowIso) {
    return { coupon: null, discountCents: 0, error: `Coupon "${normalized}" has expired.` };
  }
  if (coupon.usage_limit !== null && coupon.used_count >= coupon.usage_limit) {
    return { coupon: null, discountCents: 0, error: `Coupon "${normalized}" has reached its usage limit.` };
  }
  if (discountedSubtotalCents < coupon.min_subtotal_cents) {
    const needed = ((coupon.min_subtotal_cents - discountedSubtotalCents) / 100).toFixed(2);
    return {
      coupon: null,
      discountCents: 0,
      error: `Add $${needed} more to use coupon "${normalized}".`,
    };
  }

  let discount = 0;
  if (coupon.discount_type === 'percentage') {
    discount = Math.round((discountedSubtotalCents * coupon.discount_value) / 100);
    if (coupon.max_discount_cents !== null) {
      discount = Math.min(discount, coupon.max_discount_cents);
    }
  } else {
    discount = coupon.discount_value;
  }

  discount = Math.max(0, Math.min(discount, discountedSubtotalCents));
  return { coupon, discountCents: discount, error: null };
}

/**
 * Single centralized pricing & totals calculator used across cart, checkout, and order creation.
 * Performs strictly integer minor-unit arithmetic (cents) to avoid floating-point errors.
 */
export function calculateTotals(
  db: Database.Database,
  lines: PricedLineInput[],
  couponCode?: string | null,
): TotalsBreakdown {
  const cfg = getStorePricingConfig(db);

  let itemsCount = 0;
  let regularSubtotalCents = 0;
  let subtotalCents = 0;

  for (const line of lines) {
    const qty = Math.max(0, Math.floor(line.quantity));
    const reg = Math.max(0, Math.round(line.regularUnitCents));
    const eff = Math.max(0, Math.round(Math.min(reg, line.effectiveUnitCents)));
    itemsCount += qty;
    regularSubtotalCents += reg * qty;
    subtotalCents += eff * qty;
  }

  const productDiscountCents = Math.max(0, regularSubtotalCents - subtotalCents);
  const couponResult = evaluateCoupon(db, couponCode, subtotalCents);
  const taxableBase = Math.max(0, subtotalCents - couponResult.discountCents);

  const shippingCents =
    itemsCount === 0
      ? 0
      : taxableBase >= cfg.freeShippingThresholdCents
        ? 0
        : cfg.standardShippingCents;

  const amountUntilFreeShippingCents =
    itemsCount === 0
      ? cfg.freeShippingThresholdCents
      : Math.max(0, cfg.freeShippingThresholdCents - taxableBase);

  const taxCents = Math.round((taxableBase * cfg.taxRateBps) / 10000);
  const grandTotalCents = taxableBase + shippingCents + taxCents;

  return {
    currency: cfg.currency,
    itemsCount,
    regularSubtotalCents,
    productDiscountCents,
    subtotalCents,
    couponCode: couponResult.coupon ? couponResult.coupon.code : null,
    couponDescription: couponResult.coupon ? couponResult.coupon.description : null,
    couponDiscountCents: couponResult.discountCents,
    couponError: couponResult.error,
    shippingCents,
    freeShippingThresholdCents: cfg.freeShippingThresholdCents,
    amountUntilFreeShippingCents,
    taxRateBps: cfg.taxRateBps,
    taxCents,
    grandTotalCents,
  };
}

export function calculateRefundAmountCents(
  items: Array<{ unitPriceCents: number; quantity: number }>,
): number {
  let total = 0;
  for (const item of items) {
    total += Math.max(0, Math.round(item.unitPriceCents)) * Math.max(0, Math.floor(item.quantity));
  }
  return total;
}

export function formatCents(cents: number, currency = 'USD'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
  }).format(cents / 100);
}
