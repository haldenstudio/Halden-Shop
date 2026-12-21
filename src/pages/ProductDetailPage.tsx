import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Minus, Plus, RotateCcw, Truck, X, ZoomIn } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatMoney, saveRecentlyViewedSlug } from '../lib/format';
import { useStore } from '../context/StoreContext';
import { SafeImage } from '../components/SafeImage';
import { ProductCard } from '../components/ProductCard';
import { SeoHead } from '../components/SeoHead';
import type { ProductDetail } from '../lib/types';

export function ProductDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { addToCart, storeConfig } = useStore();

  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [selectedVariantId, setSelectedVariantId] = useState<number | null>(null);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    setLoading(true);
    setNotFound(false);
    setActiveImageIdx(0);
    setQuantity(1);

    apiRequest<{ product: ProductDetail }>(`/api/products/${encodeURIComponent(slug)}`)
      .then((res) => {
        if (!active) return;
        setProduct(res.product);
        const firstInStock = res.product.variants.find((v) => v.inStock) || res.product.variants[0];
        setSelectedVariantId(firstInStock ? firstInStock.id : null);
        saveRecentlyViewedSlug(res.product.slug);
      })
      .catch(() => {
        if (active) setNotFound(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug]);

  const selectedVariant = useMemo(
    () => product?.variants.find((v) => v.id === selectedVariantId) || null,
    [product, selectedVariantId],
  );

  const regularPrice = selectedVariant ? selectedVariant.priceCents : product?.priceCents || 0;
  const effectivePrice = selectedVariant
    ? selectedVariant.effectivePriceCents
    : product?.effectivePriceCents || 0;
  const availableStock = selectedVariant
    ? selectedVariant.stockQuantity
    : product?.stockQuantity || 0;
  const sku = selectedVariant ? selectedVariant.sku : product?.sku || '';
  const hasSale = effectivePrice < regularPrice;
  const discountPct = hasSale
    ? Math.round(((regularPrice - effectivePrice) / regularPrice) * 100)
    : null;

  const handleAdd = async (buyNow = false) => {
    if (!product || availableStock < 1) return;
    setAdding(true);
    const ok = await addToCart(product.id, selectedVariant?.id ?? null, quantity, !buyNow);
    setAdding(false);
    if (ok && buyNow) {
      navigate('/checkout');
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 animate-pulse">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-7 aspect-[4/3] bg-[#E8E5DC]" />
          <div className="lg:col-span-5 space-y-4">
            <div className="h-4 bg-[#E8E5DC] w-1/3" />
            <div className="h-10 bg-[#E8E5DC] w-3/4" />
            <div className="h-6 bg-[#E8E5DC] w-1/4" />
            <div className="h-24 bg-[#E8E5DC] w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (notFound || !product) {
    return (
      <div className="max-w-2xl mx-auto px-6 py-24 text-center">
        <SeoHead title="Product Not Found" description="This product could not be found." noIndex />
        <h1 className="font-serif text-4xl text-[#1F2421] mb-3">Product not found</h1>
        <p className="text-sm text-[#5F6662] mb-6">
          The item you are looking for may have moved or is no longer available.
        </p>
        <Link
          to="/shop"
          className="inline-block px-6 py-3 bg-[#1B3A2D] text-white text-sm font-medium hover:bg-[#132B21]"
        >
          Browse All Products
        </Link>
      </div>
    );
  }

  const activeImage = product.images[activeImageIdx] || product.images[0];
  const specEntries = Object.entries(product.specifications || {});
  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.name,
      sku,
      description: product.shortDescription,
      image: activeImage ? [window.location.origin + activeImage.url] : undefined,
      offers: {
        '@type': 'Offer',
        priceCurrency: storeConfig?.pricing.currency || 'USD',
        price: (effectivePrice / 100).toFixed(2),
        availability:
          availableStock > 0
            ? 'https://schema.org/InStock'
            : 'https://schema.org/OutOfStock',
        url: window.location.href,
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: window.location.origin },
        {
          '@type': 'ListItem',
          position: 2,
          name: product.categoryName,
          item: `${window.location.origin}/category/${product.categorySlug}`,
        },
        { '@type': 'ListItem', position: 3, name: product.name },
      ],
    },
  ];

  return (
    <>
      <SeoHead
        title={product.seoTitle || product.name}
        description={product.seoDescription || product.shortDescription}
        jsonLd={jsonLd}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
        <nav aria-label="Breadcrumb" className="text-xs text-[#5F6662] mb-6 flex flex-wrap gap-2">
          <Link to="/" className="hover:text-[#1B3A2D]">Home</Link>
          <span aria-hidden="true">/</span>
          <Link to={`/category/${product.categorySlug}`} className="hover:text-[#1B3A2D]">
            {product.categoryName}
          </Link>
          {product.subcategoryName && product.subcategorySlug && (
            <>
              <span aria-hidden="true">/</span>
              <Link to={`/category/${product.subcategorySlug}`} className="hover:text-[#1B3A2D]">
                {product.subcategoryName}
              </Link>
            </>
          )}
          <span aria-hidden="true">/</span>
          <span className="text-[#1F2421]">{product.name}</span>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Gallery */}
          <div className="lg:col-span-7 space-y-4">
            <div className="relative aspect-[4/3] w-full bg-[#EFECE5] border border-[#E3E1DA] overflow-hidden group">
              <SafeImage
                src={activeImage?.url}
                alt={activeImage?.altText || product.name}
                loading="eager"
                className="w-full h-full object-cover"
              />
              {activeImage?.url && (
                <button
                  type="button"
                  onClick={() => setZoomOpen(true)}
                  aria-label="Enlarge product image"
                  className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-2 bg-white/95 border border-[#E3E1DA] text-xs font-medium text-[#1F2421] hover:border-[#1B3A2D]"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                  Zoom
                </button>
              )}
            </div>

            {product.images.length > 1 && (
              <div className="grid grid-cols-4 gap-3">
                {product.images.map((img, idx) => (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    className={`aspect-[4/3] bg-[#EFECE5] border overflow-hidden transition-colors ${
                      idx === activeImageIdx
                        ? 'border-[#1B3A2D]'
                        : 'border-[#E3E1DA] hover:border-[#6B8275]'
                    }`}
                  >
                    <SafeImage src={img.url} alt={img.altText} />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Contiguous Purchase Module */}
          <div className="lg:col-span-5 lg:sticky lg:top-24 bg-white border border-[#E3E1DA] p-6 sm:p-8">
            <div className="flex items-center gap-2 text-xs text-[#5F6662] mb-2">
              <span>{product.categoryName}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{sku}</span>
            </div>

            <h1 className="font-serif text-3xl sm:text-4xl font-medium text-[#1F2421] leading-tight mb-4">
              {product.name}
            </h1>

            <div className="flex items-baseline gap-3 tabular-nums mb-4">
              <span className="text-2xl font-medium text-[#1F2421]">
                {formatMoney(effectivePrice)}
              </span>
              {hasSale && (
                <>
                  <span className="text-base text-[#5F6662] line-through">
                    {formatMoney(regularPrice)}
                  </span>
                  <span className="text-xs font-medium text-[#2D6A4F]">
                    Save {discountPct}%
                  </span>
                </>
              )}
            </div>

            <p className="text-sm text-[#49504C] leading-relaxed mb-6">
              {product.shortDescription}
            </p>

            {/* Availability */}
            <p className="text-xs mb-6">
              {availableStock > 5 ? (
                <span className="text-[#2D6A4F] font-medium">
                  In stock ({availableStock} available)
                </span>
              ) : availableStock > 0 ? (
                <span className="text-[#A16207] font-medium">
                  Low stock — only {availableStock} remaining
                </span>
              ) : (
                <span className="text-[#9B2C2C] font-medium">Currently out of stock</span>
              )}
            </p>

            {/* Variant Selection */}
            {product.variants.length > 0 && (
              <div className="mb-6">
                <label className="block text-xs font-medium text-[#1F2421] mb-2.5">
                  Select option
                </label>
                <div className="grid grid-cols-1 gap-2">
                  {product.variants.map((v) => {
                    const active = v.id === selectedVariantId;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        disabled={!v.inStock}
                        onClick={() => {
                          setSelectedVariantId(v.id);
                          setQuantity(1);
                        }}
                        className={`flex items-center justify-between px-4 py-2.5 text-left text-sm border transition-colors ${
                          active
                            ? 'border-[#1B3A2D] bg-[#EEF2EF] text-[#1B3A2D] font-medium'
                            : 'border-[#E3E1DA] bg-white text-[#1F2421] hover:border-[#6B8275]'
                        } disabled:opacity-45 disabled:cursor-not-allowed`}
                      >
                        <span>{v.name}</span>
                        <span className="text-xs tabular-nums">
                          {v.inStock ? formatMoney(v.effectivePriceCents) : 'Out of stock'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quantity & Actions */}
            <div className="space-y-3 mb-6">
              <div className="flex items-center gap-3">
                <div className="inline-flex items-center border border-[#E3E1DA] bg-white">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    disabled={quantity <= 1}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="w-11 h-11 flex items-center justify-center text-[#1F2421] hover:bg-[#F6F5F1] disabled:opacity-40"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-10 text-center text-sm tabular-nums font-medium">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    disabled={quantity >= Math.min(20, availableStock)}
                    onClick={() => setQuantity((q) => Math.min(20, availableStock, q + 1))}
                    className="w-11 h-11 flex items-center justify-center text-[#1F2421] hover:bg-[#F6F5F1] disabled:opacity-40"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={availableStock < 1 || adding}
                  onClick={() => handleAdd(false)}
                  className="flex-1 h-11 bg-[#1B3A2D] text-white text-sm font-medium hover:bg-[#132B21] transition-colors disabled:opacity-50"
                >
                  {availableStock < 1 ? 'Out of Stock' : adding ? 'Adding...' : 'Add to Bag'}
                </button>
              </div>

              <button
                type="button"
                disabled={availableStock < 1 || adding}
                onClick={() => handleAdd(true)}
                className="w-full h-11 border border-[#1B3A2D] text-[#1B3A2D] text-sm font-medium hover:bg-[#EEF2EF] transition-colors disabled:opacity-50"
              >
                Buy Now
              </button>
            </div>

            {/* Delivery & Return Summary */}
            <div className="pt-5 border-t border-[#E3E1DA] space-y-3 text-xs text-[#5F6662]">
              <div className="flex items-start gap-2.5">
                <Truck className="w-4 h-4 text-[#1B3A2D] shrink-0 mt-0.5" strokeWidth={1.5} />
                <span>
                  Standard shipping free on orders over{' '}
                  {formatMoney(
                    storeConfig?.pricing.freeShippingThresholdCents ?? 9500,
                    storeConfig?.pricing.currency || 'USD',
                  )}{' '}
                  (otherwise{' '}
                  {formatMoney(
                    storeConfig?.pricing.standardShippingCents ?? 950,
                    storeConfig?.pricing.currency || 'USD',
                  )}
                  ). Cash on Delivery available at checkout.
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <RotateCcw className="w-4 h-4 text-[#1B3A2D] shrink-0 mt-0.5" strokeWidth={1.5} />
                <span>
                  Eligible for return requests within{' '}
                  {storeConfig?.pricing.returnWindowDays || 30} days of delivery.{' '}
                  <Link to="/policies/returns" className="underline text-[#1B3A2D]">
                    View return policy
                  </Link>
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Full Description & Specs */}
        <section className="mt-16 pt-12 border-t border-[#E3E1DA] grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-6">
            <h2 className="font-serif text-3xl font-medium text-[#1F2421] mb-4">
              Product Details
            </h2>
            <p className="text-[15px] text-[#49504C] leading-relaxed">
              {product.description}
            </p>
          </div>
          <div className="lg:col-span-6">
            <h2 className="font-serif text-3xl font-medium text-[#1F2421] mb-4">
              Specifications
            </h2>
            <dl className="divide-y divide-[#E3E1DA] border-t border-b border-[#E3E1DA] text-sm">
              {product.dimensions && (
                <div className="py-3 grid grid-cols-3 gap-4">
                  <dt className="text-[#5F6662]">Dimensions</dt>
                  <dd className="col-span-2 text-[#1F2421]">{product.dimensions}</dd>
                </div>
              )}
              {product.weightGrams && (
                <div className="py-3 grid grid-cols-3 gap-4">
                  <dt className="text-[#5F6662]">Weight</dt>
                  <dd className="col-span-2 text-[#1F2421] tabular-nums">
                    {product.weightGrams} g
                  </dd>
                </div>
              )}
              {specEntries.map(([key, val]) => (
                <div key={key} className="py-3 grid grid-cols-3 gap-4">
                  <dt className="text-[#5F6662]">{key.replace(/([A-Z])/g, ' $1').trim()}</dt>
                  <dd className="col-span-2 text-[#1F2421]">{val}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Related Products */}
        {product.relatedProducts.length > 0 && (
          <section className="mt-16 pt-12 border-t border-[#E3E1DA]">
            <h2 className="font-serif text-3xl font-medium text-[#1F2421] mb-8">
              Related products
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
              {product.relatedProducts.map((rp) => (
                <ProductCard key={rp.id} product={rp} />
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Image Zoom Lightbox */}
      {zoomOpen && activeImage && (
        <div
          className="fixed inset-0 z-50 bg-[#10241B]/90 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setZoomOpen(false)}
        >
          <button
            type="button"
            aria-label="Close image zoom"
            onClick={() => setZoomOpen(false)}
            className="absolute top-5 right-5 p-2 text-white hover:text-[#DCE4DF]"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={activeImage.url}
            alt={activeImage.altText}
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] max-w-[92vw] object-contain border border-white/20"
          />
        </div>
      )}
    </>
  );
}
