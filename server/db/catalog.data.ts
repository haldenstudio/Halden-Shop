/**
 * ============================================================================
 * STORE CATALOG DATA (Edit Here to Change Your Products & Categories!)
 * ============================================================================
 * Replace the sample departments, products, and coupon codes below with your
 * own real inventory. All navigation links (header, mobile menu, homepage
 * cards, catalog sidebar, and footer) update automatically from these entries.
 *
 * After editing, apply changes safely to a fresh catalog with:
 *   npm run reset-catalog
 *
 * Image tip: Place custom product photos in /src/assets/images/ (or use valid
 * HTTPS image URLs you own) and reference them below.
 * ============================================================================
 */

export const IMG = {
  hero: '/src/assets/images/hero_modern_storefront_1797842946587.jpg',
  jacket: '/src/assets/images/product_cotton_jacket_1797842946970.jpg',
  backpack: '/src/assets/images/product_canvas_backpack_1797842947697.jpg',
  headphones: '/src/assets/images/product_wireless_headphones_1797842947273.jpg',
  wallet: '/src/assets/images/product_leather_wallet_1797842949023.jpg',
  tumbler: '/src/assets/images/product_insulated_tumbler_1797842949222.jpg',
};

export interface SeedCategory {
  key: string;
  parentKey: string | null;
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  sortOrder: number;
  seoTitle?: string;
  seoDescription?: string;
}

export interface SeedProductVariant {
  sku: string;
  name: string;
  size: string | null;
  color: string | null;
  priceOverride: number | null; // integer minor units (e.g. 9600 = $96.00)
  saleOverride: number | null;
  stock: number;
}

export interface SeedProduct {
  sku: string;
  name: string;
  slug: string;
  short: string;
  description: string;
  categoryKey: string;
  subcategoryKey: string | null;
  price: number; // integer minor units (e.g. 7800 = $78.00)
  salePrice: number | null;
  stock: number;
  featured: boolean;
  weightGrams: number | null;
  dimensions: string | null;
  specs: Record<string, string>;
  images: Array<{ url: string; alt: string }>;
  variants: SeedProductVariant[];
}

export interface SeedCoupon {
  code: string;
  description: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number; // percentage (e.g. 10 = 10%) or fixed minor units (e.g. 2000 = $20)
  minSubtotalCents: number;
  maxDiscountCents: number | null;
  usageLimit: number | null;
}

/** Legacy sample slugs from the earlier ceramics template — used only for safe auto-upgrade when zero orders exist */
export const LEGACY_SAMPLE_CATEGORY_SLUGS = ['ceramics', 'linens', 'botanicals'];

