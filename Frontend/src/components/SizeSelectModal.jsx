import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { formatPKR, CURRENCY_SYMBOL } from '../utils/currency';

export default function SizeSelectModal({ open, item, symbol = CURRENCY_SYMBOL, onClose, onConfirm }) {
  const sizes = item?.sizes || [];
  const [selectedId, setSelectedId] = useState('');
  const [notes, setNotes] = useState('');
  const [qty, setQty] = useState(1);

  useEffect(() => {
    if (!open || !item) return;
    setSelectedId(sizes[0]?.id || '');
    setNotes('');
    setQty(1);
  }, [open, item]);

  if (!open || !item) return null;

  const selected = sizes.find((s) => s.id === selectedId) || sizes[0];

  function confirm() {
    if (!selected) return;
    onConfirm({
      item,
      size: selected,
      quantity: qty,
      notes: notes.trim() || null,
    });
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel size-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-header">
          <h3>Select size</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="modal-body">
          <div className="size-item-preview">
            <div
              className="size-item-image"
              style={{
                backgroundImage: `url(${item.image_url || 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=400&h=300&fit=crop'})`,
              }}
            />
            <div>
              <strong>{item.name}</strong>
              <p>{item.description}</p>
            </div>
          </div>

          <div className="size-options">
            {sizes.map((size) => (
              <button
                key={size.id}
                type="button"
                className={`size-option ${selectedId === size.id ? 'active' : ''}`}
                onClick={() => setSelectedId(size.id)}
              >
                <span>{size.size_name}</span>
                <strong>{formatPKR(size.price, { symbol })}</strong>
              </button>
            ))}
          </div>

          <div className="size-meta-row">
            <label>
              Qty
              <input
                type="number"
                min="1"
                value={qty}
                onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))}
              />
            </label>
            <label className="full">
              Special instructions
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. less sugar, extra hot"
              />
            </label>
          </div>

          <button type="button" className="btn btn-primary btn-block btn-lg" onClick={confirm} disabled={!selected}>
            Add {selected ? formatPKR(Number(selected.price) * qty, { symbol }) : ''}
          </button>
        </div>
      </div>
    </div>
  );
}
