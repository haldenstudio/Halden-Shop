import crypto from 'node:crypto';
import type Database from 'better-sqlite3';
import { config, isPrepaidConfigured } from '../config.ts';

export interface PaymentInitiationParams {
  orderNumber: string;
  amountCents: number;
  currency: string;
  customerEmail: string;
  returnUrl: string;
  cancelUrl?: string;
}

export interface PaymentInitiationResult {
  configured: boolean;
  provider: string;
  redirectUrl?: string;
  trackerToken?: string;
  transactionReference?: string;
  message?: string;
}

export interface PaymentVerificationResult {
  verified: boolean;
  provider: string;
  status: 'paid' | 'pending' | 'failed' | 'unconfigured';
  amountCents?: number;
  currency?: string;
  transactionReference?: string;
  reason?: string;
}

export interface PaymentGatewayProvider {
  name: string;
  initiatePayment(params: PaymentInitiationParams): Promise<PaymentInitiationResult>;
  verifyPayment(reference: string): Promise<PaymentVerificationResult>;
  verifyWebhookSignature(rawBody: string, signatureHeader: string | undefined): boolean;
}

/**
 * Active fallback when PAYMENT_PROVIDER is "disabled" or Safepay credentials are not yet configured.
 * Never simulates payment success.
 */
class DisabledPaymentGateway implements PaymentGatewayProvider {
  name = 'disabled';

  async initiatePayment(): Promise<PaymentInitiationResult> {
    return {
      configured: false,
      provider: this.name,
      message:
        'Online payments via Safepay are currently disabled until merchant credentials are configured. Please complete your order using Cash on Delivery.',
    };
  }

  async verifyPayment(): Promise<PaymentVerificationResult> {
    return {
      verified: false,
      provider: this.name,
      status: 'unconfigured',
      reason: 'Safepay credentials are not configured.',
    };
  }

  verifyWebhookSignature(): boolean {
    return false;
  }
}

/**
 * Modular Safepay payment provider adapter ready for activation once real
 * SAFEPAY_API_KEY, SAFEPAY_SECRET_KEY, and SAFEPAY_WEBHOOK_SECRET are configured.
 */
export class SafepayPaymentProvider implements PaymentGatewayProvider {
  name = 'safepay';

  private getBaseUrl(): string {
    return config.payment.safepay.env === 'production'
      ? 'https://api.getsafepay.com'
      : 'https://sandbox.api.getsafepay.com';
  }

  private isReady(): boolean {
    return Boolean(
      config.payment.safepay.apiKey &&
        config.payment.safepay.secretKey &&
        config.payment.safepay.webhookSecret,
    );
  }

