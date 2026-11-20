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
import Staff from './pages/admin/Staff';
import Branches from './pages/admin/Branches';
import Reports from './pages/admin/Reports';
import Settings from './pages/admin/Settings';
import Printers from './pages/admin/Printers';
import Expenses from './pages/admin/Expenses';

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

export default function App() {
  const { user, loading } = useAuth();

  if (loading) return <Loading label="Starting Mocca POS..." />;

  return (
    <Routes>
      <Route
        path="/login"
        element={
          user ? <Navigate to={user.role === 'admin' ? '/admin' : '/pos'} replace /> : <Login />
        }
      />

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
        <Route path="inventory" element={<Inventory />} />
        <Route path="expenses" element={<Expenses />} />
        <Route path="staff" element={<Staff />} />
        <Route path="branches" element={<Branches />} />
        <Route path="reports" element={<Reports />} />
        <Route path="printers" element={<Printers />} />
        <Route path="settings" element={<Settings />} />
      </Route>

      <Route
        path="*"
        element={
          <Navigate
            to={user ? (user.role === 'admin' ? '/admin' : '/pos') : '/login'}
            replace
          />
        }
      />
    </Routes>
  );
}
