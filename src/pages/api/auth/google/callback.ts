import { eq, lt, sql } from 'drizzle-orm';
import { safeRedirectPath } from '../../../../lib/auth';
import { isAdminEmail } from '../../../../lib/admin';
import { envValue, resolveSiteUrl } from '../../../../lib/env';
import { verifyOAuthState } from '../../../../lib/oauth-state';

function redirectResponse(location: string, cookie: string): Response {
  return new Response(null, {
    status: 302,
    headers: {
      Location: location,
      'Set-Cookie': cookie,
      'Cache-Control': 'no-store',
    },
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Halaman penutup OAuth untuk login yang dimulai dari PWA standalone iOS.
// Sengaja TIDAK redirect otomatis: callback berjalan di in-app browser iOS yang
// punya cookie jar terpisah dari PWA. Pengguna kembali ke PWA (tombol Selesai),
// lalu halaman PWA menukar sesi lewat /api/auth/transfer.
function htmlReturnPage(
  location: string,
  cookie: string,
  content: { title: string; message: string; hint: string; linkLabel: string },
): Response {
  const href = escapeHtml(location);
  const safe = JSON.stringify(location)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
  const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<meta name="robots" content="noindex"/>
<title>${escapeHtml(content.title)}</title>
<style>body{font-family:system-ui,-apple-system,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px;background:#f8fafc;color:#0f172a}
.box{text-align:center;max-width:380px;padding:24px;background:#fff;border-radius:16px;box-shadow:0 10px 30px rgba(15,23,42,.08)}
h1{font-size:1.25rem;margin:0 0 8px}p{color:#475569;line-height:1.55;margin:.5rem 0 0}
.hint{color:#0f172a;font-weight:500}a{color:#0284c7}
button{font:inherit;margin-top:12px;padding:10px 16px;border:0;border-radius:10px;background:#0284c7;color:#fff;font-weight:600}</style>
</head><body><div class="box"><h1>${escapeHtml(content.title)}</h1><p>${escapeHtml(content.message)}</p>
<p class="hint">${escapeHtml(content.hint)}</p>
<button type="button" id="close-return">Kembali ke aplikasi</button>
<p><a href="${href}">${escapeHtml(content.linkLabel)}</a></p></div>
<script>
(function(){
  var target=${safe};
  var standalone = false;
  try {
    standalone = window.navigator.standalone === true ||
      (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches);
  } catch (e) {}
  // Jika callback kebetulan tetap di dalam window PWA standalone, cookie sesi
  // sudah tersimpan di konteks yang sama, jadi langsung lanjut.
  if (standalone) {
    setTimeout(function(){ location.replace(target); }, 150);
    return;
  }
  function tryClose(){
    try { window.close(); } catch (e) {}
  }
  // Coba tutup in-app browser agar langsung kembali ke PWA (jika diizinkan iOS).
  tryClose();
  setTimeout(tryClose, 150);
  setTimeout(tryClose, 600);
  var closeButton = document.getElementById('close-return');
  if (closeButton) closeButton.addEventListener('click', tryClose);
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

async function saveTransfer(id: string, token: string, next: string): Promise<void> {
  const { db } = await import('../../../../db/client');
  const { authTransfers } = await import('../../../../db/schema');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 10 * 60 * 1000);
  const write = async () => {
    await db.delete(authTransfers).where(lt(authTransfers.expiresAt, now));
    await db
      .insert(authTransfers)
      .values({ id, token, next, expiresAt })
      .onConflictDoUpdate({
        target: authTransfers.id,
        set: { token, next, expiresAt },
      });
  };
  try {
    await write();
  } catch {
    // Tabel mungkin belum dibuat di database yang baru di-deploy: buat otomatis lalu coba lagi.
    await db.execute(sql.raw(`CREATE TABLE IF NOT EXISTS auth_transfers (
      id varchar(64) PRIMARY KEY,
      token text NOT NULL,
      next varchar(500) DEFAULT '' NOT NULL,
      expires_at timestamptz NOT NULL,
      created_at timestamptz DEFAULT now() NOT NULL
    )`));
    await write();
  }
}

function appendLoginParam(next: string | null, siteUrl: string): string {
  if (!next) return '';
  const target = new URL(next, siteUrl);
  target.searchParams.set('login', '1');
  target.hash = 'kontak';
  return target.pathname + target.search + target.hash;
}

export async function GET({ url, cookies, request }: { url: URL; cookies: any; request: Request }) {
  const clientId = envValue('GOOGLE_CLIENT_ID');
  const clientSecret = envValue('GOOGLE_CLIENT_SECRET');
  const siteUrl = resolveSiteUrl(url, request);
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

  const flow = verifiedState.flow;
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
      signal: AbortSignal.timeout(8000),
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
      signal: AbortSignal.timeout(8000),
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
      const suspendedPath = '/akun-suspend';
      if (flow) {
        try {
          await saveTransfer(flow, '', suspendedPath);
        } catch (err) {
          console.error('Gagal menyimpan transfer sesi (suspend)', err);
        }
        return htmlReturnPage(suspendedPath, clearSessionCookie(), {
          title: 'Akun ditangguhkan',
          message: 'Akun Anda sedang ditangguhkan oleh admin.',
          hint: 'Kembali ke aplikasi dwbali untuk melihat informasi selengkapnya.',
          linkLabel: 'Buka halaman status akun di browser ini',
        });
      }
      return redirectResponse(suspendedPath, clearSessionCookie());
    }

    if (!existing) {
      await db.insert(users).values({ email, name: name ?? null, picture: picture ?? null }).onConflictDoNothing();
    } else if (!existing.name && name) {
      await db.update(users).set({ name, picture: picture ?? existing.picture }).where(eq(users.email, email));
    }
    await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.email, email));

    const token = await createSessionToken(email, { name, picture }, undefined, existing?.sessionVersion ?? 0);

    const next =
      safeRedirectPath(cookies.get('dwbali_oauth_next')?.value) ||
      safeRedirectPath(verifiedState.next);
    cookies.delete('dwbali_oauth_next', { path: '/' });

    let redirectPath = isAdminEmail(email) ? '/admin' : '/dashboard';
    const nextPath = appendLoginParam(next, siteUrl);
    if (nextPath) redirectPath = nextPath;

    if (flow) {
      try {
        await saveTransfer(flow, token, redirectPath);
      } catch (err) {
        console.error('Gagal menyimpan transfer sesi', err);
        return new Response('Gagal menyimpan sesi login. Silakan coba lagi dari aplikasi.', {
          status: 500,
          headers: { 'Cache-Control': 'no-store' },
        });
      }
      return htmlReturnPage(redirectPath, sessionCookie(token), {
        title: 'Login berhasil',
        message: 'Sesi login sudah siap untuk aplikasi dwbali.',
        hint: 'Di iPhone: jika ada tombol Selesai, ketuk Selesai. Jika tidak, buka kembali ikon dwbali di Layar Utama; sesi akan aktif otomatis.',
        linkLabel: 'Lanjutkan di browser ini',
      });
    }

    return redirectResponse(redirectPath, sessionCookie(token));
  } catch (err) {
    console.error('Auth gagal', err);
    return new Response('Auth gagal', { status: 500 });
  }
}
