import type { APIRoute } from 'astro';
import { buildInvoicePdf } from '../../../lib/invoice-pdf';
import { formatDateTime, formatRupiah, getOrderByOrderId } from '../../../lib/orders';
import { getDashboardUser } from '../../../lib/user';
import { siteContact } from '../../../lib/contact';

// Unduh invoice PDF untuk pesanan yang sudah lunas (hanya pemilik pesanan).
export const GET: APIRoute = async ({ cookies, url }) => {
  const orderId = (url.searchParams.get('order') ?? '').trim();
  const loginNext = encodeURIComponent(`/api/purchase/invoice?order=${encodeURIComponent(orderId)}`);

  const user = await getDashboardUser(cookies.get('dwbali_session')?.value);
  if (!user) {
    return new Response(null, {
      status: 302,
      headers: { Location: `/api/auth/google?next=${loginNext}`, 'Cache-Control': 'no-store' },
    });
  }

  const order = await getOrderByOrderId(orderId);
  if (!order || order.userEmail.toLowerCase() !== user.email.toLowerCase()) {
    return new Response('Pesanan tidak ditemukan.', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
  if (order.status !== 'paid' || !order.paidAt) {
    return new Response('Invoice hanya tersedia untuk pesanan yang sudah lunas.', {
      status: 409,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  const pdf = buildInvoicePdf({
    invoiceNo: `INV-${order.orderId}`,
    orderId: order.orderId,
    productTitle: order.productTitle,
    amountText: formatRupiah(order.amount),
    paidAtText: formatDateTime(order.paidAt),
    downloadExpiresAtText: formatDateTime(order.downloadExpiresAt),
    customerName: user.name,
    customerEmail: user.email,
    contactEmail: siteContact.email,
  });

  return new Response(new Uint8Array(pdf), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="invoice-${order.orderId}.pdf"`,
      'Content-Length': String(pdf.byteLength),
      'Cache-Control': 'no-store',
    },
  });
};
