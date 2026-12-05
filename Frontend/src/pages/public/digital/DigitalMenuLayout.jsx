import { Outlet, useParams } from 'react-router-dom';
import { useEffect } from 'react';
import { Coffee } from 'lucide-react';
import Loading from '../../../components/Loading';
import DigitalMenuErrorBoundary from '../../../components/DigitalMenuErrorBoundary';
import { DigitalMenuProvider, useDigitalMenu } from './DigitalMenuContext';
import { DigitalBottomNav, DigitalToastProvider } from './components';
import { useDigitalCartStore } from './cartStore';
import '../../../mocca/styles/mocca.css';

function Shell() {
  const { loading, error, tableId } = useDigitalMenu();
  const ensureScope = useDigitalCartStore((s) => s.ensureScope);

  useEffect(() => {
    try {
      ensureScope(tableId);
    } catch (err) {
      console.error('cart scope failed', err);
    }
  }, [tableId, ensureScope]);

  if (loading) {
    return (
      <div className="mocca-app">
        <div className="mocca-shell flex min-h-[100dvh] items-center justify-center">
          <Loading label="Loading menu..." />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mocca-app">
        <div className="mocca-shell px-4 py-16 text-center">
          <Coffee size={28} className="mx-auto text-mocca-primary" />
          <h3 className="mt-3 font-serif text-2xl text-mocca-ink">Menu unavailable</h3>
          <p className="mt-2 text-sm text-mocca-muted">{error}</p>
          <button
            type="button"
            className="mocca-btn-primary mocca-focus mt-5 inline-flex w-auto px-8"
            onClick={() => window.location.reload()}
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mocca-app">
      <DigitalToastProvider>
        <div className="mocca-shell">
          <Outlet />
          <DigitalBottomNav />
        </div>
      </DigitalToastProvider>
    </div>
  );
}

export default function DigitalMenuLayout() {
  const { tableNumber } = useParams();
  return (
    <DigitalMenuErrorBoundary>
      <DigitalMenuProvider key={tableNumber}>
        <Shell />
      </DigitalMenuProvider>
    </DigitalMenuErrorBoundary>
  );
}
