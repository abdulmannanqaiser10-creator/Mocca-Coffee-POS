import { Outlet, useParams } from 'react-router-dom';
import { useEffect } from 'react';
import { Coffee } from 'lucide-react';
import Loading from '../../../components/Loading';
import { DigitalMenuProvider, useDigitalMenu } from './DigitalMenuContext';
import { DigitalBottomNav, DigitalToastProvider } from './components';
import { useDigitalCartStore } from './cartStore';
import '../../../mocca/styles/mocca.css';

function Shell() {
  const { loading, error, tableId } = useDigitalMenu();
  const ensureScope = useDigitalCartStore((s) => s.ensureScope);

  useEffect(() => {
    ensureScope(tableId);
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
    <DigitalMenuProvider key={tableNumber}>
      <Shell />
    </DigitalMenuProvider>
  );
}
