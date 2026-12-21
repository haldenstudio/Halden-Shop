import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type Database from 'better-sqlite3';
import { config } from '../config.ts';
import { getStorePricingConfig } from './pricing.ts';
import { buildReturnAcknowledgementEmail, dispatchIdempotentEmail } from './email.ts';

export const ALLOWED_RETURN_TRANSITIONS: Record<string, string[]> = {
  requested: ['under_review', 'approved', 'rejected', 'closed'],
  under_review: ['approved', 'rejected', 'closed'],
  approved: ['pickup_arranged', 'item_received', 'closed'],
  rejected: ['closed'],
  pickup_arranged: ['item_received', 'closed'],
  item_received: ['inspection', 'closed'],
  inspection: ['refund_pending', 'approved', 'rejected', 'closed'],
  refund_pending: ['refunded', 'closed'],
  refunded: ['closed'],
  closed: [],
};

export interface ReturnRequestView {
  id: number;
  returnNumber: string;
  orderId: number;
  orderNumber: string;
  status: string;
  reason: string;
  explanation: string;
  decisionNote: string | null;
  evidenceFiles: string[];
  createdAt: string;
  updatedAt: string;
  items: Array<{
    orderItemId: number;
    productName: string;
    sku: string;
    variantName: string | null;
    quantity: number;
    unitRefundCents: number;
  }>;
  history: Array<{
    fromStatus: string | null;
    toStatus: string;
    note: string;
    createdAt: string;
  }>;
  refunds: Array<{
    id: number;
    amountCents: number;
    currency: string;
    status: string;
    gatewayReference: string | null;
    processedAt: string | null;
  }>;
}

const MAX_EVIDENCE_BYTES = 3 * 1024 * 1024; // 3 MB
const ALLOWED_MIME_TYPES: Record<string, { ext: string; magic: (b: Buffer) => boolean }> = {
  'image/jpeg': {
    ext: '.jpg',
    magic: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  },
  'image/png': {
    ext: '.png',
    magic: (b) =>
      b.length >= 8 &&
      b[0] === 0x89 &&
      b[1] === 0x50 &&
      b[2] === 0x4e &&
      b[3] === 0x47 &&
      b[4] === 0x0d &&
      b[5] === 0x0a &&
      b[6] === 0x1a &&
      b[7] === 0x0a,
  },
  'image/webp': {
    ext: '.webp',
    magic: (b) =>
      b.length >= 12 &&
      b.subarray(0, 4).toString('ascii') === 'RIFF' &&
      b.subarray(8, 12).toString('ascii') === 'WEBP',
  },
};

export function saveValidatedEvidenceDataUrl(
  dataUrl: string,
): { ok: true; filename: string } | { ok: false; error: string } {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) {
    return {
      ok: false,
      error: 'Only JPEG, PNG, and WebP evidence images are permitted.',
    };
  }
  const mime = match[1];
  const spec = ALLOWED_MIME_TYPES[mime];
  if (!spec) {
    return { ok: false, error: 'Unsupported image format.' };
  }

  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > MAX_EVIDENCE_BYTES) {
    return { ok: false, error: 'Each evidence image must be 3 MB or smaller.' };
  }
  if (!spec.magic(buffer)) {
    return {
      ok: false,
      error: 'Uploaded file content does not match the declared image type.',
    };
  }

  fs.mkdirSync(config.uploadsDir, { recursive: true });
  const filename = `${crypto.randomUUID()}${spec.ext}`;
  const resolved = path.resolve(config.uploadsDir, filename);
  if (!resolved.startsWith(config.uploadsDir + path.sep)) {
    return { ok: false, error: 'Invalid file destination.' };
  }
  fs.writeFileSync(resolved, buffer);
  return { ok: true, filename };
}

export function resolveSafeEvidencePath(filename: string): string | null {
  if (!/^[a-f0-9-]+\.(jpg|png|webp)$/i.test(filename)) return null;
  const resolved = path.resolve(config.uploadsDir, filename);
  if (!resolved.startsWith(config.uploadsDir + path.sep)) return null;
  if (!fs.existsSync(resolved)) return null;
  return resolved;
}

