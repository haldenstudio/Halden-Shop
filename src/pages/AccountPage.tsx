import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, LogOut, Package, RotateCcw } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import { SeoHead } from '../components/SeoHead';
import type { Customer } from '../lib/types';

export function AccountPage() {
  const { customer, setCustomer, logout, notify, refreshAuth } = useStore();
  const [searchParams] = useSearchParams();
  const verifyToken = searchParams.get('verify');

  const [fullName, setFullName] = useState(customer?.fullName || '');
  const [phone, setPhone] = useState(customer?.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    if (customer) {
      setFullName(customer.fullName);
      setPhone(customer.phone || '');
    }
  }, [customer]);

  useEffect(() => {
    if (!verifyToken) return;
    apiRequest('/api/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token: verifyToken }),
    })
      .then(() => {
        notify('Email address verified.', 'success');
        refreshAuth();
      })
      .catch((err) => {
        notify(err instanceof Error ? err.message : 'Verification failed.', 'error');
      });
  }, [verifyToken, notify, refreshAuth]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await apiRequest<{ customer: Customer }>('/api/account/profile', {
        method: 'PATCH',
        body: JSON.stringify({ fullName, phone: phone || null }),
      });
      setCustomer(res.customer);
      notify('Profile updated.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPassword(true);
    try {
      await apiRequest('/api/account/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      notify('Password updated. Other sessions were signed out.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to change password.', 'error');
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <>
      <SeoHead title="Customer Account" description="Manage your Alder & Moss account." noIndex />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
        <div className="flex flex-wrap items-end justify-between gap-4 pb-8 border-b border-[#E3E1DA] mb-10">
          <div>
            <p className="text-xs text-[#5F6662] mb-2">Customer Account</p>
            <h1 className="font-serif text-4xl sm:text-5xl font-medium text-[#1F2421]">
              {customer?.fullName}
            </h1>
            <p className="text-sm text-[#5F6662] mt-1">
              {customer?.email}{' '}
              <span aria-hidden="true">·</span>{' '}
              {customer?.emailVerified ? 'Verified email' : 'Pending email verification'}
            </p>
          </div>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-2 px-4 py-2 border border-[#E3E1DA] bg-white text-sm text-[#1F2421] hover:border-[#9B2C2C] hover:text-[#9B2C2C] transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-10">
          <Link
            to="/account/orders"
            className="bg-white border border-[#E3E1DA] p-6 flex items-start justify-between gap-4 hover:border-[#1B3A2D] transition-colors"
          >
            <div>
              <Package className="w-5 h-5 text-[#1B3A2D] mb-3" strokeWidth={1.5} />
              <h2 className="font-serif text-2xl font-medium text-[#1F2421] mb-1">
                My Orders
              </h2>
              <p className="text-sm text-[#5F6662]">
                Inspect receipts, tracking status, and payment balances.
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-[#1B3A2D] shrink-0 mt-1" />
          </Link>

          <Link
            to="/account/returns"
            className="bg-white border border-[#E3E1DA] p-6 flex items-start justify-between gap-4 hover:border-[#1B3A2D] transition-colors"
          >
            <div>
              <RotateCcw className="w-5 h-5 text-[#1B3A2D] mb-3" strokeWidth={1.5} />
              <h2 className="font-serif text-2xl font-medium text-[#1F2421] mb-1">
                Returns &amp; Refunds
              </h2>
              <p className="text-sm text-[#5F6662]">
                Submit return requests and track review or refund progress.
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-[#1B3A2D] shrink-0 mt-1" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <form
            onSubmit={handleSaveProfile}
            className="bg-white border border-[#E3E1DA] p-6 sm:p-8 space-y-4"
          >
            <h2 className="font-serif text-2xl font-medium text-[#1F2421]">
              Profile Details
            </h2>
            <div>
              <label htmlFor="acc-name" className="block text-xs font-medium mb-1.5">
                Full name
              </label>
              <input
                id="acc-name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#E3E1DA] focus:outline-none focus:border-[#1B3A2D]"
              />
            </div>
            <div>
              <label htmlFor="acc-phone" className="block text-xs font-medium mb-1.5">
                Phone number
              </label>
              <input
                id="acc-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#E3E1DA] focus:outline-none focus:border-[#1B3A2D]"
              />
            </div>
            <button
              type="submit"
              disabled={savingProfile}
              className="px-6 py-2.5 bg-[#1B3A2D] text-white text-sm font-medium hover:bg-[#132B21] disabled:opacity-50"
            >
              {savingProfile ? 'Saving...' : 'Save Profile'}
            </button>
          </form>

          <form
            onSubmit={handleChangePassword}
            className="bg-white border border-[#E3E1DA] p-6 sm:p-8 space-y-4"
          >
            <h2 className="font-serif text-2xl font-medium text-[#1F2421]">
              Change Password
            </h2>
            <div>
              <label htmlFor="acc-cur-pw" className="block text-xs font-medium mb-1.5">
                Current password
              </label>
              <input
                id="acc-cur-pw"
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#E3E1DA] focus:outline-none focus:border-[#1B3A2D]"
              />
            </div>
            <div>
              <label htmlFor="acc-new-pw" className="block text-xs font-medium mb-1.5">
                New password (min. 8 characters)
              </label>
              <input
                id="acc-new-pw"
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#E3E1DA] focus:outline-none focus:border-[#1B3A2D]"
              />
            </div>
            <button
              type="submit"
              disabled={savingPassword}
              className="px-6 py-2.5 bg-[#1B3A2D] text-white text-sm font-medium hover:bg-[#132B21] disabled:opacity-50"
            >
              {savingPassword ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        </div>
      </div>
    </>
  );
}
