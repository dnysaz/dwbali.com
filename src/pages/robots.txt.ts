import type { APIRoute } from 'astro';

const site = (import.meta.env.PUBLIC_SITE_URL || 'https://dwbali.com').replace(/\/+$/, '');

export const GET: APIRoute = () => {
  const body = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /dashboard',
    'Disallow: /admin',
    'Disallow: /info-dw-preview',
    'Disallow: /akun-suspend',
    'Disallow: /api/',
    '',
    `Sitemap: ${site}/sitemap-index.xml`,
    `LLMs: ${site}/llms.txt`,
    '',
  ].join('\n');

  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
