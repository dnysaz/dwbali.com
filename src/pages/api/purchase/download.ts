import type { APIRoute } from 'astro';
import { eq } from 'drizzle-orm';
import { db } from '../../../db/client';
import { products } from '../../../db/schema';
import { getOrderByOrderId, isDownloadActive } from '../../../lib/orders';
import { incrementProductDownload } from '../../../lib/products';
import { getDashboardUser } from '../../../lib/user';

function redirect(location: string, status = 302): Response {
  return new Response(null, {
    status,
    headers: { Location: location, 'Cache-Control': 'no-store' },
  });
}

// Redirect ke file produk hanya untuk pembeli yang sudah lunas dan masih dalam masa unduh 1 hari.
export const GET: APIRoute = async ({ cookies, url }) => {
  const orderId = (url.searchParams.get('order') ?? '').trim();
  const loginNext = encodeURIComponent(`/api/purchase/download?order=${encodeURIComponent(orderId)}`);

  const user = await getDashboardUser(cookies.get('dwbali_session')?.value);
  if (!user) return redirect(`/api/auth/google?next=${loginNext}`);

  const order = await getOrderByOrderId(orderId);
  if (!order || order.userEmail.toLowerCase() !== user.email.toLowerCase()) {
    return redirect('/dashboard/pembelian?error=notfound');
  }
  if (!isDownloadActive(order)) {
    return redirect('/dashboard/pembelian?error=expired');
  }

  const [product] = await db
    .select({ slug: products.slug, downloadUrl: products.downloadUrl })
    .from(products)
    .where(eq(products.id, order.productId))
    .limit(1);

  const target = product?.downloadUrl ?? '';
  const isSafeLocal = target.startsWith('/') && !target.startsWith('//') && !target.includes('\\');
  if (!target || (!/^https?:\/\//i.test(target) && !isSafeLocal)) {
    return redirect('/dashboard/pembelian?error=nofile');
  }

  try {
    await incrementProductDownload(product.slug);
  } catch {
    // Pencatatan jumlah unduh tidak boleh menggagalkan unduhan.
  }

  return redirect(target);
};
