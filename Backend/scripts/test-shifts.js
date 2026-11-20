const base = 'http://127.0.0.1:5000/api';
const results = [];
function ok(name, cond, detail = '') {
  results.push({ name, pass: !!cond, detail: String(detail).slice(0, 240) });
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
  const login = await req('POST', '/auth/login', { role: 'cashier', pin: '1234' });
  const token = login.data.token || login.data.data?.token;
  ok('Cashier login', !!token);

  // Ensure no open shift: try close if open
  const cur0 = await req('GET', '/shifts/current', null, token);
  if (cur0.data.data) {
    await req('POST', '/shifts/close', { actual_cash: Number(cur0.data.data.expected_cash || 0) }, token);
  }

  const closeNoOpen = await req('POST', '/shifts/close', { actual_cash: 100 }, token);
  ok('Close without open blocked', !closeNoOpen.ok, closeNoOpen.data.message);

  const open = await req(
    'POST',
    '/shifts/open',
    { opening_cash: 1000, cashier_name: 'Front Cashier' },
    token
  );
  ok('Open shift', open.ok && open.data.data?.status === 'open', open.data.message);
  const shiftId = open.data.data?.id;

  const openDup = await req('POST', '/shifts/open', { opening_cash: 500 }, token);
  ok('Duplicate open blocked', !openDup.ok, openDup.data.message);

  const menu = await req('GET', '/menu?active=true', null, token);
  const item = (menu.data.data || [])[0];
  const one = await req('GET', `/menu/${item.id}`, null, token);
  const full = one.data.data;
  const size = (full.sizes || [])[0];
  const unit = Number(size?.price || full.price);

  const cash = await req(
    'POST',
    '/orders',
    {
      items: [{ menu_item_id: full.id, quantity: 1, size_id: size?.id }],
      payment_method: 'cash',
      amount_paid: Math.ceil(unit * 1.16) + 50,
      customer_name: 'Shift Guest',
    },
    token
  );
  ok('Cash order on shift', cash.ok && cash.data.data?.shift_id === shiftId, cash.data.data?.shift_id);

  const card = await req(
    'POST',
    '/orders',
    {
      items: [{ menu_item_id: full.id, quantity: 1, size_id: size?.id }],
      payment_method: 'card',
      amount_paid: Math.ceil(unit * 1.08) + 50,
    },
    token
  );
  ok('Card order on shift', card.ok);

  const today = await req('GET', '/shifts/today-sales', null, token);
  ok('Today sales > 0', Number(today.data.data?.total_sales) > 0, JSON.stringify(today.data.data));

  const cur = await req('GET', '/shifts/current', null, token);
  const preview = cur.data.data;
  ok(
    'Closing totals match today sales',
    preview &&
      Number(preview.total_sales) === Number(today.data.data.total_sales) &&
      Number(preview.cash_sales) === Number(today.data.data.cash_sales) &&
      Number(preview.card_sales) === Number(today.data.data.card_sales) &&
      Number(preview.order_count) === Number(today.data.data.order_count) &&
      Number(preview.total_discounts) === Number(today.data.data.total_discounts || 0),
    JSON.stringify({
      preview: {
        cash: preview?.cash_sales,
        card: preview?.card_sales,
        total: preview?.total_sales,
        orders: preview?.order_count,
        discounts: preview?.total_discounts,
      },
      today: today.data.data,
    })
  );
  ok(
    'Cash and card orders counted on shift',
    Number(preview?.cash_sales) >= Number(cash.data.data.total) &&
      Number(preview?.card_sales) >= Number(card.data.data.total),
    JSON.stringify({ cash: preview?.cash_sales, card: preview?.card_sales })
  );

  const expected = Number(preview.expected_cash);
  const close = await req('POST', '/shifts/close', { actual_cash: expected + 50, notes: 'test' }, token);
  ok(
    'Close shift Extra 50',
    close.ok &&
      close.data.data?.status === 'closed' &&
      Number(close.data.data.cash_difference) === 50 &&
      close.data.data.difference_label === 'Extra',
    JSON.stringify({
      diff: close.data.data?.cash_difference,
      label: close.data.data?.difference_label,
      expected: close.data.data?.expected_cash,
      actual: close.data.data?.actual_cash,
    })
  );

  const failed = results.filter((r) => !r.pass);
  console.log(`\nTOTAL ${results.length} PASS ${results.length - failed.length} FAIL ${failed.length}`);
  if (failed.length) console.log(JSON.stringify(failed, null, 2));
  process.exit(failed.length ? 1 : 0);
})().catch((e) => {
  console.error('FATAL', e);
  process.exit(2);
});
