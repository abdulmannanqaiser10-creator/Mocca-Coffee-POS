import { Outlet } from 'react-router-dom';
import { MoccaToastProvider } from './MoccaToast';
import '../styles/mocca.css';

export default function MoccaLayout() {
  return (
    <div className="mocca-app">
      <MoccaToastProvider>
        <div className="mocca-shell">
          <Outlet />
        </div>
      </MoccaToastProvider>
    </div>
  );
}
