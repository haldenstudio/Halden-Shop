import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import path from 'node:path';
import fs from 'node:fs';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { config } from './server/config.ts';
import { STORE_BRANDING } from './store.config.ts';
import { getDb } from './server/db/index.ts';
import {
  attachRequestId,
  createRateLimiter,
  requireAuth,
  resolveAuthSession,
  verifyCsrfOrigin,
} from './server/middleware/security.ts';
import {
  clearPersistentCookie,
  consumeEmailVerificationToken,
  consumePasswordResetToken,
  createEmailVerificationToken,
  createPasswordResetToken,
  createSession,
  generateSecureToken,
  hashIp,
  hashPassword,
  hashToken,
  revokeAllCustomerSessions,
  revokeSessionByToken,
  setPersistentCookie,
  toSafeCustomer,
  verifyPassword,
} from './server/services/auth.ts';
import {
  getCategoryBySlug,
  getProductBySlug,
  listCategories,
  queryProducts,
} from './server/services/catalog.ts';
import {
  addOrUpdateCartItem,
  getOrCreateCart,
  hydrateCart,
  mergeGuestCartIntoCustomer,
} from './server/services/cart.ts';
import {
  cancelOrderForCustomer,
  getOrderByNumberForCustomer,
  listOrdersForCustomer,
  placeOrder,
  trackOrderByNumberAndEmail,
} from './server/services/orders.ts';
import {
  getPaymentAvailability,
  getPaymentGateway,
  processPaymentWebhookEvent,
} from './server/services/payments.ts';
import {
  createReturnRequest,
  getReturnRequestById,
  listReturnsForCustomer,
  resolveSafeEvidencePath,
} from './server/services/returns.ts';
import {
  buildContactAcknowledgementEmail,
  dispatchIdempotentEmail,
} from './server/services/email.ts';
import { evaluateCoupon, getStorePricingConfig } from './server/services/pricing.ts';

function resolveOrCreateCartId(req: Request, res: Response): number {
  const db = getDb();
  if (req.customer) {
    return getOrCreateCart(db, { customerId: req.customer.id }).id;
  }
  const existingCookie =
    req.cookies && typeof req.cookies[config.guestCartCookieName] === 'string'
      ? req.cookies[config.guestCartCookieName]
      : undefined;

  if (existingCookie) {
    return getOrCreateCart(db, { guestTokenHash: hashToken(existingCookie) }).id;
  }

  const rawGuestToken = generateSecureToken();
  setPersistentCookie(
    req,
    res,
    config.guestCartCookieName,
    rawGuestToken,
    30 * 24 * 60 * 60,
  );
  return getOrCreateCart(db, { guestTokenHash: hashToken(rawGuestToken) }).id;
}

