import { useNavigate } from 'react-router-dom';
import { Phone, Receipt, Search } from 'lucide-react';
import MoccaHeader from '../components/MoccaHeader';
import { getSpecialItem, formatPKR } from '../data/menu';
import { createServiceRequest } from '../services/dataService';
import { useMoccaToast } from '../components/MoccaToast';

const HERO =
  'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=1200&q=80';

export default function HomePage() {
  const navigate = useNavigate();
  const toast = useMoccaToast();
  const special = getSpecialItem();

  async function notify(type, message) {
    await createServiceRequest({ type, table: null });
    toast.success(message);
  }

  return (
    <div className="pb-6">
      <MoccaHeader />

      <section className="relative mx-3 mt-1 overflow-hidden rounded-[22px] shadow-mocca-lg">
        <div className="relative min-h-[420px]">
          <img
            src={HERO}
            alt="Latte art coffee on wooden saucer"
            className="absolute inset-0 h-full w-full object-cover"
            loading="eager"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#f7ead8]/95 via-[#f7ead8]/72 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#f6e6d4]/55 via-transparent to-transparent" />

          <div className="relative z-10 flex h-full min-h-[420px] flex-col justify-center px-5 py-8">
            <h1 className="font-serif text-[2.35rem] leading-[1.05] text-mocca-ink">
              A Moment.
              <br />
              A Mocca.
            </h1>
            <p className="mt-3 max-w-[14rem] text-sm text-mocca-muted">
              Coffee, thoughtfully crafted.
            </p>

            <div className="mt-6 flex flex-col gap-3 sm:max-w-xs">
              <button
                type="button"
                className="mocca-btn-primary mocca-focus"
                onClick={() => navigate('/menu')}
              >
                Explore Menu →
              </button>
              <button
                type="button"
                className="mocca-btn-outline mocca-focus w-full bg-white/50"
                onClick={() => navigate('/menu?focus=search')}
              >
                <Search size={16} /> Search Items
              </button>
            </div>

            <div className="mt-6 flex gap-2">
              <span className="h-2 w-2 rounded-full bg-mocca-primary" />
              <span className="h-2 w-2 rounded-full bg-[#d9c4ad]" />
              <span className="h-2 w-2 rounded-full bg-[#d9c4ad]" />
            </div>
          </div>
        </div>
      </section>

      <div className="relative z-10 -mt-8 px-3">
        <div className="flex items-stretch gap-2">
          <button
            type="button"
            className="mocca-card mocca-focus flex min-w-0 flex-1 items-center gap-3 p-2.5 text-left"
            onClick={() => navigate(`/product/${special.id}`)}
          >
            <img
              src={special.image}
              alt={special.name}
              className="h-14 w-14 rounded-2xl object-cover"
              loading="lazy"
            />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-mocca-muted">
                Our Special
              </p>
              <p className="truncate font-semibold text-mocca-ink">{special.name}</p>
              <p className="truncate text-xs text-mocca-muted">{special.description}</p>
              <p className="mt-0.5 text-sm font-bold text-mocca-primary">
                {formatPKR(special.price)}
              </p>
            </div>
          </button>

          <div className="flex w-[118px] flex-col gap-2">
            <button
              type="button"
              className="mocca-btn-outline mocca-focus flex-1 px-2 text-[11px] leading-tight"
              onClick={() => notify('call_waiter', 'Waiter has been notified')}
            >
              <Phone size={13} /> Call Waiter
            </button>
            <button
              type="button"
              className="mocca-btn-outline mocca-focus flex-1 px-2 text-[11px] leading-tight"
              onClick={() => notify('request_bill', 'Bill requested')}
            >
              <Receipt size={13} /> Request Bill
            </button>
          </div>
        </div>
      </div>

      <p className="mocca-script mt-5 text-center text-2xl">Good Coffee Good Mood</p>
      <p className="mt-1 text-center text-xs text-mocca-muted">Coffee. Thoughtfully Crafted.</p>
    </div>
  );
}
