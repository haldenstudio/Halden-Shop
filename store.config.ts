/**
 * ============================================================================
 * CENTRAL STORE CONFIGURATION (Single Source of Truth)
 * ============================================================================
 * Edit this file to rebrand and configure your online store without hunting
 * through React components or server files.
 *
 * Environment variables (optional, in .env / Secrets panel) override these:
 *   - STORE_NAME
 *   - SUPPORT_EMAIL
 *   - DEFAULT_CURRENCY
 *   - FREE_SHIPPING_THRESHOLD_CENTS
 *   - STANDARD_SHIPPING_CENTS
 *   - TAX_RATE_BPS
 *   - RETURN_WINDOW_DAYS
 *   - ANNOUNCEMENT_BAR
 *
 * To update your categories, products, and coupon codes, edit:
 *   server/db/catalog.data.ts
 * Then run:
 *   npm run reset-catalog
 * ============================================================================
 */

export interface StoreBrandingConfig {
  storeName: string;
  tagline: string;
  seoTitle: string;
  seoDescription: string;
  announcement: string;
  searchPlaceholder: string;
  hero: {
    kicker: string;
    headline: string;
    subtext: string;
    primaryCtaLabel: string;
    primaryCtaTo: string;
    secondaryCtaLabel: string;
    secondaryCtaTo: string;
    imageUrl: string;
    imageAlt: string;
  };
  values: Array<{
    key: 'shipping' | 'cod' | 'returns' | 'pricing';
    title: string;
    text: string;
  }>;
  story: {
    kicker: string;
    headline: string;
    paragraphs: string[];
    ctaLabel: string;
    ctaTo: string;
    imageUrl: string;
    imageAlt: string;
    pillars: Array<{
      title: string;
      text: string;
    }>;
  };
  footer: {
    description: string;
    newsletterTitle: string;
    newsletterText: string;
  };
  contact: {
    intro: string;
    responseWindow: string;
  };
  faqs: Array<{
    q: string;
    a: string;
  }>;
}

export interface StoreDefaultsConfig {
  currency: string;
  freeShippingThresholdCents: number;
  standardShippingCents: number;
  taxRateBps: number; // 100 = 1%
  returnWindowDays: number;
  codEnabled: boolean;
  supportEmail: string;
}

export const STORE_DEFAULTS: StoreDefaultsConfig = {
  currency: 'USD',
  freeShippingThresholdCents: 9500, // $95.00
  standardShippingCents: 950, // $9.50
  taxRateBps: 0, // 0% by default; set per region if needed
  returnWindowDays: 30,
  codEnabled: true,
  // Replace with your business email or override via SUPPORT_EMAIL env var
  supportEmail: 'haldenstudio.akh@gmail.com',
};

