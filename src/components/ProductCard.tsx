import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { SafeImage } from './SafeImage';
import { formatMoney } from '../lib/format';
import { useStore } from '../context/StoreContext';
import type { ProductCard as ProductCardType } from '../lib/types';

export function ProductCard({ product }: { product: ProductCardType }) {
  const { addToCart } = useStore();

  const handleQuickAdd = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    await addToCart(product.id, null, 1, true);
  };

  return (
    <article className="group flex flex-col h-full">
      <Link
        to={`/product/${product.slug}`}
        className="block relative aspect-[4/3] w-full overflow-hidden bg-[#EFECE5] border border-[#E3E1DA] transition-transform duration-200 group-hover:-translate-y-0.5"
      >
        <SafeImage
          src={product.primaryImage}
          alt={product.primaryImageAlt}
          fallbackLabel={product.name}
          className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        />
        {product.inStock && (
          <button
            type="button"
            onClick={handleQuickAdd}
            aria-label={`Quick add ${product.name} to bag`}
            className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-2 bg-white/95 text-[#1B3A2D] border border-[#E3E1DA] text-xs font-medium opacity-100 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 transition-opacity hover:bg-[#1B3A2D] hover:text-white hover:border-[#1B3A2D] whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
            Quick add
          </button>
        )}
      </Link>

      <div className="pt-3.5 flex flex-col flex-1">
        <div className="flex items-center gap-2 text-xs text-[#5F6662] mb-1">
          <span>{product.categoryName}</span>
          {product.discountPercent && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#2D6A4F] font-medium">
                Save {product.discountPercent}%
              </span>
            </>
          )}
          {!product.inStock && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#9B2C2C] font-medium">Out of stock</span>
            </>
          )}
        </div>

        <Link
          to={`/product/${product.slug}`}
          className="text-[15px] font-medium text-[#1F2421] leading-snug hover:text-[#1B3A2D] transition-colors mb-1.5"
        >
          {product.name}
        </Link>

        <div className="mt-auto flex items-baseline gap-2 tabular-nums text-[15px]">
          <span className="font-medium text-[#1F2421]">
            {formatMoney(product.effectivePriceCents)}
          </span>
          {product.salePriceCents !== null && product.salePriceCents < product.priceCents && (
            <span className="text-xs text-[#5F6662] line-through">
              {formatMoney(product.priceCents)}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
