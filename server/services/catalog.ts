import type Database from 'better-sqlite3';

export interface CategorySummary {
  id: number;
  parentId: number | null;
  name: string;
  slug: string;
  description: string;
  imageUrl: string | null;
  sortOrder: number;
  seoTitle: string | null;
  seoDescription: string | null;
  productCount: number;
  subcategories?: CategorySummary[];
}

export interface ProductCard {
  id: number;
  sku: string;
  name: string;
  slug: string;
  shortDescription: string;
  categoryId: number;
  categoryName: string;
  categorySlug: string;
  subcategoryId: number | null;
  subcategoryName: string | null;
  subcategorySlug: string | null;
  priceCents: number;
  salePriceCents: number | null;
  effectivePriceCents: number;
  discountPercent: number | null;
  stockQuantity: number;
  inStock: boolean;
  isFeatured: boolean;
  primaryImage: string | null;
  primaryImageAlt: string;
  totalUnitsSold: number;
}

export interface ProductDetail extends ProductCard {
  description: string;
  weightGrams: number | null;
  dimensions: string | null;
  specifications: Record<string, string>;
  seoTitle: string | null;
  seoDescription: string | null;
  images: Array<{ id: number; url: string; altText: string; isPrimary: boolean }>;
  variants: Array<{
    id: number;
    sku: string;
    name: string;
    size: string | null;
    color: string | null;
    priceCents: number;
    salePriceCents: number | null;
    effectivePriceCents: number;
    stockQuantity: number;
    inStock: boolean;
  }>;
  relatedProducts: ProductCard[];
}

export function listCategories(db: Database.Database): CategorySummary[] {
  const rows = db
    .prepare(`
      SELECT
        c.*,
        (
          SELECT COUNT(*)
          FROM products p
          WHERE p.is_published = 1 AND (p.category_id = c.id OR p.subcategory_id = c.id)
        ) AS product_count
      FROM categories c
      ORDER BY c.sort_order ASC, c.name ASC
    `)
    .all() as Array<Record<string, unknown>>;

  const mapped: CategorySummary[] = rows.map((r) => ({
    id: Number(r.id),
    parentId: r.parent_id === null ? null : Number(r.parent_id),
    name: String(r.name),
    slug: String(r.slug),
    description: String(r.description || ''),
    imageUrl: r.image_url ? String(r.image_url) : null,
    sortOrder: Number(r.sort_order),
    seoTitle: r.seo_title ? String(r.seo_title) : null,
    seoDescription: r.seo_description ? String(r.seo_description) : null,
    productCount: Number(r.product_count || 0),
  }));

  const top = mapped.filter((c) => c.parentId === null);
  return top.map((parent) => ({
    ...parent,
    subcategories: mapped.filter((child) => child.parentId === parent.id),
  }));
}

export function getCategoryBySlug(
  db: Database.Database,
  slug: string,
): { category: CategorySummary; parent: CategorySummary | null } | null {
  const allFlat = db
    .prepare(`
      SELECT c.*,
        (SELECT COUNT(*) FROM products p WHERE p.is_published = 1 AND (p.category_id = c.id OR p.subcategory_id = c.id)) AS product_count
      FROM categories c
    `)
    .all() as Array<Record<string, unknown>>;

  const mapRow = (r: Record<string, unknown>): CategorySummary => ({
    id: Number(r.id),
    parentId: r.parent_id === null ? null : Number(r.parent_id),
    name: String(r.name),
    slug: String(r.slug),
    description: String(r.description || ''),
    imageUrl: r.image_url ? String(r.image_url) : null,
    sortOrder: Number(r.sort_order),
    seoTitle: r.seo_title ? String(r.seo_title) : null,
    seoDescription: r.seo_description ? String(r.seo_description) : null,
    productCount: Number(r.product_count || 0),
  });

  const match = allFlat.find((r) => String(r.slug) === slug);
  if (!match) return null;

  const category = mapRow(match);
  category.subcategories = allFlat
    .filter((r) => r.parent_id !== null && Number(r.parent_id) === category.id)
    .map(mapRow);

  const parentRow =
    category.parentId !== null
      ? allFlat.find((r) => Number(r.id) === category.parentId)
      : undefined;

  return {
    category,
    parent: parentRow ? mapRow(parentRow) : null,
  };
}