  async initiatePayment(params: PaymentInitiationParams): Promise<PaymentInitiationResult> {
    if (!this.isReady()) {
      return {
        configured: false,
        provider: this.name,
        message:
          'Safepay merchant credentials are missing. Please select Cash on Delivery or configure PAYMENT_PROVIDER=safepay, SAFEPAY_API_KEY, SAFEPAY_SECRET_KEY, and SAFEPAY_WEBHOOK_SECRET.',
      };
    }

    // Real server-side Safepay session creation endpoint (never simulates success).
    // Uses integer minor units converted strictly to 2-decimal string/number required by Safepay.
    try {
      const response = await fetch(`${this.getBaseUrl()}/order/v1/init`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-SFPY-MERCHANT-SECRET': config.payment.safepay.secretKey!,
        },
        body: JSON.stringify({
          client: config.payment.safepay.apiKey,
          amount: Number((params.amountCents / 100).toFixed(2)),
          currency: params.currency,
          environment: config.payment.safepay.env,
          order_id: params.orderNumber,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        data?: { token?: string };
        status?: { errors?: string[] };
      };
      const trackerToken = payload.data?.token;
      if (!response.ok || !trackerToken) {
        return {
          configured: true,
          provider: this.name,
          message:
            payload.status?.errors?.[0] ||
            'Unable to initialize Safepay checkout session right now. Please try Cash on Delivery.',
        };
      }

      const checkoutHost =
        config.payment.safepay.env === 'production'
          ? 'https://getsafepay.com'
          : 'https://sandbox.api.getsafepay.com';
      const redirectUrl =
        `${checkoutHost}/checkout/pay?tracker=${encodeURIComponent(trackerToken)}` +
        `&order_id=${encodeURIComponent(params.orderNumber)}` +
        `&redirect_url=${encodeURIComponent(params.returnUrl)}` +
        `&cancel_url=${encodeURIComponent(params.cancelUrl || params.returnUrl)}` +
        `&source=custom`;

      return {
        configured: true,
        provider: this.name,
        trackerToken,
        transactionReference: trackerToken,
        redirectUrl,
      };
    } catch (err) {
      return {
        configured: true,
        provider: this.name,
        message:
          err instanceof Error
            ? `Safepay connection error: ${err.message}`
            : 'Unable to reach Safepay.',
      };
    }
  }

  async verifyPayment(trackerToken: string): Promise<PaymentVerificationResult> {
    if (!this.isReady()) {
      return {
        verified: false,
        provider: this.name,
        status: 'unconfigured',
        reason: 'Safepay credentials are not configured.',
      };
    }

    try {
      const response = await fetch(
        `${this.getBaseUrl()}/reporter/api/v1/payments/${encodeURIComponent(trackerToken)}`,
        {
          method: 'GET',
          headers: {
            'X-SFPY-MERCHANT-SECRET': config.payment.safepay.secretKey!,
          },
        },
      );
      if (!response.ok) {
        return {
          verified: false,
          provider: this.name,
          status: 'failed',
          reason: `Verification request returned HTTP ${response.status}.`,
        };
      }
      const data = (await response.json().catch(() => ({}))) as {
        data?: {
          tracker?: { state?: string; amount?: number; currency?: string; token?: string };
        };
      };
      const tracker = data.data?.tracker;
      const state = (tracker?.state || '').toUpperCase();
      if (state === 'TRACKER_ENDED' || state === 'PAID') {
        return {
          verified: true,
          provider: this.name,
          status: 'paid',
          amountCents:
            typeof tracker?.amount === 'number'
              ? Math.round(tracker.amount * 100)
              : undefined,
          currency: tracker?.currency,
          transactionReference: tracker?.token || trackerToken,
        };
      }
      if (state === 'TRACKER_CANCELLED' || state === 'FAILED') {
        return {
          verified: false,
          provider: this.name,
          status: 'failed',
          reason: `Safepay tracker status: ${state}`,
        };
      }
      return {
        verified: false,
        provider: this.name,
        status: 'pending',
        reason: `Safepay tracker status: ${state || 'PENDING'}`,
      };
    } catch (err) {
      return {
        verified: false,
        provider: this.name,
        status: 'failed',
        reason: err instanceof Error ? err.message : 'Safepay verification error.',
      };
    }
  }

  /**
   * Verifies Safepay webhook HMAC-SHA256 signature (header: X-SFPY-SIGNATURE).
   */
  verifyWebhookSignature(rawBody: string, signatureHeader: string | undefined): boolean {
    const secret = config.payment.safepay.webhookSecret;
    if (!secret || !signatureHeader) return false;
    return verifyHmacSha256Hex(rawBody, secret, signatureHeader);
  }
}

export function verifyHmacSha256Hex(
  rawBody: string,
  secret: string,
  signatureHeader: string,
): boolean {
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const provided = signatureHeader.replace(/^sha256=/i, '').trim().toLowerCase();
  if (!/^[a-f0-9]+$/.test(provided) || expected.length !== provided.length) {
    return false;
  }
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(provided, 'hex');
  return a.length === b.length && a.length > 0 && crypto.timingSafeEqual(a, b);
}

export function getPaymentGateway(): PaymentGatewayProvider {
  if (isPrepaidConfigured()) {
    return new SafepayPaymentProvider();
  }
  return new DisabledPaymentGateway();
}

export function getPaymentAvailability() {
  return {
    codEnabled: true,
    prepaidConfigured: isPrepaidConfigured(),
    prepaidProvider: isPrepaidConfigured() ? 'safepay' : null,
    supportedFutureProvider: 'safepay',
  };
}

/**
 * Idempotently records incoming verified payment webhook events.
 * Prevents duplicate notifications from double-updating orders or revenue.
 * Never marks an order paid if the verified amount does not match grand_total_cents.
 */
export function processPaymentWebhookEvent(
  db: Database.Database,
  params: {
    eventId: string;
    eventType: string;
    provider: string;
    orderNumber: string;
    transactionReference?: string;
    amountCents?: number;
    payload: Record<string, unknown>;
  },
): { duplicate: boolean; processed: boolean; reason?: string } {
  const tx = db.transaction(() => {
    const existing = db
      .prepare('SELECT id FROM payment_events WHERE event_id = ?')
      .get(params.eventId) as { id: number } | undefined;
    if (existing) {
      return { duplicate: true, processed: false };
    }

    const order = db
      .prepare('SELECT * FROM orders WHERE order_number = ?')
      .get(params.orderNumber) as
      | {
          id: number;
          order_status: string;
          payment_status: string;
          grand_total_cents: number;
          currency: string;
        }
      | undefined;

    if (!order) {
      db.prepare(`
        INSERT INTO payment_events (payment_id, provider, event_id, event_type, payload_json)
        VALUES (NULL, ?, ?, ?, ?)
      `).run(
        params.provider,
        params.eventId,
        params.eventType,
        JSON.stringify(params.payload),
      );
      return { duplicate: false, processed: false, reason: 'Order not found' };
    }

    let payment = db
      .prepare('SELECT * FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1')
      .get(order.id) as { id: number; status: string; amount_cents: number } | undefined;

    if (!payment) {
      const info = db
        .prepare(`
          INSERT INTO payments (order_id, provider, transaction_reference, method, status, amount_cents, currency)
          VALUES (?, ?, ?, 'prepaid', 'initiated', ?, ?)
        `)
        .run(
          order.id,
          params.provider,
          params.transactionReference || null,
          params.amountCents ?? order.grand_total_cents,
          order.currency,
        );
      payment = {
        id: Number(info.lastInsertRowid),
        status: 'initiated',
        amount_cents: params.amountCents ?? order.grand_total_cents,
      };
    }

    db.prepare(`
      INSERT INTO payment_events (payment_id, provider, event_id, event_type, payload_json)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      payment.id,
      params.provider,
      params.eventId,
      params.eventType,
      JSON.stringify(params.payload),
    );

    const normalizedEvent = params.eventType.toLowerCase();
    const isSucceeded =
      normalizedEvent === 'payment.succeeded' || normalizedEvent === 'payment:created';
    const isFailed =
      normalizedEvent === 'payment.failed' || normalizedEvent === 'payment:failed';

    if (isSucceeded && order.payment_status !== 'paid') {
      const verifiedAmount = params.amountCents ?? order.grand_total_cents;
      if (verifiedAmount !== order.grand_total_cents) {
        return { duplicate: false, processed: false, reason: 'Amount mismatch' };
      }
      db.prepare(
        "UPDATE payments SET status = 'paid', transaction_reference = COALESCE(?, transaction_reference), updated_at = datetime('now') WHERE id = ?",
      ).run(params.transactionReference || null, payment.id);
      db.prepare(
        "UPDATE orders SET payment_status = 'paid', amount_paid_cents = ?, outstanding_cents = 0, order_status = 'confirmed', updated_at = datetime('now') WHERE id = ?",
      ).run(verifiedAmount, order.id);
      db.prepare(
        "INSERT INTO order_status_history (order_id, from_status, to_status, note) VALUES (?, ?, 'confirmed', ?)",
      ).run(
        order.id,
        order.order_status,
        `Server-verified ${params.provider} payment received`,
      );
      db.prepare(`
        INSERT INTO revenue_ledger (order_id, payment_id, entry_type, amount_cents, currency)
        VALUES (?, ?, 'collected_payment', ?, ?)
      `).run(order.id, payment.id, verifiedAmount, order.currency);
      return { duplicate: false, processed: true };
    }

    if (isFailed && order.payment_status !== 'paid') {
      db.prepare(
        "UPDATE payments SET status = 'failed', failure_reason = ?, updated_at = datetime('now') WHERE id = ?",
      ).run(String(params.payload.reason || 'Payment declined'), payment.id);
      db.prepare(
        "UPDATE orders SET payment_status = 'failed', order_status = 'failed', updated_at = datetime('now') WHERE id = ?",
      ).run(order.id);
      db.prepare(
        "INSERT INTO order_status_history (order_id, from_status, to_status, note) VALUES (?, ?, 'failed', ?)",
      ).run(order.id, order.order_status, `${params.provider} reported payment failure`);
      return { duplicate: false, processed: true };
    }

    return { duplicate: false, processed: true };
  });

  return tx();
}
