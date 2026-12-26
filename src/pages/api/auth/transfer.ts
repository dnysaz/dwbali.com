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
  if (!id) return json({ error: 'Permintaan tidak valid.' }, 400);

  try {
    const [row] = await db
      .select({ token: authTransfers.token, next: authTransfers.next })
      .from(authTransfers)
      .where(and(eq(authTransfers.id, id), gt(authTransfers.expiresAt, new Date())))
      .limit(1);

    if (!row) return json({ status: 'pending' }, 404);

    await db.delete(authTransfers).where(eq(authTransfers.id, id));

    const next = safeRedirectPath(row.next) || '/dashboard';
    const cookie = row.token ? sessionCookie(row.token) : clearSessionCookie();
    return json({ next }, 200, cookie);
  } catch (err) {
    console.error('Transfer sesi gagal', err);
    return json({ error: 'Gagal memproses sesi.' }, 500);
  }
}
