import type { APIRoute } from 'astro';
import { resolveSiteUrl } from '../lib/env';

export const GET: APIRoute = ({ url, request }) => {
  const site = resolveSiteUrl(url, request);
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
