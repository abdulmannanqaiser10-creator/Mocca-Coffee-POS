import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Loading from './components/Loading';
import AdminLayout from './components/AdminLayout';
import Login from './pages/Login';
import POS from './pages/cashier/POS';
import OrderHistory from './pages/cashier/OrderHistory';
import Dashboard from './pages/admin/Dashboard';
import Menu from './pages/admin/Menu';
import Categories from './pages/admin/Categories';
import Customers from './pages/admin/Customers';
import Inventory from './pages/admin/Inventory';
import Recipes from './pages/admin/Recipes';
import Rewards from './pages/admin/Rewards';
import Tables from './pages/admin/Tables';
import Staff from './pages/admin/Staff';
import Branches from './pages/admin/Branches';
import Reports from './pages/admin/Reports';
import Settings from './pages/admin/Settings';
import Printers from './pages/admin/Printers';
import Expenses from './pages/admin/Expenses';
import OrderManagement from './pages/admin/OrderManagement';
import DigitalMenuLayout from './pages/public/digital/DigitalMenuLayout';
import {
  DigitalCartPage,
  DigitalCheckoutPage,
  DigitalHomePage,
  DigitalMenuPage,
  DigitalOrderConfirmedPage,
  DigitalProductPage,
  DigitalRewardsHistoryPage,
  DigitalRewardsMePage,
  DigitalRewardsPage,
} from './pages/public/digital/pages';

function Protected({ role, roles, children }) {
  const { user, loading } = useAuth();
  if (loading) return <Loading label="Checking session..." />;
  if (!user) return <Navigate to="/login" replace />;
  const allowed = roles || (role ? [role] : null);
  if (allowed && !allowed.includes(user.role)) {
    return <Navigate to={user.role === 'admin' ? '/admin' : '/pos'} replace />;
  }
  return children;
}

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <Loading label="Starting Mocca POS..." />;
  if (user) return <Navigate to={user.role === 'admin' ? '/admin' : '/pos'} replace />;
  return <Navigate to="/login" replace />;
}

function LoginRoute() {
  const { user, loading } = useAuth();
  if (loading) return <Loading label="Checking session..." />;
  if (user) return <Navigate to={user.role === 'admin' ? '/admin' : '/pos'} replace />;
  return <Login />;
}

function CatchAllRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <Loading label="Loading..." />;
  return <Navigate to={user ? (user.role === 'admin' ? '/admin' : '/pos') : '/login'} replace />;
}

export default function App() {
  // Public Digital Menu routes must render without waiting on auth hydration,
  // otherwise customers can sit on a blank/loading screen.
  return (
    <Routes>
      <Route path="/login" element={<LoginRoute />} />
      <Route path="/" element={<HomeRedirect />} />

      {/* Customer Digital Menu — QR path /Digitalmenu/t/:tableNumber */}
      <Route path="/Digitalmenu/t/:tableNumber" element={<DigitalMenuLayout />}>
        <Route index element={<DigitalHomePage />} />
        <Route path="menu" element={<DigitalMenuPage />} />
        <Route path="product/:id" element={<DigitalProductPage />} />
        <Route path="cart" element={<DigitalCartPage />} />
        <Route path="checkout" element={<DigitalCheckoutPage />} />
        <Route path="order-confirmed" element={<DigitalOrderConfirmedPage />} />
        <Route path="rewards" element={<DigitalRewardsPage />} />
        <Route path="rewards/me" element={<DigitalRewardsMePage />} />
        <Route path="rewards/history" element={<DigitalRewardsHistoryPage />} />
      </Route>
      <Route path="/digitalmenu/t/:tableNumber" element={<DigitalMenuLayout />}>
        <Route index element={<DigitalHomePage />} />
        <Route path="menu" element={<DigitalMenuPage />} />
        <Route path="product/:id" element={<DigitalProductPage />} />
        <Route path="cart" element={<DigitalCartPage />} />
        <Route path="checkout" element={<DigitalCheckoutPage />} />
        <Route path="order-confirmed" element={<DigitalOrderConfirmedPage />} />
        <Route path="rewards" element={<DigitalRewardsPage />} />
        <Route path="rewards/me" element={<DigitalRewardsMePage />} />
        <Route path="rewards/history" element={<DigitalRewardsHistoryPage />} />
      </Route>

      <Route
        path="/pos"
        element={
          <Protected roles={['cashier', 'admin']}>
            <POS />
          </Protected>
        }
      />
      <Route
        path="/pos/history"
        element={
          <Protected roles={['cashier', 'admin']}>
            <OrderHistory />
          </Protected>
        }
      />

      <Route
        path="/admin"
        element={
          <Protected role="admin">
            <AdminLayout />
          </Protected>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="menu" element={<Menu />} />
        <Route path="categories" element={<Categories />} />
        <Route path="customers" element={<Customers />} />
        <Route path="orders" element={<OrderManagement />} />
        <Route path="rewards" element={<Rewards />} />
        <Route path="tables" element={<Tables />} />
        <Route path="inventory" element={<Inventory />} />
        <Route path="recipes" element={<Recipes />} />
        <Route path="expenses" element={<Expenses />} />
        <Route path="staff" element={<Staff />} />
        <Route path="branches" element={<Branches />} />
        <Route path="reports" element={<Reports />} />
        <Route path="printers" element={<Printers />} />
        <Route path="settings" element={<Settings />} />
      </Route>

      <Route path="*" element={<CatchAllRedirect />} />
    </Routes>
  );
}
