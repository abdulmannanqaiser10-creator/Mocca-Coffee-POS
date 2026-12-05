import { Minus, Plus } from 'lucide-react';

export default function QtyStepper({ value, onChange, min = 1, className = '' }) {
  return (
    <div
      className={`inline-flex items-center gap-2 rounded-pill border border-mocca-border bg-mocca-surface px-2 py-1 ${className}`}
    >
      <button
        type="button"
        className="mocca-focus flex h-9 w-9 items-center justify-center rounded-full text-mocca-primary"
        aria-label="Decrease quantity"
        onClick={() => onChange(Math.max(min, value - 1))}
      >
        <Minus size={16} />
      </button>
      <span className="min-w-6 text-center text-sm font-bold text-mocca-ink">{value}</span>
      <button
        type="button"
        className="mocca-focus flex h-9 w-9 items-center justify-center rounded-full text-mocca-primary"
        aria-label="Increase quantity"
        onClick={() => onChange(value + 1)}
      >
        <Plus size={16} />
      </button>
    </div>
  );
}
