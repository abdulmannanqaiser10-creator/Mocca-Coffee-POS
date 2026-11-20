const base = 'http://127.0.0.1:5000/api';
const results = [];
function ok(name, cond, detail = '') {
  results.push({ name, pass: !!cond, detail: String(detail).slice(0, 260) });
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
  if (body != null && method !== 'GET') opts.body = JSON.stringify(body);
  const res = await fetch(base + path, opts);
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, ok: res.ok };
}

(async () => {
  const login = await req('POST', '/auth/login', { role: 'admin', pin: '2468' });
  const token = login.data.token || login.data.data?.token;
  ok('Login', !!token);

  const cats = await req('GET', '/categories?active=true', null, token);
  const activeCats = cats.data.data || [];
  ok(
    'POS categories = 7 official',
    activeCats.length === 7 &&
      !activeCats.some((c) => /pizza|pasta|^burgers$|^drinks$|archived/i.test(c.name)),
    activeCats.map((c) => c.name).join(', ')
  );

  const menu = await req('GET', '/menu?active=true', null, token);
  const items = menu.data.data || [];
  ok('POS menu items = 43', items.length === 43, items.length);
  ok(
    'No demo items in POS menu',
    !items.some((i) => /cheeseburger|margherita|bolognese|fresh lemonade/i.test(i.name))
  );

  const cappuccino = items.find((i) => i.name === 'Cappuccino');
  ok(
    'Cappuccino Regular 550 / Large 650',
    !!cappuccino &&
      (cappuccino.sizes || []).some((s) => s.size_name === 'Regular' && Number(s.price) === 550) &&
      (cappuccino.sizes || []).some((s) => s.size_name === 'Large' && Number(s.price) === 650)
  );

  const newCat = await req(
    'POST',
    '/categories',
    { name: `TempCat ${Date.now()}`, description: 'temp', sort_order: 99, is_active: true },
    token
  );
  ok('Category create', newCat.ok, newCat.data.message);
  const cid = newCat.data.data.id;
  ok(
    'Category update',
    (await req('PUT', `/categories/${cid}`, { name: `${newCat.data.data.name}x`, is_active: true }, token))
      .ok
  );
  ok('Category delete', (await req('DELETE', `/categories/${cid}`, null, token)).ok);

  const inv = await req('GET', '/inventory', null, token);
  const row = (inv.data.data || [])[0];
  ok('Inventory list', !!row, row?.item_name);

  const editedQty = Number(row.quantity) + 3;
  const edit = await req(
    'PUT',
    `/inventory/${row.menu_item_id}`,
    { quantity: editedQty, low_stock_threshold: 12, unit: row.unit || 'pcs' },
    token
  );
  ok('Inventory Edit', edit.ok && Number(edit.data.data.quantity) === editedQty, edit.data.message);

  const upd = await req(
    'POST',
    '/inventory/adjust',
    {
      menu_item_id: row.menu_item_id,
      quantity: editedQty + 2,
      low_stock_threshold: 12,
      unit: 'pcs',
      reason: 'restock',
    },
    token
  );
  ok('Inventory Update', upd.ok && Number(upd.data.data.quantity) === editedQty + 2, upd.data.message);

  const mname = `TempItem ${Date.now()}`;
  const created = await req(
    'POST',
    '/menu',
    {
      name: mname,
      category_id: activeCats[0].id,
      price: 100,
      is_active: true,
      track_inventory: false,
      sizes: [{ size_name: 'Regular', price: 100, sort_order: 1 }],
    },
    token
  );
  const mid = created.data.data?.id;
  ok('Menu item create (no inventory)', !!mid, created.data.message);

  const avail = await req('GET', '/inventory/available-items', null, token);
  ok(
    'Available for Add Inventory includes temp item',
    (avail.data.data || []).some((i) => i.id === mid),
    (avail.data.data || []).length
  );

  const add = await req(
    'POST',
    '/inventory',
    { menu_item_id: mid, quantity: 25, low_stock_threshold: 5, unit: 'pcs' },
    token
  );
  ok('Add Inventory', add.ok && Number(add.data.data.quantity) === 25, add.data.message);

  const dup = await req(
    'POST',
    '/inventory',
    { menu_item_id: mid, quantity: 10, low_stock_threshold: 5, unit: 'pcs' },
    token
  );
  ok('Add Inventory blocks duplicate', !dup.ok, dup.data.message);

  await req('DELETE', `/menu/${mid}`, null, token);

  const failed = results.filter((r) => !r.pass);
  console.log(`\nTOTAL ${results.length} PASS ${results.length - failed.length} FAIL ${failed.length}`);
  if (failed.length) console.log(JSON.stringify(failed, null, 2));
  process.exit(failed.length ? 1 : 0);
})().catch((e) => {
  console.error('FATAL', e);
  process.exit(2);
});
