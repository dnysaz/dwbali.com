import type { APIRoute } from 'astro';
import { verifyNotificationSignature } from '../../../lib/midtrans';
import {
  amountMatches,
  applyPaymentUpdate,
  getOrderByOrderId,
  type PaymentNotification,
} from '../../../lib/orders';

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

// Webhook HTTP Notification Midtrans. URL ini diisi di Dashboard Midtrans > Settings > Configuration.
export const POST: APIRoute = async ({ request }) => {
  let payload: PaymentNotification & { signature_key?: string };
  try {
    payload = await request.json();
  } catch {
    return json({ error: 'Payload tidak valid.' }, 400);
  }

  if (!payload || typeof payload !== 'object') return json({ error: 'Payload tidak valid.' }, 400);

  if (
    !verifyNotificationSignature({
      order_id: payload.order_id,
      status_code: payload.status_code,
      gross_amount: payload.gross_amount,
      signature_key: payload.signature_key,
    })
  ) {
    return json({ error: 'Signature tidak valid.' }, 403);
  }

  const order = await getOrderByOrderId(payload.order_id ?? '');
  if (!order) return json({ ok: true, ignored: 'order tidak ditemukan' });
  if (!amountMatches(order, payload.gross_amount)) {
    return json({ error: 'Nominal tidak cocok.' }, 400);
  }

  try {
    await applyPaymentUpdate(order, payload);
    return json({ ok: true });
  } catch (err) {
    console.error('Update order dari notifikasi Midtrans gagal', err);
    return json({ error: 'Gagal menyimpan status.' }, 500);
  }
};
