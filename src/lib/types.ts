export interface Customer {
  id: number;
  fullName: string;
  email: string;
  phone: string | null;
  emailVerified: boolean;
  createdAt: string;
}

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

export interface ProductVariant {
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
}

export interface ProductDetail extends ProductCard {
  description: string;
  weightGrams: number | null;
  dimensions: string | null;
  specifications: Record<string, string>;
  seoTitle: string | null;
  seoDescription: string | null;
  images: Array<{ id: number; url: string; altText: string; isPrimary: boolean }>;
  variants: ProductVariant[];
  relatedProducts: ProductCard[];
}

export interface CartTotals {
  currency: string;
  itemsCount: number;
  regularSubtotalCents: number;
  productDiscountCents: number;
  subtotalCents: number;
  couponCode: string | null;
  couponDescription: string | null;
  couponDiscountCents: number;
  couponError: string | null;
  shippingCents: number;
  freeShippingThresholdCents: number;
  amountUntilFreeShippingCents: number;
  taxRateBps: number;
  taxCents: number;
  grandTotalCents: number;
}

export interface CartItem {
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

export interface Cart {
  id: number;
  items: CartItem[];
  totals: CartTotals;
  warnings: string[];
  canCheckout: boolean;
}

export interface StoreBranding {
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

export interface StoreConfig {
  storeName: string;
  supportEmail: string;
  announcement: string;
  pricing: {
    currency: string;
    freeShippingThresholdCents: number;
    standardShippingCents: number;
    taxRateBps: number;
    returnWindowDays: number;
  };
  payments: {
    codEnabled: boolean;
    prepaidConfigured: boolean;
    prepaidProvider: string | null;
    supportedFutureProvider?: string;
  };
  branding?: StoreBranding;
}

export interface OrderItem {
  id: number;
  productId: number | null;
  variantId: number | null;
  productName: string;
  sku: string;
  variantName: string | null;
  imageUrl: string | null;
  unitRegularPriceCents: number;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
  returnedQuantity: number;
}

export interface OrderDetail {
  id: number;
  orderNumber: string;
  customerId: number | null;
  shippingName: string;
  shippingEmail: string;
  shippingPhone: string;
  shippingAddress: string;
  shippingCity: string;
  shippingPostalCode: string;
  deliveryInstructions: string;
  paymentMethod: 'cod' | 'prepaid';
  paymentStatus: string;
  orderStatus: string;
  currency: string;
  subtotalCents: number;
  productDiscountCents: number;
  couponCode: string | null;
  couponDiscountCents: number;
  shippingCents: number;
  taxCents: number;
  grandTotalCents: number;
  amountPaidCents: number;
  outstandingCents: number;
  trackingNumber: string | null;
  createdAt: string;
  updatedAt: string;
  canCancel: boolean;
  canRequestReturn: boolean;
  items: OrderItem[];
  history: Array<{
    fromStatus: string | null;
    toStatus: string;
    note: string;
    createdAt: string;
  }>;
}

export interface ReturnRequestView {
  id: number;
  returnNumber: string;
  orderId: number;
  orderNumber: string;
  status: string;
  reason: string;
  explanation: string;
  decisionNote: string | null;
  evidenceFiles: string[];
  createdAt: string;
  updatedAt: string;
  items: Array<{
    orderItemId: number;
    productName: string;
    sku: string;
    variantName: string | null;
    quantity: number;
    unitRefundCents: number;
  }>;
  history: Array<{
    fromStatus: string | null;
    toStatus: string;
    note: string;
    createdAt: string;
  }>;
  refunds: Array<{
    id: number;
    amountCents: number;
    currency: string;
    status: string;
    gatewayReference: string | null;
    processedAt: string | null;
  }>;
}
