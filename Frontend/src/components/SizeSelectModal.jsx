import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Minus, Plus, X } from 'lucide-react';
import { formatPKR, CURRENCY_SYMBOL } from '../utils/currency';
import MenuImage from './MenuImage';

export default function SizeSelectModal({ open, item, symbol = CURRENCY_SYMBOL, onClose, onConfirm }) {
  const sizes = item?.sizes || [];
  const [selectedId, setSelectedId] = useState('');
  const [notes, setNotes] = useState('');
  const [qty, setQty] = useState(1);

  useEffect(() => {
    if (!open || !item) return undefined;
    setSelectedId(sizes[0]?.id || '');
    setNotes('');
    setQty(1);

    function onKey(e) {
      if (e.key === 'Escape') onClose?.();
    }
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, item, onClose]);

  if (!open || !item || typeof document === 'undefined') return null;

  const selected = sizes.find((s) => s.id === selectedId) || sizes[0];
  const lineTotal = selected ? Number(selected.price) * qty : 0;

  function confirm() {
    if (!selected) return;
    onConfirm({
      item,
      size: selected,
      quantity: qty,
      notes: notes.trim() || null,
    });
  }

  return createPortal(
    <div className="modal-backdrop size-modal-backdrop" onClick={onClose}>
      <div
        className="modal-panel size-modal size-modal-v2"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Select size"
      >
        <div className="size-hero">
          <div className="size-hero-image">
            <MenuImage src={item.image_url} alt={item.name} />
          </div>
          <button type="button" className="icon-btn size-close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
          <div className="size-hero-copy">
            <span className="size-hero-kicker">Select Size</span>
            <strong>{item.name}</strong>
            {item.description ? <p>{item.description}</p> : null}
          </div>
        </div>

        <div className="modal-body size-modal-body">
          <p className="size-section-label">Available sizes</p>
          <div className="size-options size-options-v2">
            {sizes.map((size) => (
              <button
                key={size.id}
                type="button"
                className={`size-option size-option-v2 ${selectedId === size.id ? 'active' : ''}`}
                onClick={() => setSelectedId(size.id)}
              >
                <span className="size-option-radio" aria-hidden="true" />
                <span className="size-option-text">
                  <strong>{size.size_name}</strong>
                </span>
                <em>{formatPKR(size.price, { symbol })}</em>
              </button>
            ))}
          </div>

          <div className="size-qty-row">
            <span>Quantity</span>
            <div className="size-qty-controls">
              <button
                type="button"
                className="icon-btn soft"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
              >
                <Minus size={16} />
              </button>
              <strong>{qty}</strong>
              <button
                type="button"
                className="icon-btn soft"
                onClick={() => setQty((q) => q + 1)}
                aria-label="Increase quantity"
              >
                <Plus size={16} />
              </button>
            </div>
          </div>

          <label className="size-notes">
            Special instructions
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. less sugar, extra hot"
            />
          </label>

          <button
            type="button"
            className="btn btn-primary btn-block btn-lg"
            onClick={confirm}
            disabled={!selected}
          >
            Add to order · {formatPKR(lineTotal, { symbol })}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
