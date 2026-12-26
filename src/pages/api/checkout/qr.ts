import type { APIRoute } from 'astro';
import { midtransConfig } from '../../../lib/midtrans';
import { getOrderByOrderId } from '../../../lib/orders';
import { getDashboardUser } from '../../../lib/user';

// Proxy gambar QR QRIS Midtrans agar tidak perlu membuka URL Midtrans langsung.
export const GET: APIRoute = async ({ cookies, url }) => {
  const user = await getDashboardUser(cookies.get('dwbali_session')?.value);
  if (!user) return new Response('Unauthorized', { status: 401 });

  const orderId = (url.searchParams.get('order') ?? '').trim();
  const order = await getOrderByOrderId(orderId);
  if (!order || order.userEmail.toLowerCase() !== user.email.toLowerCase()) {
    return new Response('Not found', { status: 404 });
  }
  if (order.status !== 'pending' || !order.qrUrl) {
    return new Response('QR tidak tersedia', { status: 404 });
  }

  const { serverKey } = midtransConfig();
  if (!/^https:\/\//i.test(order.qrUrl)) return new Response('QR tidak valid', { status: 502 });

  try {
    const headers: Record<string, string> = { Accept: 'image/*' };
    const qrHost = new URL(order.qrUrl).hostname.toLowerCase();
    const isMidtransHost = qrHost === 'midtrans.com' || qrHost.endsWith('.midtrans.com');
    // Hanya kirim Server Key ke host Midtrans agar kredensial tidak bocor ke host lain.
    if (serverKey && isMidtransHost) {
      headers.Authorization = 'Basic ' + Buffer.from(`${serverKey}:`).toString('base64');
    }
    const res = await fetch(order.qrUrl, { headers, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return new Response('QR tidak tersedia', { status: 502 });
    const contentType = res.headers.get('content-type') || 'image/png';
    const buffer = await res.arrayBuffer();
    return new Response(buffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('Ambil QR Midtrans gagal', err);
    return new Response('QR tidak tersedia', { status: 502 });
  }
};
