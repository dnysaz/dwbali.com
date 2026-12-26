import { eq, sql } from 'drizzle-orm';
import { db } from '../../../db/client';
import { users } from '../../../db/schema';
import { clearSessionCookie, verifySessionToken } from '../../../lib/auth';

// Logout wajib POST (dilindungi CSRF same-origin di middleware).
// Menaikkan session_version akun agar JWT lama langsung tidak berlaku di server.
export async function POST({ cookies }: { cookies: any }) {
  const token = cookies.get('dwbali_session')?.value;
  if (token) {
    const session = await verifySessionToken(token);
    if (session?.email) {
      try {
        await db
          .update(users)
          .set({ sessionVersion: sql`${users.sessionVersion} + 1` })
          .where(eq(users.email, session.email));
      } catch (err) {
        console.error('Cabut sesi server-side gagal', err);
      }
    }
  }
  return new Response(null, {
    status: 303,
    headers: {
      Location: '/',
      'Set-Cookie': clearSessionCookie(),
      'Cache-Control': 'no-store',
    },
  });
}

export async function GET() {
  return new Response('Gunakan tombol Keluar untuk logout.', {
    status: 405,
    headers: {
      Allow: 'POST',
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}
