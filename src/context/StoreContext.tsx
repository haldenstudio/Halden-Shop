import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import type { Cart, CategorySummary, Customer, StoreConfig } from '../lib/types';

interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'error' | 'info';
}

interface StoreContextValue {
  customer: Customer | null;
  authReady: boolean;
  cart: Cart | null;
  cartDrawerOpen: boolean;
  setCartDrawerOpen: (open: boolean) => void;
  categories: CategorySummary[];
  storeConfig: StoreConfig | null;
  refreshAuth: () => Promise<void>;
  refreshCart: () => Promise<void>;
  addToCart: (productId: number, variantId: number | null, quantity?: number, openDrawer?: boolean) => Promise<boolean>;
  updateCartItem: (itemId: number, quantity: number) => Promise<boolean>;
  removeCartItem: (itemId: number) => Promise<boolean>;
  applyCoupon: (code: string | null) => Promise<{ ok: boolean; error?: string }>;
  setCustomer: (c: Customer | null) => void;
  logout: () => Promise<void>;
  notify: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cart, setCart] = useState<Cart | null>(null);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [categories, setCategories] = useState<CategorySummary[]>([]);
  const [storeConfig, setStoreConfig] = useState<StoreConfig | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((text: string, tone: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const refreshAuth = useCallback(async () => {
    try {
      const data = await apiRequest<{ customer: Customer | null }>('/api/auth/me');
      setCustomer(data.customer);
    } catch {
      setCustomer(null);
    } finally {
      setAuthReady(true);
    }
  }, []);

  const refreshCart = useCallback(async () => {
    try {
      const data = await apiRequest<{ cart: Cart }>('/api/cart');
      setCart(data.cart);
    } catch {
      // leave cart as-is on transient error
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      await Promise.all([
        refreshAuth(),
        refreshCart(),
        apiRequest<{ categories: CategorySummary[] }>('/api/categories')
          .then((d) => {
            if (active) setCategories(d.categories);
          })
          .catch(() => {}),
        apiRequest<StoreConfig>('/api/store/config')
          .then((d) => {
            if (active) setStoreConfig(d);
          })
          .catch(() => {}),
      ]);
    })();
    return () => {
      active = false;
    };
  }, [refreshAuth, refreshCart]);

  const addToCart = useCallback(
    async (productId: number, variantId: number | null, quantity = 1, openDrawer = true) => {
      try {
        const data = await apiRequest<{ cart: Cart }>('/api/cart/items', {
          method: 'POST',
          body: JSON.stringify({ productId, variantId, quantity }),
        });
        setCart(data.cart);
        notify('Added to your bag.', 'success');
        if (openDrawer) setCartDrawerOpen(true);
        return true;
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Unable to add item.', 'error');
        return false;
      }
    },
    [notify],
  );

  const updateCartItem = useCallback(
    async (itemId: number, quantity: number) => {
      try {
        const data = await apiRequest<{ cart: Cart }>(`/api/cart/items/${itemId}`, {
          method: 'PATCH',
          body: JSON.stringify({ quantity }),
        });
        setCart(data.cart);
        return true;
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Unable to update quantity.', 'error');
        return false;
      }
    },
    [notify],
  );

  const removeCartItem = useCallback(
    async (itemId: number) => {
      try {
        const data = await apiRequest<{ cart: Cart }>(`/api/cart/items/${itemId}`, {
          method: 'DELETE',
        });
        setCart(data.cart);
        notify('Item removed from bag.', 'info');
        return true;
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Unable to remove item.', 'error');
        return false;
      }
    },
    [notify],
  );

  const applyCoupon = useCallback(async (code: string | null) => {
    try {
      const data = await apiRequest<{ cart: Cart }>('/api/cart/coupon', {
        method: 'POST',
        body: JSON.stringify({ code }),
      });
      setCart(data.cart);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Invalid coupon code.',
      };
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // clear state regardless
    }
    setCustomer(null);
    await refreshCart();
    notify('You have been signed out.', 'info');
  }, [notify, refreshCart]);

  return (
    <StoreContext.Provider
      value={{
        customer,
        authReady,
        cart,
        cartDrawerOpen,
        setCartDrawerOpen,
        categories,
        storeConfig,
        refreshAuth,
        refreshCart,
        addToCart,
        updateCartItem,
        removeCartItem,
        applyCoupon,
        setCustomer,
        logout,
        notify,
      }}
    >
      {children}
      {toasts.length > 0 && (
        <div
          className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm"
          role="status"
          aria-live="polite"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`px-4 py-3 text-sm border shadow-sm transition-all ${
                t.tone === 'success'
                  ? 'bg-[#1B3A2D] text-white border-[#132B21]'
                  : t.tone === 'error'
                    ? 'bg-[#9B2C2C] text-white border-[#7F1D1D]'
                    : 'bg-white text-[#1F2421] border-[#E3E1DA]'
              }`}
            >
              {t.text}
            </div>
          ))}
        </div>
      )}
    </StoreContext.Provider>
  );
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used within StoreProvider');
  return ctx;
}