export const STORE_CATEGORIES: SeedCategory[] = [
  // Top-level departments (appear automatically in Header Nav, Footer, and Homepage!)
  {
    key: 'apparel',
    parentKey: null,
    name: 'Apparel',
    slug: 'apparel',
    description:
      'Versatile heavyweight layers, structured overshirts, and comfortable everyday wardrobe staples.',
    imageUrl: IMG.jacket,
    sortOrder: 1,
    seoTitle: 'Apparel & Everyday Wear',
    seoDescription: 'Shop structured overshirts, jackets, and everyday wardrobe essentials.',
  },
  {
    key: 'accessories',
    parentKey: null,
    name: 'Accessories',
    slug: 'accessories',
    description:
      'Durable waxed canvas bags, full-grain leather wallets, and classic daily carry essentials.',
    imageUrl: IMG.backpack,
    sortOrder: 2,
    seoTitle: 'Bags & Daily Accessories',
    seoDescription: 'Discover waxed canvas backpacks, leather wallets, and everyday eyewear.',
  },
  {
    key: 'tech-home',
    parentKey: null,
    name: 'Tech & Home',
    slug: 'tech-home',
    description:
      'Minimalist wireless audio, insulated steel drinkware, and practical desk essentials.',
    imageUrl: IMG.headphones,
    sortOrder: 3,
    seoTitle: 'Tech, Audio & Home Essentials',
    seoDescription: 'Explore wireless headphones, insulated bottles, and modern daily gear.',
  },

  // Subcategories
  {
    key: 'outerwear',
    parentKey: 'apparel',
    name: 'Outerwear & Layers',
    slug: 'outerwear-layers',
    description: 'Structured cotton overshirts and transitional jackets built for daily wear.',
    imageUrl: IMG.jacket,
    sortOrder: 1,
  },
  {
    key: 'everyday-basics',
    parentKey: 'apparel',
    name: 'Everyday Basics',
    slug: 'everyday-basics',
    description: 'Clean-cut core garments designed to layer easily year-round.',
    imageUrl: IMG.hero,
    sortOrder: 2,
  },
  {
    key: 'bags-carry',
    parentKey: 'accessories',
    name: 'Bags & Carry',
    slug: 'bags-carry',
    description: 'Weather-resistant packs and commuters built for laptops and weekend travel.',
    imageUrl: IMG.backpack,
    sortOrder: 1,
  },
  {
    key: 'daily-carry',
    parentKey: 'accessories',
    name: 'Wallets & Eyewear',
    slug: 'wallets-eyewear',
    description: 'Compact leather cardholders and lightweight acetate sunglasses.',
    imageUrl: IMG.wallet,
    sortOrder: 2,
  },
  {
    key: 'audio-desk',
    parentKey: 'tech-home',
    name: 'Audio & Desk',
    slug: 'audio-desk',
    description: 'Crisp wireless sound and clean desktop hardware with long battery life.',
    imageUrl: IMG.headphones,
    sortOrder: 1,
  },
  {
    key: 'drinkware-travel',
    parentKey: 'tech-home',
    name: 'Drinkware & Travel',
    slug: 'drinkware-travel',
    description: 'Double-wall insulated stainless steel bottles and travel tumblers.',
    imageUrl: IMG.tumbler,
    sortOrder: 2,
  },
];

