import type Database from 'better-sqlite3';
import { config, isEmailConfigured, isResendSandboxSender } from '../config.ts';

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface EmailSendResult {
  sent: boolean;
  provider: string;
  messageId?: string;
  error?: string;
  unconfigured?: boolean;
}

export interface EmailProvider {
  name: string;
  send(message: EmailMessage): Promise<EmailSendResult>;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function wrapBrandedTemplate(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#F6F5F1;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1F2421;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#FFFFFF;border:1px solid #E3E1DA;">
          <tr>
            <td style="background:#1B3A2D;padding:24px 32px;color:#FFFFFF;">
              <div style="font-size:20px;font-weight:600;letter-spacing:0.04em;">${escapeHtml(config.storeName)}</div>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h1 style="margin:0 0 16px 0;font-size:22px;font-weight:600;color:#1F2421;">${escapeHtml(title)}</h1>
              <div style="font-size:15px;line-height:1.65;color:#3A403C;">${bodyHtml}</div>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px;border-top:1px solid #E3E1DA;background:#FAF9F6;font-size:12px;color:#5F6662;">
              Questions? Contact us at <a href="mailto:${escapeHtml(config.email.supportEmail)}" style="color:#1B3A2D;">${escapeHtml(config.email.supportEmail)}</a>.
              <br />&copy; ${new Date().getFullYear()} ${escapeHtml(config.storeName)}. All rights reserved.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

class ResendEmailProvider implements EmailProvider {
  name = 'resend';

  async send(message: EmailMessage): Promise<EmailSendResult> {
    if (!config.email.apiKey || !config.email.fromAddress) {
      return {
        sent: false,
        provider: this.name,
        unconfigured: true,
        error: 'EMAIL_API_KEY or EMAIL_FROM is not configured.',
      };
    }

    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.email.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: config.email.fromAddress,
          to: [message.to],
          subject: message.subject,
          html: message.html,
          text: message.text,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        id?: string;
        message?: string;
      };
      if (!response.ok) {
        return {
          sent: false,
          provider: this.name,
          error: data.message || `Email provider returned HTTP ${response.status}`,
        };
      }
      return {
        sent: true,
        provider: this.name,
        messageId: data.id,
      };
    } catch (err) {
      return {
        sent: false,
        provider: this.name,
        error: err instanceof Error ? err.message : 'Network error sending email',
      };
    }
  }
}

let customProvider: EmailProvider | null = null;

export function setEmailProviderForTesting(provider: EmailProvider | null): void {
  customProvider = provider;
}

function getProvider(): EmailProvider {
  if (customProvider) return customProvider;
  return new ResendEmailProvider();
}

export interface EmailEventInput {
  idempotencyKey: string;
  eventType:
    | 'registration'
    | 'email_verification'
    | 'password_reset'
    | 'order_confirmation'
    | 'payment_confirmation'
    | 'order_status_update'
    | 'return_acknowledgement'
    | 'refund_notification'
    | 'contact_acknowledgement';
  recipientEmail: string;
  subject: string;
  heading: string;
  bodyHtml: string;
  bodyText: string;
  payload?: Record<string, unknown>;
}

/**
 * Guaranteed idempotent email dispatch.
 * Inserts an `email_events` row with UNIQUE(idempotency_key) BEFORE calling the provider.
 * Duplicate calls with the same idempotencyKey return { deduplicated: true } without re-sending.
 * When EMAIL_FROM is the Resend testing sender (onboarding@resend.dev), arbitrary external
 * customer recipients are recorded honestly as queued_unconfigured until a custom domain is verified.
 */
