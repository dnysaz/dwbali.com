import { eq } from 'drizzle-orm';
import { safeRedirectPath } from '../../../../lib/auth';
import { isAdminEmail } from '../../../../lib/admin';
import { verifyOAuthState } from '../../../../lib/oauth-state';

function htmlRedirect(location: string, cookie: string): Response {
  // HTML bridge (bukan 302 langsung) agar navigasi balik tetap same-origin
  // dan lebih stabil saat login dimulai dari PWA (Android CCT / iOS standalone).
  // Coba juga arahkan window PWA yang sudah ada via Service Worker message.
  const safe = JSON.stringify(location);
  const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<meta name="robots" content="noindex"/>
<title>Masuk...</title>
<style>body{font-family:system-ui,-apple-system,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#f8fafc;color:#0f172a}
.box{text-align:center;padding:24px}p{color:#64748b;margin:.5rem 0 0}a{color:#0284c7}</style>
</head><body><div class="box"><p>Login berhasil. Mengalihkan...</p><p><a id="go" href=${safe}>Lanjutkan</a></p></div>
<script>
(function(){
  var target=${safe};
  function go(){ location.replace(target); }
  try{
    if('serviceWorker' in navigator && navigator.serviceWorker.controller){
      navigator.serviceWorker.controller.postMessage({type:'AUTH_REDIRECT',target:target});
    }
  }catch(e){}
  // Beri waktu singkat agar SW bisa memfokuskan window PWA yang ada.
  setTimeout(go, 350);
})();
</script></body></html>`;
  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Set-Cookie': cookie,
      'Cache-Control': 'no-store',
    },
  });
}

export async function GET({ url, cookies }: { url: URL; cookies: any }) {
  const clientId = import.meta.env.GOOGLE_CLIENT_ID ?? '';
  const clientSecret = import.meta.env.GOOGLE_CLIENT_SECRET ?? '';
  const siteUrl = (import.meta.env.DEV ? url.origin : (import.meta.env.PUBLIC_SITE_URL || url.origin)).replace(/\/+$/, '');
  const redirectUri = siteUrl + '/api/auth/google/callback';

  if (!clientId || !clientSecret || !redirectUri) {
    return new Response('Google OAuth belum dikonfigurasi', { status: 500 });
  }

  const stateParam = url.searchParams.get('state') ?? '';
  const stateCookie = cookies.get('dwbali_oauth_state')?.value ?? '';
  cookies.delete('dwbali_oauth_state', { path: '/' });
  const verifiedState = await verifyOAuthState(stateParam);
  // Cookie tetap dicek jika ada; di PWA cookie bisa tidak terbawa ke callback.
  if (!verifiedState || (stateCookie && stateCookie !== stateParam)) {
    return new Response('State OAuth tidak valid. Silakan ulangi login.', { status: 400 });
  }

  const code = url.searchParams.get('code');
  if (!code) {
    return new Response('Missing code', { status: 400 });
  }

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });

    if (!tokenRes.ok) {
      return new Response('Token exchange gagal', { status: 500 });
    }

    const tokenData = await tokenRes.json() as { access_token?: string };
    if (!tokenData.access_token) {
      return new Response('Token akses tidak ditemukan', { status: 500 });
    }

    // Selalu ambil identitas dari endpoint userinfo Google (terautentikasi),
    // jangan mempercayai payload id_token yang hanya di-decode tanpa verifikasi tanda tangan.
    const userRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    if (!userRes.ok) {
      return new Response('Gagal memverifikasi akun Google', { status: 502 });
    }
    const user = await userRes.json() as {
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };
    const email = user.email;
    const name = user.name;
    const picture = user.picture;

    if (!email || user.email_verified === false) {
      return new Response('Email Google belum terverifikasi', { status: 400 });
    }

    const { db } = await import('../../../../db/client');
    const { users } = await import('../../../../db/schema');
    const [existing] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    const { createSessionToken, clearSessionCookie, sessionCookie } = await import('../../../../lib/auth');

    if (existing?.status === 'suspended') {
      cookies.delete('dwbali_oauth_next', { path: '/' });
      return htmlRedirect(siteUrl + '/akun-suspend', clearSessionCookie());
    }

    if (!existing) {
      await db.insert(users).values({ email, name: name ?? null, picture: picture ?? null }).onConflictDoNothing();
    } else if (!existing.name && name) {
      await db.update(users).set({ name, picture: picture ?? existing.picture }).where(eq(users.email, email));
    }
    await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.email, email));

    const token = await createSessionToken(email, { name, picture });

    const next =
      safeRedirectPath(cookies.get('dwbali_oauth_next')?.value) ||
      safeRedirectPath(verifiedState.next);
    cookies.delete('dwbali_oauth_next', { path: '/' });

    let location = isAdminEmail(email) ? siteUrl + '/admin' : siteUrl + '/dashboard';
    if (next) {
      const target = new URL(next, siteUrl);
      target.searchParams.set('login', '1');
      target.hash = 'kontak';
      location = target.toString();
    }

    // HTML bridge agar context PWA tetap terjaga setelah OAuth redirect.
    return htmlRedirect(location, sessionCookie(token));
  } catch (err) {
    console.error('Auth gagal', err);
    return new Response('Auth gagal', { status: 500 });
  }
}
