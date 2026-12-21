import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, CreditCard, Truck } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useStore } from '../context/StoreContext';
import { SeoHead } from '../components/SeoHead';
import { SafeImage } from '../components/SafeImage';
import { formatMoney } from '../lib/format';
import type { OrderDetail } from '../lib/types';

export function CheckoutPage() {
  const { customer, cart, storeConfig, refreshCart, notify } = useStore();
  const navigate = useNavigate();

  const [shippingName, setShippingName] = useState(customer?.fullName || '');
  const [shippingEmail, setShippingEmail] = useState(customer?.email || '');
  const [shippingPhone, setShippingPhone] = useState(customer?.phone || '');
  const [shippingAddress, setShippingAddress] = useState('');
  const [shippingCity, setShippingCity] = useState('');
  const [shippingPostalCode, setShippingPostalCode] = useState('');
  const [deliveryInstructions, setDeliveryInstructions] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'prepaid'>('cod');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderDetail | null>(null);
  const idempotencyKeyRef = useRef(
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? `chk-${crypto.randomUUID()}`
      : `chk-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );

  useEffect(() => {
    if (customer) {
      setShippingName((prev) => prev || customer.fullName);
      setShippingEmail((prev) => prev || customer.email);
      setShippingPhone((prev) => prev || customer.phone || '');
    }
  }, [customer]);

  const items = cart?.items || [];
  const totals = cart?.totals;
  const prepaidReady = Boolean(storeConfig?.payments.prepaidConfigured);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ order: OrderDetail }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          shippingName,
          shippingEmail,
          shippingPhone,
          shippingAddress,
          shippingCity,
          shippingPostalCode,
          deliveryInstructions,
          paymentMethod,
          idempotencyKey: idempotencyKeyRef.current,
        }),
      });
      setConfirmedOrder(res.order);
      await refreshCart();
      notify(`Order ${res.order.orderNumber} confirmed.`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to place your order.');
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedOrder) {
    return (
      <>
        <SeoHead
          title={`Order Confirmed ${confirmedOrder.orderNumber}`}
          description="Your order has been received."
          noIndex
        />
        <div className="max-w-2xl mx-auto px-4 sm:px-6 py-16">
          <div className="bg-white border border-[#E3E1DA] p-8 sm:p-10">
            <CheckCircle2 className="w-10 h-10 text-[#2D6A4F] mb-4" strokeWidth={1.5} />
            <h1 className="font-serif text-4xl font-medium text-[#1F2421] mb-2">
              Order confirmed
            </h1>
            <p className="text-sm text-[#5F6662] mb-6">
              Thank you, {confirmedOrder.shippingName}. Order{' '}
              <strong className="font-mono text-[#1F2421]">
                {confirmedOrder.orderNumber}
              </strong>{' '}
              has been placed and is awaiting fulfillment.
            </p>

            <div className="border-t border-b border-[#E3E1DA] py-5 space-y-2.5 text-sm mb-6">
              <div className="flex justify-between">
                <span className="text-[#5F6662]">Payment Method</span>
                <span>
                  {confirmedOrder.paymentMethod === 'cod'
                    ? 'Cash on Delivery'
                    : 'Prepaid'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5F6662]">Amount Paid</span>
                <span className="tabular-nums">
                  {formatMoney(confirmedOrder.amountPaidCents, confirmedOrder.currency)}
                </span>
              </div>
              <div className="flex justify-between font-medium text-[#1F2421]">
                <span>Amount Due on Delivery</span>
                <span className="tabular-nums">
                  {formatMoney(confirmedOrder.outstandingCents, confirmedOrder.currency)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5F6662]">Deliver To</span>
                <span className="text-right max-w-xs">
                  {confirmedOrder.shippingAddress}, {confirmedOrder.shippingCity}{' '}
                  {confirmedOrder.shippingPostalCode}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              {customer ? (
                <Link
                  to={`/account/orders/${confirmedOrder.orderNumber}`}
                  className="px-6 py-3 bg-[#1B3A2D] text-white text-sm font-medium hover:bg-[#132B21]"
                >
                  View Order Details
                </Link>
              ) : (
                <Link
                  to="/track-order"
                  className="px-6 py-3 bg-[#1B3A2D] text-white text-sm font-medium hover:bg-[#132B21]"
                >
                  Track This Order
                </Link>
              )}
              <Link
                to="/shop"
                className="px-6 py-3 border border-[#E3E1DA] text-sm text-[#1F2421] hover:border-[#1B3A2D]"
              >
                Continue Shopping
              </Link>
            </div>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <SeoHead
        title="Checkout"
        description="Complete your Alder & Moss order securely with Cash on Delivery."
        noIndex
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
        <div className="mb-8 flex flex-wrap items-baseline justify-between gap-4">
          <h1 className="font-serif text-4xl sm:text-5xl font-medium text-[#1F2421]">
            Checkout
          </h1>
          {!customer && (
            <p className="text-sm text-[#5F6662]">
              Have an account?{' '}
              <Link to="/login?next=/checkout" className="text-[#1B3A2D] underline">
                Sign in
              </Link>{' '}
              for order history and returns.
            </p>
          )}
        </div>

        {items.length === 0 ? (
          <div className="bg-white border border-[#E3E1DA] p-12 text-center">
            <p className="text-sm text-[#5F6662] mb-5">Your bag is currently empty.</p>
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="px-6 py-3 bg-[#1B3A2D] text-white text-sm font-medium"
            >
              Return to Shop
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start"
          >
            <div className="lg:col-span-7 space-y-8">
              <section className="bg-white border border-[#E3E1DA] p-6 sm:p-8 space-y-5">
                <h2 className="font-serif text-2xl font-medium text-[#1F2421]">
                  1. Contact &amp; Delivery Details
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label htmlFor="chk-name" className="block text-xs font-medium mb-1.5">
                      Full name *
                    </label>
                    <input
                      id="chk-name"
                      required
                      value={shippingName}
                      onChange={(e) => setShippingName(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#E3E1DA] focus:outline-none focus:border-[#1B3A2D]"
                    />
                  </div>
                  <div>
                    <label htmlFor="chk-email" className="block text-xs font-medium mb-1.5">
                      Email address *
                    </label>
                    <input
                      id="chk-email"
                      type="email"
                      required
                      value={shippingEmail}
                      onChange={(e) => setShippingEmail(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#E3E1DA] focus:outline-none focus:border-[#1B3A2D]"
                    />
                  </div>
                  <div>
                    <label htmlFor="chk-phone" className="block text-xs font-medium mb-1.5">
                      Phone number *
                    </label>
                    <input
                      id="chk-phone"
                      type="tel"
                      required
                      value={shippingPhone}
                      onChange={(e) => setShippingPhone(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#E3E1DA] focus:outline-none focus:border-[#1B3A2D]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="chk-address" className="block text-xs font-medium mb-1.5">
                      Street address *
                    </label>
                    <input
                      id="chk-address"
                      required
                      value={shippingAddress}
                      onChange={(e) => setShippingAddress(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#E3E1DA] focus:outline-none focus:border-[#1B3A2D]"
                    />
                  </div>
                  <div>
                    <label htmlFor="chk-city" className="block text-xs font-medium mb-1.5">
                      City *
                    </label>
                    <input
                      id="chk-city"
                      required
                      value={shippingCity}
                      onChange={(e) => setShippingCity(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#E3E1DA] focus:outline-none focus:border-[#1B3A2D]"
                    />
                  </div>
                  <div>
                    <label htmlFor="chk-postal" className="block text-xs font-medium mb-1.5">
                      Postal code
                    </label>
                    <input
                      id="chk-postal"
                      value={shippingPostalCode}
                      onChange={(e) => setShippingPostalCode(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#E3E1DA] focus:outline-none focus:border-[#1B3A2D]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="chk-notes" className="block text-xs font-medium mb-1.5">
                      Delivery instructions (optional)
                    </label>
                    <textarea
                      id="chk-notes"
                      rows={2}
                      value={deliveryInstructions}
                      onChange={(e) => setDeliveryInstructions(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#E3E1DA] focus:outline-none focus:border-[#1B3A2D]"
                    />
                  </div>
                </div>
              </section>

              <section className="bg-white border border-[#E3E1DA] p-6 sm:p-8 space-y-4">
                <h2 className="font-serif text-2xl font-medium text-[#1F2421]">
                  2. Payment Method
                </h2>

                <label
                  className={`flex items-start gap-3.5 p-4 border cursor-pointer transition-colors ${
                    paymentMethod === 'cod'
                      ? 'border-[#1B3A2D] bg-[#EEF2EF]'
                      : 'border-[#E3E1DA] hover:border-[#6B8275]'
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === 'cod'}
                    onChange={() => setPaymentMethod('cod')}
                    className="mt-1 accent-[#1B3A2D]"
                  />
                  <div>
                    <div className="flex items-center gap-2 text-sm font-medium text-[#1F2421]">
                      <Truck className="w-4 h-4 text-[#1B3A2D]" strokeWidth={1.5} />
                      Cash on Delivery (COD)
                    </div>
                    <p className="text-xs text-[#5F6662] mt-1 leading-relaxed">
                      Place your order now with no upfront card payment. Pay{' '}
                      <strong className="tabular-nums">
                        {totals ? formatMoney(totals.grandTotalCents, totals.currency) : ''}
                      </strong>{' '}
                      in cash when your order arrives.
                    </p>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-3.5 p-4 border transition-colors ${
                    !prepaidReady
                      ? 'border-[#E3E1DA] bg-[#FAF9F6] opacity-80 cursor-not-allowed'
                      : paymentMethod === 'prepaid'
                        ? 'border-[#1B3A2D] bg-[#EEF2EF] cursor-pointer'
                        : 'border-[#E3E1DA] hover:border-[#6B8275] cursor-pointer'
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    disabled={!prepaidReady}
                    checked={paymentMethod === 'prepaid'}
                    onChange={() => setPaymentMethod('prepaid')}
                    className="mt-1 accent-[#1B3A2D]"
                  />
                  <div>
                    <div className="flex items-center gap-2 text-sm font-medium text-[#1F2421]">
                      <CreditCard className="w-4 h-4 text-[#1B3A2D]" strokeWidth={1.5} />
                      Online Payment via Safepay
                      {!prepaidReady && (
                        <span className="text-xs font-normal text-[#5F6662]">
                          · Coming soon
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#5F6662] mt-1 leading-relaxed">
                      {prepaidReady
                        ? 'Pay securely via Safepay. Orders are marked paid only after server-side verification.'
                        : 'Online payments via Safepay are currently disabled until merchant credentials are configured. Please complete your order with Cash on Delivery.'}
                    </p>
                  </div>
                </label>

                {error && (
                  <div className="p-3.5 bg-[#FDF2F2] border border-[#E5B8B8] text-sm text-[#9B2C2C]">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || !cart?.canCheckout}
                  className="w-full py-3.5 bg-[#1B3A2D] text-white text-sm font-medium hover:bg-[#132B21] transition-colors disabled:opacity-50"
                >
                  {submitting
                    ? 'Placing order...'
                    : paymentMethod === 'cod'
                      ? `Place Cash on Delivery Order (${totals ? formatMoney(totals.grandTotalCents, totals.currency) : ''})`
                      : 'Continue to Online Payment'}
                </button>
              </section>
            </div>

            {totals && (
              <aside className="lg:col-span-5 bg-white border border-[#E3E1DA] p-6 sm:p-8 lg:sticky lg:top-24 space-y-5">
                <h2 className="font-serif text-2xl font-medium text-[#1F2421]">
                  Order Summary
                </h2>
                <ul className="divide-y divide-[#E3E1DA] max-h-80 overflow-y-auto">
                  {items.map((item) => (
                    <li key={item.id} className="py-3 flex gap-3.5">
                      <div className="w-16 h-14 shrink-0 bg-[#EFECE5] border border-[#E3E1DA] overflow-hidden">
                        <SafeImage src={item.imageUrl} alt={item.productName} />
                      </div>
                      <div className="flex-1 min-w-0 text-sm">
                        <p className="font-medium text-[#1F2421] truncate">
                          {item.productName}
                        </p>
                        <p className="text-xs text-[#5F6662]">
                          {item.variantName ? `${item.variantName} · ` : ''}Qty {item.quantity}
                        </p>
                      </div>
                      <div className="text-sm tabular-nums text-[#1F2421] shrink-0">
                        {formatMoney(item.lineTotalCents, totals.currency)}
                      </div>
                    </li>
                  ))}
                </ul>

                <dl className="space-y-2 pt-4 border-t border-[#E3E1DA] text-sm">
                  <div className="flex justify-between">
                    <dt className="text-[#5F6662]">Subtotal</dt>
                    <dd className="tabular-nums">
                      {formatMoney(totals.subtotalCents, totals.currency)}
                    </dd>
                  </div>
                  {totals.productDiscountCents > 0 && (
                    <div className="flex justify-between text-[#2D6A4F]">
                      <dt>Product discounts</dt>
                      <dd className="tabular-nums">
                        -{formatMoney(totals.productDiscountCents, totals.currency)}
                      </dd>
                    </div>
                  )}
                  {totals.couponDiscountCents > 0 && (
                    <div className="flex justify-between text-[#2D6A4F]">
                      <dt>Coupon ({totals.couponCode})</dt>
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
                  <div className="flex justify-between">
                    <dt className="text-[#5F6662]">Tax</dt>
                    <dd className="tabular-nums">
                      {formatMoney(totals.taxCents, totals.currency)}
                    </dd>
                  </div>
                  <div className="flex justify-between pt-3 border-t border-[#E3E1DA] text-base font-medium text-[#1F2421]">
                    <dt>Total Payable</dt>
                    <dd className="tabular-nums">
                      {formatMoney(totals.grandTotalCents, totals.currency)}
                    </dd>
                  </div>
                  <div className="flex justify-between text-xs text-[#5F6662] pt-1">
                    <dt>Amount Paid Now</dt>
                    <dd className="tabular-nums">$0.00</dd>
                  </div>
                  <div className="flex justify-between text-xs text-[#5F6662]">
                    <dt>Outstanding Balance</dt>
                    <dd className="tabular-nums">
                      {formatMoney(totals.grandTotalCents, totals.currency)}
                    </dd>
                  </div>
                </dl>
              </aside>
            )}
          </form>
        )}
      </div>
    </>
  );
}
