import { Link } from 'react-router-dom';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { SafeImage } from './SafeImage';
import { formatMoney } from '../lib/format';

export function CartDrawer() {
  const {
    cart,
    cartDrawerOpen,
    setCartDrawerOpen,
    updateCartItem,
    removeCartItem,
  } = useStore();

  if (!cartDrawerOpen) return null;

  const items = cart?.items || [];
  const totals = cart?.totals;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Shopping bag">
      <button
        type="button"
        aria-label="Close shopping bag"
        className="fixed inset-0 bg-[#1F2421]/45 transition-opacity"
        onClick={() => setCartDrawerOpen(false)}
      />

      <aside className="relative z-10 w-full max-w-md bg-white h-full flex flex-col border-l border-[#E3E1DA] shadow-xl">
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#E3E1DA]">
          <h2 className="font-serif text-2xl text-[#1F2421]">
            Shopping Bag{' '}
            {totals && totals.itemsCount > 0 && (
              <span className="text-base font-sans text-[#5F6662] tabular-nums">
                ({totals.itemsCount})
              </span>
            )}
          </h2>
          <button
            type="button"
            onClick={() => setCartDrawerOpen(false)}
            aria-label="Close bag"
            className="p-2 text-[#5F6662] hover:text-[#1F2421] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {totals && items.length > 0 && (
          <div className="px-6 py-3 bg-[#EEF2EF] text-xs text-[#1B3A2D] border-b border-[#DCE4DF]">
            {totals.amountUntilFreeShippingCents === 0 ? (
              <span>Your order qualifies for complimentary standard shipping.</span>
            ) : (
              <span>
                Add{' '}
                <strong className="tabular-nums">
                  {formatMoney(totals.amountUntilFreeShippingCents, totals.currency)}
                </strong>{' '}
                more for complimentary standard shipping.
              </span>
            )}
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-6 py-4 divide-y divide-[#E3E1DA]">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <ShoppingBag className="w-10 h-10 text-[#6B8275] mb-4" strokeWidth={1.25} />
              <p className="font-serif text-2xl text-[#1F2421] mb-2">Your bag is empty</p>
              <p className="text-sm text-[#5F6662] mb-6 max-w-xs">
                Browse our catalog to add apparel, accessories, or daily essentials to your bag.
              </p>
              <Link
                to="/shop"
                onClick={() => setCartDrawerOpen(false)}
                className="px-6 py-2.5 bg-[#1B3A2D] text-white text-sm font-medium hover:bg-[#132B21] transition-colors"
              >
                Browse Collection
              </Link>
            </div>
          ) : (
            items.map((item) => (
              <div key={item.id} className="py-4 flex gap-4">
                <Link
                  to={`/product/${item.productSlug}`}
                  onClick={() => setCartDrawerOpen(false)}
                  className="w-20 h-20 shrink-0 bg-[#EFECE5] border border-[#E3E1DA] overflow-hidden"
                >
                  <SafeImage src={item.imageUrl} alt={item.productName} />
                </Link>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      to={`/product/${item.productSlug}`}
                      onClick={() => setCartDrawerOpen(false)}
                      className="text-sm font-medium text-[#1F2421] hover:text-[#1B3A2D] leading-snug"
                    >
                      {item.productName}
                    </Link>
                    <button
                      type="button"
                      onClick={() => removeCartItem(item.id)}
                      aria-label={`Remove ${item.productName}`}
                      className="text-[#5F6662] hover:text-[#9B2C2C] p-1 transition-colors shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {item.variantName && (
                    <p className="text-xs text-[#5F6662] mt-0.5">{item.variantName}</p>
                  )}
                  {item.warning && (
                    <p className="text-xs text-[#9B2C2C] mt-1">{item.warning}</p>
                  )}
                  <div className="flex items-center justify-between mt-3">
                    <div className="inline-flex items-center border border-[#E3E1DA]">
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        onClick={() => updateCartItem(item.id, item.quantity - 1)}
                        className="w-8 h-8 flex items-center justify-center text-[#1F2421] hover:bg-[#F6F5F1]"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-8 text-center text-xs tabular-nums font-medium">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        disabled={item.quantity >= item.availableStock}
                        onClick={() => updateCartItem(item.id, item.quantity + 1)}
                        className="w-8 h-8 flex items-center justify-center text-[#1F2421] hover:bg-[#F6F5F1] disabled:opacity-40"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                    <span className="text-sm font-medium tabular-nums text-[#1F2421]">
                      {formatMoney(item.lineTotalCents, totals?.currency)}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {items.length > 0 && totals && (
          <div className="border-t border-[#E3E1DA] px-6 py-5 bg-[#FAF9F6] space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#5F6662]">Subtotal</span>
              <span className="font-medium tabular-nums text-[#1F2421]">
                {formatMoney(totals.subtotalCents, totals.currency)}
              </span>
            </div>
            {totals.couponDiscountCents > 0 && (
              <div className="flex items-center justify-between text-sm text-[#2D6A4F]">
                <span>Coupon ({totals.couponCode})</span>
                <span className="tabular-nums">
                  -{formatMoney(totals.couponDiscountCents, totals.currency)}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#5F6662]">Shipping</span>
              <span className="tabular-nums text-[#1F2421]">
                {totals.shippingCents === 0
                  ? 'Free'
                  : formatMoney(totals.shippingCents, totals.currency)}
              </span>
            </div>
            <div className="flex items-center justify-between text-base font-medium pt-2 border-t border-[#E3E1DA]">
              <span>Estimated Total</span>
              <span className="tabular-nums">
                {formatMoney(totals.grandTotalCents, totals.currency)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <Link
                to="/cart"
                onClick={() => setCartDrawerOpen(false)}
                className="py-2.5 text-center text-sm font-medium border border-[#1B3A2D] text-[#1B3A2D] hover:bg-[#EEF2EF] transition-colors"
              >
                View Bag
              </Link>
              <Link
                to="/checkout"
                onClick={() => setCartDrawerOpen(false)}
                className="py-2.5 text-center text-sm font-medium bg-[#1B3A2D] text-white hover:bg-[#132B21] transition-colors"
              >
                Checkout
              </Link>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
