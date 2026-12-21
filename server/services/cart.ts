import type Database from 'better-sqlite3';
import { calculateTotals, type TotalsBreakdown } from './pricing.ts';

export interface HydratedCartItem {
  id: number;
  productId: number;
  productSlug: string;
  productName: string;
  sku: string;
  variantId: number | null;
  variantName: string | null;
  imageUrl: string | null;
  quantity: number;
  availableStock: number;
  isAvailable: boolean;
  unitRegularPriceCents: number;
  unitPriceCents: number;
  lineTotalCents: number;
  priceChanged: boolean;
  previousPriceCents: number;
  warning: string | null;
}

export interface HydratedCart {
  id: number;
  items: HydratedCartItem[];
  totals: TotalsBreakdown;
  warnings: string[];
  canCheckout: boolean;
}

export function getOrCreateCart(
  db: Database.Database,
  owner: { customerId?: number; guestTokenHash?: string },
): { id: number; coupon_code: string | null } {
  if (owner.customerId) {
    const existing = db
      .prepare('SELECT id, coupon_code FROM carts WHERE customer_id = ?')
      .get(owner.customerId) as { id: number; coupon_code: string | null } | undefined;
    if (existing) return existing;
    const info = db
      .prepare('INSERT INTO carts (customer_id) VALUES (?)')
      .run(owner.customerId);
    return { id: Number(info.lastInsertRowid), coupon_code: null };
  }

  if (owner.guestTokenHash) {
    const existing = db
      .prepare('SELECT id, coupon_code FROM carts WHERE guest_token_hash = ?')
      .get(owner.guestTokenHash) as { id: number; coupon_code: string | null } | undefined;
    if (existing) return existing;
    const info = db
      .prepare('INSERT INTO carts (guest_token_hash) VALUES (?)')
      .run(owner.guestTokenHash);
    return { id: Number(info.lastInsertRowid), coupon_code: null };
  }

  throw new Error('Cart owner is required');
}

export function mergeGuestCartIntoCustomer(
  db: Database.Database,
  guestTokenHash: string,
  customerId: number,
): void {
  const tx = db.transaction(() => {
    const guestCart = db
      .prepare('SELECT id, coupon_code FROM carts WHERE guest_token_hash = ?')
      .get(guestTokenHash) as { id: number; coupon_code: string | null } | undefined;
    if (!guestCart) return;

    const customerCart = getOrCreateCart(db, { customerId });
    const guestItems = db
      .prepare(
        'SELECT product_id, variant_id, variant_key, quantity, price_snapshot_cents FROM cart_items WHERE cart_id = ?',
      )
      .all(guestCart.id) as Array<{
      product_id: number;
      variant_id: number | null;
      variant_key: string;
      quantity: number;
      price_snapshot_cents: number;
    }>;

    for (const item of guestItems) {
      const existing = db
        .prepare(
          'SELECT id, quantity FROM cart_items WHERE cart_id = ? AND product_id = ? AND variant_key = ?',
        )
        .get(customerCart.id, item.product_id, item.variant_key) as
        | { id: number; quantity: number }
        | undefined;
      if (existing) {
        const nextQty = Math.min(20, existing.quantity + item.quantity);
        db.prepare(
          "UPDATE cart_items SET quantity = ?, updated_at = datetime('now') WHERE id = ?",
        ).run(nextQty, existing.id);
      } else {
        db.prepare(
          'INSERT INTO cart_items (cart_id, product_id, variant_id, variant_key, quantity, price_snapshot_cents) VALUES (?, ?, ?, ?, ?, ?)',
        ).run(
          customerCart.id,
          item.product_id,
          item.variant_id,
          item.variant_key,
          item.quantity,
          item.price_snapshot_cents,
        );
      }
    }

    if (!customerCart.coupon_code && guestCart.coupon_code) {
      db.prepare('UPDATE carts SET coupon_code = ? WHERE id = ?').run(
        guestCart.coupon_code,
        customerCart.id,
      );
    }

    db.prepare('DELETE FROM carts WHERE id = ?').run(guestCart.id);
  });

  tx();
}