function getPublicBaseUrl(req: Request): string {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, '');
  const proto =
    (req.headers['x-forwarded-proto']?.toString().split(',')[0] || req.protocol || 'http').trim();
  const host = (req.headers['x-forwarded-host']?.toString().split(',')[0] || req.headers.host || 'localhost:3000').trim();
  return `${proto}://${host}`;
}

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  // Initialize DB schema and catalog seed eagerly once at startup
  getDb();

  app.use(attachRequestId);
  app.use(
    helmet({
      // Allow iframe preview in AI Studio while keeping other headers strong
      frameguard: false,
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'same-origin' },
    }),
  );
  app.use(cookieParser());

  // Capture raw body for payment webhook HMAC verification before JSON parsing
  app.use(
    '/api/payments/webhook',
    express.raw({ type: 'application/json', limit: '256kb' }),
    (req, _res, next) => {
      if (Buffer.isBuffer(req.body)) {
        req.rawBody = req.body.toString('utf8');
        try {
          req.body = JSON.parse(req.rawBody);
        } catch {
          req.body = {};
        }
      }
      next();
    },
  );

  // Generous limit solely for return evidence uploads (validated strictly at <=3MB/image)
  app.use('/api/returns', express.json({ limit: '12mb' }));
  app.use(express.json({ limit: '120kb' }));
  app.use(resolveAuthSession);
  app.use(verifyCsrfOrigin);

  const generalLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 180,
    keyPrefix: 'api',
  });
  const authLimiter = createRateLimiter({
    windowMs: 15 * 60_000,
    maxRequests: 25,
    keyPrefix: 'auth',
  });
  const contactLimiter = createRateLimiter({
    windowMs: 10 * 60_000,
    maxRequests: 8,
    keyPrefix: 'contact',
  });
  const trackingLimiter = createRateLimiter({
    windowMs: 5 * 60_000,
    maxRequests: 20,
    keyPrefix: 'track',
  });

  app.use('/api', generalLimiter);

  // ---- SEO endpoints ----
  app.get('/robots.txt', (req, res) => {
    const base = getPublicBaseUrl(req);
    res.type('text/plain').send(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /account',
        'Disallow: /cart',
        'Disallow: /checkout',
        'Disallow: /login',
        'Disallow: /register',
        'Disallow: /forgot-password',
        'Disallow: /reset-password',
        'Disallow: /api/',
        `Sitemap: ${base}/sitemap.xml`,
      ].join('\n'),
    );
  });

  app.get('/sitemap.xml', (req, res) => {
    const db = getDb();
    const base = getPublicBaseUrl(req);
    const categories = db
      .prepare('SELECT slug, created_at FROM categories ORDER BY sort_order ASC')
      .all() as Array<{ slug: string; created_at: string }>;
    const products = db
      .prepare('SELECT slug, updated_at FROM products WHERE is_published = 1 ORDER BY id ASC')
      .all() as Array<{ slug: string; updated_at: string }>;

    const staticPaths = [
      '/',
      '/shop',
      '/faqs',
      '/about',
      '/contact',
      '/track-order',
      '/policies/shipping',
      '/policies/returns',
      '/policies/privacy',
      '/policies/terms',
      '/policies/payments',
    ];

    const escapeXml = (s: string) =>
      s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

    const urls: string[] = [
      ...staticPaths.map((p) => `<url><loc>${escapeXml(base + p)}</loc></url>`),
      ...categories.map(
        (c) => `<url><loc>${escapeXml(`${base}/category/${c.slug}`)}</loc></url>`,
      ),
      ...products.map(
        (p) =>
          `<url><loc>${escapeXml(`${base}/product/${p.slug}`)}</loc><lastmod>${escapeXml(
            p.updated_at.slice(0, 10),
          )}</lastmod></url>`,
      ),
    ];

    res
      .type('application/xml')
      .send(
        `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`,
      );
  });

  // ---- Storefront public config ----
  app.get('/api/store/config', (_req, res) => {
    const db = getDb();
    const pricing = getStorePricingConfig(db);
    const announcementRow = db
      .prepare('SELECT value_json FROM store_settings WHERE key = ?')
      .get('announcement_bar') as { value_json: string } | undefined;
    let announcement = config.announcement;
    if (announcementRow) {
      try {
        announcement = String(JSON.parse(announcementRow.value_json));
      } catch {
        // default kept
      }
    }

    res.json({
      storeName: config.storeName,
      supportEmail: config.email.supportEmail,
      announcement,
      pricing,
      payments: getPaymentAvailability(),
      branding: {
        ...STORE_BRANDING,
        storeName: config.storeName,
        announcement,
      },
    });
  });

  // ---- Categories & Catalog ----
  app.get('/api/categories', (_req, res) => {
    res.json({ categories: listCategories(getDb()) });
  });

  app.get('/api/categories/:slug', (req, res) => {
    const found = getCategoryBySlug(getDb(), req.params.slug);
    if (!found) {
      res.status(404).json({ error: 'Category not found.', requestId: req.requestId });
      return;
    }
    res.json(found);
  });

  app.get('/api/products', (req, res) => {
    const querySchema = z.object({
      q: z.string().max(120).optional(),
      category: z.string().max(80).optional(),
      minPrice: z.coerce.number().min(0).max(1_000_000).optional(),
      maxPrice: z.coerce.number().min(0).max(1_000_000).optional(),
      inStock: z.enum(['true', 'false', '1', '0']).optional(),
      featured: z.enum(['true', 'false', '1', '0']).optional(),
      sort: z
        .enum(['featured', 'newest', 'price_asc', 'price_desc', 'best_selling'])
        .optional(),
      page: z.coerce.number().int().min(1).max(200).optional(),
      limit: z.coerce.number().int().min(1).max(48).optional(),
    });

    const parsed = querySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid search parameters.', requestId: req.requestId });
      return;
    }

    const q = parsed.data;
    const result = queryProducts(getDb(), {
      q: q.q,
      category: q.category,
      minPriceCents: q.minPrice !== undefined ? Math.round(q.minPrice * 100) : undefined,
      maxPriceCents: q.maxPrice !== undefined ? Math.round(q.maxPrice * 100) : undefined,
      inStockOnly: q.inStock === 'true' || q.inStock === '1',
      featured: q.featured === 'true' || q.featured === '1',
      sort: q.sort,
      page: q.page,
      limit: q.limit,
    });
    res.json(result);
  });

  app.get('/api/products/:slug', (req, res) => {
    const product = getProductBySlug(getDb(), req.params.slug);
    if (!product) {
      res.status(404).json({ error: 'Product not found.', requestId: req.requestId });
      return;
    }
    res.json({ product });
  });

  // ---- Customer Authentication ----
  app.get('/api/auth/me', (req, res) => {
    res.json({ customer: req.customer || null });
  });

  app.post('/api/auth/register', authLimiter, async (req, res) => {
    const schema = z.object({
      fullName: z.string().trim().min(2).max(120),
      email: z.string().trim().email().max(160),
      password: z.string().min(8).max(128),
      phone: z.string().trim().max(32).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Please enter your name, a valid email, and a password of at least 8 characters.',
        requestId: req.requestId,
      });
      return;
    }

    const db = getDb();
    const emailNormalized = parsed.data.email.toLowerCase();
    const exists = db
      .prepare('SELECT id FROM customers WHERE LOWER(email) = ?')
      .get(emailNormalized) as { id: number } | undefined;
    if (exists) {
      res.status(409).json({
        error: 'An account with this email already exists. Please sign in instead.',
        requestId: req.requestId,
      });
      return;
    }

    const passwordHash = hashPassword(parsed.data.password);
    const info = db
      .prepare(
        'INSERT INTO customers (full_name, email, password_hash, phone) VALUES (?, ?, ?, ?)',
      )
      .run(
        parsed.data.fullName,
        emailNormalized,
        passwordHash,
        parsed.data.phone || null,
      );
    const customerId = Number(info.lastInsertRowid);

    const guestCookie = req.cookies?.[config.guestCartCookieName];
    if (typeof guestCookie === 'string' && guestCookie) {
      mergeGuestCartIntoCustomer(db, hashToken(guestCookie), customerId);
    }

    const session = createSession(
      db,
      customerId,
      req.headers['user-agent'],
      req.ip,
    );
    setPersistentCookie(
      req,
      res,
      config.sessionCookieName,
      session.rawToken,
      config.sessionTtlDays * 24 * 60 * 60,
    );

    const verificationToken = createEmailVerificationToken(db, customerId);
    const verifyUrl = `${getPublicBaseUrl(req)}/account?verify=${encodeURIComponent(verificationToken)}`;
    await dispatchIdempotentEmail(db, {
      idempotencyKey: `registration:${customerId}`,
      eventType: 'registration',
      recipientEmail: emailNormalized,
      subject: `Welcome to ${config.storeName}`,
      heading: `Welcome, ${parsed.data.fullName}`,
      bodyHtml: `<p>Your customer account is ready. You can now save your cart, complete Cash on Delivery checkout, track orders, and submit returns from one place.</p><p><a href="${verifyUrl}" style="display:inline-block;padding:10px 20px;background:#1B3A2D;color:#FFFFFF;text-decoration:none;">Verify Email Address</a></p>`,
      bodyText: `Welcome to ${config.storeName}, ${parsed.data.fullName}. Verify your email at ${verifyUrl}`,
    }).catch(() => {});

    const customerRow = db
      .prepare('SELECT id, full_name, email, phone, email_verified_at, created_at FROM customers WHERE id = ?')
      .get(customerId) as Parameters<typeof toSafeCustomer>[0];

    res.status(201).json({ customer: toSafeCustomer(customerRow) });
  });

  app.post('/api/auth/login', authLimiter, (req, res) => {
    const schema = z.object({
      email: z.string().trim().email().max(160),
      password: z.string().min(1).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid email and password.', requestId: req.requestId });
      return;
    }

    const db = getDb();
    const row = db
      .prepare('SELECT * FROM customers WHERE LOWER(email) = ?')
      .get(parsed.data.email.toLowerCase()) as
      | {
          id: number;
          full_name: string;
          email: string;
          password_hash: string;
          phone: string | null;
          email_verified_at: string | null;
          created_at: string;
        }
      | undefined;

    if (!row || !verifyPassword(parsed.data.password, row.password_hash)) {
      res.status(401).json({
        error: 'Incorrect email or password.',
        requestId: req.requestId,
      });
      return;
    }

    const guestCookie = req.cookies?.[config.guestCartCookieName];
    if (typeof guestCookie === 'string' && guestCookie) {
      mergeGuestCartIntoCustomer(db, hashToken(guestCookie), row.id);
    }

    const session = createSession(db, row.id, req.headers['user-agent'], req.ip);
    setPersistentCookie(
      req,
      res,
      config.sessionCookieName,
      session.rawToken,
      config.sessionTtlDays * 24 * 60 * 60,
    );

    res.json({ customer: toSafeCustomer(row) });
  });

  app.post('/api/auth/logout', (req, res) => {
    if (req.rawSessionToken) {
      revokeSessionByToken(getDb(), req.rawSessionToken);
    }
    clearPersistentCookie(req, res, config.sessionCookieName);
    res.json({ ok: true });
  });

  app.post('/api/auth/forgot-password', authLimiter, async (req, res) => {
    const schema = z.object({ email: z.string().trim().email().max(160) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid email address.', requestId: req.requestId });
      return;
    }

    const db = getDb();
    const customer = db
      .prepare('SELECT id, full_name, email FROM customers WHERE LOWER(email) = ?')
      .get(parsed.data.email.toLowerCase()) as
      | { id: number; full_name: string; email: string }
      | undefined;

    if (customer) {
      const token = createPasswordResetToken(db, customer.id);
      const resetUrl = `${getPublicBaseUrl(req)}/reset-password?token=${encodeURIComponent(token)}`;
      await dispatchIdempotentEmail(db, {
        idempotencyKey: `password_reset:${hashToken(token)}`,
        eventType: 'password_reset',
        recipientEmail: customer.email,
        subject: `Reset your password — ${config.storeName}`,
        heading: 'Password reset request',
        bodyHtml: `<p>Hello ${customer.full_name},</p><p>Use the link below to reset your password. This link expires in 1 hour.</p><p><a href="${resetUrl}" style="display:inline-block;padding:10px 20px;background:#1B3A2D;color:#FFFFFF;text-decoration:none;">Reset Password</a></p><p>If you did not request this, you can safely ignore this email.</p>`,
        bodyText: `Reset your ${config.storeName} password (valid for 1 hour): ${resetUrl}`,
      }).catch(() => {});
    }

    // Non-enumerating response regardless of whether email exists
    res.json({
      ok: true,
      message:
        'If an account exists for that email address, password reset instructions have been queued.',
    });
  });

  app.post('/api/auth/reset-password', authLimiter, (req, res) => {
    const schema = z.object({
      token: z.string().min(16).max(256),
      password: z.string().min(8).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Please provide a valid reset token and a password of at least 8 characters.',
        requestId: req.requestId,
      });
      return;
    }

    const result = consumePasswordResetToken(
      getDb(),
      parsed.data.token,
      parsed.data.password,
    );
    if (!result.ok) {
      res.status(400).json({ error: result.error, requestId: req.requestId });
      return;
    }
    res.json({ ok: true, message: 'Your password has been updated. Please sign in.' });
  });

  app.post('/api/auth/verify-email', (req, res) => {
    const schema = z.object({ token: z.string().min(16).max(256) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid verification token.', requestId: req.requestId });
      return;
    }
    const ok = consumeEmailVerificationToken(getDb(), parsed.data.token);
    if (!ok) {
      res.status(400).json({ error: 'Verification link is invalid or expired.', requestId: req.requestId });
      return;
    }
    res.json({ ok: true });
  });

  // ---- Customer Account Profile ----
  app.patch('/api/account/profile', requireAuth, (req, res) => {
    const schema = z.object({
      fullName: z.string().trim().min(2).max(120),
      phone: z.string().trim().max(32).optional().nullable(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide valid profile details.', requestId: req.requestId });
      return;
    }
    const db = getDb();
    db.prepare(
      "UPDATE customers SET full_name = ?, phone = ?, updated_at = datetime('now') WHERE id = ?",
    ).run(parsed.data.fullName, parsed.data.phone || null, req.customer!.id);

    const updated = db
      .prepare('SELECT id, full_name, email, phone, email_verified_at, created_at FROM customers WHERE id = ?')
      .get(req.customer!.id) as Parameters<typeof toSafeCustomer>[0];
    res.json({ customer: toSafeCustomer(updated) });
  });

  app.post('/api/account/change-password', requireAuth, (req, res) => {
    const schema = z.object({
      currentPassword: z.string().min(1).max(128),
      newPassword: z.string().min(8).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'New password must be at least 8 characters.', requestId: req.requestId });
      return;
    }
    const db = getDb();
    const row = db
      .prepare('SELECT password_hash FROM customers WHERE id = ?')
      .get(req.customer!.id) as { password_hash: string };
    if (!verifyPassword(parsed.data.currentPassword, row.password_hash)) {
      res.status(401).json({ error: 'Current password is incorrect.', requestId: req.requestId });
      return;
    }
    db.prepare(
      "UPDATE customers SET password_hash = ?, updated_at = datetime('now') WHERE id = ?",
    ).run(hashPassword(parsed.data.newPassword), req.customer!.id);
    revokeAllCustomerSessions(db, req.customer!.id, req.sessionId || undefined);
    res.json({ ok: true });
  });

  // ---- Shopping Cart ----
  app.get('/api/cart', (req, res) => {
    const cartId = resolveOrCreateCartId(req, res);
    res.json({ cart: hydrateCart(getDb(), cartId) });
  });

  app.post('/api/cart/items', (req, res) => {
    const schema = z.object({
      productId: z.number().int().positive(),
      variantId: z.number().int().positive().nullable().optional(),
      quantity: z.number().int().min(1).max(20).default(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid cart item.', requestId: req.requestId });
      return;
    }
    const cartId = resolveOrCreateCartId(req, res);
    const result = addOrUpdateCartItem(
      getDb(),
      cartId,
      parsed.data.productId,
      parsed.data.variantId ?? null,
      parsed.data.quantity,
      false,
    );
    if (!result.ok) {
      res.status(result.status).json({ error: result.error, requestId: req.requestId });
      return;
    }
    res.json({ cart: result.cart });
  });

  app.patch('/api/cart/items/:itemId', (req, res) => {
    const schema = z.object({ quantity: z.number().int().min(0).max(20) });
    const parsed = schema.safeParse(req.body);
    const itemId = Number(req.params.itemId);
    if (!parsed.success || !Number.isInteger(itemId) || itemId <= 0) {
      res.status(400).json({ error: 'Invalid quantity.', requestId: req.requestId });
      return;
    }
    const db = getDb();
    const cartId = resolveOrCreateCartId(req, res);
    const existing = db
      .prepare('SELECT product_id, variant_id FROM cart_items WHERE id = ? AND cart_id = ?')
      .get(itemId, cartId) as { product_id: number; variant_id: number | null } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Cart item not found.', requestId: req.requestId });
      return;
    }
    const result = addOrUpdateCartItem(
      db,
      cartId,
      existing.product_id,
      existing.variant_id,
      parsed.data.quantity,
      true,
    );
    if (!result.ok) {
      res.status(result.status).json({ error: result.error, requestId: req.requestId });
      return;
    }
    res.json({ cart: result.cart });
  });

  app.delete('/api/cart/items/:itemId', (req, res) => {
    const itemId = Number(req.params.itemId);
    if (!Number.isInteger(itemId) || itemId <= 0) {
      res.status(400).json({ error: 'Invalid cart item.', requestId: req.requestId });
      return;
    }
    const db = getDb();
    const cartId = resolveOrCreateCartId(req, res);
    db.prepare('DELETE FROM cart_items WHERE id = ? AND cart_id = ?').run(itemId, cartId);
    res.json({ cart: hydrateCart(db, cartId) });
  });

  app.post('/api/cart/coupon', (req, res) => {
    const schema = z.object({ code: z.string().trim().max(40).nullable() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid coupon code.', requestId: req.requestId });
      return;
    }
    const db = getDb();
    const cartId = resolveOrCreateCartId(req, res);

    if (!parsed.data.code) {
      db.prepare('UPDATE carts SET coupon_code = NULL WHERE id = ?').run(cartId);
      res.json({ cart: hydrateCart(db, cartId) });
      return;
    }

    const hydrated = hydrateCart(db, cartId);
    const check = evaluateCoupon(db, parsed.data.code, hydrated.totals.subtotalCents);
    if (check.error) {
      res.status(400).json({ error: check.error, requestId: req.requestId });
      return;
    }

    db.prepare('UPDATE carts SET coupon_code = ? WHERE id = ?').run(
      check.coupon!.code,
      cartId,
    );
    res.json({ cart: hydrateCart(db, cartId) });
  });

  // ---- Checkout & Orders ----
  app.post('/api/orders', async (req, res) => {
    const schema = z.object({
      shippingName: z.string().trim().min(2).max(120),
      shippingEmail: z.string().trim().email().max(160),
      shippingPhone: z.string().trim().min(6).max(32),
      shippingAddress: z.string().trim().min(5).max(300),
      shippingCity: z.string().trim().min(2).max(100),
      shippingPostalCode: z.string().trim().max(24).default(''),
      deliveryInstructions: z.string().trim().max(400).default(''),
      paymentMethod: z.enum(['cod', 'prepaid']),
      idempotencyKey: z.string().trim().min(8).max(128).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Please complete all required delivery details.',
        requestId: req.requestId,
      });
      return;
    }

    const cartId = resolveOrCreateCartId(req, res);
    const result = await placeOrder(getDb(), {
      cartId,
      customerId: req.customer?.id ?? null,
      ...parsed.data,
    });

    if (!result.ok) {
      res.status(result.status).json({ error: result.error, requestId: req.requestId });
      return;
    }

    res.status(result.deduplicated ? 200 : 201).json({
      order: result.order,
      deduplicated: result.deduplicated,
    });
  });

  // Payment webhook endpoint (Safepay HMAC-SHA256 verified + idempotent event deduplication)
  app.post('/api/payments/webhook', (req, res) => {
    const gateway = getPaymentGateway();
    const signature =
      req.headers['x-sfpy-signature']?.toString() ||
      req.headers['x-webhook-signature']?.toString();

    if (!req.rawBody || !gateway.verifyWebhookSignature(req.rawBody, signature)) {
      res.status(401).json({ error: 'Invalid webhook signature.' });
      return;
    }

    const schema = z.object({
      eventId: z.string().min(1).max(128),
      eventType: z.string().min(1).max(64),
      orderNumber: z.string().min(1).max(64),
      transactionReference: z.string().max(128).optional(),
      amountCents: z.number().int().positive().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Malformed webhook payload.' });
      return;
    }

    const outcome = processPaymentWebhookEvent(getDb(), {
      ...parsed.data,
      provider: gateway.name,
      payload: req.body as Record<string, unknown>,
    });

    res.json({ received: true, ...outcome });
  });

  // Order tracking requires matching order number + email to prevent enumeration
  app.post('/api/orders/track', trackingLimiter, (req, res) => {
    const schema = z.object({
      orderNumber: z.string().trim().min(4).max(40),
      email: z.string().trim().email().max(160),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Please enter a valid order number and email address.',
        requestId: req.requestId,
      });
      return;
    }
    const order = trackOrderByNumberAndEmail(
      getDb(),
      parsed.data.orderNumber,
      parsed.data.email,
    );
    if (!order) {
      res.status(404).json({
        error: 'No order matched that order number and email address.',
        requestId: req.requestId,
      });
      return;
    }
    res.json({ order });
  });

  app.get('/api/orders', requireAuth, (req, res) => {
    res.json({ orders: listOrdersForCustomer(getDb(), req.customer!.id) });
  });

  app.get('/api/orders/:orderNumber', requireAuth, (req, res) => {
    const order = getOrderByNumberForCustomer(
      getDb(),
      req.params.orderNumber,
      req.customer!.id,
    );
    if (!order) {
      res.status(404).json({ error: 'Order not found.', requestId: req.requestId });
      return;
    }
    res.json({ order });
  });

  app.post('/api/orders/:orderNumber/cancel', requireAuth, (req, res) => {
    const schema = z.object({ reason: z.string().trim().max(240).optional() });
    const parsed = schema.safeParse(req.body || {});
    const result = cancelOrderForCustomer(
      getDb(),
      req.params.orderNumber,
      req.customer!.id,
      parsed.success ? parsed.data.reason : undefined,
    );
    if (!result.ok) {
      res.status(result.status).json({ error: result.error, requestId: req.requestId });
      return;
    }
    res.json({ order: result.order });
  });

  // ---- Returns & Refunds ----
  app.get('/api/returns', requireAuth, (req, res) => {
    res.json({ returns: listReturnsForCustomer(getDb(), req.customer!.id) });
  });

  app.post('/api/returns', requireAuth, async (req, res) => {
    const schema = z.object({
      orderNumber: z.string().trim().min(4).max(40),
      reason: z.string().trim().min(3).max(160),
      explanation: z.string().trim().max(1500).default(''),
      items: z
        .array(
          z.object({
            orderItemId: z.number().int().positive(),
            quantity: z.number().int().min(1).max(20),
          }),
        )
        .min(1)
        .max(20),
      evidenceDataUrls: z.array(z.string().max(4_500_000)).max(3).optional(),
      idempotencyKey: z.string().trim().min(8).max(128),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Please select an eligible order, item(s), and return reason.',
        requestId: req.requestId,
      });
      return;
    }

    const result = await createReturnRequest(getDb(), {
      customerId: req.customer!.id,
      customerName: req.customer!.fullName,
      customerEmail: req.customer!.email,
      ...parsed.data,
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error, requestId: req.requestId });
      return;
    }

    res.status(result.deduplicated ? 200 : 201).json({
      returnRequest: result.returnRequest,
      deduplicated: result.deduplicated,
    });
  });

  app.get('/api/returns/:id/evidence/:filename', requireAuth, (req, res) => {
    const returnId = Number(req.params.id);
    if (!Number.isInteger(returnId) || returnId <= 0) {
      res.status(400).json({ error: 'Invalid return ID.' });
      return;
    }
    const found = getReturnRequestById(getDb(), returnId, req.customer!.id);
    if (!found || !found.evidenceFiles.includes(req.params.filename)) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    const safePath = resolveSafeEvidencePath(req.params.filename);
    if (!safePath) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(safePath);
  });

  // ---- Contact Form (with honeypot, rate limiting & duplicate protection) ----
  app.post('/api/contact', contactLimiter, async (req, res) => {
    const schema = z.object({
      name: z.string().trim().min(2).max(120),
      email: z.string().trim().email().max(160),
      phone: z.string().trim().max(32).optional().default(''),
      subject: z.string().trim().min(3).max(160),
      message: z.string().trim().min(10).max(3000),
      website: z.string().max(200).optional().default(''), // honeypot field
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Please fill in all required fields (message must be at least 10 characters).',
        requestId: req.requestId,
      });
      return;
    }

    // Honeypot triggered — silently pretend success to deter automated bots
    if (parsed.data.website.trim().length > 0) {
      res.status(200).json({
        ok: true,
        message:
          'Thank you for contacting us. We have received your message and our support team will reach out to you within 1–3 working days.',
      });
      return;
    }

    const db = getDb();
    const contentHash = hashToken(
      `${parsed.data.email.toLowerCase()}|${parsed.data.subject.toLowerCase()}|${parsed.data.message.trim().toLowerCase()}`,
    );
    const duplicate = db
      .prepare(
        "SELECT id FROM contact_messages WHERE content_hash = ? AND created_at >= datetime('now', '-10 minutes') LIMIT 1",
      )
      .get(contentHash) as { id: number } | undefined;

    if (duplicate) {
      res.status(409).json({
        error: 'We have already received this message recently. Our team will respond within 1–3 working days.',
        requestId: req.requestId,
      });
      return;
    }

    const info = db
      .prepare(`
        INSERT INTO contact_messages (name, email, phone, subject, message, content_hash, ip_hash, user_agent)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        parsed.data.name,
        parsed.data.email.toLowerCase(),
        parsed.data.phone || null,
        parsed.data.subject,
        parsed.data.message,
        contentHash,
        hashIp(req.ip || 'unknown'),
        (req.headers['user-agent'] || '').toString().slice(0, 255),
      );
    const messageId = Number(info.lastInsertRowid);

    await dispatchIdempotentEmail(
      db,
      buildContactAcknowledgementEmail({
        messageId,
        recipientEmail: parsed.data.email,
        name: parsed.data.name,
        subject: parsed.data.subject,
      }),
    ).catch(() => {});

    res.status(201).json({
      ok: true,
      message:
        'Thank you for contacting us. We have received your message and our support team will reach out to you within 1–3 working days.',
    });
  });

  // ---- Newsletter ----
  app.post('/api/newsletter', contactLimiter, (req, res) => {
    const schema = z.object({ email: z.string().trim().email().max(160) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid email address.', requestId: req.requestId });
      return;
    }
    const db = getDb();
    db.prepare(
      "INSERT INTO newsletter_subscribers (email, status) VALUES (?, 'subscribed') ON CONFLICT(email) DO UPDATE SET status = 'subscribed'",
    ).run(parsed.data.email.toLowerCase());
    res.json({ ok: true, message: 'Thank you for subscribing to seasonal dispatches.' });
  });

  // Unknown API routes return clean JSON 404 (never fall through to HTML)
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Centralized safe error handler
  app.use((err: Error, req: Request, res: Response, _next: NextFunction) => {
    console.error(`[${req.requestId || 'req'}] Unhandled server error:`, err.message);
    if (res.headersSent) return;
    res.status(500).json({
      error: 'An unexpected error occurred. Please try again later.',
      requestId: req.requestId,
    });
  });

  return app;
}

async function startServer() {
  const app = createApp();

  if (!config.isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { maxAge: '1d', index: false }));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(config.port, '0.0.0.0', () => {
    console.log(`Alder & Moss storefront listening on port ${config.port}`);
  });
}

// Allow direct execution and clean import in automated tests
const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);

if (isMainModule) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
