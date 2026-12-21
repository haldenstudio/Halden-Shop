import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import { formatDate, formatDateTime, formatMoney, labelizeStatus } from '../lib/format';
import { SeoHead } from '../components/SeoHead';
import { SafeImage } from '../components/SafeImage';
import { useStore } from '../context/StoreContext';
import type { OrderDetail } from '../lib/types';

function OrderSummaryView({
  order,
  onCancelled,
  showActions = true,
}: {
  order: OrderDetail;
  onCancelled?: (updated: OrderDetail) => void;
  showActions?: boolean;
}) {
  const { notify } = useStore();
  const [cancelling, setCancelling] = useState(false);

  const handleCancel = async () => {
    setCancelling(true);
    try {
      const res = await apiRequest<{ order: OrderDetail }>(
        `/api/orders/${encodeURIComponent(order.orderNumber)}/cancel`,
        { method: 'POST', body: JSON.stringify({ reason: 'Cancelled by customer' }) },
      );
      notify(`Order ${order.orderNumber} cancelled.`, 'info');
      onCancelled?.(res.order);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to cancel order.', 'error');
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="bg-white border border-[#E3E1DA] p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b border-[#E3E1DA]">
          <div>
            <div className="text-xs text-[#5F6662] mb-1">
              Placed {formatDate(order.createdAt)} ·{' '}
              {order.paymentMethod === 'cod' ? 'Cash on Delivery' : 'Prepaid'}
            </div>
            <h2 className="font-mono text-xl font-medium text-[#1F2421]">
              {order.orderNumber}
            </h2>
            {order.trackingNumber && (
              <p className="text-xs text-[#5F6662] mt-1">
                Tracking number: <span className="font-mono">{order.trackingNumber}</span>
              </p>
            )}
          </div>
          <div className="text-left sm:text-right">
            <div className="text-sm font-medium text-[#1B3A2D]">
              Status: {labelizeStatus(order.orderStatus)}
            </div>
            <div className="text-xs text-[#5F6662] mt-0.5">
              Payment: {labelizeStatus(order.paymentStatus)}
            </div>
          </div>
        </div>

        {/* Items */}
        <div className="divide-y divide-[#E3E1DA]">
          {order.items.map((item) => (
            <div key={item.id} className="py-4 flex gap-4">
              <div className="w-16 h-16 shrink-0 bg-[#EFECE5] border border-[#E3E1DA] overflow-hidden">
                <SafeImage src={item.imageUrl} alt={item.productName} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-[#1F2421]">{item.productName}</p>
                <p className="text-xs text-[#5F6662] mt-0.5">
                  {item.variantName ? `${item.variantName} · ` : ''}
                  SKU: <span className="font-mono">{item.sku}</span> · Qty {item.quantity}
                </p>
                {item.returnedQuantity > 0 && (
                  <p className="text-xs text-[#A16207] mt-1">
                    Return requested/processed for {item.returnedQuantity} unit(s)
                  </p>
                )}
              </div>
              <div className="text-sm tabular-nums font-medium text-[#1F2421] shrink-0">
                {formatMoney(item.lineTotalCents, order.currency)}
              </div>
            </div>
          ))}
        </div>

        {/* Totals & Address */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-6 border-t border-[#E3E1DA]">
          <div className="text-sm">
            <h3 className="font-sans text-xs font-semibold tracking-wider text-[#5F6662] mb-2">
              Delivery Details
            </h3>
            <p className="font-medium text-[#1F2421]">{order.shippingName}</p>
            <p className="text-[#49504C]">{order.shippingAddress}</p>
            <p className="text-[#49504C]">
              {order.shippingCity} {order.shippingPostalCode}
            </p>
            <p className="text-[#5F6662] mt-1">{order.shippingPhone}</p>
            <p className="text-[#5F6662]">{order.shippingEmail}</p>
            {order.deliveryInstructions && (
              <p className="text-xs text-[#5F6662] mt-2">
                Note: {order.deliveryInstructions}
              </p>
            )}
          </div>

          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-[#5F6662]">Subtotal</dt>
              <dd className="tabular-nums">
                {formatMoney(order.subtotalCents, order.currency)}
              </dd>
            </div>
            {order.productDiscountCents > 0 && (
              <div className="flex justify-between text-[#2D6A4F]">
                <dt>Product savings</dt>
                <dd className="tabular-nums">
                  -{formatMoney(order.productDiscountCents, order.currency)}
                </dd>
              </div>
            )}
            {order.couponDiscountCents > 0 && (
              <div className="flex justify-between text-[#2D6A4F]">
                <dt>Coupon ({order.couponCode})</dt>
                <dd className="tabular-nums">
                  -{formatMoney(order.couponDiscountCents, order.currency)}
                </dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-[#5F6662]">Shipping</dt>
              <dd className="tabular-nums">
                {order.shippingCents === 0
                  ? 'Free'
                  : formatMoney(order.shippingCents, order.currency)}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#5F6662]">Tax</dt>
              <dd className="tabular-nums">{formatMoney(order.taxCents, order.currency)}</dd>
            </div>
            <div className="flex justify-between pt-2.5 border-t border-[#E3E1DA] font-medium text-[#1F2421]">
              <dt>Grand Total</dt>
              <dd className="tabular-nums">
                {formatMoney(order.grandTotalCents, order.currency)}
              </dd>
            </div>
            <div className="flex justify-between text-xs text-[#5F6662]">
              <dt>Amount Paid</dt>
              <dd className="tabular-nums">
                {formatMoney(order.amountPaidCents, order.currency)}
              </dd>
            </div>
            <div className="flex justify-between text-xs text-[#1F2421] font-medium">
              <dt>Outstanding Balance</dt>
              <dd className="tabular-nums">
                {formatMoney(order.outstandingCents, order.currency)}
              </dd>
            </div>
          </dl>
        </div>

        {showActions && (order.canCancel || order.canRequestReturn) && (
          <div className="mt-6 pt-5 border-t border-[#E3E1DA] flex flex-wrap gap-3">
            {order.canCancel && (
              <button
                type="button"
                disabled={cancelling}
                onClick={handleCancel}
                className="px-5 py-2.5 border border-[#9B2C2C] text-[#9B2C2C] text-xs font-medium hover:bg-[#FDF2F2] disabled:opacity-50"
              >
                {cancelling ? 'Cancelling...' : 'Cancel Order'}
              </button>
            )}
            {order.canRequestReturn && (
              <Link
                to={`/account/returns/new?order=${encodeURIComponent(order.orderNumber)}`}
                className="px-5 py-2.5 bg-[#1B3A2D] text-white text-xs font-medium hover:bg-[#132B21]"
              >
                Request Return
              </Link>
            )}
          </div>
        )}
      </div>

      {/* Status Timeline */}
      <div className="bg-white border border-[#E3E1DA] p-6 sm:p-8">
        <h3 className="font-serif text-2xl font-medium text-[#1F2421] mb-4">
          Status History
        </h3>
        <ol className="divide-y divide-[#E3E1DA]">
          {order.history.map((h, i) => (
            <li key={i} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-sm">
              <div>
                <span className="font-medium text-[#1F2421]">
                  {labelizeStatus(h.toStatus)}
                </span>
                {h.note && <span className="text-[#5F6662]"> — {h.note}</span>}
              </div>
              <span className="text-xs text-[#5F6662] tabular-nums shrink-0">
                {formatDateTime(h.createdAt)}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

export function MyOrdersPage() {
  const [orders, setOrders] = useState<OrderDetail[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ orders: OrderDetail[] }>('/api/orders')
      .then((res) => setOrders(res.orders))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <>
      <SeoHead title="My Orders" description="View your Alder & Moss order history." noIndex />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
        <div className="flex flex-wrap items-baseline justify-between gap-4 mb-8">
          <div>
            <Link to="/account" className="text-xs text-[#1B3A2D] hover:underline">
              &larr; Back to Account
            </Link>
            <h1 className="font-serif text-4xl font-medium text-[#1F2421] mt-2">
              My Orders
            </h1>
          </div>
          <Link
            to="/track-order"
            className="text-sm text-[#1B3A2D] underline underline-offset-4"
          >
            Track by order number
          </Link>
        </div>

        {loading ? (
          <p className="text-sm text-[#5F6662]">Loading your orders...</p>
        ) : orders.length === 0 ? (
          <div className="bg-white border border-[#E3E1DA] p-12 text-center">
            <h2 className="font-serif text-2xl text-[#1F2421] mb-2">No orders yet</h2>
            <p className="text-sm text-[#5F6662] mb-6">
              When you place an order, its receipt and delivery status will appear here.
            </p>
            <Link
              to="/shop"
              className="inline-block px-6 py-2.5 bg-[#1B3A2D] text-white text-sm font-medium"
            >
              Start Shopping
            </Link>
          </div>
        ) : (
          <div className="bg-white border border-[#E3E1DA] divide-y divide-[#E3E1DA]">
            {orders.map((o) => (
              <Link
                key={o.id}
                to={`/account/orders/${encodeURIComponent(o.orderNumber)}`}
                className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#FAF9F6] transition-colors"
              >
                <div>
                  <div className="font-mono text-sm font-medium text-[#1F2421]">
                    {o.orderNumber}
                  </div>
                  <div className="text-xs text-[#5F6662] mt-1">
                    {formatDate(o.createdAt)} · {o.items.length}{' '}
                    {o.items.length === 1 ? 'line item' : 'line items'} ·{' '}
                    {o.paymentMethod === 'cod' ? 'Cash on Delivery' : 'Prepaid'}
                  </div>
                </div>
                <div className="flex sm:flex-col items-baseline sm:items-end justify-between gap-1">
                  <span className="text-sm font-medium tabular-nums text-[#1F2421]">
                    {formatMoney(o.grandTotalCents, o.currency)}
                  </span>
                  <span className="text-xs text-[#1B3A2D]">
                    {labelizeStatus(o.orderStatus)}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

export function OrderDetailPage() {
  const { orderNumber } = useParams<{ orderNumber: string }>();
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!orderNumber) return;
    apiRequest<{ order: OrderDetail }>(
      `/api/orders/${encodeURIComponent(orderNumber)}`,
    )
      .then((res) => setOrder(res.order))
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Order not found.'),
      )
      .finally(() => setLoading(false));
  }, [orderNumber]);

  return (
    <>
      <SeoHead title={`Order ${orderNumber || ''}`} description="Order details." noIndex />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
        <div className="mb-6">
          <Link to="/account/orders" className="text-xs text-[#1B3A2D] hover:underline">
            &larr; Back to My Orders
          </Link>
          <h1 className="font-serif text-4xl font-medium text-[#1F2421] mt-2">
            Order Details
          </h1>
        </div>

        {loading ? (
          <p className="text-sm text-[#5F6662]">Loading order details...</p>
        ) : error || !order ? (
          <div className="bg-white border border-[#E3E1DA] p-8 text-sm text-[#9B2C2C]">
            {error || 'Order not found.'}
          </div>
        ) : (
          <OrderSummaryView order={order} onCancelled={setOrder} />
        )}
      </div>
    </>
  );
}

export function OrderTrackingPage() {
  const [orderNumber, setOrderNumber] = useState('');
  const [email, setEmail] = useState('');
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setOrder(null);
    setBusy(true);
    try {
      const res = await apiRequest<{ order: OrderDetail }>('/api/orders/track', {
        method: 'POST',
        body: JSON.stringify({ orderNumber, email }),
      });
      setOrder(res.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to locate order.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SeoHead
        title="Track Your Order"
        description="Look up your Alder & Moss order status using your order number and email address."
      />
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
        <div className="max-w-xl mb-10">
          <h1 className="font-serif text-4xl sm:text-5xl font-medium text-[#1F2421] mb-3">
            Track your order
          </h1>
          <p className="text-sm sm:text-base text-[#5F6662] leading-relaxed">
            Enter your order number and the email address used at checkout to verify your
            shipment status.
          </p>
        </div>

        <form
          onSubmit={handleTrack}
          className="bg-white border border-[#E3E1DA] p-6 sm:p-8 grid grid-cols-1 sm:grid-cols-12 gap-4 mb-10"
        >
          <div className="sm:col-span-5">
            <label htmlFor="trk-num" className="block text-xs font-medium mb-1.5">
              Order number
            </label>
            <input
              id="trk-num"
              required
              placeholder="AM-261220-XXXXXX"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#E3E1DA] focus:outline-none focus:border-[#1B3A2D]"
            />
          </div>
          <div className="sm:col-span-5">
            <label htmlFor="trk-email" className="block text-xs font-medium mb-1.5">
              Email address
            </label>
            <input
              id="trk-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-[#E3E1DA] focus:outline-none focus:border-[#1B3A2D]"
            />
          </div>
          <div className="sm:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 bg-[#1B3A2D] text-white text-sm font-medium hover:bg-[#132B21] disabled:opacity-50"
            >
              {busy ? '...' : 'Track'}
            </button>
          </div>
          {error && (
            <div className="sm:col-span-12 text-xs text-[#9B2C2C]">{error}</div>
          )}
        </form>

        {order && <OrderSummaryView order={order} showActions={false} />}
      </div>
    </>
  );
}
