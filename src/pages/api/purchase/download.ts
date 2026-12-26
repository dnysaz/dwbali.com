import type { APIRoute } from 'astro';
import { eq } from 'drizzle-orm';
import { db } from '../../../db/client';
import { products } from '../../../db/schema';
import { getOrderByOrderId, isDownloadActive } from '../../../lib/orders';
import { googleDriveDirectUrl, googleDriveFileId, isValidDownloadTarget } from '../../../lib/download';
import { incrementProductDownload } from '../../../lib/products';
import { getDashboardUser } from '../../../lib/user';

function redirect(location: string, status = 302): Response {
  return new Response(null, {
    status,
    headers: { Location: location, 'Cache-Control': 'no-store' },
  });
}

// Unduh file produk hanya untuk pembeli yang sudah lunas dan masih dalam masa unduh 1 hari.
// Link Google Drive dialirkan lewat server sebagai lampiran; link lain diarahkan ke file aslinya.
export const GET: APIRoute = async ({ cookies, url }) => {
  const orderId = (url.searchParams.get('order') ?? '').trim();
  const loginNext = encodeURIComponent(`/api/purchase/download?order=${encodeURIComponent(orderId)}`);

  const user = await getDashboardUser(cookies.get('dwbali_session')?.value);
  if (!user) return redirect(`/login?next=${loginNext}`);

  const order = await getOrderByOrderId(orderId);
  if (!order || order.userEmail.toLowerCase() !== user.email.toLowerCase()) {
    return redirect('/dashboard/pembelian?error=notfound');
  }
  if (!isDownloadActive(order)) {
    return redirect('/dashboard/pembelian?error=expired');
  }

  const [product] = await db
    .select({ slug: products.slug, title: products.title, downloadUrl: products.downloadUrl })
    .from(products)
    .where(eq(products.id, order.productId))
    .limit(1);

  const target = product?.downloadUrl ?? '';
  if (!isValidDownloadTarget(target)) {
    return redirect('/dashboard/pembelian?error=nofile');
  }

  try {
    await incrementProductDownload(product.slug);
  } catch {
    // Pencatatan jumlah unduh tidak boleh menggagalkan unduhan.
  }

  // Link Google Drive: unduh lewat server agar file langsung tersimpan (attachment)
  // dan URL Google Drive tidak terlihat di browser pembeli.
  const driveId = googleDriveFileId(target);
  if (driveId) {
    try {
      const upstream = await fetch(googleDriveDirectUrl(driveId), {
        redirect: 'follow',
        headers: { Accept: '*/*' },
      });
      const contentType = upstream.headers.get('content-type') ?? '';
      if (!upstream.ok || !upstream.body || /text\/html/i.test(contentType)) {
        console.error('Unduh Google Drive gagal', upstream.status, contentType);
        return redirect('/dashboard/pembelian?error=download');
      }
      const headers = new Headers();
      headers.set('Content-Type', contentType || 'application/octet-stream');
      headers.set('Cache-Control', 'no-store');
      const disposition = upstream.headers.get('content-disposition');
      if (disposition && /filename\*?=/i.test(disposition)) {
        headers.set('Content-Disposition', disposition);
      } else {
        headers.set('Content-Disposition', `attachment; filename="${product.slug}.pdf"`);
      }
      const length = upstream.headers.get('content-length');
      if (length) headers.set('Content-Length', length);
      return new Response(upstream.body, { status: 200, headers });
    } catch (err) {
      console.error('Unduh Google Drive gagal (jaringan)', err);
      return redirect('/dashboard/pembelian?error=download');
    }
  }

  return redirect(target);
};
