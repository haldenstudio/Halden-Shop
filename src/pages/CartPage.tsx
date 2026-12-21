import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { SafeImage } from '../components/SafeImage';
import { SeoHead } from '../components/SeoHead';
import { formatMoney } from '../lib/format';

export function CartPage() {
  const { cart, updateCartItem, removeCartItem, applyCoupon, notify } = useStore();
  const [couponInput, setCouponInput] = useState('');
  const [couponError, setCouponError] = useState<string | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);

  const items = cart?.items || [];
  const totals = cart?.totals;

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setCouponError(null);
    setCouponBusy(true);
    const res = await applyCoupon(couponInput.trim());
    setCouponBusy(false);
    if (!res.ok) {
      setCouponError(res.error || 'Coupon code could not be applied.');
    } else {
      setCouponInput('');
      notify('Coupon applied.', 'success');
    }
  };

  return (
    <>
      <SeoHead
        title="Shopping Bag"
        description="Review your selected items, apply discount codes, and proceed to checkout."
        noIndex
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
        <h1 className="font-serif text-4xl sm:text-5xl font-medium text-[#1F2421] mb-8">
          Shopping Bag
        </h1>

        {items.length === 0 ? (
          <div className="bg-white border border-[#E3E1DA] p-12 text-center">
            <ShoppingBag className="w-10 h-10 text-[#6B8275] mx-auto mb-4" strokeWidth={1.25} />
            <h2 className="font-serif text-2xl text-[#1F2421] mb-2">Your bag is empty</h2>
            <p className="text-sm text-[#5F6662] mb-6">
              Browse our catalog to add products and essentials to your bag.
            </p>
            <Link
              to="/shop"
              className="inline-block px-7 py-3 bg-[#1B3A2D] text-white text-sm font-medium hover:bg-[#132B21]"
            >
              Continue Shopping
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            <div className="lg:col-span-8 space-y-4">
              {cart?.warnings && cart.warnings.length > 0 && (
                <div className="p-4 bg-[#FEF9EC] border border-[#E8D5A3] text-sm text-[#854D0E] space-y-1">
                  {cart.warnings.map((w, i) => (
                    <p key={i}>{w}</p>
                  ))}
                </div>
              )}

              <div className="bg-white border border-[#E3E1DA] divide-y divide-[#E3E1DA]">
                {items.map((item) => (
                  <div key={item.id} className="p-5 sm:p-6 flex flex-col sm:flex-row gap-5">
                    <Link
                      to={`/product/${item.productSlug}`}
                      className="w-28 h-24 shrink-0 bg-[#EFECE5] border border-[#E3E1DA] overflow-hidden"
                    >
                      <SafeImage src={item.imageUrl} alt={item.productName} />
                    </Link>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <Link
                            to={`/product/${item.productSlug}`}
                            className="font-medium text-[#1F2421] hover:text-[#1B3A2D]"
                          >
                            {item.productName}
                          </Link>
                          <div className="text-xs text-[#5F6662] mt-0.5 flex flex-wrap gap-2">
                            {item.variantName && <span>{item.variantName}</span>}
                            <span className="font-mono">{item.sku}</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeCartItem(item.id)}
                          aria-label={`Remove ${item.productName}`}
                          className="p-1.5 text-[#5F6662] hover:text-[#9B2C2C]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {item.warning && (
                        <p className="text-xs text-[#9B2C2C] mt-2">{item.warning}</p>
                      )}

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
                        <div className="inline-flex items-center border border-[#E3E1DA]">
                          <button
                            type="button"
                            aria-label="Decrease quantity"
                            onClick={() => updateCartItem(item.id, item.quantity - 1)}
                            className="w-9 h-9 flex items-center justify-center hover:bg-[#F6F5F1]"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-9 text-center text-sm tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label="Increase quantity"
                            disabled={item.quantity >= item.availableStock}
                            onClick={() => updateCartItem(item.id, item.quantity + 1)}
                            className="w-9 h-9 flex items-center justify-center hover:bg-[#F6F5F1] disabled:opacity-40"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="text-right tabular-nums">
                          <div className="text-sm font-medium text-[#1F2421]">
                            {formatMoney(item.lineTotalCents, totals?.currency)}
                          </div>
                          <div className="text-xs text-[#5F6662]">
                            {formatMoney(item.unitPriceCents, totals?.currency)} each
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {totals && (
              <aside className="lg:col-span-4 bg-white border border-[#E3E1DA] p-6 sm:p-8 space-y-5">
                <h2 className="font-serif text-2xl font-medium text-[#1F2421]">
                  Order Summary
                </h2>

                <form onSubmit={handleApplyCoupon} className="space-y-2">
                  <label htmlFor="coupon-input" className="block text-xs text-[#5F6662]">
                    Discount code
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="coupon-input"
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value)}
                      placeholder="e.g. WELCOME10"
                      className="flex-1 px-3 py-2 text-sm border border-[#E3E1DA] uppercase focus:outline-none focus:border-[#1B3A2D]"
                    />
                    <button
                      type="submit"
                      disabled={couponBusy || !couponInput.trim()}
                      className="px-4 py-2 text-xs font-medium bg-[#1B3A2D] text-white hover:bg-[#132B21] disabled:opacity-50"
                    >
                      Apply
                    </button>
                  </div>
                  {couponError && <p className="text-xs text-[#9B2C2C]">{couponError}</p>}
                  {totals.couponCode && (
                    <div className="flex items-center justify-between text-xs text-[#2D6A4F] pt-1">
                      <span>
                        Applied: <strong>{totals.couponCode}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => applyCoupon(null)}
                        className="underline text-[#5F6662] hover:text-[#9B2C2C]"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </form>

                <dl className="space-y-2.5 pt-4 border-t border-[#E3E1DA] text-sm">
                  <div className="flex justify-between">
                    <dt className="text-[#5F6662]">Subtotal</dt>
                    <dd className="tabular-nums">
                      {formatMoney(totals.subtotalCents, totals.currency)}
                    </dd>
                  </div>
                  {totals.productDiscountCents > 0 && (
                    <div className="flex justify-between text-[#2D6A4F]">
                      <dt>Product savings</dt>
                      <dd className="tabular-nums">
                        -{formatMoney(totals.productDiscountCents, totals.currency)}
                      </dd>
                    </div>
                  )}
                  {totals.couponDiscountCents > 0 && (
                    <div className="flex justify-between text-[#2D6A4F]">
                      <dt>Coupon discount</dt>
                      <dd className="tabular-nums">
                        -{formatMoney(totals.couponDiscountCents, totals.currency)}
                      </dd>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <dt className="text-[#5F6662]">Shipping</dt>
                    <dd className="tabular-nums">
                      {totals.shippingCents === 0
                        ? 'Free'
                        : formatMoney(totals.shippingCents, totals.currency)}
                    </dd>
                  </div>
                  {totals.taxCents > 0 && (
                    <div className="flex justify-between">
                      <dt className="text-[#5F6662]">Tax</dt>
                      <dd className="tabular-nums">
                        {formatMoney(totals.taxCents, totals.currency)}
                      </dd>
                    </div>
                  )}
                  <div className="flex justify-between pt-3 border-t border-[#E3E1DA] text-base font-medium text-[#1F2421]">
                    <dt>Total</dt>
                    <dd className="tabular-nums">
                      {formatMoney(totals.grandTotalCents, totals.currency)}
                    </dd>
                  </div>
                </dl>

                {cart?.canCheckout ? (
                  <Link
                    to="/checkout"
                    className="block w-full py-3.5 text-center bg-[#1B3A2D] text-white text-sm font-medium hover:bg-[#132B21] transition-colors"
                  >
                    Proceed to Checkout
                  </Link>
                ) : (
                  <p className="text-xs text-[#9B2C2C] text-center">
                    Please resolve the stock or availability issue above before checkout.
                  </p>
                )}

                <p className="text-xs text-[#5F6662] text-center">
                  All totals are verified server-side at checkout.
                </p>
              </aside>
            )}
          </div>
        )}
      </div>
    </>
  );
}
