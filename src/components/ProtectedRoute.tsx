import { Navigate, useLocation } from 'react-router-dom';
import { useStore } from '../context/StoreContext';

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { customer, authReady } = useStore();
  const location = useLocation();

  if (!authReady) {
    return (
      <div className="max-w-4xl mx-auto px-6 py-24 text-center">
        <div className="inline-block w-6 h-6 border-2 border-[#1B3A2D] border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-sm text-[#5F6662]">Verifying your session...</p>
      </div>
    );
  }

  if (!customer) {
    return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  }

  return <>{children}</>;
}