export function resolveUnitPricingAndStock(
  db: Database.Database,
  productId: number,
  variantId: number | null,
):
  | {
      ok: true;
      productName: string;
      productSlug: string;
      sku: string;
      variantName: string | null;
      imageUrl: string | null;
      regularUnitCents: number;
      effectiveUnitCents: number;
      availableStock: number;
      isPublished: boolean;
    }
  | { ok: false; error: string } {
  const product = db
    .prepare(`
      SELECT p.*,
        (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC, pi.sort_order ASC LIMIT 1) AS primary_image
      FROM products p
      WHERE p.id = ?
    `)
    .get(productId) as
    | {
        id: number;
        sku: string;
        name: string;
        slug: string;
        price_cents: number;
        sale_price_cents: number | null;
        stock_quantity: number;
        is_published: number;
        primary_image: string | null;
      }
    | undefined;

  if (!product) {
    return { ok: false, error: 'Product not found.' };
  }

  let regular = product.price_cents;
  let sale = product.sale_price_cents;
  let stock = product.stock_quantity;
  let sku = product.sku;
  let variantName: string | null = null;
  let isActive = true;

  if (variantId !== null) {
    const variant = db
      .prepare('SELECT * FROM product_variants WHERE id = ? AND product_id = ?')
      .get(variantId, productId) as
      | {
          id: number;
          sku: string;
          name: string;
          price_cents_override: number | null;
          sale_price_cents_override: number | null;
          stock_quantity: number;
          is_active: number;
        }
      | undefined;
    if (!variant) {
      return { ok: false, error: 'Selected variant is unavailable.' };
    }
    isActive = variant.is_active === 1;
    sku = variant.sku;
    variantName = variant.name;
    stock = variant.stock_quantity;
    if (variant.price_cents_override !== null) {
      regular = variant.price_cents_override;
      sale = variant.sale_price_cents_override;
    } else if (variant.sale_price_cents_override !== null) {
      sale = variant.sale_price_cents_override;
    }
  }

  const effective = sale !== null && sale < regular ? sale : regular;
  return {
    ok: true,
    productName: product.name,
    productSlug: product.slug,
    sku,
    variantName,
    imageUrl: product.primary_image,
    regularUnitCents: regular,
    effectiveUnitCents: effective,
    availableStock: stock,
    isPublished: product.is_published === 1 && isActive,
  };
}

export function hydrateCart(db: Database.Database, cartId: number): HydratedCart {
  const cartRow = db
    .prepare('SELECT id, coupon_code FROM carts WHERE id = ?')
    .get(cartId) as { id: number; coupon_code: string | null };

  const rawItems = db
    .prepare(
      'SELECT id, product_id, variant_id, quantity, price_snapshot_cents FROM cart_items WHERE cart_id = ? ORDER BY added_at ASC, id ASC',
    )
    .all(cartId) as Array<{
    id: number;
    product_id: number;
    variant_id: number | null;
    quantity: number;
    price_snapshot_cents: number;
  }>;

  const warnings: string[] = [];
  const items: HydratedCartItem[] = [];
  let canCheckout = rawItems.length > 0;

  for (const row of rawItems) {
    const resolved = resolveUnitPricingAndStock(db, row.product_id, row.variant_id);
    if (!resolved.ok) {
      warnings.push('An item in your cart is no longer available. Please remove it.');
      canCheckout = false;
      continue;
    }

    let warning: string | null = null;
    const isAvailable = resolved.isPublished && resolved.availableStock >= row.quantity;
    if (!resolved.isPublished) {
      warning = 'This item is currently unavailable.';
      warnings.push(`${resolved.productName} is no longer available.`);
      canCheckout = false;
    } else if (resolved.availableStock === 0) {
      warning = 'Out of stock.';
      warnings.push(`${resolved.productName} is out of stock.`);
      canCheckout = false;
    } else if (resolved.availableStock < row.quantity) {
      warning = `Only ${resolved.availableStock} left in stock.`;
      warnings.push(
        `Only ${resolved.availableStock} unit(s) of ${resolved.productName} remain available.`,
      );
      canCheckout = false;
    }

    const priceChanged = row.price_snapshot_cents !== resolved.effectiveUnitCents;
    if (priceChanged) {
      warnings.push(
        `The price for ${resolved.productName} has been updated to reflect current catalog pricing.`,
      );
    }

    items.push({
      id: row.id,
      productId: row.product_id,
      productSlug: resolved.productSlug,
      productName: resolved.productName,
      sku: resolved.sku,
      variantId: row.variant_id,
      variantName: resolved.variantName,
      imageUrl: resolved.imageUrl,
      quantity: row.quantity,
      availableStock: resolved.availableStock,
      isAvailable,
      unitRegularPriceCents: resolved.regularUnitCents,
      unitPriceCents: resolved.effectiveUnitCents,
      lineTotalCents: resolved.effectiveUnitCents * row.quantity,
      priceChanged,
      previousPriceCents: row.price_snapshot_cents,
      warning,
    });
  }

  const validLines = items
    .filter((i) => i.isAvailable)
    .map((i) => ({
      productId: i.productId,
      variantId: i.variantId,
      productName: i.productName,
      regularUnitCents: i.unitRegularPriceCents,
      effectiveUnitCents: i.unitPriceCents,
      quantity: i.quantity,
    }));

  // Calculate against all items present for transparent preview; block checkout if any invalid
  const calcLines =
    items.length > 0 && validLines.length !== items.length
      ? items.map((i) => ({
          productId: i.productId,
          variantId: i.variantId,
          productName: i.productName,
          regularUnitCents: i.unitRegularPriceCents,
          effectiveUnitCents: i.unitPriceCents,
          quantity: i.quantity,
        }))
      : validLines;

  const totals = calculateTotals(db, calcLines, cartRow.coupon_code);
  if (totals.couponError) {
    warnings.push(totals.couponError);
  }

  return {
    id: cartRow.id,
    items,
    totals,
    warnings,
    canCheckout: canCheckout && items.length > 0,
  };
}

