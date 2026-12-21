import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Package, RotateCcw, ShieldCheck, Truck } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useStore } from '../context/StoreContext';
import { STORE_BRANDING, STORE_DEFAULTS } from '../../store.config';
import { ProductCard } from '../components/ProductCard';
import { SafeImage } from '../components/SafeImage';
import { SeoHead } from '../components/SeoHead';
import type { ProductCard as ProductCardType } from '../lib/types';

const VALUE_ICONS = {
  shipping: Truck,
  cod: Package,
  returns: RotateCcw,
  pricing: ShieldCheck,
};

export function HomePage() {
  const { categories, storeConfig } = useStore();
  const [featured, setFeatured] = useState<ProductCardType[]>([]);
  const [loading, setLoading] = useState(true);

  const branding = storeConfig?.branding || STORE_BRANDING;
  const storeName = storeConfig?.storeName || STORE_BRANDING.storeName;
  const supportEmail = storeConfig?.supportEmail || STORE_DEFAULTS.supportEmail;
  const previewFaqs = branding.faqs.slice(0, 3);

  useEffect(() => {
    let active = true;
    apiRequest<{ items: ProductCardType[] }>('/api/products?featured=true&limit=6')
      .then((res) => {
        if (active) setFeatured(res.items);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const orgJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: storeName,
    url: window.location.origin,
    contactPoint: {
      '@type': 'ContactPoint',
      email: supportEmail,
      contactType: 'customer support',
    },
  };

  return (
    <>
      <SeoHead
        title={branding.seoTitle}
        description={branding.seoDescription}
        canonicalPath="/"
        jsonLd={orgJsonLd}
      />

      {/* Hero Section */}
      <section className="relative bg-[#132B21] text-white overflow-hidden">
        <div className="relative min-h-[540px] lg:min-h-[620px] flex items-end lg:items-center">
          <SafeImage
            src={branding.hero.imageUrl}
            alt={branding.hero.imageAlt}
            loading="eager"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#10241B]/90 via-[#10241B]/65 to-[#10241B]/20" />
          <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-20 lg:py-24">
            <div className="max-w-xl">
              <p className="text-xs tracking-[0.16em] text-[#DCE4DF] mb-4">
                {branding.hero.kicker}
              </p>
              <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-medium leading-[1.08] text-white mb-5">
                {branding.hero.headline}
              </h1>
              <p className="text-base sm:text-lg text-[#E4E9E6] leading-relaxed mb-8 max-w-md">
                {branding.hero.subtext}
              </p>
              <div className="flex flex-wrap items-center gap-4">
                <Link
                  to={branding.hero.primaryCtaTo}
                  className="inline-flex items-center gap-2 px-7 py-3.5 bg-white text-[#1B3A2D] text-sm font-medium hover:bg-[#F6F5F1] transition-colors whitespace-nowrap"
                >
                  {branding.hero.primaryCtaLabel}
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to={branding.hero.secondaryCtaTo}
                  className="inline-flex items-center px-4 py-3.5 text-sm text-white underline underline-offset-4 hover:text-[#DCE4DF] transition-colors whitespace-nowrap"
                >
                  {branding.hero.secondaryCtaLabel}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Customer Value Bar */}
      <section className="border-b border-[#E3E1DA] bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {branding.values.map((item) => {
            const Icon = VALUE_ICONS[item.key] || ShieldCheck;
            return (
              <div key={item.title} className="flex items-start gap-3.5">
                <Icon className="w-5 h-5 text-[#1B3A2D] shrink-0 mt-0.5" strokeWidth={1.5} />
                <div>
                  <h2 className="font-sans text-sm font-medium text-[#1F2421]">{item.title}</h2>
                  <p className="text-xs text-[#5F6662] mt-0.5 leading-relaxed">{item.text}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Featured Categories (Auto-populated from database departments) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
        <div className="flex items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs text-[#5F6662] mb-2">Departments</p>
            <h2 className="font-serif text-3xl sm:text-4xl font-medium text-[#1F2421]">
              Shop by category
            </h2>
          </div>
          <Link
            to="/shop"
            className="text-sm text-[#1B3A2D] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            View all products
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
          {categories.map((cat) => (
            <Link
              key={cat.id}
              to={`/category/${cat.slug}`}
              className="group flex flex-col bg-white border border-[#E3E1DA] overflow-hidden transition-transform duration-200 hover:-translate-y-0.5"
            >
              <div className="aspect-[4/3] w-full bg-[#EFECE5] overflow-hidden">
                <SafeImage
                  src={cat.imageUrl}
                  alt={cat.name}
                  fallbackLabel={cat.name}
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />
              </div>
              <div className="p-6 flex flex-col flex-1">
                <div className="flex items-baseline justify-between gap-2 mb-2">
                  <h3 className="font-serif text-2xl font-medium text-[#1F2421] group-hover:text-[#1B3A2D]">
                    {cat.name}
                  </h3>
                  <span className="text-xs text-[#5F6662] tabular-nums shrink-0">
                    {cat.productCount} {cat.productCount === 1 ? 'item' : 'items'}
                  </span>
                </div>
                <p className="text-sm text-[#5F6662] leading-relaxed mb-4 flex-1">
                  {cat.description}
                </p>
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1B3A2D]">
                  Explore {cat.name}
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured Products */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16 border-t border-[#E3E1DA]">
        <div className="flex items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs text-[#5F6662] mb-2">Catalog Selection</p>
            <h2 className="font-serif text-3xl sm:text-4xl font-medium text-[#1F2421]">
              Featured products
            </h2>
          </div>
          <Link
            to="/shop"
            className="text-sm text-[#1B3A2D] hover:underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            Browse full catalog
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
            {[1, 2, 3].map((i) => (
              <div key={i} className="animate-pulse">
                <div className="aspect-[4/3] bg-[#E8E5DC] mb-3" />
                <div className="h-3 bg-[#E8E5DC] w-1/3 mb-2" />
                <div className="h-5 bg-[#E8E5DC] w-2/3 mb-2" />
                <div className="h-4 bg-[#E8E5DC] w-1/4" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 lg:gap-x-8 gap-y-10">
            {featured.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>

      {/* Brand Overview Story */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch bg-white border border-[#E3E1DA]">
          <div className="lg:col-span-6 aspect-[4/3] lg:aspect-auto lg:min-h-[460px] bg-[#EFECE5] overflow-hidden">
            <SafeImage
              src={branding.story.imageUrl}
              alt={branding.story.imageAlt}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="lg:col-span-6 p-8 sm:p-12 lg:p-16 flex flex-col justify-center">
            <p className="text-xs text-[#5F6662] mb-3">{branding.story.kicker}</p>
            <h2 className="font-serif text-3xl sm:text-4xl font-medium text-[#1F2421] mb-5 leading-tight">
              {branding.story.headline}
            </h2>
            {branding.story.paragraphs.map((paragraph, idx) => (
              <p
                key={idx}
                className={`text-[15px] text-[#49504C] leading-relaxed ${
                  idx === branding.story.paragraphs.length - 1 ? 'mb-8' : 'mb-5'
                }`}
              >
                {paragraph}
              </p>
            ))}
            <div>
              <Link
                to={branding.story.ctaTo}
                className="inline-flex items-center gap-2 px-6 py-3 bg-[#1B3A2D] text-white text-sm font-medium hover:bg-[#132B21] transition-colors"
              >
                {branding.story.ctaLabel}
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* FAQs Preview */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-8">
        <div className="flex items-end justify-between gap-4 mb-8">
          <h2 className="font-serif text-3xl font-medium text-[#1F2421]">
            Common questions
          </h2>
          <Link
            to="/faqs"
            className="text-sm text-[#1B3A2D] hover:underline underline-offset-4 whitespace-nowrap"
          >
            All FAQs
          </Link>
        </div>
        <div className="divide-y divide-[#E3E1DA] border-t border-b border-[#E3E1DA]">
          {previewFaqs.map((item) => (
            <div key={item.q} className="py-5">
              <h3 className="font-sans text-[15px] font-medium text-[#1F2421] mb-1.5">
                {item.q}
              </h3>
              <p className="text-sm text-[#5F6662] leading-relaxed">{item.a}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
