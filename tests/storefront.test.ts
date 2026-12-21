import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { config, isPrepaidConfigured, isResendSandboxSender } from '../server/config.ts';
import { createIsolatedTestDb } from '../server/db/index.ts';
import { calculateTotals, calculateRefundAmountCents } from '../server/services/pricing.ts';
import {
  consumePasswordResetToken,
  createPasswordResetToken,
  createSession,
  findActiveSession,
  hashPassword,
  verifyPassword,
} from '../server/services/auth.ts';
import { addOrUpdateCartItem, getOrCreateCart, hydrateCart } from '../server/services/cart.ts';
import {
  cancelOrderForCustomer,
  getCollectedRevenueSummary,
  getOrderByNumberForCustomer,
  placeOrder,
  trackOrderByNumberAndEmail,
} from '../server/services/orders.ts';
import {
  getPaymentAvailability,
  processPaymentWebhookEvent,
  verifyHmacSha256Hex,
} from '../server/services/payments.ts';
import {
  createReturnRequest,
  transitionReturnStatus,
} from '../server/services/returns.ts';
import {
  buildReturnAcknowledgementEmail,
  dispatchIdempotentEmail,
  setEmailProviderForTesting,
} from '../server/services/email.ts';

function seedCustomer(db: ReturnType<typeof createIsolatedTestDb>, email: string, name: string) {
  const info = db
    .prepare('INSERT INTO customers (full_name, email, password_hash) VALUES (?, ?, ?)')
    .run(name, email, hashPassword('StrongPass123!'));
  return Number(info.lastInsertRowid);
}

describe('Pricing & totals service', () => {
  it('computes integer-cent totals, product discounts, coupons, and free shipping accurately', () => {
    const db = createIsolatedTestDb();
    // Sale item: $68 (reg $78) x 1 -> product discount $10, WELCOME10 -> 10% of $68 = $6.80, taxable = $61.20 (< $95 -> $9.50 shipping)
    const totals = calculateTotals(
      db,
      [
        {
          productId: 1,
          variantId: null,
          productName: 'Pitcher',
          regularUnitCents: 7800,
          effectiveUnitCents: 6800,
          quantity: 1,
        },
      ],
      'WELCOME10',
    );
    assert.equal(totals.regularSubtotalCents, 7800);
    assert.equal(totals.productDiscountCents, 1000);
    assert.equal(totals.subtotalCents, 6800);
    assert.equal(totals.couponDiscountCents, 680);
    assert.equal(totals.shippingCents, 950);
    assert.equal(totals.grandTotalCents, 6800 - 680 + 950);

    // Above free shipping threshold ($148)
    const freeShip = calculateTotals(db, [
      {
        productId: 3,
        variantId: null,
        productName: 'Linen Throw',
        regularUnitCents: 14800,
        effectiveUnitCents: 14800,
        quantity: 1,
      },
    ]);
    assert.equal(freeShip.shippingCents, 0);
    assert.equal(freeShip.grandTotalCents, 14800);
    assert.equal(calculateRefundAmountCents([{ unitPriceCents: 3333, quantity: 3 }]), 9999);
  });
});

describe('Authentication & persistent session management', () => {
  it('hashes passwords securely and persists active sessions until revoked/reset', () => {
    const db = createIsolatedTestDb();
    const customerId = seedCustomer(db, 'alice@example.com', 'Alice Mercer');
    const row = db
      .prepare('SELECT password_hash FROM customers WHERE id = ?')
      .get(customerId) as { password_hash: string };

    assert.ok(row.password_hash.startsWith('scrypt$'));
    assert.equal(verifyPassword('StrongPass123!', row.password_hash), true);
    assert.equal(verifyPassword('WrongPass', row.password_hash), false);

    const session = createSession(db, customerId, 'test-agent', '127.0.0.1');
    const active = findActiveSession(db, session.rawToken);
    assert.ok(active);
    assert.equal(active.customer.email, 'alice@example.com');

    // Password reset revokes all existing sessions
    const resetToken = createPasswordResetToken(db, customerId);
    const resetOutcome = consumePasswordResetToken(db, resetToken, 'NewSecurePass456!');
    assert.equal(resetOutcome.ok, true);
    assert.equal(findActiveSession(db, session.rawToken), null);
  });
});

