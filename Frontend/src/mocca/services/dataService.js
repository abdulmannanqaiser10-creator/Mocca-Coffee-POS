/**
 * Data service for guest digital menu.
 * Persists locally and best-effort posts to API when available.
 */
import { ORDER_ID_START } from '../data/menu';

const ORDERS_KEY = 'mocca-digital-orders-v1';
const SERVICE_KEY = 'mocca-digital-service-v1';
const REWARDS_KEY = 'mocca-digital-rewards-v1';
const SEQ_KEY = 'mocca-digital-order-seq-v1';

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

async function postApi(path, body) {
  try {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) return null;
    return res.json().catch(() => ({ success: true }));
  } catch {
    return null;
  }
}

function nextOrderId() {
  const current = Number(localStorage.getItem(SEQ_KEY) || ORDER_ID_START - 1);
  const next = current + 1;
  localStorage.setItem(SEQ_KEY, String(next));
  return `#MOCCA${next}`;
}

export async function placeOrder(orderInput) {
  const order = {
    id: nextOrderId(),
    items: orderInput.items,
    subtotal: orderInput.subtotal,
    tax: orderInput.tax,
    total: orderInput.total,
    diningType: orderInput.diningType,
    table: orderInput.table || null,
    paymentMethod: orderInput.paymentMethod,
    status: 'placed',
    createdAt: new Date().toISOString(),
  };

  const list = read(ORDERS_KEY, []);
  list.unshift(order);
  write(ORDERS_KEY, list.slice(0, 100));

  await postApi('/api/guest/orders', order);
  return order;
}

export async function createServiceRequest({ type, table = null }) {
  const req = {
    type,
    table,
    createdAt: new Date().toISOString(),
  };
  const list = read(SERVICE_KEY, []);
  list.unshift(req);
  write(SERVICE_KEY, list.slice(0, 100));
  await postApi('/api/guest/service-requests', req);
  return req;
}

export async function joinRewards({ phone }) {
  const entry = {
    phone,
    createdAt: new Date().toISOString(),
  };
  const list = read(REWARDS_KEY, []);
  const exists = list.find((r) => r.phone === phone);
  if (!exists) {
    list.unshift(entry);
    write(REWARDS_KEY, list.slice(0, 200));
  }
  await postApi('/api/guest/rewards', entry);
  return entry;
}

export function listOrders() {
  return read(ORDERS_KEY, []);
}
