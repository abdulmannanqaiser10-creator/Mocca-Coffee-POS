import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Crown, Gift, Star } from 'lucide-react';
import MoccaHeader from '../components/MoccaHeader';
import DecorLeaves from '../components/DecorLeaves';
import { joinRewards } from '../services/dataService';
import { useMoccaToast } from '../components/MoccaToast';

function normalizePkMobile(value) {
  return String(value || '').replace(/\D/g, '');
}

function isValidPkMobile(digits) {
  // Accept 3XXXXXXXXX (10) or 03XXXXXXXXX (11)
  if (/^3\d{9}$/.test(digits)) return true;
  if (/^03\d{9}$/.test(digits)) return true;
  return false;
}

export default function RewardsPage() {
  const navigate = useNavigate();
  const toast = useMoccaToast();
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(e) {
    e.preventDefault();
    const digits = normalizePkMobile(phone);
    if (!isValidPkMobile(digits)) {
      setError('Enter a valid Pakistani mobile (3XXXXXXXXX)');
      return;
    }
    setError('');
    setSaving(true);
    try {
      const normalized = digits.length === 11 ? digits.slice(1) : digits;
      await joinRewards({ phone: `+92${normalized}` });
      toast.success('Welcome to MOCCA Rewards!');
      navigate('/');
    } catch (err) {
      toast.error(err.message || 'Could not join rewards');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="relative min-h-[100dvh] overflow-hidden pb-10">
      <DecorLeaves />
      <div className="relative z-10">
        <MoccaHeader variant="close" onClose={() => navigate(-1)} />

        <div className="px-5 pt-4 text-center">
          <div className="mx-auto mb-4 flex h-36 w-36 items-center justify-center overflow-hidden rounded-[28px] bg-mocca-tan shadow-mocca">
            <img
              src="https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=400&q=80"
              alt="Gift box with coffee"
              className="h-full w-full object-cover"
              loading="lazy"
            />
          </div>

          <h1 className="font-serif text-3xl text-mocca-ink">MOCCA Rewards</h1>
          <p className="mt-2 text-sm text-mocca-muted">
            Join our rewards program and get exclusive benefits!
          </p>

          <form onSubmit={submit} className="mx-auto mt-6 max-w-sm text-left">
            <label className="mocca-card flex items-center gap-2 px-3 py-2.5">
              <span className="flex items-center gap-1 rounded-pill bg-mocca-tan px-2.5 py-2 text-sm font-semibold text-mocca-ink">
                🇵🇰 +92 ⌄
              </span>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Enter Contact Number"
                inputMode="numeric"
                className="mocca-focus w-full border-0 bg-transparent text-sm outline-none placeholder:text-mocca-muted"
                aria-label="Contact number"
              />
            </label>
            {error && <p className="mt-2 text-sm text-[#9b2c2c]">{error}</p>}

            <button
              type="submit"
              className="mocca-btn-primary mocca-focus mt-4"
              disabled={saving}
            >
              {saving ? 'Joining…' : 'Join Now →'}
            </button>
          </form>

          <div className="mocca-card mx-auto mt-8 flex max-w-sm items-stretch justify-between px-2 py-4">
            <div className="flex flex-1 flex-col items-center gap-1 px-2 text-center">
              <Star size={20} className="text-mocca-primary" />
              <span className="text-[11px] font-semibold text-mocca-ink">Earn Points</span>
            </div>
            <div className="w-px bg-mocca-border" />
            <div className="flex flex-1 flex-col items-center gap-1 px-2 text-center">
              <Gift size={20} className="text-mocca-primary" />
              <span className="text-[11px] font-semibold text-mocca-ink">Get Rewards</span>
            </div>
            <div className="w-px bg-mocca-border" />
            <div className="flex flex-1 flex-col items-center gap-1 px-2 text-center">
              <Crown size={20} className="text-mocca-primary" />
              <span className="text-[11px] font-semibold text-mocca-ink">Exclusive Offers</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
