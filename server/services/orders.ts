import crypto from 'node:crypto';
import type Database from 'better-sqlite3';
import { calculateTotals, formatCents } from './pricing.ts';
import { hydrateCart, resolveUnitPricingAndStock } from './cart.ts';
import { buildOrderConfirmationEmail, dispatchIdempotentEmail } from './email.ts';
import { getPaymentGateway } from './payments.ts';

export const CANCELLABLE_ORDER_STATUSES = new Set(['pending', 'confirmed']);

export interface CreateOrderInput {
  cartId: number;
  customerId: number | null;
  shippingName: string;
  shippingEmail: string;
  shippingPhone: string;
  shippingAddress: string;
  shippingCity: string;
  shippingPostalCode: string;
  deliveryInstructions: string;
  paymentMethod: 'cod' | 'prepaid';
  idempotencyKey?: string;
}

export interface OrderDetail {
  id: number;
  orderNumber: string;
  customerId: number | null;
  shippingName: string;
  shippingEmail: string;
  shippingPhone: string;
  shippingAddress: string;
  shippingCity: string;
  shippingPostalCode: string;
  deliveryInstructions: string;
  paymentMethod: 'cod' | 'prepaid';
  paymentStatus: string;
  orderStatus: string;
  currency: string;
  subtotalCents: number;
  productDiscountCents: number;
  couponCode: string | null;
  couponDiscountCents: number;
  shippingCents: number;
  taxCents: number;
  grandTotalCents: number;
  amountPaidCents: number;
  outstandingCents: number;
  trackingNumber: string | null;
  createdAt: string;
  updatedAt: string;
  canCancel: boolean;
  canRequestReturn: boolean;
  items: Array<{
    id: number;
    productId: number | null;
    variantId: number | null;
    productName: string;
    sku: string;
    variantName: string | null;
    imageUrl: string | null;
    unitRegularPriceCents: number;
    unitPriceCents: number;
    quantity: number;
    lineTotalCents: number;
    returnedQuantity: number;
  }>;
  history: Array<{
    fromStatus: string | null;
    toStatus: string;
    note: string;
    createdAt: string;
  }>;
}

function generateOrderNumber(): string {
  const datePart = new Date().toISOString().slice(2, 10).replaceAll('-', '');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `AM-${datePart}-${rand}`;
}

export async function placeOrder(
  db: Database.Database,
  input: CreateOrderInput,
): Promise<
  | { ok: true; order: OrderDetail; deduplicated: boolean }
  | { ok: false; status: number; error: string }
