# GEMINI.md — Northfield Goods Generalized Storefront

## Project Overview
Production-oriented, generalized customer-facing e-commerce storefront (default sample brand: **Northfield Goods** with multi-category apparel, accessories, and tech/home catalog). Built so the owner can customize branding and products in two files (`store.config.ts` and `server/db/catalog.data.ts`). Strictly excludes any admin dashboard or admin-facing routes.

## Core Architecture
- Single Express server (`server.ts`) serves REST API endpoints (`/api/*`), SEO endpoints (`/robots.txt`, `/sitemap.xml`), and the React + Vite SPA.
- Navigation links in the header, mobile menu, homepage department cards, catalog sidebar, and footer are all dynamically generated from `/api/categories`.
- Branding, hero copy, value bar, brand overview story, FAQs, announcement bar, and default shipping/return rules are served dynamically from `store.config.ts` (with environment variable overrides).
- Normalized relational SQLite database (`better-sqlite3`) with foreign keys, unique constraints, indexes, and transactional mutations.

## Key Integrations & Status
- **Cash on Delivery (COD):** Active and default at checkout; unpaid COD orders have `amount_paid_cents = 0` and are excluded from `revenue_ledger`.
- **Safepay Prepaid Payments:** Modular `SafepayPaymentProvider` adapter implemented with server-side `verifyPayment()`, HMAC-SHA256 webhook verification (`x-sfpy-signature`), and duplicate event prevention. Online payments remain disabled until `PAYMENT_PROVIDER=safepay`, `SAFEPAY_API_KEY`, `SAFEPAY_SECRET_KEY`, and `SAFEPAY_WEBHOOK_SECRET` are configured.
- **Email Service:** Replaceable provider interface with Resend HTTP adapter and HTML/plain-text templates; DB `UNIQUE(idempotency_key)` strictly enforces one-time return acknowledgements. `EMAIL_FROM` defaults to `onboarding@resend.dev` for development testing only. `SUPPORT_EMAIL` defaults to `haldenstudio.akh@gmail.com`.

## Non-Negotiable Restrictions
1. No admin dashboard, login, or management routes.
2. No hardcoded products or niche category links in UI components.
3. No fake/simulated prepaid payment success.
4. No real secrets or `.env` files committed.
5. No duplicate return acknowledgement emails.
6. Customers authenticate once per 30-day persistent session and stay logged in across refreshes.
