import { useState } from 'react';
import DashboardTab from './Inventory/DashboardTab';
import ItemsTab from './Inventory/ItemsTab';
import StockMoveTab from './Inventory/StockMoveTab';
import SuppliersTab from './Inventory/SuppliersTab';
import PurchasesTab from './Inventory/PurchasesTab';
import ReportsTab from './Inventory/ReportsTab';

const TABS = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'items', label: 'Items' },
  { id: 'stock-in', label: 'Stock In' },
  { id: 'stock-out', label: 'Stock Out' },
  { id: 'suppliers', label: 'Suppliers' },
  { id: 'purchases', label: 'Purchases' },
  { id: 'reports', label: 'Reports' },
];

export default function Inventory() {
  const [tab, setTab] = useState('dashboard');

  return (
    <div className="stack-lg">
      <div className="period-tabs" role="tablist" aria-label="Inventory modules">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`period-tab ${tab === t.id ? 'active' : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'dashboard' && <DashboardTab />}
      {tab === 'items' && <ItemsTab />}
      {tab === 'stock-in' && <StockMoveTab direction="in" />}
      {tab === 'stock-out' && <StockMoveTab direction="out" />}
      {tab === 'suppliers' && <SuppliersTab />}
      {tab === 'purchases' && <PurchasesTab />}
      {tab === 'reports' && <ReportsTab />}
    </div>
  );
}