export async function createReturnRequest(
  db: Database.Database,
  params: {
    customerId: number;
    customerName: string;
    customerEmail: string;
    orderNumber: string;
    reason: string;
    explanation: string;
    items: Array<{ orderItemId: number; quantity: number }>;
    evidenceDataUrls?: string[];
    idempotencyKey: string;
  },
): Promise<
  | { ok: true; returnRequest: ReturnRequestView; deduplicated: boolean }
  | { ok: false; status: number; error: string }
> {
  // Check idempotency key FIRST to guarantee duplicate submissions never re-create or re-email
  const existing = db
    .prepare('SELECT id, customer_id FROM return_requests WHERE idempotency_key = ?')
    .get(params.idempotencyKey) as { id: number; customer_id: number } | undefined;
  if (existing) {
    if (existing.customer_id !== params.customerId) {
      return { ok: false, status: 403, error: 'Forbidden.' };
    }
    const existingView = getReturnRequestById(db, existing.id, params.customerId);
    if (existingView) {
      return { ok: true, returnRequest: existingView, deduplicated: true };
    }
  }

  const evidenceFiles: string[] = [];
  if (params.evidenceDataUrls && params.evidenceDataUrls.length > 0) {
    if (params.evidenceDataUrls.length > 3) {
      return { ok: false, status: 400, error: 'You may upload up to 3 supporting images.' };
    }
    for (const dataUrl of params.evidenceDataUrls) {
      const saved = saveValidatedEvidenceDataUrl(dataUrl);
      if (!saved.ok) {
        return { ok: false, status: 400, error: saved.error };
      }
      evidenceFiles.push(saved.filename);
    }
  }

  const returnWindowDays = getStorePricingConfig(db).returnWindowDays;

  const tx = db.transaction(() => {
    const order = db
      .prepare('SELECT * FROM orders WHERE UPPER(order_number) = ? AND customer_id = ?')
      .get(params.orderNumber.trim().toUpperCase(), params.customerId) as
      | {
          id: number;
          order_number: string;
          order_status: string;
          created_at: string;
          shipping_email: string;
          shipping_name: string;
        }
      | undefined;

    if (!order) {
      return { ok: false as const, status: 404, error: 'Order not found for your account.' };
    }

    if (!['delivered', 'return_requested'].includes(order.order_status)) {
      return {
        ok: false as const,
        status: 409,
        error: 'Only delivered orders are eligible for a return request.',
      };
    }

    const ageDays =
      (Date.now() - Date.parse(order.created_at + (order.created_at.includes('Z') ? '' : 'Z'))) /
      (24 * 60 * 60 * 1000);
    if (Number.isFinite(ageDays) && ageDays > returnWindowDays) {
      return {
        ok: false as const,
        status: 409,
        error: `This order is outside our ${returnWindowDays}-day return window.`,
      };
    }

    if (!params.items || params.items.length === 0) {
      return { ok: false as const, status: 400, error: 'Please select at least one item to return.' };
    }

    const validatedItems: Array<{
      orderItemId: number;
      quantity: number;
      unitRefundCents: number;
    }> = [];

    for (const reqItem of params.items) {
      const orderItem = db
        .prepare('SELECT id, quantity, unit_price_cents, product_name_snapshot FROM order_items WHERE id = ? AND order_id = ?')
        .get(reqItem.orderItemId, order.id) as
        | {
            id: number;
            quantity: number;
            unit_price_cents: number;
            product_name_snapshot: string;
          }
        | undefined;
      if (!orderItem) {
        return { ok: false as const, status: 400, error: 'One or more selected items do not belong to this order.' };
      }

      const alreadyReturned = (
        db
          .prepare(`
            SELECT COALESCE(SUM(ri.quantity), 0) AS qty
            FROM return_items ri
            JOIN return_requests rr ON rr.id = ri.return_request_id
            WHERE ri.order_item_id = ? AND rr.status NOT IN ('rejected', 'closed')
          `)
          .get(orderItem.id) as { qty: number }
      ).qty;

      const remaining = orderItem.quantity - alreadyReturned;
      if (reqItem.quantity < 1 || reqItem.quantity > remaining) {
        return {
          ok: false as const,
          status: 409,
          error: `Return quantity for "${orderItem.product_name_snapshot}" exceeds the eligible remaining quantity (${remaining}).`,
        };
      }
      validatedItems.push({
        orderItemId: orderItem.id,
        quantity: reqItem.quantity,
        unitRefundCents: orderItem.unit_price_cents,
      });
    }

    const returnNumber = `RET-${new Date().toISOString().slice(2, 10).replaceAll('-', '')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const insertReturn = db
      .prepare(`
        INSERT INTO return_requests (
          return_number, order_id, customer_id, status, reason, explanation,
          evidence_paths_json, idempotency_key
        ) VALUES (?, ?, ?, 'requested', ?, ?, ?, ?)
      `)
      .run(
        returnNumber,
        order.id,
        params.customerId,
        params.reason.trim(),
        params.explanation.trim(),
        JSON.stringify(evidenceFiles),
        params.idempotencyKey,
      );

    const returnId = Number(insertReturn.lastInsertRowid);
    const insertItem = db.prepare(`
      INSERT INTO return_items (return_request_id, order_item_id, quantity, unit_refund_cents)
      VALUES (?, ?, ?, ?)
    `);
    for (const item of validatedItems) {
      insertItem.run(returnId, item.orderItemId, item.quantity, item.unitRefundCents);
    }

    db.prepare(`
      INSERT INTO return_status_history (return_request_id, from_status, to_status, note)
      VALUES (?, NULL, 'requested', 'Return request submitted by customer')
    `).run(returnId);

    if (order.order_status !== 'return_requested') {
      db.prepare(
        "UPDATE orders SET order_status = 'return_requested', updated_at = datetime('now') WHERE id = ?",
      ).run(order.id);
      db.prepare(`
        INSERT INTO order_status_history (order_id, from_status, to_status, note)
        VALUES (?, ?, 'return_requested', ?)
      `).run(order.id, order.order_status, `Return request ${returnNumber} submitted`);
    }

    return {
      ok: true as const,
      returnId,
      returnNumber,
      orderNumber: order.order_number,
      recipientEmail: params.customerEmail || order.shipping_email,
      customerName: params.customerName || order.shipping_name,
    };
  });

  const outcome = tx();
  if (!outcome.ok) return outcome;

  // Strictly ONE initial acknowledgement email guaranteed via DB UNIQUE(idempotency_key = `return_ack:${returnId}`)
  await dispatchIdempotentEmail(
    db,
    buildReturnAcknowledgementEmail({
      returnRequestId: outcome.returnId,
      returnNumber: outcome.returnNumber,
      orderNumber: outcome.orderNumber,
      recipientEmail: outcome.recipientEmail,
      customerName: outcome.customerName,
      reason: params.reason,
    }),
  ).catch(() => {});

  return {
    ok: true,
    returnRequest: getReturnRequestById(db, outcome.returnId, params.customerId)!,
    deduplicated: false,
  };
}

export function transitionReturnStatus(
  db: Database.Database,
  returnId: number,
  nextStatus: string,
  note: string,
): { ok: true } | { ok: false; error: string } {
  const row = db
    .prepare('SELECT id, status FROM return_requests WHERE id = ?')
    .get(returnId) as { id: number; status: string } | undefined;
  if (!row) return { ok: false, error: 'Return request not found.' };
  const allowed = ALLOWED_RETURN_TRANSITIONS[row.status] || [];
  if (!allowed.includes(nextStatus)) {
    return { ok: false, error: `Invalid transition from ${row.status} to ${nextStatus}.` };
  }
  const tx = db.transaction(() => {
    db.prepare(
      "UPDATE return_requests SET status = ?, updated_at = datetime('now') WHERE id = ?",
    ).run(nextStatus, returnId);
    db.prepare(
      'INSERT INTO return_status_history (return_request_id, from_status, to_status, note) VALUES (?, ?, ?, ?)',
    ).run(returnId, row.status, nextStatus, note);
  });
  tx();
  return { ok: true };
}

export function listReturnsForCustomer(
  db: Database.Database,
  customerId: number,
): ReturnRequestView[] {
  const rows = db
    .prepare(`
      SELECT rr.*, o.order_number
      FROM return_requests rr
      JOIN orders o ON o.id = rr.order_id
      WHERE rr.customer_id = ?
      ORDER BY rr.created_at DESC, rr.id DESC
    `)
    .all(customerId) as Array<Record<string, unknown>>;
  return rows.map((r) => mapReturnRow(db, r));
}

export function getReturnRequestById(
  db: Database.Database,
  returnId: number,
  customerId: number,
): ReturnRequestView | null {
  const row = db
    .prepare(`
      SELECT rr.*, o.order_number
      FROM return_requests rr
      JOIN orders o ON o.id = rr.order_id
      WHERE rr.id = ? AND rr.customer_id = ?
    `)
    .get(returnId, customerId) as Record<string, unknown> | undefined;
  if (!row) return null;
  return mapReturnRow(db, row);
}

function mapReturnRow(db: Database.Database, row: Record<string, unknown>): ReturnRequestView {
  const id = Number(row.id);
  const items = db
    .prepare(`
      SELECT ri.order_item_id, ri.quantity, ri.unit_refund_cents,
        oi.product_name_snapshot, oi.sku_snapshot, oi.variant_snapshot
      FROM return_items ri
      JOIN order_items oi ON oi.id = ri.order_item_id
      WHERE ri.return_request_id = ?
    `)
    .all(id) as Array<Record<string, unknown>>;

  const history = db
    .prepare(
      'SELECT from_status, to_status, note, created_at FROM return_status_history WHERE return_request_id = ? ORDER BY id ASC',
    )
    .all(id) as Array<{
    from_status: string | null;
    to_status: string;
    note: string;
    created_at: string;
  }>;

  const refunds = db
    .prepare(
      'SELECT id, amount_cents, currency, status, gateway_reference, processed_at FROM refunds WHERE return_request_id = ? ORDER BY id ASC',
    )
    .all(id) as Array<{
    id: number;
    amount_cents: number;
    currency: string;
    status: string;
    gateway_reference: string | null;
    processed_at: string | null;
  }>;

  let evidenceFiles: string[] = [];
  try {
    const parsed = JSON.parse(String(row.evidence_paths_json || '[]'));
    if (Array.isArray(parsed)) {
      evidenceFiles = parsed.filter((f): f is string => typeof f === 'string');
    }
  } catch {
    evidenceFiles = [];
  }

  return {
    id,
    returnNumber: String(row.return_number),
    orderId: Number(row.order_id),
    orderNumber: String(row.order_number),
    status: String(row.status),
    reason: String(row.reason),
    explanation: String(row.explanation || ''),
    decisionNote: row.decision_note ? String(row.decision_note) : null,
    evidenceFiles,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    items: items.map((i) => ({
      orderItemId: Number(i.order_item_id),
      productName: String(i.product_name_snapshot),
      sku: String(i.sku_snapshot),
      variantName: i.variant_snapshot ? String(i.variant_snapshot) : null,
      quantity: Number(i.quantity),
      unitRefundCents: Number(i.unit_refund_cents),
    })),
    history: history.map((h) => ({
      fromStatus: h.from_status,
      toStatus: h.to_status,
      note: h.note,
      createdAt: h.created_at,
    })),
    refunds: refunds.map((r) => ({
      id: r.id,
      amountCents: r.amount_cents,
      currency: r.currency,
      status: r.status,
      gatewayReference: r.gateway_reference,
      processedAt: r.processed_at,
    })),
  };
}
