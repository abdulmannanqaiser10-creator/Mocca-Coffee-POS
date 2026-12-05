import { useLocation, useNavigate } from 'react-router-dom';
import { Check, Gift } from 'lucide-react';
import { motion } from 'framer-motion';
import DecorLeaves from '../components/DecorLeaves';

export default function OrderConfirmedPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const order = location.state?.order;

  const orderId = order?.id || '#MOCCA1025';
  const tableLabel =
    order?.diningType === 'takeaway' ? 'Takeaway' : order?.table ? String(order.table) : '1';

  return (
    <div className="relative min-h-[100dvh] overflow-hidden px-4 pb-10 pt-8">
      <DecorLeaves />

      <div className="relative z-10 mx-auto flex max-w-sm flex-col items-center pt-10 text-center">
        <motion.div
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 220, damping: 16 }}
          className="flex h-28 w-28 items-center justify-center rounded-full bg-mocca-primary shadow-mocca-lg"
        >
          <Check size={54} strokeWidth={3} className="text-white" />
        </motion.div>

        <h1 className="mt-6 font-serif text-3xl text-mocca-ink">Order Confirmed!</h1>
        <p className="mt-2 text-sm text-mocca-muted">Your order has been placed successfully.</p>

        <div className="mocca-card mt-6 w-full space-y-2 px-5 py-4 text-left text-sm">
          <div className="flex justify-between gap-3">
            <span className="text-mocca-muted">Order ID</span>
            <span className="font-bold text-mocca-ink">{orderId}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-mocca-muted">Table No</span>
            <span className="font-bold text-mocca-ink">{tableLabel}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-mocca-muted">Est. Time</span>
            <span className="font-bold text-mocca-ink">15 – 20 min</span>
          </div>
        </div>

        <button
          type="button"
          className="mocca-btn-primary mocca-focus mt-8"
          onClick={() => navigate('/rewards')}
        >
          <Gift size={18} /> Create Account & Earn Points
        </button>
        <button
          type="button"
          className="mocca-btn-outline mocca-focus mt-3 w-full bg-white/40"
          onClick={() => navigate('/')}
        >
          Back to Home →
        </button>
      </div>
    </div>
  );
}
