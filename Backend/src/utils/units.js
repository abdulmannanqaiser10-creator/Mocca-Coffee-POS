const MASS = new Set(['kg', 'g']);
const VOLUME = new Set(['liter', 'ml']);
const COUNT = new Set(['pcs']);

function family(unit) {
  const u = String(unit || '').toLowerCase();
  if (MASS.has(u)) return 'mass';
  if (VOLUME.has(u)) return 'volume';
  if (COUNT.has(u)) return 'count';
  return null;
}

function toBase(qty, unit) {
  const u = String(unit || '').toLowerCase();
  const n = Number(qty);
  if (!Number.isFinite(n)) throw new Error(`Invalid quantity: ${qty}`);
  if (u === 'kg') return n * 1000;
  if (u === 'g') return n;
  if (u === 'liter') return n * 1000;
  if (u === 'ml') return n;
  if (u === 'pcs') return n;
  throw new Error(`Unsupported unit: ${unit}`);
}

function fromBase(qtyBase, unit) {
  const u = String(unit || '').toLowerCase();
  const n = Number(qtyBase);
  if (u === 'kg') return n / 1000;
  if (u === 'g') return n;
  if (u === 'liter') return n / 1000;
  if (u === 'ml') return n;
  if (u === 'pcs') return n;
  throw new Error(`Unsupported unit: ${unit}`);
}

/** Convert qty from fromUnit into toUnit. Throws if incompatible families. */
function convertQuantity(qty, fromUnit, toUnit) {
  const from = String(fromUnit || '').toLowerCase();
  const to = String(toUnit || '').toLowerCase();
  if (from === to) return Number(qty);
  if (family(from) !== family(to) || !family(from)) {
    throw new Error(`Cannot convert ${fromUnit} to ${toUnit}`);
  }
  return fromBase(toBase(qty, from), to);
}

function compatible(a, b) {
  return family(a) && family(a) === family(b);
}

module.exports = {
  family,
  toBase,
  fromBase,
  convertQuantity,
  compatible,
};
