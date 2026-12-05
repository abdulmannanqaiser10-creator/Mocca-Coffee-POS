import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  UtensilsCrossed,
  Tags,
  Users,
  Package,
  UserCog,
  Building2,
  BarChart3,
  Settings,
  Printer,
  Wallet,
  LogOut,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  Gift,
  LayoutGrid,
  ChefHat,
  ClipboardList,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import BrandLogo from './BrandLogo';

const links = [
  { to: '/admin', end: true, label: 'Dashboard', icon: LayoutDashboard },
  { to: '/admin/menu', label: 'Menu', icon: UtensilsCrossed },
  { to: '/admin/categories', label: 'Categories', icon: Tags },
  { to: '/admin/customers', label: 'Customers', icon: Users },
  { to: '/admin/orders', label: 'Orders', icon: ClipboardList },
  { to: '/admin/rewards', label: 'Rewards', icon: Gift },
  { to: '/admin/tables', label: 'Tables', icon: LayoutGrid },
  { to: '/admin/inventory', label: 'Inventory', icon: Package },
  { to: '/admin/recipes', label: 'Recipes', icon: ChefHat },
  { to: '/admin/expenses', label: 'Expenses', icon: Wallet },
  { to: '/admin/staff', label: 'Staff', icon: UserCog },
  { to: '/admin/branches', label: 'Branches', icon: Building2 },
  { to: '/admin/reports', label: 'Reports', icon: BarChart3 },
  { to: '/admin/printers', label: 'Printers', icon: Printer },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
];

const titles = {
  '/admin': ['Dashboard', 'Live sales, orders and performance analytics'],
  '/admin/menu': ['Menu Management', 'Catalog, sizes, prices and stock for POS'],
  '/admin/categories': ['Categories', 'Organize drinks, food, desserts and more'],
  '/admin/customers': ['Customers', 'Guest profiles and contacts'],
  '/admin/orders': ['Order Management', 'Search, review and soft-delete sales'],
  '/admin/rewards': ['Rewards', 'Loyalty points, balances and adjustments'],
  '/admin/tables': ['Tables', 'Dining tables and digital menu QR codes'],
  '/admin/inventory': ['Inventory', 'Ingredients, stock moves, suppliers and purchases'],
  '/admin/recipes': ['Recipes', 'Costing, margins and ingredient lines'],
  '/admin/expenses': ['Expenses', 'Track store costs for reporting'],
  '/admin/staff': ['Staff', 'Roles, branches and secure PINs'],
  '/admin/branches': ['Branches', 'Locations and assignments'],
  '/admin/reports': ['Reports', 'Revenue and performance'],
  '/admin/printers': ['Printers', 'Receipt paper size and layout'],
  '/admin/settings': ['Settings', 'Restaurant profile, PINs and dashboard reset'],
};

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('mocca_admin_sidebar') === 'collapsed';
    } catch {
      return false;
    }
  });

  const [title, subtitle] = titles[location.pathname] || ['Admin Panel', 'Manage your restaurant'];

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') setMobileOpen(false);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('mocca_admin_sidebar', collapsed ? 'collapsed' : 'expanded');
    } catch {
      /* ignore */
    }
  }, [collapsed]);

  function handleLogout() {
    logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className={`admin-shell ${collapsed ? 'sidebar-collapsed' : ''}`}>
      <aside
        className={`admin-sidebar ${mobileOpen ? 'open' : ''} ${collapsed ? 'collapsed' : ''}`}
        aria-label="Admin navigation"
      >
        <div className="sidebar-brand">
          <BrandLogo size={collapsed ? 32 : 40} />
          {!collapsed && (
            <div>
              <strong>MOCCA Admin</strong>
              <small>{user?.name}</small>
            </div>
          )}
          <button
            type="button"
            className="icon-btn mobile-only light"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
          >
            <X size={18} />
          </button>
        </div>

        <button
          type="button"
          className="sidebar-collapse-btn desktop-only"
          onClick={() => setCollapsed((v) => !v)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          {!collapsed && <span>Collapse</span>}
        </button>

        <nav className="sidebar-nav">
          {links.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`}
              title={label}
            >
              <Icon size={18} />
              {!collapsed && <span>{label}</span>}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="side-link logout"
            onClick={handleLogout}
            title="Logout"
          >
            <LogOut size={18} />
            {!collapsed && <span>Logout</span>}
          </button>
          <p className={`sidebar-powered ${collapsed ? 'collapsed' : ''}`} title="Powered By Lexcore Solution">
            {collapsed ? 'Lexcore' : 'Powered By Lexcore Solution'}
          </p>
        </div>
      </aside>

      <div className="admin-main">
        <header className="admin-topbar">
          <button
            type="button"
            className="icon-btn mobile-only"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
          >
            <Menu size={20} />
          </button>
          <button
            type="button"
            className="icon-btn desktop-only"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
          <div className="topbar-copy">
            <h2>{title}</h2>
            <p>{subtitle}</p>
          </div>
          <div
            className="topbar-visual"
            style={{
              backgroundImage:
                "url('https://images.unsplash.com/photo-1559339352-11d035aa65de?w=400&h=160&fit=crop')",
            }}
          />
        </header>
        <main className="admin-content">
          <Outlet />
        </main>
      </div>

      {mobileOpen && <div className="sidebar-backdrop" onClick={() => setMobileOpen(false)} />}
    </div>
  );
}