function mapProductCard(row: Record<string, unknown>): ProductCard {
  const priceCents = Number(row.price_cents);
  const salePriceCents =
    row.sale_price_cents === null || row.sale_price_cents === undefined
      ? null
      : Number(row.sale_price_cents);
  const effectivePriceCents =
    salePriceCents !== null && salePriceCents < priceCents ? salePriceCents : priceCents;
  const discountPercent =
    salePriceCents !== null && salePriceCents < priceCents
      ? Math.round(((priceCents - salePriceCents) / priceCents) * 100)
      : null;

  return {
    id: Number(row.id),
    sku: String(row.sku),
    name: String(row.name),
    slug: String(row.slug),
    shortDescription: String(row.short_description),
    categoryId: Number(row.category_id),
    categoryName: String(row.category_name),
    categorySlug: String(row.category_slug),
    subcategoryId: row.subcategory_id === null ? null : Number(row.subcategory_id),
    subcategoryName: row.subcategory_name ? String(row.subcategory_name) : null,
    subcategorySlug: row.subcategory_slug ? String(row.subcategory_slug) : null,
    priceCents,
    salePriceCents,
    effectivePriceCents,
    discountPercent,
    stockQuantity: Number(row.stock_quantity),
    inStock: Number(row.stock_quantity) > 0,
    isFeatured: Number(row.is_featured) === 1,
    primaryImage: row.primary_image ? String(row.primary_image) : null,
    primaryImageAlt: String(row.primary_image_alt || row.name),
    totalUnitsSold: Number(row.units_sold || 0),
  };
}

const PRODUCT_SELECT_BASE = `
  SELECT
    p.*,
    c.name AS category_name,
    c.slug AS category_slug,
    sc.name AS subcategory_name,
    sc.slug AS subcategory_slug,
    (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC, pi.sort_order ASC LIMIT 1) AS primary_image,
    (SELECT alt_text FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC, pi.sort_order ASC LIMIT 1) AS primary_image_alt,
    COALESCE((
      SELECT SUM(oi.quantity)
      FROM order_items oi
      JOIN orders o ON o.id = oi.order_id
      WHERE oi.product_id = p.id AND o.order_status NOT IN ('cancelled', 'failed')
    ), 0) AS units_sold
  FROM products p
  JOIN categories c ON c.id = p.category_id
  LEFT JOIN categories sc ON sc.id = p.subcategory_id
`;

export interface ProductQueryParams {
  q?: string;
  category?: string;
  minPriceCents?: number;
  maxPriceCents?: number;
  inStockOnly?: boolean;
  featured?: boolean;
  sort?: 'featured' | 'newest' | 'price_asc' | 'price_desc' | 'best_selling';
  page?: number;
  limit?: number;
}

export function queryProducts(db: Database.Database, params: ProductQueryParams) {
  const conditions: string[] = ['p.is_published = 1'];
  const values: Array<string | number> = [];

  if (params.q && params.q.trim()) {
    const like = `%${params.q.trim().toLowerCase()}%`;
    conditions.push(
      '(LOWER(p.name) LIKE ? OR LOWER(p.short_description) LIKE ? OR LOWER(p.description) LIKE ? OR LOWER(p.sku) LIKE ? OR LOWER(c.name) LIKE ? OR LOWER(p.specifications_json) LIKE ?)',
    );
    values.push(like, like, like, like, like, like);
  }

  if (params.category && params.category.trim()) {
    const slug = params.category.trim().toLowerCase();
    conditions.push('(LOWER(c.slug) = ? OR LOWER(sc.slug) = ?)');
    values.push(slug, slug);
  }

  if (typeof params.minPriceCents === 'number' && Number.isFinite(params.minPriceCents)) {
    conditions.push('COALESCE(p.sale_price_cents, p.price_cents) >= ?');
    values.push(Math.max(0, Math.round(params.minPriceCents)));
  }

  if (typeof params.maxPriceCents === 'number' && Number.isFinite(params.maxPriceCents)) {
    conditions.push('COALESCE(p.sale_price_cents, p.price_cents) <= ?');
    values.push(Math.max(0, Math.round(params.maxPriceCents)));
  }

  if (params.inStockOnly) {
    conditions.push('p.stock_quantity > 0');
  }

  if (params.featured) {
    conditions.push('p.is_featured = 1');
  }

  const whereClause = conditions.join(' AND ');

  let orderBy = 'p.is_featured DESC, p.created_at DESC, p.id DESC';
  switch (params.sort) {
    case 'newest':
      orderBy = 'p.created_at DESC, p.id DESC';
      break;
    case 'price_asc':
      orderBy = 'COALESCE(p.sale_price_cents, p.price_cents) ASC, p.id DESC';
      break;
    case 'price_desc':
      orderBy = 'COALESCE(p.sale_price_cents, p.price_cents) DESC, p.id DESC';
      break;
    case 'best_selling':
      orderBy = 'units_sold DESC, p.is_featured DESC, p.id DESC';
      break;
    default:
      orderBy = 'p.is_featured DESC, p.id ASC';
  }

  const page = Math.max(1, Math.floor(params.page || 1));
  const limit = Math.min(48, Math.max(1, Math.floor(params.limit || 12)));
  const offset = (page - 1) * limit;

  const countRow = db
    .prepare(
      `SELECT COUNT(*) AS total FROM products p JOIN categories c ON c.id = p.category_id LEFT JOIN categories sc ON sc.id = p.subcategory_id WHERE ${whereClause}`,
    )
    .get(...values) as { total: number };

  const rows = db
    .prepare(`${PRODUCT_SELECT_BASE} WHERE ${whereClause} ORDER BY ${orderBy} LIMIT ? OFFSET ?`)
    .all(...values, limit, offset) as Array<Record<string, unknown>>;

  const hasSalesData = rows.some((r) => Number(r.units_sold || 0) > 0);

  return {
    items: rows.map(mapProductCard),
    total: Number(countRow.total),
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(Number(countRow.total) / limit)),
    hasSalesData,
  };
}