export const STORE_PRODUCTS: SeedProduct[] = [
  {
    sku: 'NF-APP-101',
    name: 'Classic Cotton Utility Overshirt',
    slug: 'classic-cotton-utility-overshirt',
    short: 'Heavyweight brushed twill overshirt with dual chest pockets and matte buttons.',
    description:
      'Cut in a relaxed straight fit that layers effortlessly over tees or knitwear, our Utility Overshirt uses 340 gsm enzyme-washed cotton twill for structure without stiffness. Reinforced seams and deep chest pockets keep everyday essentials close.',
    categoryKey: 'apparel',
    subcategoryKey: 'outerwear',
    price: 7800,
    salePrice: 6800,
    stock: 24,
    featured: true,
    weightGrams: 610,
    dimensions: 'Relaxed fit · True to size',
    specs: {
      Material: '100% Heavyweight brushed cotton twill (340 gsm)',
      Fit: 'Relaxed straight cut',
      Hardware: 'Matte horn-effect buttons',
      Care: 'Machine wash cold, hang dry',
    },
    images: [
      { url: IMG.jacket, alt: 'Slate-olive heavyweight cotton utility overshirt folded cleanly on stone surface' },
      { url: IMG.hero, alt: 'Everyday collection styled on concrete and oak retail table' },
    ],
    variants: [
      { sku: 'NF-APP-101-SL-S', name: 'Slate Olive · Small', size: 'S', color: 'Slate Olive', priceOverride: null, saleOverride: null, stock: 6 },
      { sku: 'NF-APP-101-SL-M', name: 'Slate Olive · Medium', size: 'M', color: 'Slate Olive', priceOverride: null, saleOverride: null, stock: 10 },
      { sku: 'NF-APP-101-SL-L', name: 'Slate Olive · Large', size: 'L', color: 'Slate Olive', priceOverride: null, saleOverride: null, stock: 8 },
    ],
  },
  {
    sku: 'NF-ACC-201',
    name: 'Waxed Canvas Commuter Backpack',
    slug: 'waxed-canvas-commuter-backpack',
    short: 'Water-resistant 22 L everyday pack with padded laptop sleeve and leather straps.',
    description:
      'Built for daily commutes and overnight trips alike, this roll-top pack pairs weather-shedding waxed cotton canvas with full-grain leather straps and brushed metal buckles. Includes a padded 16-inch laptop pocket and quick-access front sleeves.',
    categoryKey: 'accessories',
    subcategoryKey: 'bags-carry',
    price: 12800,
    salePrice: null,
    stock: 16,
    featured: true,
    weightGrams: 1080,
    dimensions: '46 × 30 × 15 cm (22 L)',
    specs: {
      Material: '16 oz weather-resistant waxed canvas & full-grain leather',
      Capacity: '22 L (fits up to 16" laptop)',
      Hardware: 'Brushed alloy roller buckles',
      Care: 'Spot clean with cool water and soft brush',
    },
    images: [
      { url: IMG.backpack, alt: 'Minimalist olive-charcoal waxed canvas backpack with leather straps' },
      { url: IMG.hero, alt: 'Waxed canvas backpack featured alongside daily accessories' },
    ],
    variants: [
      { sku: 'NF-ACC-201-OV-22', name: 'Olive Charcoal · 22 L', size: '22 L', color: 'Olive Charcoal', priceOverride: null, saleOverride: null, stock: 10 },
      { sku: 'NF-ACC-201-OV-28', name: 'Olive Charcoal · 28 L Travel', size: '28 L', color: 'Olive Charcoal', priceOverride: 15200, saleOverride: null, stock: 6 },
    ],
  },
  {
    sku: 'NF-TEC-301',
    name: 'Studio Over-Ear Wireless Headphones',
    slug: 'studio-over-ear-wireless-headphones',
    short: 'Balanced wireless audio with active noise cancellation and 40-hour battery life.',
    description:
      'Engineered with brushed anodized aluminum yokes and memory-foam ear cushions, these matte charcoal headphones deliver clean, detailed audio for focus sessions and long flights. Fast USB-C charging adds 5 hours of listening in just 10 minutes.',
    categoryKey: 'tech-home',
    subcategoryKey: 'audio-desk',
    price: 16900,
    salePrice: 14900,
    stock: 14,
    featured: true,
    weightGrams: 265,
    dimensions: 'Over-ear foldable frame',
    specs: {
      Connectivity: 'Bluetooth 5.3 + 3.5 mm wired option',
      BatteryLife: 'Up to 40 hours (32 hours with ANC on)',
      Charging: 'USB-C fast charge',
      Build: 'Matte polymer & brushed anodized aluminum',
    },
    images: [
      { url: IMG.headphones, alt: 'Matte charcoal and brushed aluminum over-ear wireless headphones on limestone plinth' },
      { url: IMG.hero, alt: 'Wireless headphones displayed on stand with everyday gear' },
    ],
    variants: [
      { sku: 'NF-TEC-301-CH', name: 'Matte Charcoal', size: 'Standard', color: 'Matte Charcoal', priceOverride: null, saleOverride: null, stock: 14 },
    ],
  },
  {
    sku: 'NF-ACC-204',
    name: 'Slim Full-Grain Leather Cardholder',
    slug: 'slim-leather-cardholder',
    short: 'Pocket-friendly espresso leather wallet holding up to 8 cards and folded notes.',
    description:
      'Stitched from vegetable-tanned full-grain leather that develops a rich patina with daily handling. Four sculpted card slots and a central folded-bill pocket eliminate bulk without sacrificing quick access.',
    categoryKey: 'accessories',
    subcategoryKey: 'daily-carry',
    price: 4400,
    salePrice: null,
    stock: 30,
    featured: true,
    weightGrams: 55,
    dimensions: '10.2 × 7.4 × 0.8 cm',
    specs: {
      Material: 'Vegetable-tanned full-grain cowhide leather',
      Capacity: '6–8 cards + folded cash',
      Stitching: 'Waxed polyester saddle stitch',
    },
    images: [
      { url: IMG.wallet, alt: 'Slim dark espresso full-grain leather cardholder wallet beside matte sunglasses' },
    ],
    variants: [
      { sku: 'NF-ACC-204-ES', name: 'Dark Espresso', size: 'Slim', color: 'Dark Espresso', priceOverride: null, saleOverride: null, stock: 20 },
      { sku: 'NF-ACC-204-BK', name: 'Classic Black', size: 'Slim', color: 'Classic Black', priceOverride: null, saleOverride: null, stock: 10 },
    ],
  },
  {
    sku: 'NF-TEC-305',
    name: 'Insulated Travel Bottle & Tumbler Set',
    slug: 'insulated-travel-bottle-tumbler-set',
    short: 'Double-wall stainless steel bottle (750 ml) paired with a 350 ml coffee tumbler.',
    description:
      'Vacuum-insulated 18/8 stainless steel keeps cold drinks chilled for 24 hours and hot coffee warm for 8 hours. Finished in a grippy matte powder coat with leak-resistant BPA-free lids designed to fit standard cup holders.',
    categoryKey: 'tech-home',
    subcategoryKey: 'drinkware-travel',
    price: 5400,
    salePrice: 4600,
    stock: 25,
    featured: true,
    weightGrams: 640,
    dimensions: 'Bottle: 750 ml · Tumbler: 350 ml',
    specs: {
      Material: '18/8 Food-grade stainless steel',
      Insulation: 'Double-wall vacuum sealed',
      Finish: 'Matte scratch-resistant powder coat',
      Care: 'Hand wash recommended for bottle; dishwasher-safe lid',
    },
    images: [
      { url: IMG.tumbler, alt: 'Matte forest-green stainless steel insulated water bottle and coffee tumbler' },
    ],
    variants: [
      { sku: 'NF-TEC-305-SET', name: 'Bottle + Tumbler Duo', size: '750 ml + 350 ml', color: 'Forest Matte', priceOverride: null, saleOverride: null, stock: 15 },
      { sku: 'NF-TEC-305-BTL', name: '750 ml Bottle Only', size: '750 ml', color: 'Forest Matte', priceOverride: 3400, saleOverride: null, stock: 10 },
    ],
  },
  {
    sku: 'NF-ACC-208',
    name: 'Matte Acetate Polarized Sunglasses',
    slug: 'matte-acetate-polarized-sunglasses',
    short: 'Lightweight hand-finished frame with UV400 polarized charcoal lenses.',
    description:
      'Balanced for everyday brightness, our classic square frame features matte plant-based acetate, five-barrel metal hinges, and scratch-resistant polarized lenses that cut road and water glare.',
    categoryKey: 'accessories',
    subcategoryKey: 'daily-carry',
    price: 6800,
    salePrice: null,
    stock: 19,
    featured: true,
    weightGrams: 34,
    dimensions: '51-20-145 mm',
    specs: {
      Frame: 'Matte cellulose acetate',
      Lenses: 'Polarized UV400 charcoal tint',
      Includes: 'Soft microfiber pouch & folding case',
    },
    images: [
      { url: IMG.wallet, alt: 'Matte black acetate classic sunglasses beside leather cardholder on stone surface' },
    ],
    variants: [
      { sku: 'NF-ACC-208-BK', name: 'Matte Black · Polarized', size: 'Standard (51 mm)', color: 'Matte Black', priceOverride: null, saleOverride: null, stock: 19 },
    ],
  },
  {
    sku: 'NF-APP-106',
    name: 'Heavyweight Relaxed Field Jacket',
    slug: 'heavyweight-relaxed-field-jacket',
    short: 'Unlined layering jacket tailored for crisp mornings and weekend travel.',
    description:
      'Built from the same durable cotton weave as our overshirt with a slightly roomier shoulder for easy layering over hoodies or sweaters. Clean internal seams and deep patch pockets make it an effortless grab-and-go outer layer.',
    categoryKey: 'apparel',
    subcategoryKey: 'outerwear',
    price: 11200,
    salePrice: null,
    stock: 12,
    featured: false,
    weightGrams: 790,
    dimensions: 'Boxy relaxed fit',
    specs: {
      Material: '100% Cotton canvas twill',
      Lining: 'Unlined with bound interior seams',
      Pockets: '2 chest flap + 1 interior drop pocket',
    },
    images: [
      { url: IMG.jacket, alt: 'Structured matte slate cotton jacket showing collar and pocket stitching' },
    ],
    variants: [
      { sku: 'NF-APP-106-M', name: 'Charcoal Olive · Medium', size: 'M', color: 'Charcoal Olive', priceOverride: null, saleOverride: null, stock: 6 },
      { sku: 'NF-APP-106-L', name: 'Charcoal Olive · Large', size: 'L', color: 'Charcoal Olive', priceOverride: null, saleOverride: null, stock: 6 },
    ],
  },
  {
    sku: 'NF-APP-109',
    name: 'Everyday Starter Wardrobe Bundle',
    slug: 'everyday-starter-wardrobe-bundle',
    short: 'Our best-selling cotton overshirt paired with matching daily essentials.',
    description:
      'An easy giftable bundle combining a heavyweight overshirt layer with clean everyday styling. Ideal for travel kits, new commutes, or upgrading core closet staples in a single order.',
    categoryKey: 'apparel',
    subcategoryKey: 'everyday-basics',
    price: 11800,
    salePrice: 9900,
    stock: 10,
    featured: false,
    weightGrams: 920,
    dimensions: 'Boxed gift set',
    specs: {
      Contents: 'Utility Overshirt + Everyday Care Guide',
      Packaging: 'Recyclable kraft shipping box',
    },
    images: [
      { url: IMG.hero, alt: 'Curated modern apparel and everyday carry items on display table' },
      { url: IMG.jacket, alt: 'Folded cotton utility overshirt detail' },
    ],
    variants: [
      { sku: 'NF-APP-109-M', name: 'Medium Bundle', size: 'M', color: 'Slate Olive', priceOverride: null, saleOverride: null, stock: 5 },
      { sku: 'NF-APP-109-L', name: 'Large Bundle', size: 'L', color: 'Slate Olive', priceOverride: null, saleOverride: null, stock: 5 },
    ],
  },
  {
    sku: 'NF-TEC-309',
    name: 'Everyday Commuter Gear Kit',
    slug: 'everyday-commuter-gear-kit',
    short: 'Insulated coffee tumbler paired with compact desk audio essentials.',
    description:
      'Designed for smooth mornings from desk to transit. Keeps drinks at ideal temperature while eliminating disposable cups and tangled cables throughout your workday.',
    categoryKey: 'tech-home',
    subcategoryKey: 'drinkware-travel',
    price: 3800,
    salePrice: null,
    stock: 22,
    featured: false,
    weightGrams: 320,
    dimensions: 'Tumbler: 350 ml (13.5 × 8 cm)',
    specs: {
      Capacity: '350 ml / 12 fl oz',
      Material: '18/8 Stainless steel with clear sip lid',
      CupHolderFit: 'Yes (tapered base)',
    },
    images: [
      { url: IMG.tumbler, alt: 'Matte green insulated stainless steel coffee tumbler and matching bottle' },
    ],
    variants: [
      { sku: 'NF-TEC-309-350', name: '350 ml Tumbler', size: '350 ml', color: 'Forest Matte', priceOverride: null, saleOverride: null, stock: 22 },
    ],
  },
];

export const STORE_COUPONS: SeedCoupon[] = [
  {
    code: 'WELCOME10',
    description: '10% off orders over $50',
    discountType: 'percentage',
    discountValue: 10,
    minSubtotalCents: 5000,
    maxDiscountCents: 4000,
    usageLimit: null,
  },
  {
    code: 'SAVE20',
    description: '$20 off orders over $150',
    discountType: 'fixed',
    discountValue: 2000,
    minSubtotalCents: 15000,
    maxDiscountCents: null,
    usageLimit: null,
  },
];
