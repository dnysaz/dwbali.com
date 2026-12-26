import type { APIRoute } from 'astro';
import { and, eq, ne } from 'drizzle-orm';
import { db } from '../../../db/client';
import { products } from '../../../db/schema';
import { isAdminEmail } from '../../../lib/admin';
import { logAdminAction } from '../../../lib/admin-audit';
import { isValidDownloadTarget } from '../../../lib/download';
import { imageKeyFromUrl, isProductImageKey } from '../../../lib/image-keys';
import { getAllProducts, mapProduct } from '../../../lib/products';
import { getActiveUserEmail } from '../../../lib/user';
import { removeProductImage } from '../image';

const ICONS = ['file', 'chat', 'check-circle', 'shield'] as const;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

async function adminEmail(cookies: any): Promise<string | null> {
  const email = await getActiveUserEmail(cookies.get('dwbali_session')?.value);
  if (!email || !isAdminEmail(email)) return null;
  return email;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 160);
}

function imageUrlValid(value: string): boolean {
  if (value.startsWith('/api/image?')) {
    const key = imageKeyFromUrl(value);
    return !!key && isProductImageKey(key);
  }
  return value.startsWith('/images/') && !value.includes('..');
}

interface ProductInput {
  title: string;
  slug: string;
  shortDesc: string;
  description: string;
  category: string;
  price: number;
  originalPrice: number | null;
  format: string;
  features: string[];
  badge: string | null;
  featured: boolean;
  icon: string;
  image: string;
  rating: number;
  reviewCount: number;
  downloadUrl: string | null;
  status: 'active' | 'draft';
}

function parseInput(body: Record<string, unknown>): { data?: ProductInput; error?: string } {
  const str = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

  const title = str(body.title);
  if (!title || title.length > 180) return { error: 'Nama produk wajib diisi dan maksimal 180 karakter.' };

  const shortDesc = str(body.shortDesc);
  if (!shortDesc || shortDesc.length > 300) return { error: 'Deskripsi singkat wajib diisi dan maksimal 300 karakter.' };

  const description = str(body.description);
  if (!description || description.length > 5000) return { error: 'Deskripsi produk wajib diisi dan maksimal 5000 karakter.' };

  const category = str(body.category);
  if (!category || category.length > 60) return { error: 'Kategori wajib diisi dan maksimal 60 karakter.' };

  const format = str(body.format);
  if (!format || format.length > 120) return { error: 'Format produk wajib diisi dan maksimal 120 karakter.' };

  const price = Number(body.price);
  if (!Number.isInteger(price) || price < 0 || price > 1_000_000_000) return { error: 'Harga harus berupa angka bulat 0 atau lebih.' };

  let originalPrice: number | null = null;
  if (body.originalPrice !== '' && body.originalPrice !== null && body.originalPrice !== undefined) {
    const parsed = Number(body.originalPrice);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 1_000_000_000) {
      return { error: 'Harga coret harus berupa angka bulat 0 atau lebih.' };
    }
    originalPrice = parsed;
  }

  const rawFeatures = Array.isArray(body.features)
    ? body.features
    : typeof body.features === 'string'
      ? body.features.split('\n')
      : [];
  const features = rawFeatures.map((item) => String(item).trim()).filter(Boolean);
  if (features.length > 30 || features.some((item) => item.length > 300)) {
    return { error: 'Fitur maksimal 30 poin dan tiap poin maksimal 300 karakter.' };
  }

  const badgeRaw = str(body.badge);
  if (badgeRaw.length > 60) return { error: 'Label produk maksimal 60 karakter.' };

  const icon = ICONS.includes(body.icon as (typeof ICONS)[number]) ? String(body.icon) : 'file';

  const image = str(body.image);
  if (!image || !imageUrlValid(image)) return { error: 'Gambar produk wajib diunggah dulu.' };

  const rating = body.rating === undefined || body.rating === '' ? 4 : Number(body.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { error: 'Rating harus angka bulat 1 sampai 5.' };

  const reviewCount = body.reviewCount === undefined || body.reviewCount === '' ? 0 : Number(body.reviewCount);
  if (!Number.isInteger(reviewCount) || reviewCount < 0) return { error: 'Jumlah review harus angka bulat 0 atau lebih.' };

  const downloadUrlRaw = str(body.downloadUrl);
  if (downloadUrlRaw && !isValidDownloadTarget(downloadUrlRaw)) {
    return { error: 'Link produk harus berupa URL https://... atau path file lokal yang valid.' };
  }
  const status: 'active' | 'draft' = body.status === 'draft' ? 'draft' : 'active';
  if (status === 'active' && price > 0 && !downloadUrlRaw) {
    return { error: 'Link produk wajib diisi untuk produk berbayar yang aktif.' };
  }

  const slugRaw = str(body.slug);
  const slug = slugRaw ? slugRaw.toLowerCase() : slugify(title);
  if (!slug || slug.length > 160 || !SLUG_RE.test(slug)) {
    return { error: 'Slug hanya boleh huruf kecil, angka, dan tanda hubung.' };
  }

  return {
    data: {
      status,
      title,
      slug,
      shortDesc,
      description,
      category,
      price,
      originalPrice,
      format,
      features,
      badge: badgeRaw || null,
      featured: Boolean(body.featured),
      icon,
      image,
      rating,
      reviewCount,
      downloadUrl: downloadUrlRaw || null,
    },
  };
}