export function addOrUpdateCartItem(
  db: Database.Database,
  cartId: number,
  productId: number,
  variantId: number | null,
  quantityDelta: number,
  setAbsolute = false,
): { ok: true; cart: HydratedCart } | { ok: false; status: number; error: string } {
  const resolved = resolveUnitPricingAndStock(db, productId, variantId);
  if (!resolved.ok) {
    return { ok: false, status: 404, error: resolved.error };
  }
  if (!resolved.isPublished) {
    return { ok: false, status: 400, error: 'This product is currently unavailable.' };
  }

  const variantKey = variantId === null ? 'default' : `v:${variantId}`;
  const existing = db
    .prepare(
      'SELECT id, quantity FROM cart_items WHERE cart_id = ? AND product_id = ? AND variant_key = ?',
    )
    .get(cartId, productId, variantKey) as { id: number; quantity: number } | undefined;

  const nextQty = setAbsolute
    ? quantityDelta
    : (existing?.quantity ?? 0) + quantityDelta;

  if (nextQty <= 0) {
    if (existing) {
      db.prepare('DELETE FROM cart_items WHERE id = ?').run(existing.id);
    }
    return { ok: true, cart: hydrateCart(db, cartId) };
  }

  if (nextQty > 20) {
    return {
      ok: false,
      status: 400,
      error: 'Maximum 20 units per line item allowed in a single order.',
    };
  }

  if (nextQty > resolved.availableStock) {
    return {
      ok: false,
      status: 409,
      error: `Only ${resolved.availableStock} unit(s) currently available in stock.`,
    };
  }

  if (existing) {
    db.prepare(
      "UPDATE cart_items SET quantity = ?, price_snapshot_cents = ?, updated_at = datetime('now') WHERE id = ?",
    ).run(nextQty, resolved.effectiveUnitCents, existing.id);
  } else {
    db.prepare(
      'INSERT INTO cart_items (cart_id, product_id, variant_id, variant_key, quantity, price_snapshot_cents) VALUES (?, ?, ?, ?, ?, ?)',
    ).run(cartId, productId, variantId, variantKey, nextQty, resolved.effectiveUnitCents);
  }

  db.prepare("UPDATE carts SET updated_at = datetime('now') WHERE id = ?").run(cartId);
  return { ok: true, cart: hydrateCart(db, cartId) };
}