export async function dispatchIdempotentEmail(
  db: Database.Database,
  input: EmailEventInput,
): Promise<{
  status: 'sent' | 'queued_unconfigured' | 'failed' | 'deduplicated';
  eventId: number;
}> {
  let eventId: number;
  const recipientNormalized = input.recipientEmail.trim().toLowerCase();
  try {
    const info = db
      .prepare(`
        INSERT INTO email_events (idempotency_key, event_type, recipient_email, subject, payload_json, status, attempts)
        VALUES (?, ?, ?, ?, ?, 'pending', 0)
      `)
      .run(
        input.idempotencyKey,
        input.eventType,
        recipientNormalized,
        input.subject,
        JSON.stringify(input.payload || {}),
      );
    eventId = Number(info.lastInsertRowid);
  } catch (err) {
    // UNIQUE constraint on idempotency_key prevents duplicate sends (e.g. return ack email)
    if (err instanceof Error && err.message.includes('UNIQUE constraint failed')) {
      const existing = db
        .prepare('SELECT id FROM email_events WHERE idempotency_key = ?')
        .get(input.idempotencyKey) as { id: number } | undefined;
      return { status: 'deduplicated', eventId: existing?.id ?? -1 };
    }
    throw err;
  }

  const provider = getProvider();
  const configured = Boolean(customProvider) || isEmailConfigured();
  if (!configured) {
    db.prepare(
      "UPDATE email_events SET status = 'queued_unconfigured', attempts = 0, last_error = 'EMAIL_API_KEY not configured.' WHERE id = ?",
    ).run(eventId);
    db.prepare(
      "INSERT INTO email_logs (email_event_id, provider, status, response_summary) VALUES (?, ?, 'queued_unconfigured', 'Awaiting EMAIL_API_KEY and verified EMAIL_FROM domain configuration')",
    ).run(eventId, provider.name);
    return { status: 'queued_unconfigured', eventId };
  }

  // Resend's onboarding@resend.dev test address can only deliver to the account owner's verified email
  if (
    !customProvider &&
    isResendSandboxSender() &&
    recipientNormalized !== config.email.supportEmail.toLowerCase()
  ) {
    const note =
      'EMAIL_FROM is set to onboarding@resend.dev (development testing sender). Arbitrary customer emails cannot be delivered until your own domain is verified in Resend.';
    db.prepare(
      "UPDATE email_events SET status = 'queued_unconfigured', attempts = 0, last_error = ? WHERE id = ?",
    ).run(note, eventId);
    db.prepare(
      "INSERT INTO email_logs (email_event_id, provider, status, response_summary) VALUES (?, ?, 'queued_unconfigured', ?)",
    ).run(eventId, provider.name, note);
    return { status: 'queued_unconfigured', eventId };
  }

  const html = wrapBrandedTemplate(input.heading, input.bodyHtml);
  let lastResult: EmailSendResult = { sent: false, provider: provider.name };
  const maxAttempts = 2;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    lastResult = await provider.send({
      to: input.recipientEmail,
      subject: input.subject,
      html,
      text: input.bodyText,
    });
    db.prepare('UPDATE email_events SET attempts = ? WHERE id = ?').run(
      attempt,
      eventId,
    );
    if (lastResult.sent || lastResult.unconfigured) {
      break;
    }
  }

  if (lastResult.sent) {
    db.prepare(
      "UPDATE email_events SET status = 'sent', provider_message_id = ?, sent_at = datetime('now'), last_error = NULL WHERE id = ?",
    ).run(lastResult.messageId || null, eventId);
    db.prepare(
      "INSERT INTO email_logs (email_event_id, provider, status, response_summary) VALUES (?, ?, 'sent', ?)",
    ).run(eventId, provider.name, `Delivered (ref: ${lastResult.messageId || 'ok'})`);
    return { status: 'sent', eventId };
  }

  db.prepare(
    "UPDATE email_events SET status = 'failed', last_error = ? WHERE id = ?",
  ).run((lastResult.error || 'Unknown error').slice(0, 500), eventId);
  db.prepare(
    "INSERT INTO email_logs (email_event_id, provider, status, response_summary) VALUES (?, ?, 'failed', ?)",
  ).run(eventId, provider.name, (lastResult.error || 'Send failed').slice(0, 500));
  return { status: 'failed', eventId };
}

