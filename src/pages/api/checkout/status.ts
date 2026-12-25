import type { APIRoute } from 'astro';
import { getOrderByOrderId, isDownloadActive, syncOrder } from '../../../lib/orders';
import { getDashboardUser } from '../../../lib/user';

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

// Cek status pembayaran order milik user yang login. Sinkronkan dengan Midtrans jika masih pending.
export const GET: APIRoute = async ({ cookies, url }) => {
  const user = await getDashboardUser(cookies.get('dwbali_session')?.value);
  if (!user) return json({ error: 'Silakan login dulu.' }, 401);

  const orderId = (url.searchParams.get('order') ?? '').trim();
  let order = await getOrderByOrderId(orderId);
  if (!order || order.userEmail.toLowerCase() !== user.email.toLowerCase()) {
    return json({ error: 'Pesanan tidak ditemukan.' }, 404);
  }

  order = await syncOrder(order);

  return json({
    status: order.status,
    orderId: order.orderId,
    paidAt: order.paidAt,
    downloadExpiresAt: order.downloadExpiresAt,
    downloadAvailable: isDownloadActive(order),
    downloadUrl: isDownloadActive(order) ? `/api/purchase/download?order=${encodeURIComponent(order.orderId)}` : null,
    expired: order.status === 'expired' || order.status === 'failed',
  });
};
