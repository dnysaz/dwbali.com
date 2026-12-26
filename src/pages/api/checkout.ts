import type { APIRoute } from 'astro';
import { randomBytes } from 'node:crypto';
import { and, desc, eq, lt } from 'drizzle-orm';
import { db } from '../../db/client';
import { checkoutLocks, orders } from '../../db/schema';
import { isValidDownloadTarget } from '../../lib/download';
import { createSnapTransaction } from '../../lib/midtrans';
import { QRIS_PAYMENT_TTL_MS } from '../../lib/orders';
import { getProductBySlug } from '../../lib/products';
import { getDashboardUser } from '../../lib/user';

const CHECKOUT_LOCK_TTL_MS = 60 * 1000;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

function makeOrderId(): string {
  const stamp = Date.now().toString(36).toUpperCase();
  const rand = randomBytes(3).toString('hex').toUpperCase();
  return `DWB-${stamp}-${rand}`;
}

async function findReusablePendingOrder(email: string, productId: number, amount: number) {
  const [existing] = await db
    .select()
    .from(orders)
    .where(
      and(
        eq(orders.userEmail, email),
        eq(orders.productId, productId),
        eq(orders.status, 'pending'),
      ),
    )
    .orderBy(desc(orders.createdAt), desc(orders.id))
    .limit(1);
  if (
    existing &&
    existing.amount === amount &&
    existing.snapToken &&
    existing.expiresAt &&
    existing.expiresAt.getTime() > Date.now() + 30_000
  ) {
    return existing;
  }
  return null;
}

// Buat order + transaksi Snap Midtrans. Wajib login.
export const POST: APIRoute = async ({ cookies, request }) => {
  const user = await getDashboardUser(cookies.get('dwbali_session')?.value);
  if (!user) {
    return json({ error: 'Silakan login dengan Google dulu untuk membeli produk.', login: true }, 401);
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Data tidak valid.' }, 400);
  }

  const slug = typeof body.slug === 'string' ? body.slug.trim() : '';
  if (!slug) return json({ error: 'Produk tidak ditemukan.' }, 404);

  const product = await getProductBySlug(slug);
  if (!product) return json({ error: 'Produk tidak ditemukan.' }, 404);
  if (product.price <= 0) {
    return json({ error: 'Produk gratis tidak perlu dibeli. Unduh langsung dari halaman produk.' }, 400);
  }
  // Jangan tagih pembeli jika file produk belum tersedia untuk diunduh.
  if (!isValidDownloadTarget(product.downloadUrl)) {
    return json({ error: 'Produk ini belum tersedia untuk dibeli. Silakan hubungi admin.' }, 409);
  }

  // Pakai lagi transaksi Snap yang masih aktif untuk produk yang sama agar tidak dobel tagihan.
  try {
    const existing = await findReusablePendingOrder(user.email, product.id, product.price);
    if (existing) {
      return json({ ok: true, orderId: existing.orderId, redirect: `/checkout/${existing.orderId}`, reused: true });
    }
  } catch {
    // Jika pengecekan gagal, lanjut ke alur lock + buat order.
  }

  // Kunci idempotensi per (user, produk) agar dua request bersamaan tidak membuat dua tagihan.
  const lockKey = `${user.email.toLowerCase()}:${product.id}`.slice(0, 220);
  let locked = false;

  try {
    const lockNow = new Date();
    const lockExpires = new Date(lockNow.getTime() + CHECKOUT_LOCK_TTL_MS);
    const [lock] = await db
      .insert(checkoutLocks)
      .values({ key: lockKey, expiresAt: lockExpires })
      .onConflictDoUpdate({
        target: checkoutLocks.key,
        set: { expiresAt: lockExpires },
        setWhere: lt(checkoutLocks.expiresAt, lockNow),
      })
      .returning({ key: checkoutLocks.key });

    if (!lock) {
      const existing = await findReusablePendingOrder(user.email, product.id, product.price).catch(() => null);
      if (existing) {
        return json({ ok: true, orderId: existing.orderId, redirect: `/checkout/${existing.orderId}`, reused: true });
      }
      return json({ error: 'Pesanan untuk produk ini sedang diproses. Coba lagi sebentar.' }, 409);
    }
    locked = true;

    // Cek ulang setelah lock didapat (double-checked locking).
    const existing = await findReusablePendingOrder(user.email, product.id, product.price).catch(() => null);
    if (existing) {
      return json({ ok: true, orderId: existing.orderId, redirect: `/checkout/${existing.orderId}`, reused: true });
    }

    const orderId = makeOrderId();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + QRIS_PAYMENT_TTL_MS);

    try {
      await db.insert(orders).values({
        orderId,
        userEmail: user.email,
        productId: product.id,
        productSlug: product.slug,
        productTitle: product.title,
        amount: product.price,
        status: 'pending',
        paymentType: 'qris',
        expiresAt,
        createdAt: now,
        updatedAt: now,
      });
    } catch (err) {
      console.error('Simpan order gagal', err);
      return json({ error: 'Gagal membuat pesanan. Coba lagi.' }, 500);
    }

    const snap = await createSnapTransaction({
      orderId,
      amount: product.price,
      productTitle: product.title,
      productId: product.id,
      email: user.email,
      name: user.name,
    });

    if (!snap.ok) {
      // Hapus order pending yang gagal dibuat agar tidak menumpuk di riwayat.
      await db.delete(orders).where(eq(orders.orderId, orderId)).catch(() => {});
      // Pakai 400, bukan 502: Cloudflare mengganti body 502 dengan halaman HTML,
      // sehingga pesan error asli tidak sampai ke pengguna.
      return json({ error: snap.error }, 400);
    }

    try {
      await db
        .update(orders)
        .set({ snapToken: snap.token, updatedAt: new Date() })
        .where(eq(orders.orderId, orderId));
    } catch (err) {
      console.error('Simpan token Snap gagal', err);
      // Jangan biarkan order pending tanpa token menumpuk di riwayat pembeli.
      await db
        .delete(orders)
        .where(and(eq(orders.orderId, orderId), eq(orders.status, 'pending')))
        .catch(() => {});
      return json({ error: 'Gagal menyimpan data pembayaran. Coba lagi.' }, 500);
    }

    return json({ ok: true, orderId, redirect: `/checkout/${orderId}` }, 201);
  } catch (err) {
    console.error('Checkout gagal', err);
    return json({ error: 'Gagal membuat pesanan. Coba lagi.' }, 500);
  } finally {
    if (locked) {
      await db.delete(checkoutLocks).where(eq(checkoutLocks.key, lockKey)).catch(() => {});
    }
  }
};