> {
  // Check idempotency key before starting payment gate or mutating stock
  if (input.idempotencyKey) {
    const existing = db
      .prepare('SELECT id, customer_id FROM orders WHERE idempotency_key = ?')
      .get(input.idempotencyKey) as { id: number; customer_id: number | null } | undefined;
    if (existing) {
      if (existing.customer_id !== null && existing.customer_id !== input.customerId) {
        return { ok: false, status: 403, error: 'Order key conflict.' };
      }
      const order = getOrderById(db, existing.id);
      if (order) {
        return { ok: true, order, deduplicated: true };
      }
    }
  }

  // Strictly block prepaid orders when payment gateway credentials aren't configured
  if (input.paymentMethod === 'prepaid') {
    const gateway = getPaymentGateway();
    const attempt = await gateway.initiatePayment({
      orderNumber: 'pending',
      amountCents: 0,
      currency: 'USD',
      customerEmail: input.shippingEmail,
      returnUrl: '',
    });
    if (!attempt.configured) {
      return {
        ok: false,
        status: 503,
        error:
          attempt.message ||
          'Online payments via Safepay are currently disabled until merchant credentials are configured. Please select Cash on Delivery.',
      };
    }
    return {
      ok: false,
      status: 503,
      error:
        'Live Safepay verification is required before marking an order paid. Please complete checkout via Cash on Delivery or finalize Safepay webhook verification.',
    };
  }

  const txResult = db.transaction(() => {
    const cartRow = db
      .prepare('SELECT id, coupon_code FROM carts WHERE id = ?')
      .get(input.cartId) as { id: number; coupon_code: string | null } | undefined;
    if (!cartRow) {
      return { ok: false as const, status: 400, error: 'Your cart could not be found.' };
    }

    const rawItems = db
      .prepare('SELECT product_id, variant_id, quantity FROM cart_items WHERE cart_id = ?')
      .all(cartRow.id) as Array<{
      product_id: number;
      variant_id: number | null;
      quantity: number;
    }>;

    if (rawItems.length === 0) {
      return { ok: false as const, status: 400, error: 'Your cart is empty.' };
    }

    const resolvedLines: Array<{
      productId: number;
      variantId: number | null;
      productName: string;
      sku: string;
      variantName: string | null;
      imageUrl: string | null;
      regularUnitCents: number;
      effectiveUnitCents: number;
      quantity: number;
    }> = [];

    for (const row of rawItems) {
      const resolved = resolveUnitPricingAndStock(db, row.product_id, row.variant_id);
      if (!resolved.ok || !resolved.isPublished) {
        return {
          ok: false as const,
          status: 409,
          error: resolved.ok
            ? `${resolved.productName} is no longer available.`
            : resolved.error,
        };
      }
      if (row.quantity > resolved.availableStock) {
        return {
          ok: false as const,
          status: 409,
          error: `Insufficient stock for ${resolved.productName}. Only ${resolved.availableStock} left.`,
        };
      }
      resolvedLines.push({
        productId: row.product_id,
        variantId: row.variant_id,
        productName: resolved.productName,
        sku: resolved.sku,
        variantName: resolved.variantName,
        imageUrl: resolved.imageUrl,
        regularUnitCents: resolved.regularUnitCents,
        effectiveUnitCents: resolved.effectiveUnitCents,
        quantity: row.quantity,
      });
    }

    // Atomic server-side stock decrement prevents overselling under concurrency
    for (const line of resolvedLines) {
      if (line.variantId !== null) {
        const res = db
          .prepare(
            'UPDATE product_variants SET stock_quantity = stock_quantity - ? WHERE id = ? AND stock_quantity >= ?',
          )
          .run(line.quantity, line.variantId, line.quantity);
        if (res.changes !== 1) {
          throw new Error(`STOCK_CONFLICT:${line.productName}`);
        }
        // Keep product aggregate stock synced cleanly
        db.prepare(
          'UPDATE products SET stock_quantity = MAX(0, stock_quantity - ?), updated_at = datetime(\'now\') WHERE id = ?',
        ).run(line.quantity, line.productId);
      } else {
        const res = db
          .prepare(
            'UPDATE products SET stock_quantity = stock_quantity - ?, updated_at = datetime(\'now\') WHERE id = ? AND stock_quantity >= ?',
          )
          .run(line.quantity, line.productId, line.quantity);
        if (res.changes !== 1) {
          throw new Error(`STOCK_CONFLICT:${line.productName}`);
        }
      }
    }

    const totals = calculateTotals(db, resolvedLines, cartRow.coupon_code);
    if (totals.couponCode) {
      db.prepare(
        'UPDATE coupons SET used_count = used_count + 1 WHERE UPPER(code) = ?',
      ).run(totals.couponCode.toUpperCase());
    }

    const orderNumber = generateOrderNumber();
    // COD orders remain unpaid_cod with amount_paid_cents = 0 and are NOT recorded in revenue_ledger
    const insertOrder = db
      .prepare(`
        INSERT INTO orders (
          order_number, customer_id, guest_lookup_email,
          shipping_name, shipping_email, shipping_phone, shipping_address,
          shipping_city, shipping_postal_code, delivery_instructions,
          payment_method, payment_status, order_status, currency,
          subtotal_cents, product_discount_cents, coupon_code, coupon_discount_cents,
          shipping_cents, tax_cents, grand_total_cents,
          amount_paid_cents, outstanding_cents, idempotency_key
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'cod', 'unpaid_cod', 'confirmed', ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
      `)
      .run(
        orderNumber,
        input.customerId,
        input.shippingEmail.trim().toLowerCase(),
        input.shippingName.trim(),
        input.shippingEmail.trim().toLowerCase(),
        input.shippingPhone.trim(),
        input.shippingAddress.trim(),
        input.shippingCity.trim(),
        input.shippingPostalCode.trim(),
        input.deliveryInstructions.trim(),
        totals.currency,
        totals.subtotalCents,
        totals.productDiscountCents,
        totals.couponCode,
        totals.couponDiscountCents,
        totals.shippingCents,
        totals.taxCents,
        totals.grandTotalCents,
        totals.grandTotalCents,
        input.idempotencyKey || null,
      );

    const orderId = Number(insertOrder.lastInsertRowid);

    const insertItem = db.prepare(`
      INSERT INTO order_items (
        order_id, product_id, variant_id, product_name_snapshot, sku_snapshot,
        variant_snapshot, image_url_snapshot, unit_regular_price_cents,
        unit_price_cents, quantity, line_total_cents
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const line of resolvedLines) {
      insertItem.run(
        orderId,
        line.productId,
        line.variantId,
        line.productName,
        line.sku,
        line.variantName,
        line.imageUrl,
        line.regularUnitCents,
        line.effectiveUnitCents,
        line.quantity,
        line.effectiveUnitCents * line.quantity,
      );
    }

    db.prepare(`
      INSERT INTO payments (order_id, provider, method, status, amount_cents, currency)
      VALUES (?, 'cash_on_delivery', 'cod', 'unpaid_cod', ?, ?)
    `).run(orderId, totals.grandTotalCents, totals.currency);

    db.prepare(`
      INSERT INTO order_status_history (order_id, from_status, to_status, note)
      VALUES (?, NULL, 'confirmed', 'Cash on Delivery order confirmed and awaiting fulfillment')
    `).run(orderId);

    // Clear cart after successful order placement
    db.prepare('DELETE FROM cart_items WHERE cart_id = ?').run(cartRow.id);
    db.prepare('UPDATE carts SET coupon_code = NULL, updated_at = datetime(\'now\') WHERE id = ?').run(
      cartRow.id,
    );

    return { ok: true as const, orderId, resolvedLines, totals, orderNumber };
  });

  let outcome;
  try {
    outcome = txResult();
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('STOCK_CONFLICT:')) {
      return {
        ok: false,
        status: 409,
        error: `Insufficient stock for ${err.message.replace('STOCK_CONFLICT:', '')}.`,
      };
    }
    throw err;
  }

  if (!outcome.ok) {
    return outcome;
  }

  // Trigger idempotent order confirmation email outside DB transaction
  await dispatchIdempotentEmail(
    db,
    buildOrderConfirmationEmail({
      orderNumber: outcome.orderNumber,
      recipientEmail: input.shippingEmail,
      customerName: input.shippingName,
      grandTotalFormatted: formatCents(
        outcome.totals.grandTotalCents,
        outcome.totals.currency,
      ),
      paymentMethod: 'cod',
      itemsSummary: outcome.resolvedLines.map((l) => ({
        name: l.variantName ? `${l.productName} (${l.variantName})` : l.productName,
        quantity: l.quantity,
        lineTotalFormatted: formatCents(
          l.effectiveUnitCents * l.quantity,
          outcome.totals.currency,
        ),
      })),
    }),
  ).catch(() => {});

  const order = getOrderById(db, outcome.orderId)!;
  return { ok: true, order, deduplicated: false };
}

export function getOrderById(db: Database.Database, orderId: number): OrderDetail | null {
  const row = db
    .prepare('SELECT * FROM orders WHERE id = ?')
    .get(orderId) as Record<string, unknown> | undefined;
  if (!row) return null;
  return mapOrderRow(db, row);
}

export function getOrderByNumberForCustomer(
  db: Database.Database,
  orderNumber: string,
  customerId: number,
): OrderDetail | null {
  const row = db
    .prepare('SELECT * FROM orders WHERE UPPER(order_number) = ? AND customer_id = ?')
    .get(orderNumber.trim().toUpperCase(), customerId) as Record<string, unknown> | undefined;
  if (!row) return null;
  return mapOrderRow(db, row);
}

export function trackOrderByNumberAndEmail(
  db: Database.Database,
  orderNumber: string,
  email: string,
): OrderDetail | null {
  const row = db
    .prepare(
      'SELECT * FROM orders WHERE UPPER(order_number) = ? AND LOWER(guest_lookup_email) = ?',
    )
    .get(orderNumber.trim().toUpperCase(), email.trim().toLowerCase()) as
    | Record<string, unknown>
    | undefined;
  if (!row) return null;
  const full = mapOrderRow(db, row);
  // Return full details safely since caller verified matching order_number + email
  return full;
}

export function listOrdersForCustomer(
  db: Database.Database,
  customerId: number,
): OrderDetail[] {
  const rows = db
    .prepare('SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at DESC, id DESC')
    .all(customerId) as Array<Record<string, unknown>>;
  return rows.map((r) => mapOrderRow(db, r));
}

function mapOrderRow(db: Database.Database, row: Record<string, unknown>): OrderDetail {
  const orderId = Number(row.id);
  const itemsRaw = db
    .prepare(`
      SELECT
        oi.*,
        COALESCE(
          (
            SELECT SUM(ri.quantity)
            FROM return_items ri
            JOIN return_requests rr ON rr.id = ri.return_request_id
            WHERE ri.order_item_id = oi.id AND rr.status != 'rejected' AND rr.status != 'closed'
          ),
          0
        ) AS returned_qty
      FROM order_items oi
      WHERE oi.order_id = ?
      ORDER BY oi.id ASC
    `)
    .all(orderId) as Array<Record<string, unknown>>;

  const historyRaw = db
    .prepare(
      'SELECT from_status, to_status, note, created_at FROM order_status_history WHERE order_id = ? ORDER BY id ASC',
    )
    .all(orderId) as Array<{
    from_status: string | null;
    to_status: string;
    note: string;
    created_at: string;
  }>;

  const orderStatus = String(row.order_status);
  const canCancel = CANCELLABLE_ORDER_STATUSES.has(orderStatus);
  const hasReturnableItems = itemsRaw.some(
    (item) => Number(item.quantity) > Number(item.returned_qty || 0),
  );
  const canRequestReturn =
    ['delivered', 'return_requested'].includes(orderStatus) && hasReturnableItems;

  return {
    id: orderId,
    orderNumber: String(row.order_number),
    customerId: row.customer_id === null ? null : Number(row.customer_id),
    shippingName: String(row.shipping_name),
    shippingEmail: String(row.shipping_email),
    shippingPhone: String(row.shipping_phone),
    shippingAddress: String(row.shipping_address),
    shippingCity: String(row.shipping_city),
    shippingPostalCode: String(row.shipping_postal_code || ''),
    deliveryInstructions: String(row.delivery_instructions || ''),
    paymentMethod: String(row.payment_method) as 'cod' | 'prepaid',
    paymentStatus: String(row.payment_status),
    orderStatus,
    currency: String(row.currency),
    subtotalCents: Number(row.subtotal_cents),
    productDiscountCents: Number(row.product_discount_cents),
    couponCode: row.coupon_code ? String(row.coupon_code) : null,
    couponDiscountCents: Number(row.coupon_discount_cents),
    shippingCents: Number(row.shipping_cents),
    taxCents: Number(row.tax_cents),
    grandTotalCents: Number(row.grand_total_cents),
    amountPaidCents: Number(row.amount_paid_cents),
    outstandingCents: Number(row.outstanding_cents),
    trackingNumber: row.tracking_number ? String(row.tracking_number) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    canCancel,
    canRequestReturn,
    items: itemsRaw.map((i) => ({
      id: Number(i.id),
      productId: i.product_id === null ? null : Number(i.product_id),
      variantId: i.variant_id === null ? null : Number(i.variant_id),
      productName: String(i.product_name_snapshot),
      sku: String(i.sku_snapshot),
      variantName: i.variant_snapshot ? String(i.variant_snapshot) : null,
      imageUrl: i.image_url_snapshot ? String(i.image_url_snapshot) : null,
      unitRegularPriceCents: Number(i.unit_regular_price_cents),
      unitPriceCents: Number(i.unit_price_cents),
      quantity: Number(i.quantity),
      lineTotalCents: Number(i.line_total_cents),
      returnedQuantity: Number(i.returned_qty || 0),
    })),
    history: historyRaw.map((h) => ({
      fromStatus: h.from_status,
      toStatus: h.to_status,
      note: h.note,
      createdAt: h.created_at,
    })),
  };
}

export function cancelOrderForCustomer(
  db: Database.Database,
  orderNumber: string,
  customerId: number,
  reason = 'Cancelled by customer',
): { ok: true; order: OrderDetail } | { ok: false; status: number; error: string } {
  const tx = db.transaction(() => {
    const orderRow = db
      .prepare('SELECT id, order_status, payment_status FROM orders WHERE UPPER(order_number) = ? AND customer_id = ?')
      .get(orderNumber.trim().toUpperCase(), customerId) as
      | { id: number; order_status: string; payment_status: string }
      | undefined;

    if (!orderRow) {
      return { ok: false as const, status: 404, error: 'Order not found.' };
    }
    if (!CANCELLABLE_ORDER_STATUSES.has(orderRow.order_status)) {
      return {
        ok: false as const,
        status: 409,
        error: 'This order can no longer be cancelled because fulfillment has already started.',
      };
    }

    const items = db
      .prepare('SELECT product_id, variant_id, quantity FROM order_items WHERE order_id = ?')
      .all(orderRow.id) as Array<{
      product_id: number | null;
      variant_id: number | null;
      quantity: number;
    }>;

    // Atomically restore inventory when cancelling
    for (const item of items) {
      if (item.variant_id !== null) {
        db.prepare(
          'UPDATE product_variants SET stock_quantity = stock_quantity + ? WHERE id = ?',
        ).run(item.quantity, item.variant_id);
      }
      if (item.product_id !== null) {
        db.prepare(
          "UPDATE products SET stock_quantity = stock_quantity + ?, updated_at = datetime('now') WHERE id = ?",
        ).run(item.quantity, item.product_id);
      }
    }

    db.prepare(
      "UPDATE orders SET order_status = 'cancelled', outstanding_cents = 0, updated_at = datetime('now') WHERE id = ?",
    ).run(orderRow.id);

    db.prepare(
      "INSERT INTO order_status_history (order_id, from_status, to_status, note) VALUES (?, ?, 'cancelled', ?)",
    ).run(orderRow.id, orderRow.order_status, reason.slice(0, 240));

    return { ok: true as const, orderId: orderRow.id };
  });

  const result = tx();
  if (!result.ok) return result;
  return { ok: true, order: getOrderById(db, result.orderId)! };
}

export function getCollectedRevenueSummary(db: Database.Database) {
  // Helper for tests & verification: strictly excludes unpaid COD orders
  const collected = (
    db
      .prepare(
        "SELECT COALESCE(SUM(amount_cents), 0) AS total FROM revenue_ledger WHERE entry_type = 'collected_payment'",
      )
      .get() as { total: number }
  ).total;
  const refunded = (
    db
      .prepare(
        "SELECT COALESCE(SUM(amount_cents), 0) AS total FROM revenue_ledger WHERE entry_type = 'refund'",
      )
      .get() as { total: number }
  ).total;
  return {
    collectedCents: collected,
    refundedCents: refunded,
    netCollectedCents: collected - refunded,
  };
}