describe('Orders, atomic stock protection, COD revenue & customer isolation', () => {
  it('places COD order atomically, excludes unpaid COD from collected revenue, and isolates customer data', async () => {
    const db = createIsolatedTestDb();
    const aliceId = seedCustomer(db, 'alice@example.com', 'Alice');
    const bobId = seedCustomer(db, 'bob@example.com', 'Bob');

    const cart = getOrCreateCart(db, { customerId: aliceId });
    const product = db
      .prepare('SELECT id, stock_quantity FROM products WHERE slug = ?')
      .get('classic-cotton-utility-overshirt') as { id: number; stock_quantity: number };
    const variant = db
      .prepare('SELECT id, stock_quantity FROM product_variants WHERE product_id = ? LIMIT 1')
      .get(product.id) as { id: number; stock_quantity: number };

    const add = addOrUpdateCartItem(db, cart.id, product.id, variant.id, 2);
    assert.equal(add.ok, true);

    // Overselling guard
    const tooMany = addOrUpdateCartItem(db, cart.id, product.id, variant.id, 19);
    assert.equal(tooMany.ok, false);

    const res = await placeOrder(db, {
      cartId: cart.id,
      customerId: aliceId,
      shippingName: 'Alice Mercer',
      shippingEmail: 'alice@example.com',
      shippingPhone: '555-0100',
      shippingAddress: '10 Meadow Lane',
      shippingCity: 'Portland',
      shippingPostalCode: '97205',
      deliveryInstructions: 'Leave at porch',
      paymentMethod: 'cod',
      idempotencyKey: 'order-idem-1',
    });
    assert.equal(res.ok, true);
    if (!res.ok) return;

    assert.equal(res.order.paymentMethod, 'cod');
    assert.equal(res.order.paymentStatus, 'unpaid_cod');
    assert.equal(res.order.amountPaidCents, 0);
    assert.equal(res.order.outstandingCents, res.order.grandTotalCents);

    // Unpaid COD must NOT be counted as collected revenue
    assert.equal(getCollectedRevenueSummary(db).collectedCents, 0);

    // Inventory decremented atomically
    const afterVariant = db
      .prepare('SELECT stock_quantity FROM product_variants WHERE id = ?')
      .get(variant.id) as { stock_quantity: number };
    assert.equal(afterVariant.stock_quantity, variant.stock_quantity - 2);

    // Customer isolation: Bob CANNOT view Alice's order
    assert.equal(getOrderByNumberForCustomer(db, res.order.orderNumber, bobId), null);
    assert.ok(getOrderByNumberForCustomer(db, res.order.orderNumber, aliceId));

    // Tracking requires matching email
    assert.equal(
      trackOrderByNumberAndEmail(db, res.order.orderNumber, 'wrong@example.com'),
      null,
    );
    assert.ok(
      trackOrderByNumberAndEmail(db, res.order.orderNumber, 'alice@example.com'),
    );

    // Duplicate order idempotency key returns same order without double decrement
    const dup = await placeOrder(db, {
      cartId: cart.id,
      customerId: aliceId,
      shippingName: 'Alice Mercer',
      shippingEmail: 'alice@example.com',
      shippingPhone: '555-0100',
      shippingAddress: '10 Meadow Lane',
      shippingCity: 'Portland',
      shippingPostalCode: '97205',
      deliveryInstructions: '',
      paymentMethod: 'cod',
      idempotencyKey: 'order-idem-1',
    });
    assert.equal(dup.ok, true);
    if (dup.ok) assert.equal(dup.deduplicated, true);

    // Cart cleared after checkout
    assert.equal(hydrateCart(db, cart.id).items.length, 0);

    // Cancel restores inventory
    const cancelled = cancelOrderForCustomer(db, res.order.orderNumber, aliceId);
    assert.equal(cancelled.ok, true);
    const restoredVariant = db
      .prepare('SELECT stock_quantity FROM product_variants WHERE id = ?')
      .get(variant.id) as { stock_quantity: number };
    assert.equal(restoredVariant.stock_quantity, variant.stock_quantity);
  });

  it('refuses to simulate prepaid payment when gateway credentials are missing', async () => {
    const db = createIsolatedTestDb();
    const customerId = seedCustomer(db, 'carol@example.com', 'Carol');
    const cart = getOrCreateCart(db, { customerId });
    const product = db.prepare('SELECT id FROM products LIMIT 1').get() as { id: number };
    addOrUpdateCartItem(db, cart.id, product.id, null, 1);

    const res = await placeOrder(db, {
      cartId: cart.id,
      customerId,
      shippingName: 'Carol',
      shippingEmail: 'carol@example.com',
      shippingPhone: '555-0101',
      shippingAddress: '20 Forest Ave',
      shippingCity: 'Seattle',
      shippingPostalCode: '98101',
      deliveryInstructions: '',
      paymentMethod: 'prepaid',
    });
    assert.equal(res.ok, false);
    if (!res.ok) assert.equal(res.status, 503);
  });

  it('deduplicates payment webhooks and records revenue only on verified payment.succeeded', async () => {
    const db = createIsolatedTestDb();
    const customerId = seedCustomer(db, 'dave@example.com', 'Dave');
    const cart = getOrCreateCart(db, { customerId });
    const product = db.prepare('SELECT id FROM products LIMIT 1').get() as { id: number };
    addOrUpdateCartItem(db, cart.id, product.id, null, 1);
    const orderRes = await placeOrder(db, {
      cartId: cart.id,
      customerId,
      shippingName: 'Dave',
      shippingEmail: 'dave@example.com',
      shippingPhone: '555-0102',
      shippingAddress: '30 Cedar Rd',
      shippingCity: 'Bend',
      shippingPostalCode: '97701',
      deliveryInstructions: '',
      paymentMethod: 'cod',
    });
    assert.equal(orderRes.ok, true);
    if (!orderRes.ok) return;

    const first = processPaymentWebhookEvent(db, {
      eventId: 'evt_123',
      eventType: 'payment.succeeded',
      provider: 'stripe',
      orderNumber: orderRes.order.orderNumber,
      transactionReference: 'ch_123',
      amountCents: orderRes.order.grandTotalCents,
      payload: {},
    });
    assert.equal(first.duplicate, false);
    assert.equal(first.processed, true);
    assert.equal(
      getCollectedRevenueSummary(db).collectedCents,
      orderRes.order.grandTotalCents,
    );

    // Duplicate event ignored
    const second = processPaymentWebhookEvent(db, {
      eventId: 'evt_123',
      eventType: 'payment.succeeded',
      provider: 'stripe',
      orderNumber: orderRes.order.orderNumber,
      transactionReference: 'ch_123',
      amountCents: orderRes.order.grandTotalCents,
      payload: {},
    });
    assert.equal(second.duplicate, true);
    assert.equal(
      getCollectedRevenueSummary(db).collectedCents,
      orderRes.order.grandTotalCents,
    );
  });
});

