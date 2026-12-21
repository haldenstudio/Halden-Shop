export function formatMoney(cents: number, currency = 'USD'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
  }).format(cents / 100);
}

export function formatDate(iso: string): string {
  const normalized = iso.includes('T') || iso.includes('Z') ? iso : `${iso.replace(' ', 'T')}Z`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatDateTime(iso: string): string {
  const normalized = iso.includes('T') || iso.includes('Z') ? iso : `${iso.replace(' ', 'T')}Z`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function labelizeStatus(status: string): string {
  const map: Record<string, string> = {
    pending: 'Pending',
    confirmed: 'Confirmed',
    processing: 'Processing',
    packed: 'Packed',
    shipped: 'Shipped',
    out_for_delivery: 'Out for Delivery',
    delivered: 'Delivered',
    cancelled: 'Cancelled',
    return_requested: 'Return Requested',
    returned: 'Returned',
    refunded: 'Refunded',
    failed: 'Failed',
    unpaid_cod: 'Cash on Delivery (Unpaid)',
    cod_collected: 'COD Collected',
    paid: 'Paid',
    requested: 'Requested',
    under_review: 'Under Review',
    approved: 'Approved',
    rejected: 'Rejected',
    pickup_arranged: 'Pickup Arranged',
    item_received: 'Item Received',
    inspection: 'Inspection',
    refund_pending: 'Refund Pending',
    closed: 'Closed',
    completed: 'Completed',
  };
  return map[status] || status.replaceAll('_', ' ');
}

export function saveRecentlyViewedSlug(slug: string): void {
  try {
    const raw = localStorage.getItem('am_recently_viewed');
    const prev: string[] = raw ? JSON.parse(raw) : [];
    const next = [slug, ...prev.filter((s) => s !== slug)].slice(0, 6);
    localStorage.setItem('am_recently_viewed', JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function getRecentlyViewedSlugs(): string[] {
  try {
    const raw = localStorage.getItem('am_recently_viewed');
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((s) => typeof s === 'string') : [];
  } catch {
    return [];
  }
}
