# CONTEXT.md — Current Project State

## Project Objective
Generalized, easy-to-customize customer-facing e-commerce storefront (default sample brand: **Northfield Goods**) covering multi-category retail (`Apparel`, `Accessories`, `Tech & Home`), with centralized configuration, Cash on Delivery checkout, modular Safepay adapter (disabled until configured), persistent auth, server-validated cart/orders/returns, and technical SEO — with NO admin dashboard.

## Completed Modules
- **Centralized Store Blueprint (`store.config.ts`):** Brand name, tagline, hero, value highlights, story/about, footer copy, FAQs, and default pricing/shipping/return rules. All overridable via environment variables.
- **Editable Catalog Blueprint (`server/db/catalog.data.ts` + `npm run reset-catalog`):** 3 universal departments (`apparel`, `accessories`, `tech-home`), 6 subcategories, 9 sample products with studio imagery (`src/assets/images/*`), variants, specs, and 2 coupons (`WELCOME10`, `SAVE20`). Safe auto-migration upgrades legacy ceramics sample data when zero orders exist.
- **Dynamic Storefront SPA (`src/`):** Header nav, mobile menu, homepage category grid, catalog sidebar, footer links, FAQs, About, Contact, and Policy pages all render dynamically from `storeConfig` and `/api/categories`.
- **Backend Services (`server/services/`):** Pricing engine (integer minor units), scrypt auth & 30-day sessions, catalog queries, cart persistence & merge, atomic order placement & stock restoration, modular Safepay payment provider & webhook deduplication, return lifecycle & safe evidence uploads, idempotent email service.

## Awaiting External Configuration (Optional)
- **Email delivery:** `EMAIL_FROM` defaults to `onboarding@resend.dev` for Resend dev/testing only. Set `EMAIL_API_KEY` and verify a custom domain sender before emailing arbitrary customer addresses.
- **Safepay online payments:** Disabled (`PAYMENT_PROVIDER=disabled`) while Cash on Delivery stays active. Configure `PAYMENT_PROVIDER=safepay`, `SAFEPAY_ENV`, `SAFEPAY_API_KEY`, `SAFEPAY_SECRET_KEY`, and `SAFEPAY_WEBHOOK_SECRET` when ready.
- **Support email:** `SUPPORT_EMAIL` defaults to `haldenstudio.akh@gmail.com` and is displayed on Contact Us and the website footer.