export function buildOrderConfirmationEmail(params: {
  orderNumber: string;
  recipientEmail: string;
  customerName: string;
  grandTotalFormatted: string;
  paymentMethod: 'cod' | 'prepaid';
  itemsSummary: Array<{ name: string; quantity: number; lineTotalFormatted: string }>;
}): EmailEventInput {
  const rowsHtml = params.itemsSummary
    .map(
      (i) =>
        `<tr><td style="padding:8px 0;border-bottom:1px solid #E3E1DA;">${escapeHtml(i.name)} &times; ${i.quantity}</td><td align="right" style="padding:8px 0;border-bottom:1px solid #E3E1DA;">${escapeHtml(i.lineTotalFormatted)}</td></tr>`,
    )
    .join('');
  const paymentNote =
    params.paymentMethod === 'cod'
      ? `Cash on Delivery — ${params.grandTotalFormatted} due upon delivery.`
      : `Prepaid Order — ${params.grandTotalFormatted}.`;

  return {
    idempotencyKey: `order_confirmation:${params.orderNumber}`,
    eventType: 'order_confirmation',
    recipientEmail: params.recipientEmail,
    subject: `Order confirmed: ${params.orderNumber} — ${config.storeName}`,
    heading: `Thank you for your order, ${params.customerName}`,
    bodyHtml: `
      <p>We have received your order <strong>${escapeHtml(params.orderNumber)}</strong> and are preparing it for dispatch.</p>
      <table width="100%" cellspacing="0" cellpadding="0" style="margin:20px 0;font-size:14px;">${rowsHtml}
        <tr><td style="padding:12px 0;font-weight:600;">Total</td><td align="right" style="padding:12px 0;font-weight:600;">${escapeHtml(params.grandTotalFormatted)}</td></tr>
      </table>
      <p><strong>Payment:</strong> ${escapeHtml(paymentNote)}</p>
      <p><a href="${escapeHtml(config.appUrl)}/track-order" style="display:inline-block;padding:10px 20px;background:#1B3A2D;color:#FFFFFF;text-decoration:none;">Track Your Order</a></p>
    `,
    bodyText: `Thank you for your order, ${params.customerName}.\nOrder: ${params.orderNumber}\nTotal: ${params.grandTotalFormatted}\nPayment: ${paymentNote}\nTrack your order at ${config.appUrl}/track-order`,
    payload: { orderNumber: params.orderNumber },
  };
}

export function buildReturnAcknowledgementEmail(params: {
  returnRequestId: number;
  returnNumber: string;
  orderNumber: string;
  recipientEmail: string;
  customerName: string;
  reason: string;
}): EmailEventInput {
  return {
    // Strictly ONE initial acknowledgement per return request ID
    idempotencyKey: `return_ack:${params.returnRequestId}`,
    eventType: 'return_acknowledgement',
    recipientEmail: params.recipientEmail,
    subject: `Return request received: ${params.returnNumber} — ${config.storeName}`,
    heading: 'We have received your return request',
    bodyHtml: `
      <p>Hello ${escapeHtml(params.customerName)},</p>
      <p>Your return request <strong>${escapeHtml(params.returnNumber)}</strong> for order <strong>${escapeHtml(params.orderNumber)}</strong> has been logged and is now awaiting review.</p>
      <p><strong>Reason:</strong> ${escapeHtml(params.reason)}</p>
      <p>Our team will review your request and follow up within 1–3 working days with pickup or shipping instructions. Please note that refunds are issued only after the returned item is received and inspected.</p>
      <p><a href="${escapeHtml(config.appUrl)}/account/returns" style="display:inline-block;padding:10px 20px;background:#1B3A2D;color:#FFFFFF;text-decoration:none;">View Return Status</a></p>
    `,
    bodyText: `Hello ${params.customerName},\nYour return request ${params.returnNumber} for order ${params.orderNumber} has been received.\nReason: ${params.reason}\nWe will follow up within 1-3 working days.\nTrack status at ${config.appUrl}/account/returns`,
    payload: { returnRequestId: params.returnRequestId, returnNumber: params.returnNumber },
  };
}

export function buildContactAcknowledgementEmail(params: {
  messageId: number;
  recipientEmail: string;
  name: string;
  subject: string;
}): EmailEventInput {
  return {
    idempotencyKey: `contact_ack:${params.messageId}`,
    eventType: 'contact_acknowledgement',
    recipientEmail: params.recipientEmail,
    subject: `We received your message — ${config.storeName}`,
    heading: 'Thank you for contacting us',
    bodyHtml: `
      <p>Hello ${escapeHtml(params.name)},</p>
      <p>Thank you for contacting us. We have received your message regarding <strong>${escapeHtml(params.subject)}</strong> and our support team will reach out to you within 1–3 working days.</p>
      <p>If your inquiry relates to an order, you can also check real-time status on our order tracking page.</p>
    `,
    bodyText: `Hello ${params.name},\nThank you for contacting us. We have received your message and our support team will reach out to you within 1–3 working days.`,
    payload: { messageId: params.messageId },
  };
}