describe('Returns & guaranteed one-time acknowledgement email', () => {
  it('enforces eligibility, quantity caps, valid state transitions, and strictly ONE return ack email', async () => {
    const db = createIsolatedTestDb();
    let sendCount = 0;
    setEmailProviderForTesting({
      name: 'mock-test',
      async send() {
        sendCount += 1;
        return { sent: true, provider: 'mock-test', messageId: `msg-${sendCount}` };
      },
    });

    try {
      const customerId = seedCustomer(db, 'eve@example.com', 'Eve');
      const cart = getOrCreateCart(db, { customerId });
      const product = db.prepare('SELECT id FROM products LIMIT 1').get() as { id: number };
      addOrUpdateCartItem(db, cart.id, product.id, null, 2);
      const orderRes = await placeOrder(db, {
        cartId: cart.id,
        customerId,
        shippingName: 'Eve',
        shippingEmail: 'eve@example.com',
        shippingPhone: '555-0103',
        shippingAddress: '40 Birch St',
        shippingCity: 'Eugene',
        shippingPostalCode: '97401',
        deliveryInstructions: '',
        paymentMethod: 'cod',
      });
      assert.equal(orderRes.ok, true);
      if (!orderRes.ok) return;

      // Not delivered yet -> return rejected
      const premature = await createReturnRequest(db, {
        customerId,
        customerName: 'Eve',
        customerEmail: 'eve@example.com',
        orderNumber: orderRes.order.orderNumber,
        reason: 'Damaged',
        explanation: 'Box bent',
        items: [{ orderItemId: orderRes.order.items[0].id, quantity: 1 }],
        idempotencyKey: 'ret-early-1',
      });
      assert.equal(premature.ok, false);

      // Mark delivered
      db.prepare("UPDATE orders SET order_status = 'delivered' WHERE id = ?").run(
        orderRes.order.id,
      );
      const countBeforeReturnEmails = sendCount;

      const ret1 = await createReturnRequest(db, {
        customerId,
        customerName: 'Eve',
        customerEmail: 'eve@example.com',
        orderNumber: orderRes.order.orderNumber,
        reason: 'Damaged',
        explanation: 'Rim chip',
        items: [{ orderItemId: orderRes.order.items[0].id, quantity: 1 }],
        idempotencyKey: 'ret-idem-1',
      });
      assert.equal(ret1.ok, true);
      if (!ret1.ok) return;

      // Duplicate submission with same idempotency key does NOT create duplicate email
      const retDup = await createReturnRequest(db, {
        customerId,
        customerName: 'Eve',
        customerEmail: 'eve@example.com',
        orderNumber: orderRes.order.orderNumber,
        reason: 'Damaged',
        explanation: 'Rim chip',
        items: [{ orderItemId: orderRes.order.items[0].id, quantity: 1 }],
        idempotencyKey: 'ret-idem-1',
      });
      assert.equal(retDup.ok, true);
      if (retDup.ok) assert.equal(retDup.deduplicated, true);

      // Direct duplicate email dispatch with same returnRequestId is deduplicated by DB UNIQUE key
      const ackRetry = await dispatchIdempotentEmail(
        db,
        buildReturnAcknowledgementEmail({
          returnRequestId: ret1.returnRequest.id,
          returnNumber: ret1.returnRequest.returnNumber,
          orderNumber: orderRes.order.orderNumber,
          recipientEmail: 'eve@example.com',
          customerName: 'Eve',
          reason: 'Damaged',
        }),
      );
      assert.equal(ackRetry.status, 'deduplicated');
      assert.equal(sendCount - countBeforeReturnEmails, 1);

      // Quantity cap enforcement (only 1 remaining)
      const tooManyReturn = await createReturnRequest(db, {
        customerId,
        customerName: 'Eve',
        customerEmail: 'eve@example.com',
        orderNumber: orderRes.order.orderNumber,
        reason: 'Damaged',
        explanation: 'Trying to over-return',
        items: [{ orderItemId: orderRes.order.items[0].id, quantity: 2 }],
        idempotencyKey: 'ret-idem-2',
      });
      assert.equal(tooManyReturn.ok, false);

      // Invalid state transition blocked
      assert.equal(
        transitionReturnStatus(db, ret1.returnRequest.id, 'refunded', 'skip').ok,
        false,
      );
      assert.equal(
        transitionReturnStatus(db, ret1.returnRequest.id, 'under_review', 'ok').ok,
        true,
      );
    } finally {
      setEmailProviderForTesting(null);
    }
  });
});

