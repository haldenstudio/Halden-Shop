import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import { formatDate, formatDateTime, formatMoney, labelizeStatus } from '../lib/format';
import { SeoHead } from '../components/SeoHead';
import { useStore } from '../context/StoreContext';
import type { OrderDetail, ReturnRequestView } from '../lib/types';

export function ReturnStatusPage() {
  const [returns, setReturns] = useState<ReturnRequestView[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ returns: ReturnRequestView[] }>('/api/returns')
      .then((res) => setReturns(res.returns))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <>
      <SeoHead title="Returns & Refunds" description="Track your return requests." noIndex />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <Link to="/account" className="text-xs text-[#1B3A2D] hover:underline">
              &larr; Back to Account
            </Link>
            <h1 className="font-serif text-4xl font-medium text-[#1F2421] mt-2">
              Returns &amp; Refunds
            </h1>
          </div>
          <Link
            to="/account/returns/new"
            className="px-5 py-2.5 bg-[#1B3A2D] text-white text-sm font-medium hover:bg-[#132B21]"
          >
            New Return Request
          </Link>
        </div>

        {loading ? (
          <p className="text-sm text-[#5F6662]">Loading return requests...</p>
        ) : returns.length === 0 ? (
          <div className="bg-white border border-[#E3E1DA] p-12 text-center">
            <h2 className="font-serif text-2xl text-[#1F2421] mb-2">
              No return requests submitted
            </h2>
            <p className="text-sm text-[#5F6662] mb-6 max-w-md mx-auto">
              Delivered orders within our 30-day return window are eligible to request a
              return directly from your account.
            </p>
            <Link
              to="/account/returns/new"
              className="inline-block px-6 py-2.5 bg-[#1B3A2D] text-white text-sm font-medium"
            >
              Check Return Eligibility
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {returns.map((rr) => (
              <div key={rr.id} className="bg-white border border-[#E3E1DA] p-6 sm:p-8">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#E3E1DA]">
                  <div>
                    <div className="font-mono text-sm font-medium text-[#1F2421]">
                      {rr.returnNumber}
                    </div>
                    <div className="text-xs text-[#5F6662] mt-1">
                      Order {rr.orderNumber} · Submitted {formatDate(rr.createdAt)}
                    </div>
                  </div>
                  <div className="text-sm font-medium text-[#1B3A2D]">
                    {labelizeStatus(rr.status)}
                  </div>
                </div>

                <div className="py-4 text-sm space-y-2">
                  <p>
                    <span className="text-[#5F6662]">Reason:</span> {rr.reason}
                  </p>
                  {rr.explanation && (
                    <p className="text-[#49504C]">{rr.explanation}</p>
                  )}
                  {rr.decisionNote && (
                    <p className="text-xs text-[#1B3A2D] bg-[#EEF2EF] p-3 border border-[#DCE4DF]">
                      Decision note: {rr.decisionNote}
                    </p>
                  )}
                </div>

                <ul className="divide-y divide-[#E3E1DA] border-t border-[#E3E1DA] text-sm">
                  {rr.items.map((item) => (
                    <li key={item.orderItemId} className="py-2.5 flex justify-between gap-4">
                      <span>
                        {item.productName}
                        {item.variantName ? ` (${item.variantName})` : ''} &times;{' '}
                        {item.quantity}
                      </span>
                      <span className="tabular-nums text-[#5F6662]">
                        {formatMoney(item.unitRefundCents * item.quantity)}
                      </span>
                    </li>
                  ))}
                </ul>

                {rr.refunds.length > 0 && (
                  <div className="mt-4 pt-4 border-t border-[#E3E1DA] text-xs space-y-1">
                    <div className="font-semibold text-[#1F2421]">Recorded Refunds</div>
                    {rr.refunds.map((rf) => (
                      <div key={rf.id} className="flex justify-between text-[#5F6662]">
                        <span>
                          {labelizeStatus(rf.status)}
                          {rf.gatewayReference ? ` · Ref: ${rf.gatewayReference}` : ''}
                        </span>
                        <span className="tabular-nums font-medium text-[#1F2421]">
                          {formatMoney(rf.amountCents, rf.currency)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-5 pt-4 border-t border-[#E3E1DA]">
                  <div className="text-xs font-semibold text-[#5F6662] mb-2">History</div>
                  <ul className="space-y-1 text-xs text-[#5F6662]">
                    {rr.history.map((h, i) => (
                      <li key={i} className="flex justify-between gap-4">
                        <span>
                          <strong className="text-[#1F2421]">
                            {labelizeStatus(h.toStatus)}
                          </strong>
                          {h.note ? ` — ${h.note}` : ''}
                        </span>
                        <span className="tabular-nums shrink-0">
                          {formatDateTime(h.createdAt)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

export function ReturnRequestPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { notify } = useStore();

  const [orders, setOrders] = useState<OrderDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedOrderNumber, setSelectedOrderNumber] = useState(
    searchParams.get('order') || '',
  );
  const [selectedQuantities, setSelectedQuantities] = useState<Record<number, number>>({});
  const [reason, setReason] = useState('Arrived damaged or defective');
  const [explanation, setExplanation] = useState('');
  const [evidenceDataUrls, setEvidenceDataUrls] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const idempotencyKeyRef = useRef(
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? `ret-${crypto.randomUUID()}`
      : `ret-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );

  useEffect(() => {
    apiRequest<{ orders: OrderDetail[] }>('/api/orders')
      .then((res) => {
        const eligible = res.orders.filter((o) => o.canRequestReturn);
        setOrders(eligible);
        if (!selectedOrderNumber && eligible.length > 0) {
          setSelectedOrderNumber(eligible[0].orderNumber);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const selectedOrder = orders.find((o) => o.orderNumber === selectedOrderNumber) || null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 3);
    Promise.all(
      files.map(
        (file) =>
          new Promise<string>((resolve, reject) => {
            if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
              reject(new Error('Only JPEG, PNG, and WebP images are accepted.'));
              return;
            }
            if (file.size > 3 * 1024 * 1024) {
              reject(new Error('Each image must be 3 MB or smaller.'));
              return;
            }
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(new Error('Failed to read image file.'));
            reader.readAsDataURL(file);
          }),
      ),
    )
      .then((urls) => {
        setEvidenceDataUrls(urls);
        setError(null);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Invalid file.');
      });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!selectedOrder) {
      setError('Please select an eligible order.');
      return;
    }

    const items = Object.entries(selectedQuantities)
      .map(([id, qty]) => ({ orderItemId: Number(id), quantity: qty }))
      .filter((i) => i.quantity > 0);

    if (items.length === 0) {
      setError('Select at least one product quantity to return.');
      return;
    }

    setBusy(true);
    try {
      const res = await apiRequest<{ returnRequest: ReturnRequestView }>('/api/returns', {
        method: 'POST',
        body: JSON.stringify({
          orderNumber: selectedOrder.orderNumber,
          reason,
          explanation,
          items,
          evidenceDataUrls,
          idempotencyKey: idempotencyKeyRef.current,
        }),
      });
      notify(`Return request ${res.returnRequest.returnNumber} submitted.`, 'success');
      navigate('/account/returns');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit return request.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SeoHead
        title="Request a Return"
        description="Submit a return request for an eligible delivered order."
        noIndex
      />
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
        <div className="mb-8">
          <Link to="/account/returns" className="text-xs text-[#1B3A2D] hover:underline">
            &larr; Back to Returns
          </Link>
          <h1 className="font-serif text-4xl font-medium text-[#1F2421] mt-2">
            Request a return
          </h1>
          <p className="text-sm text-[#5F6662] mt-2 leading-relaxed">
            Delivered orders within our 30-day window are eligible below. Only one
            acknowledgement email is sent per return request.
          </p>
        </div>

        {loading ? (
          <p className="text-sm text-[#5F6662]">Checking eligible orders...</p>
        ) : orders.length === 0 ? (
          <div className="bg-white border border-[#E3E1DA] p-10 text-center">
            <h2 className="font-serif text-2xl text-[#1F2421] mb-2">
              No eligible delivered orders found
            </h2>
            <p className="text-sm text-[#5F6662] mb-6 max-w-md mx-auto">
              Return requests can be submitted once an order has been delivered and is
              within the 30-day return window. Need help with an order in transit? Contact
              our support team.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link
                to="/account/orders"
                className="px-5 py-2.5 bg-[#1B3A2D] text-white text-sm font-medium"
              >
                View My Orders
              </Link>
              <Link
                to="/contact"
                className="px-5 py-2.5 border border-[#E3E1DA] text-sm text-[#1F2421]"
              >
                Contact Support
              </Link>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="bg-white border border-[#E3E1DA] p-6 sm:p-8 space-y-6"
          >
            <div>
              <label htmlFor="ret-order" className="block text-xs font-medium mb-1.5">
                Eligible order
              </label>
              <select
                id="ret-order"
                value={selectedOrderNumber}
                onChange={(e) => {
                  setSelectedOrderNumber(e.target.value);
                  setSelectedQuantities({});
                }}
                className="w-full px-3.5 py-2.5 text-sm border border-[#E3E1DA] bg-white focus:outline-none focus:border-[#1B3A2D]"
              >
                {orders.map((o) => (
                  <option key={o.id} value={o.orderNumber}>
                    {o.orderNumber} — {formatDate(o.createdAt)} (
                    {formatMoney(o.grandTotalCents, o.currency)})
                  </option>
                ))}
              </select>
            </div>

            {selectedOrder && (
              <div>
                <div className="text-xs font-medium mb-2">Select items and quantities</div>
                <div className="divide-y divide-[#E3E1DA] border border-[#E3E1DA]">
                  {selectedOrder.items.map((item) => {
                    const remaining = Math.max(0, item.quantity - item.returnedQuantity);
                    return (
                      <div
                        key={item.id}
                        className="p-4 flex items-center justify-between gap-4 text-sm"
                      >
                        <div>
                          <p className="font-medium text-[#1F2421]">{item.productName}</p>
                          <p className="text-xs text-[#5F6662]">
                            {item.variantName ? `${item.variantName} · ` : ''}
                            Eligible qty: {remaining}
                          </p>
                        </div>
                        <select
                          disabled={remaining === 0}
                          value={selectedQuantities[item.id] || 0}
                          onChange={(e) =>
                            setSelectedQuantities((prev) => ({
                              ...prev,
                              [item.id]: Number(e.target.value),
                            }))
                          }
                          className="px-3 py-2 text-xs border border-[#E3E1DA] bg-white"
                        >
                          {Array.from({ length: remaining + 1 }, (_, n) => (
                            <option key={n} value={n}>
                              {n === 0 ? 'Do not return' : `Return ${n}`}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label htmlFor="ret-reason" className="block text-xs font-medium mb-1.5">
                Return reason
              </label>
              <select
                id="ret-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#E3E1DA] bg-white"
              >
                <option>Arrived damaged or defective</option>
                <option>Incorrect item or variant received</option>
                <option>Item did not match expectation</option>
                <option>Ordered by mistake</option>
                <option>Other reason</option>
              </select>
            </div>

            <div>
              <label htmlFor="ret-note" className="block text-xs font-medium mb-1.5">
                Additional explanation
              </label>
              <textarea
                id="ret-note"
                rows={4}
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
                placeholder="Share helpful details about the item condition or packaging."
                className="w-full px-3.5 py-2.5 text-sm border border-[#E3E1DA] focus:outline-none focus:border-[#1B3A2D]"
              />
            </div>

            <div>
              <label htmlFor="ret-files" className="block text-xs font-medium mb-1.5">
                Supporting photos (optional — up to 3 JPEG/PNG/WebP images, max 3 MB each)
              </label>
              <input
                id="ret-files"
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="text-xs text-[#5F6662]"
              />
              {evidenceDataUrls.length > 0 && (
                <div className="flex gap-3 mt-3">
                  {evidenceDataUrls.map((url, idx) => (
                    <img
                      key={idx}
                      src={url}
                      alt={`Evidence preview ${idx + 1}`}
                      className="w-20 h-20 object-cover border border-[#E3E1DA]"
                    />
                  ))}
                </div>
              )}
            </div>

            {error && (
              <div className="p-3 bg-[#FDF2F2] border border-[#E5B8B8] text-xs text-[#9B2C2C]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="px-7 py-3 bg-[#1B3A2D] text-white text-sm font-medium hover:bg-[#132B21] disabled:opacity-50"
            >
              {busy ? 'Submitting...' : 'Submit Return Request'}
            </button>
          </form>
        )}
      </div>
    </>
  );
}
