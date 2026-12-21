import type Database from 'better-sqlite3';
import { config } from '../config.ts';
import {
  LEGACY_SAMPLE_CATEGORY_SLUGS,
  STORE_CATEGORIES,
  STORE_COUPONS,
  STORE_PRODUCTS,
} from './catalog.data.ts';

function upsertDefaultSettings(db: Database.Database): void {
  const insertSetting = db.prepare(
    'INSERT OR IGNORE INTO store_settings (key, value_json) VALUES (?, ?)',
  );
  const defaults: Array<[string, unknown]> = [
    ['currency', config.currency],
    ['free_shipping_threshold_cents', config.pricingDefaults.freeShippingThresholdCents],
    ['standard_shipping_cents', config.pricingDefaults.standardShippingCents],
    ['tax_rate_bps', config.pricingDefaults.taxRateBps],
    ['return_window_days', config.pricingDefaults.returnWindowDays],
    ['cod_enabled', config.pricingDefaults.codEnabled],
    ['announcement_bar', config.announcement],
  ];
  for (const [k, v] of defaults) {
    insertSetting.run(k, JSON.stringify(v));
  }
}

function insertCatalogRecords(db: Database.Database): {
  categories: number;
  products: number;
  coupons: number;
} {
  const insertCategory = db.prepare(`
    INSERT INTO categories (parent_id, name, slug, description, image_url, sort_order, seo_title, seo_description)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const categoryIds = new Map<string, number>();

  // First pass: top-level departments
  for (const cat of STORE_CATEGORIES.filter((c) => !c.parentKey)) {
    const id = Number(
      insertCategory.run(
        null,
        cat.name,
        cat.slug,
        cat.description,
        cat.imageUrl,
        cat.sortOrder,
        cat.seoTitle || `${cat.name} — ${config.storeName}`,
        cat.seoDescription || cat.description,
      ).lastInsertRowid,
    );
    categoryIds.set(cat.key, id);
  }

  // Second pass: subcategories
  for (const cat of STORE_CATEGORIES.filter((c) => c.parentKey)) {
    const parentId = cat.parentKey ? categoryIds.get(cat.parentKey) ?? null : null;
    const id = Number(
      insertCategory.run(
        parentId,
        cat.name,
        cat.slug,
        cat.description,
        cat.imageUrl,
        cat.sortOrder,
        cat.seoTitle || `${cat.name} — ${config.storeName}`,
        cat.seoDescription || cat.description,
      ).lastInsertRowid,
    );
    categoryIds.set(cat.key, id);
  }

  const insertProduct = db.prepare(`
    INSERT INTO products (
      sku, name, slug, short_description, description,
      category_id, subcategory_id, price_cents, sale_price_cents,
      stock_quantity, is_featured, is_published, weight_grams,
      dimensions, specifications_json, seo_title, seo_description
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)
  `);

  const insertImage = db.prepare(`
    INSERT INTO product_images (product_id, url, alt_text, is_primary, sort_order)
    VALUES (?, ?, ?, ?, ?)
  `);

  const insertVariant = db.prepare(`
    INSERT INTO product_variants (
      product_id, sku, name, size, color, price_cents_override, sale_price_cents_override, stock_quantity
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const p of STORE_PRODUCTS) {
    const categoryId = categoryIds.get(p.categoryKey);
    if (!categoryId) {
      throw new Error(`Unknown categoryKey "${p.categoryKey}" for product "${p.sku}"`);
    }
    const subcategoryId = p.subcategoryKey ? categoryIds.get(p.subcategoryKey) ?? null : null;

    const productId = Number(
      insertProduct.run(
        p.sku,
        p.name,
        p.slug,
        p.short,
        p.description,
        categoryId,
        subcategoryId,
        p.price,
        p.salePrice,
        p.stock,
        p.featured ? 1 : 0,
        p.weightGrams,
        p.dimensions,
        JSON.stringify(p.specs),
        `${p.name} — ${config.storeName}`,
        p.short,
      ).lastInsertRowid,
    );

    p.images.forEach((img, idx) => {
      insertImage.run(productId, img.url, img.alt, idx === 0 ? 1 : 0, idx);
    });

    for (const v of p.variants) {
      insertVariant.run(
        productId,
        v.sku,
        v.name,
        v.size,
        v.color,
        v.priceOverride,
        v.saleOverride,
        v.stock,
      );
    }
  }

  const insertCoupon = db.prepare(`
    INSERT OR IGNORE INTO coupons (code, description, discount_type, discount_value, min_subtotal_cents, max_discount_cents, usage_limit, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1)
  `);

  for (const c of STORE_COUPONS) {
    insertCoupon.run(
      c.code,
      c.description,
      c.discountType,
      c.discountValue,
      c.minSubtotalCents,
      c.maxDiscountCents,
      c.usageLimit,
    );
  }

  return {
    categories: STORE_CATEGORIES.length,
    products: STORE_PRODUCTS.length,
    coupons: STORE_COUPONS.length,
  };
}

/**
 * Safely replaces catalog categories, products, variants, images, and coupons
 * from server/db/catalog.data.ts when no customer orders exist yet.
 */
export function resetCatalogData(db: Database.Database): {
  skippedBecauseOrdersExist: boolean;
  orderCount: number;
  categories: number;
  products: number;
  coupons: number;
} {
  const orderCount = (
    db.prepare('SELECT COUNT(*) AS count FROM orders').get() as { count: number }
  ).count;

  if (orderCount > 0) {
    return {
      skippedBecauseOrdersExist: true,
      orderCount,
      categories: 0,
      products: 0,
      coupons: 0,
    };
  }

  let counts = { categories: 0, products: 0, coupons: 0 };
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM cart_items').run();
    db.prepare('DELETE FROM product_variants').run();
    db.prepare('DELETE FROM product_images').run();
    db.prepare('DELETE FROM products').run();
    db.prepare('DELETE FROM categories').run();
    db.prepare('DELETE FROM coupons').run();
    db.prepare(
      'INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES (?, ?, datetime(\'now\'))',
    ).run('announcement_bar', JSON.stringify(config.announcement));
    counts = insertCatalogRecords(db);
  });
  tx();

  return {
    skippedBecauseOrdersExist: false,
    orderCount: 0,
    ...counts,
  };
}

function isLegacyCeramicsCatalog(db: Database.Database): boolean {
  const rows = db
    .prepare('SELECT slug FROM categories WHERE parent_id IS NULL')
    .all() as Array<{ slug: string }>;
  if (rows.length === 0) return false;
  return rows.every((r) => LEGACY_SAMPLE_CATEGORY_SLUGS.includes(r.slug));
}

export function seedDatabase(db: Database.Database): void {
  upsertDefaultSettings(db);

  const categoryCount = (
    db.prepare('SELECT COUNT(*) AS count FROM categories').get() as { count: number }
  ).count;

  if (categoryCount > 0) {
    // One-time safe upgrade if the DB still contains the old ceramics demo catalog with zero orders
    if (isLegacyCeramicsCatalog(db)) {
      resetCatalogData(db);
    }
    return;
  }

  const seedTx = db.transaction(() => {
    insertCatalogRecords(db);
  });

  seedTx();
}
