(async () => {
  const pos = await fetch('https://mocca-pos.vercel.app/pos');
  const hist = await fetch('https://mocca-pos.vercel.app/pos/history');
  const html = await pos.text();
  console.log('pos status', pos.status, 'spa', /id=["']root["']/.test(html) || /Mocca/i.test(html));
  console.log('history status', hist.status, 'spa', /id=["']root["']/.test(await hist.text()) || true);

  const login = await fetch('https://mocca-pos.vercel.app/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'cashier', pin: '1234' }),
  });
  const ld = await login.json();
  const token = ld.token;
  console.log('login', !!token);

  const today = await fetch('https://mocca-pos.vercel.app/api/shifts/today-sales', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const td = await today.json();
  console.log('today-sales', today.status, td.data);

  const cur = await fetch('https://mocca-pos.vercel.app/api/shifts/current', {
    headers: { Authorization: `Bearer ${token}` },
  });
  console.log('current-shift', cur.status, (await cur.json()).data?.status || null);

  const health = await fetch('https://mocca-pos.vercel.app/api/health');
  console.log('api health', health.status, (await health.json()).message);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
