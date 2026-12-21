import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useStore } from '../context/StoreContext';
import { ProductCard } from '../components/ProductCard';
import { SeoHead } from '../components/SeoHead';
import type { CategorySummary, ProductCard as ProductCardType } from '../lib/types';

interface CatalogPageProps {
  mode: 'all' | 'category' | 'search';
}

export function CatalogPage({ mode }: CatalogPageProps) {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { categories } = useStore();

  const [products, setProducts] = useState<ProductCardType[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [hasSalesData, setHasSalesData] = useState(false);
  const [loading, setLoading] = useState(true);
  const [categoryMeta, setCategoryMeta] = useState<{
    category: CategorySummary;
    parent: CategorySummary | null;
  } | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const q = searchParams.get('q') || '';
  const sort = searchParams.get('sort') || 'featured';
  const minPrice = searchParams.get('minPrice') || '';
  const maxPrice = searchParams.get('maxPrice') || '';
  const inStock = searchParams.get('inStock') === 'true';
  const page = Number(searchParams.get('page') || 1);
  const activeCategory = mode === 'category' ? slug || '' : searchParams.get('category') || '';

  const [draftSearch, setDraftSearch] = useState(q);
  useEffect(() => {
    setDraftSearch(q);
  }, [q]);

  useEffect(() => {
    if (mode !== 'category' || !slug) {
      setCategoryMeta(null);
      return;
    }
    let active = true;
    apiRequest<{ category: CategorySummary; parent: CategorySummary | null }>(
      `/api/categories/${encodeURIComponent(slug)}`,
    )
      .then((res) => {
        if (active) setCategoryMeta(res);
      })
      .catch(() => {
        if (active) setCategoryMeta(null);
      });
    return () => {
      active = false;
    };
  }, [mode, slug]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (activeCategory) params.set('category', activeCategory);
    if (minPrice) params.set('minPrice', minPrice);
    if (maxPrice) params.set('maxPrice', maxPrice);
    if (inStock) params.set('inStock', 'true');
    if (sort) params.set('sort', sort);
    params.set('page', String(page));
    params.set('limit', '12');

    apiRequest<{
      items: ProductCardType[];
      total: number;
      totalPages: number;
      hasSalesData: boolean;
    }>(`/api/products?${params.toString()}`)
      .then((res) => {
        if (!active) return;
        setProducts(res.items);
        setTotal(res.total);
        setTotalPages(res.totalPages);
        setHasSalesData(res.hasSalesData);
      })
      .catch(() => {
        if (active) setProducts([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [q, activeCategory, minPrice, maxPrice, inStock, sort, page]);

  const updateParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(searchParams);
    if (value && value.length > 0) {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    if (key !== 'page') next.delete('page');
    setSearchParams(next);
  };

  const clearFilters = () => {
    setSearchParams(mode === 'search' && q ? { q } : {});
  };

  const heading =
    mode === 'category'
      ? categoryMeta?.category.name || 'Collection'
      : mode === 'search'
        ? q
          ? `Search results for “${q}”`
          : 'Search Catalog'
        : 'All Products';

  const subheading =
    mode === 'category'
      ? categoryMeta?.category.description ||
        'Browse products in this department.'
      : mode === 'search'
        ? `${total} ${total === 1 ? 'item' : 'items'} matched your query.`
        : 'Browse our complete catalog of everyday apparel, accessories, and essentials.';

  const breadcrumbItems: Array<{ label: string; to?: string }> = [
    { label: 'Home', to: '/' },
    { label: 'Shop', to: '/shop' },
  ];
  if (mode === 'category' && categoryMeta?.parent) {
    breadcrumbItems.push({
      label: categoryMeta.parent.name,
      to: `/category/${categoryMeta.parent.slug}`,
    });
  }
  if (mode === 'category' && categoryMeta?.category) {
    breadcrumbItems.push({ label: categoryMeta.category.name });
  } else if (mode === 'search') {
    breadcrumbItems.push({ label: 'Search' });
  }

  return (
    <>
      <SeoHead
        title={categoryMeta?.category.seoTitle || heading}
        description={categoryMeta?.category.seoDescription || subheading}
        noIndex={mode === 'search'}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="text-xs text-[#5F6662] mb-6 flex flex-wrap gap-2">
          {breadcrumbItems.map((b, i) => (
            <span key={`${b.label}-${i}`} className="inline-flex items-center gap-2">
              {i > 0 && <span aria-hidden="true">/</span>}
              {b.to ? (
                <Link to={b.to} className="hover:text-[#1B3A2D]">
                  {b.label}
                </Link>
              ) : (
                <span className="text-[#1F2421]">{b.label}</span>
              )}
            </span>
          ))}
        </nav>

        {/* Page Header */}
        <div className="pb-8 border-b border-[#E3E1DA] mb-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl">
            <h1 className="font-serif text-4xl sm:text-5xl font-medium text-[#1F2421] mb-3">
              {heading}
            </h1>
            <p className="text-sm sm:text-base text-[#5F6662] leading-relaxed">
              {subheading}
            </p>
            {mode === 'category' &&
              categoryMeta?.category.subcategories &&
              categoryMeta.category.subcategories.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 mt-5">
                  {categoryMeta.category.subcategories.map((sub) => (
                    <Link
                      key={sub.id}
                      to={`/category/${sub.slug}`}
                      className="px-3.5 py-1.5 text-xs border border-[#E3E1DA] bg-white text-[#1F2421] hover:border-[#1B3A2D] hover:text-[#1B3A2D] transition-colors"
                    >
                      {sub.name}
                    </Link>
                  ))}
                </div>
              )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateParam('q', draftSearch.trim());
            }}
            className="flex items-center border border-[#E3E1DA] bg-white w-full lg:w-80"
          >
            <Search className="w-4 h-4 text-[#5F6662] ml-3 shrink-0" />
            <input
              type="search"
              value={draftSearch}
              onChange={(e) => setDraftSearch(e.target.value)}
              placeholder="Filter by keyword or SKU"
              className="flex-1 px-2.5 py-2.5 text-sm bg-transparent focus:outline-none"
            />
            {draftSearch && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setDraftSearch('');
                  updateParam('q', null);
                }}
                className="p-2 text-[#5F6662]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </form>
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileFiltersOpen((v) => !v)}
              className="lg:hidden inline-flex items-center gap-2 px-3.5 py-2 border border-[#E3E1DA] bg-white text-xs font-medium"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Filters
            </button>
            <span className="text-xs text-[#5F6662] tabular-nums">
              Showing {products.length} of {total} {total === 1 ? 'product' : 'products'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="sort-select" className="text-xs text-[#5F6662]">
              Sort by
            </label>
            <select
              id="sort-select"
              value={sort}
              onChange={(e) => updateParam('sort', e.target.value)}
              className="px-3 py-2 text-xs bg-white border border-[#E3E1DA] text-[#1F2421] focus:outline-none focus:border-[#1B3A2D]"
            >
              <option value="featured">Featured</option>
              <option value="newest">New Arrivals</option>
              {hasSalesData && <option value="best_selling">Best Sellers</option>}
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
          {/* Sidebar Filters */}
          <aside
            className={`lg:col-span-3 space-y-8 ${mobileFiltersOpen ? 'block' : 'hidden lg:block'}`}
          >
            <div>
              <h2 className="font-sans text-xs font-semibold tracking-wider text-[#1F2421] mb-3">
                Categories
              </h2>
              <ul className="space-y-1.5 text-sm">
                <li>
                  <Link
                    to="/shop"
                    className={`block py-1 hover:text-[#1B3A2D] ${
                      !activeCategory ? 'font-medium text-[#1B3A2D]' : 'text-[#5F6662]'
                    }`}
                  >
                    All Products
                  </Link>
                </li>
                {categories.map((cat) => (
                  <li key={cat.id}>
                    <Link
                      to={`/category/${cat.slug}`}
                      className={`flex items-center justify-between py-1 hover:text-[#1B3A2D] ${
                        activeCategory === cat.slug
                          ? 'font-medium text-[#1B3A2D]'
                          : 'text-[#5F6662]'
                      }`}
                    >
                      <span>{cat.name}</span>
                      <span className="text-xs tabular-nums">{cat.productCount}</span>
                    </Link>
                    {cat.subcategories && cat.subcategories.length > 0 && (
                      <ul className="pl-3 mt-1 space-y-1 border-l border-[#E3E1DA]">
                        {cat.subcategories.map((sub) => (
                          <li key={sub.id}>
                            <Link
                              to={`/category/${sub.slug}`}
                              className={`block py-0.5 text-xs hover:text-[#1B3A2D] ${
                                activeCategory === sub.slug
                                  ? 'font-medium text-[#1B3A2D]'
                                  : 'text-[#5F6662]'
                              }`}
                            >
                              {sub.name}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-6 border-t border-[#E3E1DA]">
              <h2 className="font-sans text-xs font-semibold tracking-wider text-[#1F2421] mb-3">
                Price Range
              </h2>
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="number"
                  min="0"
                  placeholder="Min"
                  value={minPrice}
                  onChange={(e) => updateParam('minPrice', e.target.value)}
                  className="px-3 py-2 text-xs bg-white border border-[#E3E1DA] tabular-nums focus:outline-none focus:border-[#1B3A2D]"
                />
                <input
                  type="number"
                  min="0"
                  placeholder="Max"
                  value={maxPrice}
                  onChange={(e) => updateParam('maxPrice', e.target.value)}
                  className="px-3 py-2 text-xs bg-white border border-[#E3E1DA] tabular-nums focus:outline-none focus:border-[#1B3A2D]"
                />
              </div>
            </div>

            <div className="pt-6 border-t border-[#E3E1DA]">
              <label className="flex items-center gap-2.5 text-sm text-[#1F2421] cursor-pointer">
                <input
                  type="checkbox"
                  checked={inStock}
                  onChange={(e) => updateParam('inStock', e.target.checked ? 'true' : null)}
                  className="w-4 h-4 accent-[#1B3A2D]"
                />
                In stock only
              </label>
            </div>

            {(minPrice || maxPrice || inStock || q) && (
              <button
                type="button"
                onClick={clearFilters}
                className="text-xs text-[#1B3A2D] underline underline-offset-4"
              >
                Reset filters
              </button>
            )}
          </aside>

          {/* Product Grid */}
          <div className="lg:col-span-9">
            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div key={i} className="animate-pulse">
                    <div className="aspect-[4/3] bg-[#E8E5DC] mb-3" />
                    <div className="h-3 bg-[#E8E5DC] w-1/3 mb-2" />
                    <div className="h-5 bg-[#E8E5DC] w-2/3 mb-2" />
                    <div className="h-4 bg-[#E8E5DC] w-1/4" />
                  </div>
                ))}
              </div>
            ) : products.length === 0 ? (
              <div className="bg-white border border-[#E3E1DA] p-12 text-center">
                <h2 className="font-serif text-2xl text-[#1F2421] mb-2">
                  No matching products found
                </h2>
                <p className="text-sm text-[#5F6662] mb-6">
                  Try clearing one of your filters or searching with a broader term.
                </p>
                <button
                  type="button"
                  onClick={clearFilters}
                  className="px-6 py-2.5 bg-[#1B3A2D] text-white text-sm font-medium hover:bg-[#132B21]"
                >
                  Clear Filters
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-10">
                  {products.map((p) => (
                    <ProductCard key={p.id} product={p} />
                  ))}
                </div>

                {totalPages > 1 && (
                  <div className="mt-12 flex items-center justify-center gap-2">
                    {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => updateParam('page', String(n))}
                        className={`w-10 h-10 text-xs font-medium tabular-nums border transition-colors ${
                          n === page
                            ? 'bg-[#1B3A2D] text-white border-[#1B3A2D]'
                            : 'bg-white text-[#1F2421] border-[#E3E1DA] hover:border-[#1B3A2D]'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
