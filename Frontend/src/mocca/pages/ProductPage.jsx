import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ShoppingCart } from 'lucide-react';
import MoccaHeader from '../components/MoccaHeader';
import QtyStepper from '../components/QtyStepper';
import {
  ADD_ONS,
  SIZES,
  formatPKR,
  getItemById,
  lineUnitPrice,
} from '../data/menu';
import { useCartStore } from '../store/cartStore';
import { useMoccaToast } from '../components/MoccaToast';

export default function ProductPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useMoccaToast();
  const addItem = useCartStore((s) => s.addItem);
  const item = getItemById(id);

  const [sizeId, setSizeId] = useState('regular');
  const [addOnIds, setAddOnIds] = useState([]);
  const [instructions, setInstructions] = useState('');
  const [qty, setQty] = useState(1);

  const unit = useMemo(
    () => (item ? lineUnitPrice({ item, sizeId, addOnIds }) : 0),
    [item, sizeId, addOnIds]
  );
  const total = unit * qty;

  if (!item) {
    return (
      <div className="p-6 text-center">
        <MoccaHeader variant="close" onClose={() => navigate('/menu')} />
        <p className="mt-10 text-mocca-muted">Product not found.</p>
      </div>
    );
  }

  function toggleAddOn(addOnId) {
    setAddOnIds((prev) =>
      prev.includes(addOnId) ? prev.filter((x) => x !== addOnId) : [...prev, addOnId]
    );
  }

  function confirm() {
    addItem({ item, sizeId, addOnIds, instructions, quantity: qty });
    toast.success(`${item.name} added to cart`);
    navigate('/menu');
  }

  return (
    <div className="pb-28">
      <MoccaHeader variant="close" onClose={() => navigate(-1)} />

      <div className="px-4 md:grid md:grid-cols-2 md:gap-5">
        <div className="overflow-hidden rounded-[22px] shadow-mocca">
          <img
            src={item.image}
            alt={item.name}
            className="aspect-[4/5] w-full object-cover md:min-h-[420px]"
            loading="eager"
          />
        </div>

        <div className="mt-4 md:mt-0">
          <h1 className="font-serif text-3xl text-mocca-ink">{item.name}</h1>
          <p className="mt-1 text-lg font-bold text-mocca-primary">{formatPKR(item.price)}</p>

          <p className="mt-5 text-sm font-semibold text-mocca-ink">Select Size</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {SIZES.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`mocca-chip mocca-focus ${sizeId === s.id ? 'active' : ''}`}
                onClick={() => setSizeId(s.id)}
              >
                {s.name}
              </button>
            ))}
          </div>

          <p className="mt-5 text-sm font-semibold text-mocca-ink">Add-Ons</p>
          <div className="mt-2 space-y-2">
            {ADD_ONS.map((a) => {
              const checked = addOnIds.includes(a.id);
              return (
                <label
                  key={a.id}
                  className="mocca-card flex cursor-pointer items-center justify-between px-3 py-3"
                >
                  <span className="flex items-center gap-3 text-sm text-mocca-ink">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleAddOn(a.id)}
                      className="peer sr-only"
                    />
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-[5px] border-2 ${
                        checked
                          ? 'border-mocca-primary bg-mocca-primary text-white'
                          : 'border-[#cbb49a] bg-white'
                      }`}
                      aria-hidden
                    >
                      {checked ? '✓' : ''}
                    </span>
                    {a.name}
                  </span>
                  <span className="text-sm font-semibold text-mocca-muted">
                    +{formatPKR(a.price)}
                  </span>
                </label>
              );
            })}
          </div>

          <p className="mt-5 text-sm font-semibold text-mocca-ink">Special Instructions</p>
          <input
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder="Any special request..."
            className="mocca-card mocca-focus mt-2 w-full px-4 py-3 text-sm outline-none"
          />

          <div className="mt-5 flex items-center justify-between">
            <QtyStepper value={qty} onChange={setQty} min={1} />
            <p className="text-sm font-bold text-mocca-ink">{formatPKR(total)}</p>
          </div>
        </div>
      </div>

      <div className="mocca-sticky-bottom">
        <button type="button" className="mocca-btn-primary mocca-focus" onClick={confirm}>
          <ShoppingCart size={18} /> Add to Cart · {formatPKR(total)}
        </button>
      </div>
    </div>
  );
}
