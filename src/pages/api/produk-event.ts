import type { APIRoute } from 'astro';
import { incrementProductDownload } from '../../lib/products';

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

export const POST: APIRoute = async ({ request }) => {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Data tidak valid.' }, 400);
  }

  const slug = typeof body.slug === 'string' ? body.slug.trim() : '';
  const type = typeof body.type === 'string' ? body.type : '';
  if (!slug || type !== 'download') return json({ error: 'Data tidak valid.' }, 400);

  try {
    await incrementProductDownload(slug);
    return json({ ok: true });
  } catch (err) {
    console.error('Catat download produk gagal', err);
    return json({ error: 'Gagal mencatat download.' }, 500);
  }
};
