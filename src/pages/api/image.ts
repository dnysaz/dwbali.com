import { eq } from 'drizzle-orm';
import { verifySessionToken } from '../../lib/auth';
import { deleteObject, getObject, putObject } from '../../lib/storage';
import { isValidImageBytes, safeImageContentType } from '../../lib/validate';
import {
  avatarObjectKey,
  imageKeyFromUrl,
  isJobImageKey,
  isProductImageKey,
  jobKeyOwnerHash,
  newJobImageKey,
  newProductImageKey,
  ownerHash,
} from '../../lib/image-keys';
import { db } from '../../db/client';
import { infoDw, users } from '../../db/schema';
import { isAdminEmail } from '../../lib/admin';

const MAX_UPLOAD_BYTES = 512 * 1024;
const ALLOWED = ['image/webp', 'image/jpeg', 'image/png'];

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function sessionEmail(cookie: string | undefined): Promise<string | null> {
  if (!cookie) return null;
  const session = await verifySessionToken(cookie);
  return session?.email ?? null;
}

// Helper pembersihan internal agar seluruh akses bucket tetap terpusat di file ini.
export async function removeJobImage(key: string | null | undefined): Promise<void> {
  if (!key || !key.startsWith('jobs/') || key.includes('..') || key.includes('\\')) return;
  await deleteObject(key);
}

export async function removeAvatar(email: string): Promise<void> {
  await deleteObject(await avatarObjectKey(email));
}

// Hapus gambar cover produk dari bucket berdasarkan URL yang tersimpan di DB.
export async function removeProductImage(url: string | null | undefined): Promise<void> {
  const key = imageKeyFromUrl(url);
  if (!key || !isProductImageKey(key)) return;
  await deleteObject(key);
}

// Hapus semua gambar milik akun (avatar + gambar semua Info DW) dari bucket.
export async function removeAccountImages(email: string): Promise<number[]> {
  const ownedJobs = await db
    .select({ id: infoDw.id, imageKey: infoDw.imageKey })
    .from(infoDw)
    .where(eq(infoDw.ownerEmail, email));

  for (const job of ownedJobs) {
    try {
      await removeJobImage(job.imageKey);
    } catch {
      // Abaikan jika objek sudah tidak ada di bucket.
    }
  }
  try {
    await removeAvatar(email);
  } catch {
    // Abaikan jika avatar sudah tidak ada di bucket.
  }
  return ownedJobs.map((job) => job.id);
}

function isLegacyImageRoute(url: URL): boolean {
  return url.pathname.endsWith('/api/avatar') || url.pathname.endsWith('/api/job-image');
}

export async function POST({ request, cookies }: { request: Request; cookies: any }) {
  const url = new URL(request.url);
  if (isLegacyImageRoute(url)) {
    return json({ error: 'Upload wajib melalui /api/image.' }, 410);
  }

  const email = await sessionEmail(cookies.get('dwbali_session')?.value);
  if (!email) return json({ error: 'Silakan login dulu.' }, 401);

  const kind = url.searchParams.get('kind') ?? 'job';

  // Tolak lebih awal jika header ukuran sudah jelas melebihi batas upload.
  const declaredLength = Number(request.headers.get('content-length') ?? '0');
  if (Number.isFinite(declaredLength) && declaredLength > MAX_UPLOAD_BYTES + 64 * 1024) {
    return json({ error: 'Ukuran gambar maksimal 512 KB.' }, 413);
  }

  try {
    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof File) || file.size === 0) {
      return json({ error: 'File gambar tidak ditemukan.' }, 400);
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return json({ error: 'Ukuran gambar maksimal 512 KB.' }, 400);
    }
    if (!ALLOWED.includes(file.type)) {
      return json({ error: 'Format gambar tidak didukung.' }, 400);
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!isValidImageBytes(bytes)) {
      return json({ error: 'Isi file bukan gambar yang valid.' }, 400);
    }

    if (kind === 'avatar') {
      const key = await avatarObjectKey(email);
      await putObject(key, bytes, file.type);
      const stamp = Date.now();
      await db.update(users).set({ picture: `bucket:${stamp}` }).where(eq(users.email, email));
      return json({ ok: true, kind: 'avatar', key, url: `/api/image?kind=avatar&v=${stamp}`, size: bytes.byteLength });
    }

    if (kind === 'product') {
      if (!isAdminEmail(email)) return json({ error: 'Tidak diizinkan.' }, 403);
      const key = newProductImageKey();
      await putObject(key, bytes, file.type);
      return json({ ok: true, kind: 'product', key, url: `/api/image?key=${encodeURIComponent(key)}`, size: bytes.byteLength });
    }

    if (kind !== 'job') {
      return json({ error: 'Jenis upload tidak valid.' }, 400);
    }

    const key = await newJobImageKey(email);
    await putObject(key, bytes, file.type);
    return json({ ok: true, kind: 'job', key, url: `/api/image?key=${encodeURIComponent(key)}`, size: bytes.byteLength });
  } catch (err) {
    console.error('Upload gambar gagal', err);
    return json({ error: 'Upload gambar gagal. Coba lagi.' }, 500);
  }
}

