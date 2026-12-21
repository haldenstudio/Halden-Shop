# Northfield Goods — Generalized E-Commerce Storefront

A flexible, full-stack, customer-facing e-commerce storefront built with React, Vite, Tailwind CSS, Express, and SQLite (`better-sqlite3`). Designed so you can sell **any product category** (apparel, accessories, electronics, beauty, home goods, etc.) and swap branding or inventory from just two files.

Strictly scoped to the customer storefront with **no admin dashboard**.

## Customize Your Store in 3 Easy Steps

1. **Brand, Copy, Pricing & FAQs** → Edit `store.config.ts`
   - Change `storeName`, `hero` headline/image, `values`, `story` / About section, `footer`, `faqs`, `currency`, `freeShippingThresholdCents`, `standardShippingCents`, `taxRateBps`, `returnWindowDays`, and `supportEmail`.
   - You can also override `STORE_NAME`, `SUPPORT_EMAIL`, `DEFAULT_CURRENCY`, and pricing values via environment variables (`.env.example`).
2. **Categories, Products & Coupons** → Edit `server/db/catalog.data.ts`
   - Replace `STORE_CATEGORIES`, `STORE_PRODUCTS`, and `STORE_COUPONS` with your real catalog.
   - **All navigation menus** (desktop header, mobile drawer, homepage category cards, catalog sidebar, and footer links) update automatically from your categories.
3. **Reload Catalog** → Run:
   ```bash
   npm run reset-catalog
   ```
   *(Safely refreshes catalog data when no customer orders exist yet.)*

## Quick Start

```bash
npm install
npm run dev            # Starts Express + Vite dev server on http://localhost:3000
npm run reset-catalog  # Reloads categories/products/coupons from server/db/catalog.data.ts
npm test               # Runs automated unit & integration tests
npm run lint           # Runs TypeScript check (tsc --noEmit)
npm run build          # Builds client (dist/) and server bundle (server.js)
npm start              # Runs production server (node server.js)
```

## Environment Variables

Configure via deployment environment / Secrets panel (see `.env.example` for placeholders):

| Variable | Required | Purpose |
| --- | --- | --- |
| `APP_URL` | Recommended | Public base URL for canonical tags, `sitemap.xml`, and email links |
| `DATABASE_URL` | Optional | SQLite database file path (defaults to `./data/storefront.db`) |
| `SESSION_SECRET` | Recommended | Secret for HMAC operations (in-memory random fallback in dev) |
| `STORE_NAME` | Optional | Overrides `storeName` from `store.config.ts` |
| `DEFAULT_CURRENCY` | Optional | Currency code override (e.g. `USD`, `PKR`, `GBP`) |
| `FREE_SHIPPING_THRESHOLD_CENTS` | Optional | Minor currency units (e.g. `9500` = $95.00) |
| `STANDARD_SHIPPING_CENTS` | Optional | Flat shipping fee in minor units |
| `TAX_RATE_BPS` | Optional | Tax rate in basis points (`500` = 5%) |
| `RETURN_WINDOW_DAYS` | Optional | Eligible return window in days |
| `ANNOUNCEMENT_BAR` | Optional | Overrides top announcement bar copy |
| `SUPPORT_EMAIL` | Recommended | Displayed on Contact Us & footer (defaults to `haldenstudio.akh@gmail.com`) |
| `EMAIL_PROVIDER` | Optional | Defaults to `resend` |
| `EMAIL_API_KEY` | For live emails | Resend API key for transactional emails |
| `EMAIL_FROM` | For live emails | Defaults to `onboarding@resend.dev` (dev testing only — verify your own domain before sending to customers) |
| `PAYMENT_PROVIDER` | For Safepay | Defaults to `disabled`; set to `safepay` once real merchant credentials exist |
| `SAFEPAY_ENV` | For Safepay | `sandbox` or `production` |
| `SAFEPAY_API_KEY` | For Safepay | Merchant client key from Safepay |
| `SAFEPAY_SECRET_KEY` | For Safepay | Server-side merchant secret key |
| `SAFEPAY_WEBHOOK_SECRET` | For Safepay | HMAC-SHA256 signing secret for `x-sfpy-signature` verification |

## Seeded Discount Codes
- `WELCOME10` — 10% off orders over $50 (up to $40 discount).
- `SAVE20` — $20 off orders over $150.

## Backup & Recovery
- The SQLite database runs in WAL mode at `DATABASE_URL` (default `./data/storefront.db`). Use SQLite's online `.backup` API or snapshot the `data/` directory along with `uploads/returns/` on a regular schedule.