export function getProductBySlug(db: Database.Database, slug: string): ProductDetail | null {
  const row = db
    .prepare(`${PRODUCT_SELECT_BASE} WHERE p.slug = ? AND p.is_published = 1`)
    .get(slug) as Record<string, unknown> | undefined;
  if (!row) return null;

  const base = mapProductCard(row);
  const images = db
    .prepare(
      'SELECT id, url, alt_text, is_primary FROM product_images WHERE product_id = ? ORDER BY is_primary DESC, sort_order ASC',
    )
    .all(base.id) as Array<{ id: number; url: string; alt_text: string; is_primary: number }>;

  const variantsRaw = db
    .prepare(
      'SELECT * FROM product_variants WHERE product_id = ? AND is_active = 1 ORDER BY id ASC',
    )
    .all(base.id) as Array<Record<string, unknown>>;

  let specifications: Record<string, string> = {};
  try {
    const parsed = JSON.parse(String(row.specifications_json || '{}'));
    if (parsed && typeof parsed === 'object') {
      specifications = parsed as Record<string, string>;
    }
  } catch {
    specifications = {};
  }

  const relatedRows = db
    .prepare(
      `${PRODUCT_SELECT_BASE} WHERE p.is_published = 1 AND p.id != ? AND p.category_id = ? ORDER BY p.is_featured DESC, p.id ASC LIMIT 3`,
    )
    .all(base.id, base.categoryId) as Array<Record<string, unknown>>;

  return {
    ...base,
    description: String(row.description),
    weightGrams: row.weight_grams === null ? null : Number(row.weight_grams),
    dimensions: row.dimensions ? String(row.dimensions) : null,
    specifications,
    seoTitle: row.seo_title ? String(row.seo_title) : null,
    seoDescription: row.seo_description ? String(row.seo_description) : null,
    images: images.map((img) => ({
      id: img.id,
      url: img.url,
      altText: img.alt_text,
      isPrimary: img.is_primary === 1,
    })),
    variants: variantsRaw.map((v) => {
      const priceCents =
        v.price_cents_override === null ? base.priceCents : Number(v.price_cents_override);
      const salePriceCents =
        v.price_cents_override !== null
          ? v.sale_price_cents_override === null
            ? null
            : Number(v.sale_price_cents_override)
          : v.sale_price_cents_override === null
            ? base.salePriceCents
            : Number(v.sale_price_cents_override);
      const effectivePriceCents =
        salePriceCents !== null && salePriceCents < priceCents ? salePriceCents : priceCents;
      const stockQuantity = Number(v.stock_quantity);
      return {
        id: Number(v.id),
        sku: String(v.sku),
        name: String(v.name),
        size: v.size ? String(v.size) : null,
        color: v.color ? String(v.color) : null,
        priceCents,
        salePriceCents,
        effectivePriceCents,
        stockQuantity,
        inStock: stockQuantity > 0,
      };
    }),
    relatedProducts: relatedRows.map(mapProductCard),
  };
}
