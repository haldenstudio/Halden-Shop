# AGENTS.md — Northfield Goods Generalized Storefront

## Project Scope
Generalized, easy-to-customize customer-facing e-commerce storefront and supporting backend API (default sample brand: **Northfield Goods**).
**Hard restriction:** Do NOT add an admin dashboard, admin login, `/admin` routes, or admin management pages.

## Easy Customization Files
- `store.config.ts` — Single source of truth for store name, tagline, SEO title/description, hero banner, value highlights, brand story, footer copy, FAQs, and default pricing/shipping/return values.
- `server/db/catalog.data.ts` — Easy-to-edit catalog blueprint for departments, subcategories, products, variants, images, and coupons. Run `npm run reset-catalog` to reload cleanly when no customer orders exist yet.

## Technology Stack
- **Frontend:** React 19, Vite 8, React Router v7, Tailwind CSS v4, Lucide icons, TypeScript.
- **Backend:** Express 4 (`server.ts`) mounting Vite middleware in development and serving `dist/` in production.
- **Database:** SQLite via `better-sqlite3` (`PRAGMA foreign_keys = ON`, `journal_mode = WAL`). Default path `./data/storefront.db` (configurable via `DATABASE_URL`).
- **Validation & Security:** `zod`, `helmet`, `cookie-parser`, Node `crypto` (`scrypt`, `timingSafeEqual`, `sha256` token hashing, HMAC webhook verification).

## Directory Structure
- `store.config.ts` — Centralized branding, copy, FAQ, and pricing defaults.
- `server.ts` — Express server entry point, security middleware, SEO endpoints (`/robots.txt`, `/sitemap.xml`), all customer REST API routes (`/api/store/config` serves `branding`).
- `server/config.ts` — Runtime env loader reading defaults from `store.config.ts`.
- `server/db/index.ts` — SQLite connection, schema migrations, foreign keys, indexes, and constraints.
- `server/db/catalog.data.ts` — Editable departments (`apparel`, `accessories`, `tech-home`), subcategories, 9 sample products, and 2 coupons (`WELCOME10`, `SAVE20`).
- `server/db/seed.ts` — Idempotent catalog seed + safe auto-upgrade when legacy sample categories exist with zero orders.
- `server/db/reset-catalog.ts` — CLI helper (`npm run reset-catalog`).
- `server/middleware/security.ts` — Request IDs, persistent session resolution, `requireAuth`, CSRF origin guard, sliding-window rate limiters.
- `server/services/` — Modular business logic (`auth.ts`, `catalog.ts`, `pricing.ts`, `cart.ts`, `orders.ts`, `payments.ts`, `returns.ts`, `email.ts`).
- `src/` — Customer-facing React SPA with dynamic header, mobile drawer, homepage, footer, and policy copy driven by `storeConfig` and `/api/categories`.
- `tests/storefront.test.ts` — Node test runner unit & integration suite.

## Coding & Security Conventions
- Never trust client-side prices, discounts, shipping, or totals.
- Use integer minor currency units (`*_cents`) for all money arithmetic.
- Always use parameterized SQL queries (`?` placeholders).
- Never store passwords or session tokens in `localStorage`.
- Maintain customer ownership checks (`WHERE customer_id = ?`) on all protected order/return endpoints.
- Keep `AGENTS.md`, `GEMINI.md`, and `CONTEXT.md` synchronized with actual source code.

## Commands
- `npm run dev` — Start full-stack dev server (`tsx server.ts`) on port 3000.
- `npm run reset-catalog` — Reload catalog data from `server/db/catalog.data.ts` (when zero orders exist).
- `npm run build` — Build frontend (`vite build`) and bundle backend (`server.js`).
- `npm start` — Run production bundle (`node server.js`).
- `npm run lint` — TypeScript typecheck (`tsc --noEmit`).
- `npm test` — Run automated tests (`node --import tsx --test tests/*.test.ts`).
