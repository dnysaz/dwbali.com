import { and, eq, gt } from 'drizzle-orm';
import { db } from '../../../db/client';
import { authTransfers } from '../../../db/schema';
import { clearSessionCookie, safeRedirectPath, sessionCookie } from '../../../lib/auth';
import { validLoginFlow } from '../../../lib/oauth-state';

function json(data: Record<string, unknown>, status: number, cookie?: string): Response {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  };
  if (cookie) headers['Set-Cookie'] = cookie;
  return new Response(JSON.stringify(data), { status, headers });
}

// Menukar sesi hasil login OAuth (yang terjadi di browser/in-app browser iOS)
// menjadi cookie sesi di konteks PWA standalone. Sekali pakai.
export async function GET({ url }: { url: URL }) {
  const id = validLoginFlow(url.searchParams.get('id'));
  const mode = url.searchParams.get('mode');
  const isNavigate = mode === 'redirect';
  if (!id) {
    if (isNavigate) return new Response(null, { status: 302, headers: { Location: '/login', 'Cache-Control': 'no-store' } });
    return json({ error: 'Permintaan tidak valid.' }, 400);
  }

  try {
    const [row] = await db
      .select({ token: authTransfers.token, next: authTransfers.next })
      .from(authTransfers)
      .where(and(eq(authTransfers.id, id), gt(authTransfers.expiresAt, new Date())))
      .limit(1);

    if (!row) {
      if (isNavigate) return new Response(null, { status: 302, headers: { Location: '/login', 'Cache-Control': 'no-store' } });
      return json({ status: 'pending' }, 404);
    }

    // Sengaja tidak dihapus di sini: request transfer bisa saja terkirim saat
    // PWA di-suspend iOS sehingga cookie gagal tersimpan. Biarkan retry
    // berikutnya membaca row yang sama sampai TTL habis.
    const next = safeRedirectPath(row.next) || '/dashboard';
    const cookie = row.token ? sessionCookie(row.token) : clearSessionCookie();

    if (isNavigate) {
      // Navigasi top-level: Set-Cookie pasti diproses di konteks PWA.
      return new Response(null, {
        status: 302,
        headers: {
          Location: next,
          'Set-Cookie': cookie,
          'Cache-Control': 'no-store',
        },
      });
    }

    if (mode === 'check') return json({ ready: true, next }, 200);
    return json({ next }, 200, cookie);
  } catch (err) {
    console.error('Transfer sesi gagal', err);
    return json({ error: 'Gagal memproses sesi.' }, 500);
  }
}
