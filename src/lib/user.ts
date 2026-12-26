import { eq } from 'drizzle-orm';
import { db } from '../db/client';
import { users } from '../db/schema';
import { verifySessionToken } from './auth';

async function embedAvatar(url: string): Promise<string | null> {
  try {
    if (!/^https:\/\//i.test(url)) return null;
    const host = new URL(url).hostname.toLowerCase();
    // Hanya avatar dari domain Google agar endpoint ini tidak bisa dipakai SSRF ke host lain.
    if (host !== 'googleusercontent.com' && !host.endsWith('.googleusercontent.com')) return null;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const type = res.headers.get('content-type') ?? 'image/png';
    if (!type.startsWith('image/')) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.byteLength === 0 || bytes.byteLength > 400_000) return null;
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return `data:${type};base64,${btoa(binary)}`;
  } catch {
    return null;
  }
}

// Email sesi yang akunnya masih ada dan aktif (bukan akun terhapus/suspend).
export async function getActiveUserEmail(cookieValue?: string): Promise<string | null> {
  if (!cookieValue) return null;
  const session = await verifySessionToken(cookieValue);
  if (!session?.email) return null;
  const [row] = await db
    .select({ email: users.email, status: users.status, sessionVersion: users.sessionVersion })
    .from(users)
    .where(eq(users.email, session.email))
    .limit(1);
  if (!row || row.status === 'suspended') return null;
  if ((session.sv ?? 0) !== (row.sessionVersion ?? 0)) return null;
  return row.email;
}

export interface DashboardUser {
  email: string;
  name: string;
  picture: string | null;
}

export async function getDashboardUser(cookieValue?: string): Promise<DashboardUser | null> {
  if (!cookieValue) return null;
  const session = await verifySessionToken(cookieValue);
  if (!session) return null;

  let [row] = await db.select().from(users).where(eq(users.email, session.email)).limit(1);
  // Akun yang sudah dihapus, di-suspend, atau sesinya dicabut tidak boleh hidup lagi dari token lama.
  if (!row || row.status === 'suspended') return null;
  if ((session.sv ?? 0) !== (row.sessionVersion ?? 0)) return null;
  if ((!row.name && session.name) || (!row.picture && session.picture)) {
    const updates: { name?: string; picture?: string } = {};
    if (!row.name && session.name) updates.name = session.name;
    if (!row.picture && session.picture) updates.picture = session.picture;
    [row] = await db.update(users).set(updates).where(eq(users.email, session.email)).returning();
  }

  // Gambar avatar dari Google disimpan langsung di database agar tidak gagal dimuat di browser.
  if (row.picture && row.picture.startsWith('http')) {
    const embedded = await embedAvatar(row.picture);
    if (embedded) {
      [row] = await db
        .update(users)
        .set({ picture: embedded })
        .where(eq(users.email, session.email))
        .returning();
    }
  }

  let picture: string | null = row.picture ?? session.picture ?? null;
  if (row.picture === 'none') {
    picture = null;
  } else if (picture && picture.startsWith('bucket:')) {
    picture = `/api/image?kind=avatar&v=${picture.slice('bucket:'.length)}`;
  }

  return {
    email: row.email,
    name: row.name || session.name || row.email,
    picture,
  };
}
