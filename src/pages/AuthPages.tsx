import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import { useStore } from '../context/StoreContext';
import { SeoHead } from '../components/SeoHead';
import type { Customer } from '../lib/types';

function safeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '/account';
  return raw;
}

export function LoginPage() {
  const { setCustomer, refreshCart, notify } = useStore();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await apiRequest<{ customer: Customer }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setCustomer(res.customer);
      await refreshCart();
      notify(`Welcome back, ${res.customer.fullName.split(' ')[0]}.`, 'success');
      navigate(safeNextPath(searchParams.get('next')), { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SeoHead title="Sign In" description="Sign in to your Alder & Moss customer account." noIndex />
      <div className="max-w-md mx-auto px-4 py-16 lg:py-24">
        <div className="bg-white border border-[#E3E1DA] p-8 sm:p-10">
          <h1 className="font-serif text-4xl font-medium text-[#1F2421] mb-2">Sign in</h1>
          <p className="text-sm text-[#5F6662] mb-7">
            Access your orders, tracking history, and return requests.
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-medium mb-1.5">
                Email address
              </label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#E3E1DA] focus:outline-none focus:border-[#1B3A2D]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="login-password" className="text-xs font-medium">
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs text-[#1B3A2D] hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <input
                id="login-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#E3E1DA] focus:outline-none focus:border-[#1B3A2D]"
              />
            </div>

            {error && (
              <div className="p-3 bg-[#FDF2F2] border border-[#E5B8B8] text-xs text-[#9B2C2C]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 bg-[#1B3A2D] text-white text-sm font-medium hover:bg-[#132B21] transition-colors disabled:opacity-50"
            >
              {busy ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-[#5F6662]">
            New to Alder &amp; Moss?{' '}
            <Link to="/register" className="text-[#1B3A2D] font-medium underline underline-offset-4">
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </>
  );
}

export function RegisterPage() {
  const { setCustomer, refreshCart, notify } = useStore();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{ customer: Customer }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ fullName, email, phone: phone || undefined, password }),
      });
      setCustomer(res.customer);
      await refreshCart();
      notify('Account created successfully.', 'success');
      navigate('/account', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SeoHead
        title="Create Account"
        description="Register a customer account with Alder & Moss."
        noIndex
      />
      <div className="max-w-md mx-auto px-4 py-14 lg:py-20">
        <div className="bg-white border border-[#E3E1DA] p-8 sm:p-10">
          <h1 className="font-serif text-4xl font-medium text-[#1F2421] mb-2">
            Create account
          </h1>
          <p className="text-sm text-[#5F6662] mb-7">
            Keep your bag synced, track deliveries, and manage returns from one login.
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="reg-name" className="block text-xs font-medium mb-1.5">
                Full name *
              </label>
              <input
                id="reg-name"
                required
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#E3E1DA] focus:outline-none focus:border-[#1B3A2D]"
              />
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-xs font-medium mb-1.5">
                Email address *
              </label>
              <input
                id="reg-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#E3E1DA] focus:outline-none focus:border-[#1B3A2D]"
              />
            </div>

            <div>
              <label htmlFor="reg-phone" className="block text-xs font-medium mb-1.5">
                Phone number (optional)
              </label>
              <input
                id="reg-phone"
                type="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#E3E1DA] focus:outline-none focus:border-[#1B3A2D]"
              />
            </div>

            <div>
              <label htmlFor="reg-password" className="block text-xs font-medium mb-1.5">
                Password (min. 8 characters) *
              </label>
              <input
                id="reg-password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#E3E1DA] focus:outline-none focus:border-[#1B3A2D]"
              />
            </div>

            <div>
              <label htmlFor="reg-confirm" className="block text-xs font-medium mb-1.5">
                Confirm password *
              </label>
              <input
                id="reg-confirm"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#E3E1DA] focus:outline-none focus:border-[#1B3A2D]"
              />
            </div>

            {error && (
              <div className="p-3 bg-[#FDF2F2] border border-[#E5B8B8] text-xs text-[#9B2C2C]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 bg-[#1B3A2D] text-white text-sm font-medium hover:bg-[#132B21] transition-colors disabled:opacity-50"
            >
              {busy ? 'Creating account...' : 'Create Account'}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-[#5F6662]">
            Already have an account?{' '}
            <Link to="/login" className="text-[#1B3A2D] font-medium underline underline-offset-4">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setMessage(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SeoHead title="Forgot Password" description="Request a password reset link." noIndex />
      <div className="max-w-md mx-auto px-4 py-16 lg:py-24">
        <div className="bg-white border border-[#E3E1DA] p-8 sm:p-10">
          <h1 className="font-serif text-4xl font-medium text-[#1F2421] mb-2">
            Reset password
          </h1>
          <p className="text-sm text-[#5F6662] mb-6 leading-relaxed">
            Enter your account email and we will send password reset instructions if an
            account is registered.
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="fp-email" className="block text-xs font-medium mb-1.5">
                Email address
              </label>
              <input
                id="fp-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#E3E1DA] focus:outline-none focus:border-[#1B3A2D]"
              />
            </div>

            {message && (
              <div className="p-3 bg-[#EEF2EF] border border-[#DCE4DF] text-xs text-[#1B3A2D]">
                {message}
              </div>
            )}
            {error && (
              <div className="p-3 bg-[#FDF2F2] border border-[#E5B8B8] text-xs text-[#9B2C2C]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 bg-[#1B3A2D] text-white text-sm font-medium hover:bg-[#132B21] disabled:opacity-50"
            >
              {busy ? 'Sending...' : 'Send Reset Link'}
            </button>
          </form>

          <p className="mt-6 text-center text-sm">
            <Link to="/login" className="text-[#1B3A2D] underline underline-offset-4">
              Back to Sign In
            </Link>
          </p>
        </div>
      </div>
    </>
  );
}

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const [token, setToken] = useState(searchParams.get('token') || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: token.trim(), password }),
      });
      setMessage(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SeoHead title="Choose New Password" description="Set a new account password." noIndex />
      <div className="max-w-md mx-auto px-4 py-16 lg:py-24">
        <div className="bg-white border border-[#E3E1DA] p-8 sm:p-10">
          <h1 className="font-serif text-4xl font-medium text-[#1F2421] mb-2">
            Set new password
          </h1>
          <p className="text-sm text-[#5F6662] mb-6">
            Enter a new password of at least 8 characters. Active sessions on other
            devices will be signed out.
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            {!searchParams.get('token') && (
              <div>
                <label htmlFor="rp-token" className="block text-xs font-medium mb-1.5">
                  Reset token
                </label>
                <input
                  id="rp-token"
                  required
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E3E1DA] font-mono focus:outline-none focus:border-[#1B3A2D]"
                />
              </div>
            )}
            <div>
              <label htmlFor="rp-pass" className="block text-xs font-medium mb-1.5">
                New password
              </label>
              <input
                id="rp-pass"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#E3E1DA] focus:outline-none focus:border-[#1B3A2D]"
              />
            </div>
            <div>
              <label htmlFor="rp-confirm" className="block text-xs font-medium mb-1.5">
                Confirm new password
              </label>
              <input
                id="rp-confirm"
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#E3E1DA] focus:outline-none focus:border-[#1B3A2D]"
              />
            </div>

            {message && (
              <div className="p-3 bg-[#EEF2EF] border border-[#DCE4DF] text-xs text-[#1B3A2D]">
                {message}{' '}
                <Link to="/login" className="underline font-medium">
                  Sign in
                </Link>
              </div>
            )}
            {error && (
              <div className="p-3 bg-[#FDF2F2] border border-[#E5B8B8] text-xs text-[#9B2C2C]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 bg-[#1B3A2D] text-white text-sm font-medium hover:bg-[#132B21] disabled:opacity-50"
            >
              {busy ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        </div>
      </div>
    </>
  );
}
