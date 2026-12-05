export const INGREDIENT_UNITS = ['kg', 'g', 'liter', 'ml', 'pcs'];
export const STOCK_OUT_REASONS = ['Stock Out', 'Waste', 'Adjustment'];

export function downloadCsv(filename, rows, columns) {
  const escape = (v) => {
    const s = v == null ? '' : String(v);
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const header = columns.map((c) => escape(c.label)).join(',');
  const body = rows
    .map((row) => columns.map((c) => escape(typeof c.value === 'function' ? c.value(row) : row[c.key])).join(','))
    .join('\n');
  const blob = new Blob([`${header}\n${body}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function playAlertBeep() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    setTimeout(() => {
      osc.stop();
      ctx.close();
    }, 180);
  } catch {
    /* ignore */
  }
}

export function monthKey(d) {
  const dt = new Date(d);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

export function lastSixMonthLabels() {
  const out = [];
  const now = new Date();
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = monthKey(d);
    out.push({
      key,
      label: d.toLocaleString('en', { month: 'short' }),
    });
  }
  return out;
}

export function aggregateMonthlyMoves(movements) {
  const months = lastSixMonthLabels();
  const map = Object.fromEntries(months.map((m) => [m.key, { label: m.label, in: 0, out: 0 }]));
  for (const m of movements || []) {
    const key = monthKey(m.created_at);
    if (!map[key]) continue;
    const qty = Math.abs(Number(m.quantity_change) || 0);
    if (Number(m.quantity_change) >= 0) map[key].in += qty;
    else map[key].out += qty;
  }
  return months.map((m) => map[m.key]);
}