async function uniqueSlug(base: string, excludeId?: number): Promise<string> {
  let candidate = base;
  for (let n = 2; n < 1000; n++) {
    const conflict = await db
      .select({ id: products.id })
      .from(products)
      .where(excludeId ? and(eq(products.slug, candidate), ne(products.id, excludeId)) : eq(products.slug, candidate))
      .limit(1);
    if (conflict.length === 0) return candidate;
    candidate = `${base.slice(0, 150)}-${n}`;
  }
  return `${base.slice(0, 140)}-${Date.now()}`;
}

function wantsExplicitSlug(body: Record<string, unknown>): boolean {
  return typeof body.slug === 'string' && body.slug.trim().length > 0;
}

export const GET: APIRoute = async ({ cookies }) => {
  if (!(await adminEmail(cookies))) return json({ error: 'Halaman tidak ditemukan' }, 404);
  const list = await getAllProducts();
  return json({ products: list });
};

export const POST: APIRoute = async ({ cookies, request }) => {
  const admin = await adminEmail(cookies);
  if (!admin) return json({ error: 'Halaman tidak ditemukan' }, 404);

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Data tidak valid.' }, 400);
  }

  const parsed = parseInput(body);
  if (!parsed.data) return json({ error: parsed.error }, 400);
  const data = parsed.data;

  if (wantsExplicitSlug(body)) {
    const [existing] = await db.select({ id: products.id }).from(products).where(eq(products.slug, data.slug)).limit(1);
    if (existing) return json({ error: 'Slug sudah dipakai produk lain.' }, 400);
  } else {
    data.slug = await uniqueSlug(data.slug);
  }

  try {
    const [row] = await db.insert(products).values(data).returning();
    await logAdminAction({ adminEmail: admin, action: 'product.create', targetType: 'product', targetId: row.id, summary: row.title });
    return json({ ok: true, product: mapProduct(row) }, 201);
  } catch (err) {
    console.error('Tambah produk gagal', err);
    return json({ error: 'Tambah produk gagal. Coba lagi.' }, 500);
  }
};

export const PUT: APIRoute = async ({ cookies, request }) => {
  const admin = await adminEmail(cookies);
  if (!admin) return json({ error: 'Halaman tidak ditemukan' }, 404);

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Data tidak valid.' }, 400);
  }

  const id = Number(body.id);
  if (!Number.isInteger(id) || id <= 0) return json({ error: 'Produk tidak ditemukan.' }, 404);

  const [existing] = await db.select().from(products).where(eq(products.id, id)).limit(1);
  if (!existing) return json({ error: 'Produk tidak ditemukan.' }, 404);

  const parsed = parseInput(body);
  if (!parsed.data) return json({ error: parsed.error }, 400);
  const data = parsed.data;

  if (wantsExplicitSlug(body) || data.slug !== existing.slug) {
    const [conflict] = await db
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.slug, data.slug), ne(products.id, id)))
      .limit(1);
    if (conflict) return json({ error: 'Slug sudah dipakai produk lain.' }, 400);
  }

  try {
    const [row] = await db
      .update(products)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(products.id, id))
      .returning();
    if (existing.image !== data.image) {
      try {
        await removeProductImage(existing.image);
      } catch {
        // Abaikan jika gambar lama sudah tidak ada di bucket.
      }
    }
    await logAdminAction({ adminEmail: admin, action: 'product.update', targetType: 'product', targetId: row.id, summary: row.title });
    return json({ ok: true, product: mapProduct(row) });
  } catch (err) {
    console.error('Ubah produk gagal', err);
    return json({ error: 'Ubah produk gagal. Coba lagi.' }, 500);
  }
};

export const DELETE: APIRoute = async ({ cookies, request, url }) => {
  const admin = await adminEmail(cookies);
  if (!admin) return json({ error: 'Halaman tidak ditemukan' }, 404);

  let id = Number(url.searchParams.get('id') ?? 0);
  if (!id) {
    try {
      const body = await request.json();
      id = Number(body?.id ?? 0);
    } catch {
      // biarkan id 0
    }
  }
  if (!Number.isInteger(id) || id <= 0) return json({ error: 'Produk tidak ditemukan.' }, 404);

  const [existing] = await db.select().from(products).where(eq(products.id, id)).limit(1);
  if (!existing) return json({ error: 'Produk tidak ditemukan.' }, 404);

  try {
    await db.delete(products).where(eq(products.id, id));
    try {
      await removeProductImage(existing.image);
    } catch {
      // Abaikan jika gambar sudah tidak ada di bucket.
    }
    await logAdminAction({ adminEmail: admin, action: 'product.delete', targetType: 'product', targetId: id, summary: existing.title });
    return json({ ok: true });
  } catch (err) {
    console.error('Hapus produk gagal', err);
    return json({ error: 'Hapus produk gagal. Coba lagi.' }, 500);
  }
};
