const base = 'http://127.0.0.1:5000/api';
const results = [];
function ok(name, cond, detail = '') {
  results.push({ name, pass: !!cond, detail: String(detail).slice(0, 280) });
  console.log(`${cond ? 'PASS' : 'FAIL'}: ${name}${detail ? ` | ${detail}` : ''}`);
}
async function req(method, path, body, token) {
  const opts = {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  };
  if (body !== undefined && body !== null && method !== 'GET' && method !== 'HEAD') {
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(base + path, opts);
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, ok: res.ok };
}

(async () => {
  const login = await req('POST', '/auth/login', { role: 'admin', pin: '2468' });
  const token = login.data.token || login.data.data?.token;
  ok('Admin login', !!token);

  const cats = await req('GET', '/categories', null, token);
  const anyCat =
    (cats.data.data || []).find((c) => /hot beverages/i.test(c.name)) || (cats.data.data || [])[0];
  const cup = await req(
    'PUT',
    `/categories/${anyCat.id}`,
    {
      name: anyCat.name,
      description: `Updated ${Date.now()}`,
      image_url: anyCat.image_url,
      sort_order: Number(anyCat.sort_order) || 1,
      is_active: true,
    },
    token
  );
  ok('Category update', cup.ok, cup.data.message || JSON.stringify(cup.data));

  const menu = await req('GET', '/menu', null, token);
  const item = (menu.data.data || [])[0];
  const one = await req('GET', `/menu/${item.id}`, null, token);
  const full = one.data.data;
  const sizes = (full.sizes || []).map((s, i) => ({
    id: s.id,
    size_name: s.size_name,
    price: Number(s.price),
    sort_order: i + 1,
  }));
  const mup = await req(
    'PUT',
    `/menu/${full.id}`,
    {
      category_id: full.category_id,
      name: full.name,
      description: full.description || 'desc',
      price: Number(full.price),
      image_url: full.image_url,
      sku: full.sku,
      is_active: true,
      track_inventory: full.track_inventory,
      stock_quantity: Number(full.stock_quantity || 0) + 1,
      low_stock_threshold: Number(full.low_stock_threshold || 10),
      unit: full.unit || 'pcs',
      sizes: sizes.length
        ? sizes
        : [{ size_name: 'Regular', price: Number(full.price), sort_order: 1 }],
    },
    token
  );
  ok('Menu update', mup.ok, mup.data.message || JSON.stringify(mup.data));

  const inv = await req('GET', '/inventory', null, token);
  const row = (inv.data.data || [])[0];
  const newQty = Number(row.quantity) + 5;
  const adj = await req(
    'POST',
    '/inventory/adjust',
    {
      menu_item_id: row.menu_item_id,
      quantity: newQty,
      low_stock_threshold: Number(row.low_stock_threshold) || 10,
      unit: row.unit || 'pcs',
      reason: 'restock',
    },
    token
  );
  ok('Inventory update', adj.ok && Number(adj.data.data.quantity) === newQty, adj.data.message);

  const size = (full.sizes || [])[0];
  const unit = Number(size?.price || full.price);
  const guestName = `Test Guest ${Date.now()}`;
  const cash = await req(
    'POST',
    '/orders',
    {
      items: [{ menu_item_id: full.id, quantity: 1, size_id: size?.id }],
      payment_method: 'cash',
      amount_paid: Math.ceil(unit * 1.16) + 50,
      customer_name: guestName,
    },
    token
  );
  const co = cash.data.data;
  ok(
    'Cash tax 16%',
    cash.ok &&
      Math.abs(Number(co.tax_rate) - 0.16) < 0.0001 &&
      Math.abs(Number(co.tax_amount) - unit * 0.16) < 0.05,
    `rate=${co?.tax_rate} tax=${co?.tax_amount} total=${co?.total}`
  );
  ok('Order stores customer name', co?.customer_name === guestName, co?.customer_name);

  const card = await req(
    'POST',
    '/orders',
    {
      items: [{ menu_item_id: full.id, quantity: 1, size_id: size?.id }],
      payment_method: 'card',
      amount_paid: Math.ceil(unit * 1.08) + 50,
      customer_name: 'Card Guest',
    },
    token
  );
  ok(
    'Card tax 8%',
    card.ok && Math.abs(Number(card.data.data.tax_rate) - 0.08) < 0.0001,
    card.data.data?.tax_rate
  );

  const custs = await req('GET', '/customers', null, token);
  const created = (custs.data.data || []).find((c) => c.name === guestName);
  ok('Customer auto-created from payment', !!created, created?.id);

  const cupCust = await req(
    'PUT',
    `/customers/${created.id}`,
    { name: `${guestName} Edited`, phone: '03001234567' },
    token
  );
  ok('Customer update', cupCust.ok && cupCust.data.data.name.endsWith('Edited'), cupCust.data.message);

  const del = await req('DELETE', `/customers/${created.id}`, null, token);
  ok('Customer delete', del.ok, del.data.message);

  const orderGet = await req('GET', `/orders/${co.id}`, null, token);
  ok(
    'Order keeps customer name after customer delete',
    orderGet.data.data?.customer_name === guestName,
    orderGet.data.data?.customer_name
  );

  const failed = results.filter((r) => !r.pass);
  console.log(`\nTOTAL ${results.length} PASS ${results.length - failed.length} FAIL ${failed.length}`);
  if (failed.length) console.log(JSON.stringify(failed, null, 2));
  process.exit(failed.length ? 1 : 0);
})().catch((e) => {
  console.error('FATAL', e);
  process.exit(2);
});
