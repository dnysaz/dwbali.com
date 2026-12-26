import type { APIRoute } from 'astro';
import { randomBytes } from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../db/client';
import { orders } from '../../db/schema';
import { isValidDownloadTarget } from '../../lib/download';
import { createQrisCharge } from '../../lib/midtrans';
import { QRIS_PAYMENT_TTL_MS } from '../../lib/orders';
import { getProductBySlug } from '../../lib/products';
import { getDashboardUser } from '../../lib/user';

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

// Buat order + transaksi QRIS Midtrans. Wajib login.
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

  // Pakai lagi transaksi QRIS yang masih aktif untuk produk yang sama agar tidak dobel tagihan.
  try {
    const [existing] = await db
      .select()
      .from(orders)
      .where(
        and(
          eq(orders.userEmail, user.email),
          eq(orders.productId, product.id),
          eq(orders.status, 'pending'),
        ),
      )
      .orderBy(desc(orders.createdAt), desc(orders.id))
      .limit(1);
    if (
      existing &&
      existing.amount === product.price &&
      existing.qrUrl &&
      existing.expiresAt &&
      existing.expiresAt.getTime() > Date.now() + 30_000
    ) {
      return json({ ok: true, orderId: existing.orderId, redirect: `/checkout/${existing.orderId}`, reused: true });
    }
  } catch {
    // Jika pengecekan gagal, tetap buat order baru.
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

  const charge = await createQrisCharge({
    orderId,
    amount: product.price,
    productTitle: product.title,
    productId: product.id,
    email: user.email,
    name: user.name,
  });

  if (!charge.ok) {
    // Hapus order pending yang gagal dibuat agar tidak menumpuk di riwayat.
    await db.delete(orders).where(eq(orders.orderId, orderId)).catch(() => {});
    return json({ error: charge.error }, 502);
  }

  try {
    await db
      .update(orders)
      .set({ qrUrl: charge.qrUrl, transactionId: charge.transactionId ?? null, updatedAt: new Date() })
      .where(eq(orders.orderId, orderId));
  } catch (err) {
    console.error('Simpan QR transaksi gagal', err);
    // Jangan biarkan order pending tanpa QR menumpuk di riwayat pembeli.
    await db
      .delete(orders)
      .where(and(eq(orders.orderId, orderId), eq(orders.status, 'pending')))
      .catch(() => {});
    return json({ error: 'Gagal menyimpan data pembayaran. Coba lagi.' }, 500);
  }

  return json({ ok: true, orderId, redirect: `/checkout/${orderId}` }, 201);
};
