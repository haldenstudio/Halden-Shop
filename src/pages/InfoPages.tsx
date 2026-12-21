import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatMoney } from '../lib/format';
import { useStore } from '../context/StoreContext';
import { STORE_BRANDING, STORE_DEFAULTS } from '../../store.config';
import { SafeImage } from '../components/SafeImage';
import { SeoHead } from '../components/SeoHead';

export function FaqsPage() {
  const { storeConfig } = useStore();
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  const branding = storeConfig?.branding || STORE_BRANDING;
  const storeName = storeConfig?.storeName || STORE_BRANDING.storeName;
  const faqItems = branding.faqs;

  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqItems.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  };

  return (
    <>
      <SeoHead
        title="Frequently Asked Questions"
        description={`Answers to common questions about ordering, Cash on Delivery, shipping, tracking, returns, and refunds at ${storeName}.`}
        jsonLd={faqJsonLd}
      />
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
        <p className="text-xs text-[#5F6662] mb-2">Customer Support</p>
        <h1 className="font-serif text-4xl sm:text-5xl font-medium text-[#1F2421] mb-4">
          Frequently asked questions
        </h1>
        <p className="text-sm sm:text-base text-[#5F6662] mb-10 leading-relaxed">
          Clear answers on ordering, Cash on Delivery, shipping, returns, and account
          support.
        </p>

        <div className="border-t border-[#E3E1DA] divide-y divide-[#E3E1DA]">
          {faqItems.map((item, idx) => {
            const open = openIdx === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  onClick={() => setOpenIdx(open ? null : idx)}
                  aria-expanded={open}
                  className="w-full py-5 flex items-center justify-between gap-4 text-left"
                >
                  <span className="text-[15px] font-medium text-[#1F2421]">
                    {item.q}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#5F6662] shrink-0 transition-transform duration-200 ${
                      open ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {open && (
                  <p className="pb-5 text-sm text-[#49504C] leading-relaxed pr-6">
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-12 p-8 bg-white border border-[#E3E1DA] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-serif text-2xl text-[#1F2421]">Still need help?</h2>
            <p className="text-sm text-[#5F6662] mt-1">
              Our support team replies within {branding.contact.responseWindow}.
            </p>
          </div>
          <Link
            to="/contact"
            className="px-6 py-3 bg-[#1B3A2D] text-white text-sm font-medium hover:bg-[#132B21] whitespace-nowrap text-center"
          >
            Contact Support
          </Link>
        </div>
      </div>
    </>
  );
}

export function AboutPage() {
  const { storeConfig } = useStore();
  const branding = storeConfig?.branding || STORE_BRANDING;
  const storeName = storeConfig?.storeName || STORE_BRANDING.storeName;

  return (
    <>
      <SeoHead
        title="About Us"
        description={`Learn about ${storeName} and our commitment to practical everyday products, transparent pricing, and reliable support.`}
      />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
        <div className="max-w-2xl mb-10">
          <p className="text-xs text-[#5F6662] mb-2">About {storeName}</p>
          <h1 className="font-serif text-4xl sm:text-5xl font-medium text-[#1F2421] mb-4 leading-tight">
            {branding.story.headline}
          </h1>
          <p className="text-base text-[#49504C] leading-relaxed">
            {branding.story.paragraphs[0]}
          </p>
        </div>

        <div className="aspect-[16/10] w-full bg-[#EFECE5] border border-[#E3E1DA] overflow-hidden mb-12">
          <SafeImage
            src={branding.hero.imageUrl}
            alt={branding.hero.imageAlt}
            className="w-full h-full object-cover"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-6 border-t border-[#E3E1DA]">
          {branding.story.pillars.map((pillar) => (
            <div key={pillar.title}>
              <h2 className="font-serif text-2xl text-[#1F2421] mb-2">{pillar.title}</h2>
              <p className="text-sm text-[#5F6662] leading-relaxed">{pillar.text}</p>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

export function ContactPage() {
  const { storeConfig } = useStore();
  const branding = storeConfig?.branding || STORE_BRANDING;
  const storeName = storeConfig?.storeName || STORE_BRANDING.storeName;
  const supportEmail = storeConfig?.supportEmail || STORE_DEFAULTS.supportEmail;

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState(''); // Honeypot
  const [busy, setBusy] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);
    setBusy(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/contact', {
        method: 'POST',
        body: JSON.stringify({ name, email, phone, subject, message, website }),
      });
      setSuccessMessage(res.message);
      setName('');
      setEmail('');
      setPhone('');
      setSubject('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SeoHead
        title="Contact Us"
        description={`Get in touch with ${storeName} customer support for order assistance, product questions, or return inquiries.`}
      />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14">
          <div className="lg:col-span-5 space-y-6">
            <div>
              <p className="text-xs text-[#5F6662] mb-2">Customer Care</p>
              <h1 className="font-serif text-4xl sm:text-5xl font-medium text-[#1F2421] mb-4">
                Contact us
              </h1>
              <p className="text-sm sm:text-base text-[#5F6662] leading-relaxed">
                {branding.contact.intro}
              </p>
            </div>
            <div className="pt-6 border-t border-[#E3E1DA] space-y-4 text-sm">
              <div>
                <div className="text-xs text-[#5F6662] mb-0.5">Email</div>
                <a
                  href={`mailto:${supportEmail}`}
                  className="text-[#1B3A2D] underline underline-offset-4"
                >
                  {supportEmail}
                </a>
              </div>
              <div>
                <div className="text-xs text-[#5F6662] mb-0.5">Response Time</div>
                <p className="text-[#1F2421]">{branding.contact.responseWindow}</p>
              </div>
              <div>
                <div className="text-xs text-[#5F6662] mb-0.5">Self-Service</div>
                <p className="text-[#1F2421]">
                  <Link to="/track-order" className="underline text-[#1B3A2D]">
                    Track an order
                  </Link>{' '}
                  or{' '}
                  <Link to="/faqs" className="underline text-[#1B3A2D]">
                    browse FAQs
                  </Link>
                  .
                </p>
              </div>
            </div>
          </div>

          <form
            onSubmit={handleSubmit}
            className="lg:col-span-7 bg-white border border-[#E3E1DA] p-6 sm:p-8 space-y-4"
          >
            {/* Invisible honeypot field to deter automated spam submissions */}
            <div className="hidden" aria-hidden="true">
              <label htmlFor="contact-website">Leave blank</label>
              <input
                id="contact-website"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="c-name" className="block text-xs font-medium mb-1.5">
                  Name *
                </label>
                <input
                  id="c-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E3E1DA] focus:outline-none focus:border-[#1B3A2D]"
                />
              </div>
              <div>
                <label htmlFor="c-email" className="block text-xs font-medium mb-1.5">
                  Email *
                </label>
                <input
                  id="c-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E3E1DA] focus:outline-none focus:border-[#1B3A2D]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="c-phone" className="block text-xs font-medium mb-1.5">
                  Phone (optional)
                </label>
                <input
                  id="c-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E3E1DA] focus:outline-none focus:border-[#1B3A2D]"
                />
              </div>
              <div>
                <label htmlFor="c-subject" className="block text-xs font-medium mb-1.5">
                  Subject *
                </label>
                <input
                  id="c-subject"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E3E1DA] focus:outline-none focus:border-[#1B3A2D]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="c-message" className="block text-xs font-medium mb-1.5">
                Message *
              </label>
              <textarea
                id="c-message"
                required
                minLength={10}
                rows={5}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#E3E1DA] focus:outline-none focus:border-[#1B3A2D]"
              />
            </div>

            {successMessage && (
              <div className="p-4 bg-[#EEF2EF] border border-[#DCE4DF] text-sm text-[#1B3A2D]">
                {successMessage}
              </div>
            )}
            {error && (
              <div className="p-4 bg-[#FDF2F2] border border-[#E5B8B8] text-sm text-[#9B2C2C]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="px-7 py-3 bg-[#1B3A2D] text-white text-sm font-medium hover:bg-[#132B21] disabled:opacity-50"
            >
              {busy ? 'Sending...' : 'Send Message'}
            </button>
          </form>
        </div>
      </div>
    </>
  );
}

type PolicyKey = 'shipping' | 'returns' | 'privacy' | 'terms' | 'payments';

function buildPolicies(params: {
  storeName: string;
  currency: string;
  freeShippingLabel: string;
  standardShippingLabel: string;
  returnWindowDays: number;
}): Record<
  PolicyKey,
  { title: string; description: string; updated: string; sections: Array<{ heading: string; body: string }> }
> {
  return {
    shipping: {
      title: 'Shipping Policy',
      description: 'Dispatch times, shipping rates, and free delivery threshold details.',
      updated: 'December 2026',
      sections: [
        {
          heading: 'Order Preparation',
          body: 'In-stock orders are carefully packed and dispatched within 1–2 business days. Multi-item orders may occasionally ship in separate parcels for safe transit.',
        },
        {
          heading: 'Rates & Free Shipping Threshold',
          body: `Standard shipping is complimentary on eligible orders over ${params.freeShippingLabel} (after product and coupon discounts). Orders below this threshold carry a flat ${params.standardShippingLabel} standard shipping fee, calculated automatically on the server before checkout.`,
        },
        {
          heading: 'Estimated Transit Times',
          body: 'Delivery generally takes 3–7 business days depending on your city and carrier schedule. Actual delivery times may vary during peak periods or weather disruptions.',
        },
        {
          heading: 'Tracking & Delivery Issues',
          body: 'You can check order progress anytime from Account → My Orders or the Track Order page using your order number and checkout email address.',
        },
      ],
    },
    returns: {
      title: 'Return & Refund Policy',
      description: 'Eligibility, return request process, inspection, and refund timelines.',
      updated: 'December 2026',
      sections: [
        {
          heading: 'Return Window & Eligibility',
          body: `Delivered items may be requested for return within ${params.returnWindowDays} days of delivery, provided items are unused and returned with their original packaging where applicable. Damaged or incorrect shipments should be reported with supporting photos.`,
        },
        {
          heading: 'Submitting a Return Request',
          body: 'Sign in to your account and visit Returns & Refunds → New Return Request. Select the eligible order, item quantities, and reason. One automated acknowledgement email is sent per submitted return request.',
        },
        {
          heading: 'Review, Inspection & Refunds',
          body: 'Return requests are reviewed within 1–3 working days. Refunds are never marked complete until the returned item has been received, inspected, and the refund transaction is officially recorded.',
        },
        {
          heading: 'Cancellations',
          body: 'Orders in Pending or Confirmed status may be cancelled directly from your Order Details page before fulfillment begins.',
        },
      ],
    },
    privacy: {
      title: 'Privacy Policy',
      description: `How ${params.storeName} collects, secures, and uses customer account and order data.`,
      updated: 'December 2026',
      sections: [
        {
          heading: 'Information We Collect',
          body: 'We collect information you provide directly during registration, checkout, returns, and contact submissions — including name, email address, phone number, and delivery address.',
        },
        {
          heading: 'Authentication & Security',
          body: 'Passwords are protected with salted cryptographic hashing (scrypt) and never stored in plaintext or browser storage. Active sessions use HTTP-only cookies and expire automatically.',
        },
        {
          heading: 'Order Privacy & Data Isolation',
          body: 'Customer accounts can only access their own orders, return requests, and uploaded evidence photos. Public order tracking requires verifying both order number and checkout email.',
        },
        {
          heading: 'Data Requests',
          body: 'To inquire about updating or deleting your stored customer information, contact our support inbox through the Contact Us page.',
        },
      ],
    },
    terms: {
      title: 'Terms & Conditions',
      description: `Terms governing use of the ${params.storeName} online storefront.`,
      updated: 'December 2026',
      sections: [
        {
          heading: 'Pricing & Order Acceptance',
          body: 'All prices, coupon eligibility, shipping fees, and totals are calculated and verified on our server during checkout. Stock is reserved atomically at order placement; orders cannot proceed when stock is insufficient.',
        },
        {
          heading: 'Product Descriptions & Specifications',
          body: 'We aim to keep product photography, dimensions, and availability accurate across our catalog. Minor variations in color rendering may occur between screens.',
        },
        {
          heading: 'Acceptable Use',
          body: 'Automated abuse, spam submissions, unauthorized access attempts, and fraudulent return claims are prohibited and subject to rate limiting and account restrictions.',
        },
      ],
    },
    payments: {
      title: 'Payment Information',
      description: 'Information about Cash on Delivery and future online payment integration.',
      updated: 'December 2026',
      sections: [
        {
          heading: 'Cash on Delivery (COD)',
          body: 'Cash on Delivery is enabled for storefront orders. Unpaid COD orders remain clearly marked as Cash on Delivery (Unpaid) until collected upon delivery and are not counted as collected revenue beforehand.',
        },
        {
          heading: 'Safepay Online Payments (Coming Soon)',
          body: 'Our payment layer is designed around a modular Safepay provider adapter with server-side payment verification, HMAC-SHA256 webhook checks, and duplicate-event protection. Online payments remain disabled until real Safepay merchant credentials are configured.',
        },
        {
          heading: 'Accurate Financial Arithmetic',
          body: `All subtotals, product discounts, coupons, shipping fees, and taxes (${params.currency}) are computed server-side in integer minor currency units to prevent rounding discrepancies.`,
        },
      ],
    },
  };
}

export function PolicyPage({ policyKey }: { policyKey: PolicyKey }) {
  const { storeConfig } = useStore();
  const pricing = storeConfig?.pricing;
  const currency = pricing?.currency || STORE_DEFAULTS.currency;
  const policies = buildPolicies({
    storeName: storeConfig?.storeName || STORE_BRANDING.storeName,
    currency,
    freeShippingLabel: formatMoney(
      pricing?.freeShippingThresholdCents ?? STORE_DEFAULTS.freeShippingThresholdCents,
      currency,
    ),
    standardShippingLabel: formatMoney(
      pricing?.standardShippingCents ?? STORE_DEFAULTS.standardShippingCents,
      currency,
    ),
    returnWindowDays: pricing?.returnWindowDays ?? STORE_DEFAULTS.returnWindowDays,
  });
  const doc = policies[policyKey];

  return (
    <>
      <SeoHead title={doc.title} description={doc.description} />
      <article className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
        <p className="text-xs text-[#5F6662] mb-2">Policy · Updated {doc.updated}</p>
        <h1 className="font-serif text-4xl sm:text-5xl font-medium text-[#1F2421] mb-8">
          {doc.title}
        </h1>
        <div className="space-y-8 border-t border-[#E3E1DA] pt-8">
          {doc.sections.map((s) => (
            <section key={s.heading}>
              <h2 className="font-serif text-2xl font-medium text-[#1F2421] mb-2">
                {s.heading}
              </h2>
              <p className="text-[15px] text-[#49504C] leading-relaxed">{s.body}</p>
            </section>
          ))}
        </div>
        <div className="mt-12 pt-6 border-t border-[#E3E1DA] text-sm text-[#5F6662]">
          Questions about this policy?{' '}
          <Link to="/contact" className="text-[#1B3A2D] underline underline-offset-4">
            Contact our support team
          </Link>
          .
        </div>
      </article>
    </>
  );
}

export function NotFoundPage() {
  return (
    <>
      <SeoHead title="Page Not Found" description="The requested page could not be found." noIndex />
      <div className="max-w-xl mx-auto px-6 py-24 text-center">
        <p className="text-xs font-mono text-[#5F6662] mb-3">404</p>
        <h1 className="font-serif text-4xl sm:text-5xl font-medium text-[#1F2421] mb-4">
          Page not found
        </h1>
        <p className="text-sm text-[#5F6662] mb-8 leading-relaxed">
          We could not locate that page. Try returning to the storefront home or browsing
          our full collection.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link
            to="/"
            className="px-6 py-3 bg-[#1B3A2D] text-white text-sm font-medium hover:bg-[#132B21]"
          >
            Back to Home
          </Link>
          <Link
            to="/shop"
            className="px-6 py-3 border border-[#E3E1DA] bg-white text-sm text-[#1F2421] hover:border-[#1B3A2D]"
          >
            Shop All Products
          </Link>
        </div>
      </div>
    </>
  );
}