describe('Safepay architecture, SUPPORT_EMAIL, and Resend sandbox sender defaults', () => {
  it('keeps online payments disabled by default with Safepay as modular future provider', () => {
    const availability = getPaymentAvailability();
    assert.equal(availability.codEnabled, true);
    assert.equal(availability.prepaidConfigured, false);
    assert.equal(isPrepaidConfigured(), false);
    assert.equal(availability.supportedFutureProvider, 'safepay');
  });

  it('verifies Safepay HMAC-SHA256 webhook signatures strictly', () => {
    const secret = 'test-webhook-secret-value';
    const rawBody = JSON.stringify({ eventId: 'evt_safepay_1', amountCents: 6800 });
    const validSig = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');

    assert.equal(verifyHmacSha256Hex(rawBody, secret, validSig), true);
    assert.equal(verifyHmacSha256Hex(rawBody, secret, `sha256=${validSig}`), true);
    assert.equal(verifyHmacSha256Hex(rawBody, secret, 'deadbeef'), false);
    assert.equal(verifyHmacSha256Hex(rawBody + ' ', secret, validSig), false);
  });

  it('defaults SUPPORT_EMAIL to business Gmail and EMAIL_FROM to onboarding@resend.dev', () => {
    assert.equal(config.email.supportEmail, 'haldenstudio.akh@gmail.com');
    assert.equal(config.email.fromAddress, 'onboarding@resend.dev');
    assert.equal(isResendSandboxSender(), true);
  });

  it('seeds generalized multi-category departments cleanly from catalog.data.ts', () => {
    const db = createIsolatedTestDb();
    const topCategories = db
      .prepare('SELECT slug FROM categories WHERE parent_id IS NULL ORDER BY sort_order ASC')
      .all() as Array<{ slug: string }>;
    assert.deepEqual(
      topCategories.map((c) => c.slug),
      ['apparel', 'accessories', 'tech-home'],
    );
  });
});
