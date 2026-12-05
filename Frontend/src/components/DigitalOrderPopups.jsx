import { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, ShoppingBag, Volume2, VolumeX, X } from 'lucide-react';
import api from '../api/client';

const ACK_KEY = 'mocca-pos-digital-ack-ids';
const MUTE_KEY = 'mocca-pos-digital-mute';

function loadAcked() {
  try {
    return new Set(JSON.parse(localStorage.getItem(ACK_KEY) || '[]'));
  } catch {
    return new Set();
  }
}

function saveAcked(set) {
  try {
    localStorage.setItem(ACK_KEY, JSON.stringify([...set].slice(-200)));
  } catch {
    /* ignore */
  }
}

function itemCount(order) {
  if (Number(order.item_count) > 0) return Number(order.item_count);
  const items = Array.isArray(order.items_json) ? order.items_json : [];
  return items.reduce((s, l) => s + Number(l.quantity || 0), 0) || items.length || 0;
}

function titleFor(order) {
  if (order.dining_type === 'takeaway') return 'New Order · Takeaway';
  return `New Order · Table No. ${order.table_number ?? '—'}`;
}

export default function DigitalOrderPopups({
  enabled = true,
  muted: mutedProp,
  onMuteChange,
  onViewOrder,
  onOpenListChange,
}) {
  const [queue, setQueue] = useState([]);
  const [openOrders, setOpenOrders] = useState([]);
  const [muted, setMuted] = useState(() => {
    try {
      return localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [audioReady, setAudioReady] = useState(false);
  const audioCtx = useRef(null);
  const knownIds = useRef(loadAcked());
  const visibleRef = useRef(typeof document !== 'undefined' ? !document.hidden : true);

  const effectiveMuted = mutedProp ?? muted;

  useEffect(() => {
    function unlock() {
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        if (!audioCtx.current) audioCtx.current = new Ctx();
        if (audioCtx.current.state === 'suspended') audioCtx.current.resume();
        setAudioReady(true);
      } catch {
        /* ignore */
      }
    }
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => window.removeEventListener('pointerdown', unlock);
  }, []);

  useEffect(() => {
    function onVis() {
      visibleRef.current = !document.hidden;
      if (!document.hidden) poll();
    }
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  function playChime() {
    if (effectiveMuted || !audioReady) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = audioCtx.current || new Ctx();
      audioCtx.current = ctx;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 880;
      gain.gain.value = 0.06;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      setTimeout(() => {
        try {
          osc.stop();
        } catch {
          /* ignore */
        }
      }, 180);
    } catch {
      /* ignore */
    }
  }

  async function poll() {
    if (!enabled) return;
    try {
      const { data } = await api.get('/pos/digital-orders/new');
      const payload = data.data || {};
      const incoming = payload.orders || [];
      setOpenOrders(payload.open_orders || []);
      onOpenListChange?.(payload.open_orders || []);

      const fresh = incoming.filter((o) => !knownIds.current.has(o.id));
      if (fresh.length) {
        playChime();
        setQueue((prev) => {
          const map = new Map(prev.map((o) => [o.id, o]));
          fresh.forEach((o) => map.set(o.id, o));
          return [...map.values()].sort(
            (a, b) => new Date(b.created_at) - new Date(a.created_at)
          );
        });
      }
    } catch {
      /* silent retry */
    }
  }

  useEffect(() => {
    if (!enabled) return undefined;
    poll();
    const timer = setInterval(() => {
      if (visibleRef.current) poll();
    }, 4000);
    return () => clearInterval(timer);
  }, [enabled]);

  async function acknowledge(orderIds, requestIds = []) {
    orderIds.forEach((id) => knownIds.current.add(id));
    saveAcked(knownIds.current);
    setQueue((prev) => prev.filter((o) => !orderIds.includes(o.id)));
    try {
      await api.post('/digital-menu/inbox/seen', {
        order_ids: orderIds,
        request_ids: requestIds,
      });
    } catch {
      /* local ack still stands; server retry next poll won't re-popup if flagged */
    }
  }

  async function dismiss(order) {
    await acknowledge([order.id]);
  }

  async function view(order) {
    await acknowledge([order.id]);
    onViewOrder?.(order);
  }

  function toggleMute() {
    const next = !effectiveMuted;
    setMuted(next);
    try {
      localStorage.setItem(MUTE_KEY, next ? '1' : '0');
    } catch {
      /* ignore */
    }
    onMuteChange?.(next);
  }

  const visible = useMemo(() => queue.slice(0, 4), [queue]);
  const extra = Math.max(0, queue.length - visible.length);

  if (!enabled) return null;

  return (
    <>
      <button
        type="button"
        className="pos-digital-mute"
        onClick={toggleMute}
        title={effectiveMuted ? 'Unmute digital order sound' : 'Mute digital order sound'}
        aria-label={effectiveMuted ? 'Unmute notifications' : 'Mute notifications'}
      >
        {effectiveMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
      </button>

      <div className="pos-digital-popups" aria-live="polite">
        {visible.map((order) => (
          <div key={order.id} className="pos-digital-popup" role="dialog" aria-label="New digital menu order">
            <div className="pos-digital-popup-top">
              <span className="pos-digital-popup-icon">
                <ShoppingBag size={18} />
              </span>
              <div className="pos-digital-popup-copy">
                <strong>New Order</strong>
                <div>{titleFor(order)}</div>
                <small>
                  #{order.order_number} · {itemCount(order)} item{itemCount(order) === 1 ? '' : 's'}
                </small>
              </div>
              <button
                type="button"
                className="pos-digital-popup-x"
                aria-label="Dismiss"
                onClick={() => dismiss(order)}
              >
                <X size={16} />
              </button>
            </div>
            <div className="pos-digital-popup-actions">
              <button type="button" className="btn btn-primary" onClick={() => view(order)}>
                View Order
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => dismiss(order)}>
                Dismiss
              </button>
            </div>
          </div>
        ))}
        {extra > 0 && (
          <div className="pos-digital-popup more">
            <Bell size={16} /> +{extra} more digital order{extra === 1 ? '' : 's'}
          </div>
        )}
      </div>

      {/* expose openOrders via prop callback only */}
      <span className="sr-only">{openOrders.length} open digital orders</span>
    </>
  );
}
