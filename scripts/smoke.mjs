// Smoke test HTTP terhadap server yang berjalan (dev/staging/production).
// Pakai: node scripts/smoke.mjs http://localhost:4321
const base = (process.argv[2] || process.env.SMOKE_BASE_URL || 'http://localhost:4321').replace(/\/+$/, '');

let failed = 0;

async function check(name, path, init = {}, expectedStatuses = [200], verify = null) {
  try {
    const res = await fetch(base + path, { redirect: 'manual', ...init });
    const okStatus = expectedStatuses.includes(res.status);
    let body = '';
    if (verify) body = await res.text();
    let ok = okStatus;
    if (okStatus && verify) {
      try {
        ok = Boolean(verify(res, body));
      } catch {
        ok = false;
      }
    }
    if (!ok) {
      failed += 1;
      console.error(`FAIL ${name}: status ${res.status} (diharapkan ${expectedStatuses.join('/')})`);
      if (verify) console.error(`     body: ${body.slice(0, 180).replace(/\s+/g, ' ')}`);
    } else {
      console.log(`OK   ${name} (${res.status})`);
    }
  } catch (err) {
    failed += 1;
    console.error(`FAIL ${name}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

await check('health', '/api/health', {}, [200], (_res, body) => {
  const data = JSON.parse(body);
  return data.ok === true && data.db === 'ok';
});
await check('beranda', '/', {}, [200], (_res, body) => body.includes('dwbali.com'));
await check('robots.txt', '/robots.txt', {}, [200], (_res, body) => body.includes('Sitemap:'));
await check('API admin tanpa sesi -> 404', '/api/admin/products', {}, [404]);
await check('checkout status tanpa sesi -> 401', '/api/checkout/status?order=x', {}, [401]);
await check('checkout QR tanpa sesi -> 401', '/api/checkout/qr?order=x', {}, [401]);
await check('POST checkout tanpa sesi -> 401', '/api/checkout', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ slug: 'template-cv-premium' }),
}, [401]);
await check('logout GET ditolak -> 405', '/api/auth/logout', {}, [405], (res) =>
  (res.headers.get('allow') || '').includes('POST'),
);
await check('transfer id invalid -> 400', '/api/auth/transfer?id=invalid', {}, [400]);
await check('CSRF cross-site ditolak -> 403', '/api/report', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
  body: '{}',
}, [403]);
await check('cron tanpa secret ditolak', '/api/cron/maintenance', {}, [401, 404]);
await check('image tanpa sesi -> 401', '/api/image?kind=avatar', {}, [401]);
await check('header keamanan ada', '/', {}, [200], (res) =>
  res.headers.get('x-content-type-options') === 'nosniff' &&
  res.headers.get('x-frame-options') === 'DENY' &&
  res.headers.get('referrer-policy') !== null,
);

if (failed > 0) {
  console.error(`\n${failed} smoke test gagal terhadap ${base}`);
  process.exit(1);
}
console.log(`\nSemua smoke test lulus terhadap ${base}`);
