import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Menu, Search, ShoppingBag, User, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { STORE_BRANDING, STORE_DEFAULTS } from '../../store.config';
import { CartDrawer } from './CartDrawer';
import { apiRequest } from '../lib/api';

export function Layout({ children }: { children: React.ReactNode }) {
  const { customer, cart, categories, setCartDrawerOpen, storeConfig, notify } = useStore();
  const [announcementDismissed, setAnnouncementDismissed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterSubmitting, setNewsletterSubmitting] = useState(false);
  const navigate = useNavigate();

  const itemsCount = cart?.totals.itemsCount || 0;
  const branding = storeConfig?.branding || STORE_BRANDING;
  const storeName = storeConfig?.storeName || STORE_BRANDING.storeName;
  const supportEmail = storeConfig?.supportEmail || STORE_DEFAULTS.supportEmail;
  const navCategories = categories.slice(0, 3);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchTerm.trim();
    if (!trimmed) return;
    setSearchOpen(false);
    setMobileMenuOpen(false);
    navigate(`/search?q=${encodeURIComponent(trimmed)}`);
  };

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    setNewsletterSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/newsletter', {
        method: 'POST',
        body: JSON.stringify({ email: newsletterEmail.trim() }),
      });
      notify(res.message, 'success');
      setNewsletterEmail('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to subscribe.', 'error');
    } finally {
      setNewsletterSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F5F1] text-[#1F2421]">
      {!announcementDismissed && (
        <div className="bg-[#1B3A2D] text-[#F6F5F1] text-xs h-9 flex items-center justify-center relative px-10">
          <p className="truncate text-center">
            {storeConfig?.announcement || branding.announcement}
          </p>
          <button
            type="button"
            onClick={() => setAnnouncementDismissed(true)}
            aria-label="Dismiss announcement"
            className="absolute right-3 p-1 text-[#DCE4DF] hover:text-white transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-[#E3E1DA]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Brand wordmark */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden p-1.5 -ml-1.5 text-[#1F2421]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <Link
              to="/"
              className="font-serif text-2xl font-semibold tracking-tight text-[#1B3A2D] whitespace-nowrap shrink-0"
            >
              {storeName}
            </Link>
          </div>

          {/* Zone 2: Clean single-line navigation links (auto-generated from catalog departments) */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm text-[#3A403C]"
          >
            <Link
              to="/shop"
              className="hover:text-[#1B3A2D] hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
            >
              Shop
            </Link>
            {navCategories.map((cat) => (
              <Link
                key={cat.id}
                to={`/category/${cat.slug}`}
                className="hover:text-[#1B3A2D] hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
              >
                {cat.name}
              </Link>
            ))}
            <Link
              to="/about"
              className="hover:text-[#1B3A2D] hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
            >
              About
            </Link>
          </nav>

          {/* Zone 3: Essential commerce utilities */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Search catalog"
              className="p-2 text-[#1F2421] hover:text-[#1B3A2D] transition-colors"
            >
              <Search className="w-[18px] h-[18px]" strokeWidth={1.75} />
            </button>
            <Link
              to={customer ? '/account' : '/login'}
              aria-label={customer ? 'Customer account' : 'Sign in'}
              className="inline-flex items-center gap-1.5 p-2 text-sm text-[#1F2421] hover:text-[#1B3A2D] transition-colors whitespace-nowrap shrink-0"
            >
              <User className="w-[18px] h-[18px]" strokeWidth={1.75} />
              <span className="hidden lg:inline">
                {customer ? customer.fullName.split(' ')[0] : 'Account'}
              </span>
            </Link>
            <button
              type="button"
              onClick={() => setCartDrawerOpen(true)}
              aria-label={`Open shopping bag (${itemsCount} items)`}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#1B3A2D] text-white text-xs font-medium hover:bg-[#132B21] transition-colors whitespace-nowrap shrink-0 tabular-nums"
            >
              <ShoppingBag className="w-4 h-4" strokeWidth={1.75} />
              <span>Bag ({itemsCount})</span>
            </button>
          </div>
        </div>

        {searchOpen && (
          <div className="border-t border-[#E3E1DA] bg-white">
            <form
              onSubmit={handleSearchSubmit}
              className="max-w-3xl mx-auto px-4 sm:px-6 py-4 flex items-center gap-3"
            >
              <Search className="w-4 h-4 text-[#5F6662] shrink-0" />
              <input
                type="search"
                autoFocus
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={branding.searchPlaceholder}
                className="flex-1 bg-transparent text-sm text-[#1F2421] placeholder:text-[#767D79] focus:outline-none py-1.5"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-[#1B3A2D] text-white text-xs font-medium hover:bg-[#132B21] transition-colors whitespace-nowrap"
              >
                Search
              </button>
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
                className="p-2 text-[#5F6662] hover:text-[#1F2421]"
              >
                <X className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex" role="dialog" aria-modal="true">
          <button
            type="button"
            aria-label="Close menu"
            className="fixed inset-0 bg-[#1F2421]/45"
            onClick={() => setMobileMenuOpen(false)}
          />
          <nav className="relative z-10 w-80 max-w-[85vw] bg-white h-full flex flex-col border-r border-[#E3E1DA]">
            <div className="flex items-center justify-between px-6 py-5 border-b border-[#E3E1DA]">
              <span className="font-serif text-2xl font-semibold text-[#1B3A2D]">
                {storeName}
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
                className="p-1.5 text-[#5F6662]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-6 py-4 border-b border-[#E3E1DA]">
              <form onSubmit={handleSearchSubmit} className="flex items-center border border-[#E3E1DA] px-3">
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={branding.searchPlaceholder}
                  className="flex-1 py-2 text-sm bg-transparent focus:outline-none"
                />
                <button type="submit" aria-label="Submit search" className="text-[#1B3A2D] p-1">
                  <Search className="w-4 h-4" />
                </button>
              </form>
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-4 flex flex-col gap-1 text-base">
              {[
                { label: 'Shop All', to: '/shop' },
                ...categories.map((cat) => ({
                  label: cat.name,
                  to: `/category/${cat.slug}`,
                })),
                { label: 'About Us', to: '/about' },
                { label: 'Track Order', to: '/track-order' },
                { label: 'FAQs', to: '/faqs' },
                { label: 'Contact Us', to: '/contact' },
              ].map((link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-2.5 border-b border-[#E3E1DA]/70 text-[#1F2421] hover:text-[#1B3A2D]"
                >
                  {link.label}
                </Link>
              ))}
              <Link
                to={customer ? '/account' : '/login'}
                onClick={() => setMobileMenuOpen(false)}
                className="mt-4 py-3 text-center bg-[#1B3A2D] text-white text-sm font-medium"
              >
                {customer ? 'My Account' : 'Sign In / Register'}
              </Link>
            </div>
          </nav>
        </div>
      )}

      <main className="flex-1">{children}</main>

      <footer className="bg-[#132B21] text-[#E6EAE7] mt-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-4">
              <div className="font-serif text-3xl font-semibold text-white mb-3">
                {storeName}
              </div>
              <p className="text-sm text-[#C4CEC8] leading-relaxed max-w-sm mb-6">
                {branding.footer.description}
              </p>
              <p className="text-xs text-[#C4CEC8]">
                Customer support:{' '}
                <a
                  href={`mailto:${supportEmail}`}
                  className="text-white underline underline-offset-4"
                >
                  {supportEmail}
                </a>
              </p>
            </div>

            <div className="lg:col-span-2">
              <h3 className="font-sans text-xs font-semibold tracking-wider text-white mb-4">
                Shop
              </h3>
              <ul className="space-y-2.5 text-sm text-[#C4CEC8]">
                <li>
                  <Link to="/shop" className="hover:text-white transition-colors">
                    All Products
                  </Link>
                </li>
                {categories.map((cat) => (
                  <li key={cat.id}>
                    <Link
                      to={`/category/${cat.slug}`}
                      className="hover:text-white transition-colors"
                    >
                      {cat.name}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link to="/track-order" className="hover:text-white transition-colors">
                    Track Order
                  </Link>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-2">
              <h3 className="font-sans text-xs font-semibold tracking-wider text-white mb-4">
                Support &amp; Policies
              </h3>
              <ul className="space-y-2.5 text-sm text-[#C4CEC8]">
                <li><Link to="/about" className="hover:text-white transition-colors">About Us</Link></li>
                <li><Link to="/faqs" className="hover:text-white transition-colors">FAQs</Link></li>
                <li><Link to="/contact" className="hover:text-white transition-colors">Contact Us</Link></li>
                <li><Link to="/policies/shipping" className="hover:text-white transition-colors">Shipping Policy</Link></li>
                <li><Link to="/policies/returns" className="hover:text-white transition-colors">Returns &amp; Refunds</Link></li>
                <li><Link to="/policies/payments" className="hover:text-white transition-colors">Payment Info</Link></li>
              </ul>
            </div>

            <div className="lg:col-span-4">
              <h3 className="font-sans text-xs font-semibold tracking-wider text-white mb-4">
                {branding.footer.newsletterTitle}
              </h3>
              <p className="text-sm text-[#C4CEC8] mb-4 leading-relaxed">
                {branding.footer.newsletterText}
              </p>
              <form onSubmit={handleNewsletter} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="email"
                  required
                  value={newsletterEmail}
                  onChange={(e) => setNewsletterEmail(e.target.value)}
                  placeholder="Your email address"
                  aria-label="Email address for newsletter"
                  className="flex-1 px-3.5 py-2.5 bg-[#1B3A2D] border border-[#325747] text-sm text-white placeholder:text-[#98A89F] focus:outline-none focus:border-white"
                />
                <button
                  type="submit"
                  disabled={newsletterSubmitting}
                  className="px-5 py-2.5 bg-white text-[#1B3A2D] text-sm font-medium hover:bg-[#EFECE5] transition-colors whitespace-nowrap disabled:opacity-60"
                >
                  {newsletterSubmitting ? 'Saving...' : 'Subscribe'}
                </button>
              </form>
            </div>
          </div>

          <div className="mt-12 pt-6 border-t border-[#244F3E] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#A5B3AA]">
            <p>&copy; {new Date().getFullYear()} {storeName}. All rights reserved.</p>
            <div className="flex flex-wrap items-center gap-5">
              <Link to="/policies/privacy" className="hover:text-white transition-colors">
                Privacy Policy
              </Link>
              <Link to="/policies/terms" className="hover:text-white transition-colors">
                Terms &amp; Conditions
              </Link>
              <Link to="/account" className="hover:text-white transition-colors">
                Customer Account
              </Link>
            </div>
          </div>
        </div>
      </footer>

      <CartDrawer />
    </div>
  );
}
