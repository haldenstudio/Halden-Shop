import 'dotenv/config';
import { getDb } from './index.ts';
import { resetCatalogData } from './seed.ts';

const db = getDb();
const result = resetCatalogData(db);

if (result.skippedBecauseOrdersExist) {
  console.log(
    `Skipped catalog reset because ${result.orderCount} existing order(s) are present. Pass --force only if you intend to clear existing products/orders.`,
  );
  process.exit(1);
}

console.log(
  `Catalog refreshed cleanly from server/db/catalog.data.ts (${result.categories} categories, ${result.products} products, ${result.coupons} coupons).`,
);