export const STORE_BRANDING: StoreBrandingConfig = {
  storeName: 'Northfield Goods',
  tagline: 'Everyday essentials, thoughtfully stocked',
  seoTitle: 'Northfield Goods — Modern Online Store for Everyday Essentials',
  seoDescription:
    'Shop apparel, bags, accessories, audio, and daily essentials from Northfield Goods. Transparent pricing, easy returns, and Cash on Delivery available.',
  announcement:
    'Free standard shipping on orders over $95 · Cash on Delivery available',
  searchPlaceholder: 'Search products, categories, or SKU...',
  hero: {
    kicker: 'Apparel · Accessories · Tech & Home',
    headline: 'Everyday goods built for how you live',
    subtext:
      'A flexible multi-category storefront featuring durable wardrobe staples, everyday carry gear, and reliable desk essentials with Cash on Delivery.',
    primaryCtaLabel: 'Shop All Products',
    primaryCtaTo: '/shop',
    secondaryCtaLabel: 'About Our Store',
    secondaryCtaTo: '/about',
    imageUrl: '/src/assets/images/hero_modern_storefront_1797842946587.jpg',
    imageAlt:
      'Curated display of modern everyday products including a folded cotton jacket, waxed canvas backpack, wireless headphones, leather cardholder, and insulated tumbler',
  },
  values: [
    {
      key: 'shipping',
      title: 'Free Shipping Over $95',
      text: 'Orders ship within 1–2 business days with clear tracking updates.',
    },
    {
      key: 'cod',
      title: 'Cash on Delivery',
      text: 'Pay comfortably in person when your parcel arrives at your door.',
    },
    {
      key: 'returns',
      title: '30-Day Returns',
      text: 'Request eligible returns directly from your customer account.',
    },
    {
      key: 'pricing',
      title: 'Verified Order Pricing',
      text: 'Every subtotal, discount, and shipping fee is confirmed server-side.',
    },
  ],
  story: {
    kicker: 'Why Shop With Us',
    headline: 'Simple shopping, clear policies, dependable gear',
    paragraphs: [
      'Every product we carry is chosen for practical everyday use—clean materials, fair pricing, and straightforward sizing or specifications so you know exactly what will arrive.',
      'No confusing flash timers or surprise checkout fees. Browse any department, add items to your bag, and check out quickly with Cash on Delivery.',
    ],
    ctaLabel: 'Learn More About Us',
    ctaTo: '/about',
    imageUrl: '/src/assets/images/product_canvas_backpack_1797842947697.jpg',
    imageAlt: 'Everyday waxed canvas backpack with leather straps on a clean stone surface',
    pillars: [
      {
        title: 'Quality First',
        text: 'Practical, well-made items selected for lasting daily use across every department.',
      },
      {
        title: 'Transparent Pricing',
        text: 'All product totals, coupon discounts, and shipping thresholds are verified server-side before checkout.',
      },
      {
        title: 'Responsive Support',
        text: 'From order tracking to eligible return requests, every update stays clear and accessible in your account.',
      },
    ],
  },
  footer: {
    description:
      'Practical apparel, carry accessories, and everyday lifestyle essentials delivered straight to your door with Cash on Delivery.',
    newsletterTitle: 'Stay Updated',
    newsletterText:
      'Get occasional updates on new arrivals and seasonal releases. No daily spam.',
  },
  contact: {
    intro:
      'Questions about a product, delivery window, or return request? Send us a message and our team will reply within 1–3 working days.',
    responseWindow: '1–3 working days',
  },
  faqs: [
    {
      q: 'How do I place an order?',
      a: 'Browse any department, select your preferred size, color, or option, and click Add to Bag. When ready, open Checkout, fill in your delivery details, select Cash on Delivery, and confirm your order.',
    },
    {
      q: 'Which payment methods do you accept?',
      a: 'We currently accept Cash on Delivery (COD) on all orders. Online payments via Safepay are wired into our backend and will activate once real merchant credentials are configured.',
    },
    {
      q: 'Is Cash on Delivery available?',
      a: 'Yes. You can place orders directly with Cash on Delivery and pay the exact total shown at checkout when your parcel arrives.',
    },
    {
      q: 'How long does standard delivery take?',
      a: 'In-stock orders are prepared within 1–2 business days and typically arrive within 3–7 business days depending on your city.',
    },
    {
      q: 'How can I track my order?',
      a: 'Signed-in customers can view real-time status from Account → My Orders. Guest shoppers can visit Track Order and enter both their order number and checkout email address.',
    },
    {
      q: 'Can I cancel an order?',
      a: 'Orders in Pending or Confirmed status can be cancelled directly from your Order Details page before fulfillment begins. Once shipping starts, please contact support for assistance.',
    },
    {
      q: 'How do returns and refunds work?',
      a: 'Sign in to your account, open Returns & Refunds, and select an eligible delivered order within 30 days. You can choose specific items, quantities, a reason, and attach optional photos. Refunds are processed after returned items are received and inspected.',
    },
    {
      q: 'How can I contact customer support?',
      a: 'Send a note through our Contact Us page or email our support inbox directly. Our team responds within 1–3 working days.',
    },
  ],
};