export async function GET({ request, cookies }: { request: Request; cookies: any }) {
  const url = new URL(request.url);
  const key = url.searchParams.get('key') ?? '';
  const requestedKind = url.searchParams.get('kind');
  const isAvatarRoute = url.pathname.endsWith('/api/avatar');
  const kind = requestedKind ?? (isAvatarRoute ? 'avatar' : (key ? 'job' : 'avatar'));
  const sessionEmailValue = await sessionEmail(cookies.get('dwbali_session')?.value);

  try {
    if (kind === 'avatar') {
      if (!sessionEmailValue) return new Response('Tidak ada sesi', { status: 401 });

      const requestedEmail = (url.searchParams.get('email') ?? '').trim().toLowerCase();
      let email = sessionEmailValue;
      if (requestedEmail && requestedEmail !== sessionEmailValue.toLowerCase()) {
        if (!isAdminEmail(sessionEmailValue)) return new Response('Tidak ada sesi', { status: 401 });
        email = requestedEmail;
      }

      const [row] = await db.select().from(users).where(eq(users.email, email)).limit(1);
      if (!row?.picture || !row.picture.startsWith('bucket:')) {
        return new Response('Avatar tidak ditemukan', { status: 404 });
      }

      const avatarKey = await avatarObjectKey(email);
      const res = await getObject(avatarKey);
      if (!res.ok) return new Response('Avatar tidak ditemukan', { status: 404 });
      const buffer = await res.arrayBuffer();
      return new Response(buffer, {
        headers: {
          'Content-Type': safeImageContentType(res.headers.get('content-type')),
          'Cache-Control': 'private, max-age=3600',
        },
      });
    }

    if (isProductImageKey(key)) {
      const res = await getObject(key);
      if (!res.ok) return new Response('Gambar tidak ditemukan', { status: 404 });
      const buffer = await res.arrayBuffer();
      return new Response(buffer, {
        headers: {
          'Content-Type': safeImageContentType(res.headers.get('content-type')),
          'Cache-Control': 'public, max-age=86400',
        },
      });
    }

    if (!isJobImageKey(key)) {
      return new Response('Gambar tidak ditemukan', { status: 404 });
    }

    const [row] = await db
      .select({ id: infoDw.id, ownerEmail: infoDw.ownerEmail, status: infoDw.status })
      .from(infoDw)
      .where(eq(infoDw.imageKey, key))
      .limit(1);

    const isPublic = row?.status === 'active';
    const isOwner = sessionEmailValue
      ? (jobKeyOwnerHash(key) === (await ownerHash(sessionEmailValue))) ||
        row?.ownerEmail?.toLowerCase() === sessionEmailValue.toLowerCase()
      : false;
    const isAdmin = sessionEmailValue ? isAdminEmail(sessionEmailValue) : false;

    if (!isPublic && !isOwner && !isAdmin) {
      return new Response('Tidak ada sesi', { status: 401 });
    }

    const res = await getObject(key);
    if (!res.ok) return new Response('Gambar tidak ditemukan', { status: 404 });
    const buffer = await res.arrayBuffer();
    return new Response(buffer, {
      headers: {
        'Content-Type': safeImageContentType(res.headers.get('content-type')),
        'Cache-Control': `${isPublic ? 'public' : 'private'}, max-age=3600`,
      },
    });
  } catch (err) {
    console.error('Ambil gambar gagal', err);
    return new Response('Gagal memuat gambar', { status: 500 });
  }
}

export async function DELETE({ request, cookies }: { request: Request; cookies: any }) {
  const url = new URL(request.url);
  if (isLegacyImageRoute(url)) {
    return json({ error: 'Hapus gambar wajib melalui /api/image.' }, 410);
  }

  const email = await sessionEmail(cookies.get('dwbali_session')?.value);
  if (!email) return json({ error: 'Silakan login dulu.' }, 401);

  const kind = url.searchParams.get('kind');
  const key = url.searchParams.get('key') ?? '';

  try {
    if (kind === 'avatar') {
      await removeAvatar(email);
      await db.update(users).set({ picture: 'none' }).where(eq(users.email, email));
      return json({ ok: true });
    }

    if (isProductImageKey(key)) {
      if (!isAdminEmail(email)) return json({ error: 'Tidak diizinkan.' }, 403);
      await removeProductImage(`/api/image?key=${encodeURIComponent(key)}`);
      return json({ ok: true });
    }

    if (!isJobImageKey(key)) {
      return json({ error: 'Gambar tidak ditemukan.' }, 404);
    }

    const [row] = await db
      .select({ id: infoDw.id, ownerEmail: infoDw.ownerEmail })
      .from(infoDw)
      .where(eq(infoDw.imageKey, key))
      .limit(1);

    const isAdmin = isAdminEmail(email);
    const isOwner =
      jobKeyOwnerHash(key) === (await ownerHash(email)) ||
      row?.ownerEmail?.toLowerCase() === email.toLowerCase();

    // User biasa hanya boleh menghapus gambar miliknya (atau yang sudah terikat ke job miliknya).
    if (!isOwner && !isAdmin) {
      return json({ error: row ? 'Tidak diizinkan.' : 'Gambar tidak ditemukan.' }, row ? 403 : 404);
    }

    await removeJobImage(key);
    if (row) {
      await db.update(infoDw).set({ imageKey: null }).where(eq(infoDw.id, row.id));
    }
    return json({ ok: true });
  } catch (err) {
    console.error('Hapus gambar gagal', err);
    return json({ error: 'Hapus gambar gagal.' }, 500);
  }
}
