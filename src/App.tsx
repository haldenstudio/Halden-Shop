import { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { StoreProvider } from './context/StoreContext';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { HomePage } from './pages/HomePage';
import { CatalogPage } from './pages/CatalogPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { CartPage } from './pages/CartPage';
import { CheckoutPage } from './pages/CheckoutPage';
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  ResetPasswordPage,
} from './pages/AuthPages';
import { AccountPage } from './pages/AccountPage';
import { MyOrdersPage, OrderDetailPage, OrderTrackingPage } from './pages/OrdersPages';
import { ReturnRequestPage, ReturnStatusPage } from './pages/ReturnsPages';
import {
  AboutPage,
  ContactPage,
  FaqsPage,
  NotFoundPage,
  PolicyPage,
} from './pages/InfoPages';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <StoreProvider>
          <ScrollToTop />
          <Layout>
            <Routes>
              {/* Public Storefront & Discovery */}
              <Route path="/" element={<HomePage />} />
              <Route path="/shop" element={<CatalogPage mode="all" />} />
              <Route path="/category/:slug" element={<CatalogPage mode="category" />} />
              <Route path="/product/:slug" element={<ProductDetailPage />} />
              <Route path="/search" element={<CatalogPage mode="search" />} />

              {/* Shopping & Checkout */}
              <Route path="/cart" element={<CartPage />} />
              <Route path="/checkout" element={<CheckoutPage />} />
              <Route path="/track-order" element={<OrderTrackingPage />} />

              {/* Customer Authentication */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />

              {/* Protected Customer Account, Orders & Returns */}
              <Route
                path="/account"
                element={
                  <ProtectedRoute>
                    <AccountPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/account/orders"
                element={
                  <ProtectedRoute>
                    <MyOrdersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/account/orders/:orderNumber"
                element={
                  <ProtectedRoute>
                    <OrderDetailPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/account/returns"
                element={
                  <ProtectedRoute>
                    <ReturnStatusPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/account/returns/new"
                element={
                  <ProtectedRoute>
                    <ReturnRequestPage />
                  </ProtectedRoute>
                }
              />

              {/* Support & Policy Pages */}
              <Route path="/faqs" element={<FaqsPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/policies/shipping" element={<PolicyPage policyKey="shipping" />} />
              <Route path="/policies/returns" element={<PolicyPage policyKey="returns" />} />
              <Route path="/policies/privacy" element={<PolicyPage policyKey="privacy" />} />
              <Route path="/policies/terms" element={<PolicyPage policyKey="terms" />} />
              <Route path="/policies/payments" element={<PolicyPage policyKey="payments" />} />

              {/* 404 */}
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Layout>
        </StoreProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
