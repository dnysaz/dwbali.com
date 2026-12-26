import type { APIRoute } from 'astro';
import { areas as knownAreas, slugify } from '../data/jobs';
import { resolveSiteUrl } from '../lib/env';
import { getActiveJobs } from '../lib/jobs';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const staticPages: { path: string; priority: string; changefreq: string }[] = [
  { path: '/', priority: '1.0', changefreq: 'daily' },
  { path: '/semua-dw', priority: '0.9', changefreq: 'daily' },
  { path: '/pasang-lowongan', priority: '0.8', changefreq: 'weekly' },
  { path: '/cara-kerja', priority: '0.6', changefreq: 'monthly' },
  { path: '/tentang', priority: '0.6', changefreq: 'monthly' },
  { path: '/bantuan', priority: '0.6', changefreq: 'monthly' },
  { path: '/tips-keamanan', priority: '0.6', changefreq: 'monthly' },
  { path: '/kontak', priority: '0.5', changefreq: 'monthly' },
  { path: '/privasi', priority: '0.3', changefreq: 'yearly' },
  { path: '/ketentuan', priority: '0.3', changefreq: 'yearly' },
];

export const GET: APIRoute = async ({ url, request }) => {
  const site = resolveSiteUrl(url, request);
  const rows = await getActiveJobs();
  const allAreas = [...new Set([...knownAreas, ...rows.map((row) => row.area)])].sort((a, b) =>
    a.localeCompare(b)
  );
  const urls: string[] = [];

  for (const page of staticPages) {
    // Halaman statis tidak punya lastmod yang andal; lebih baik dihilangkan daripada selalu "now".
    urls.push(
      `  <url>\n    <loc>${site}${page.path}</loc>\n    <changefreq>${page.changefreq}</changefreq>\n    <priority>${page.priority}</priority>\n  </url>`
    );
  }

  const areaLastmod = new Map<string, Date>();
  for (const row of rows) {
    const date = row.postedAt instanceof Date ? row.postedAt : new Date(row.postedAt);
    const current = areaLastmod.get(row.area);
    if (!current || date > current) areaLastmod.set(row.area, date);
  }

  for (const area of allAreas) {
    const lastmod = areaLastmod.get(area);
    urls.push(
      `  <url>\n    <loc>${site}/location/${slugify(area)}</loc>${lastmod ? `\n    <lastmod>${lastmod.toISOString()}</lastmod>` : ''}\n    <changefreq>daily</changefreq>\n    <priority>0.7</priority>\n  </url>`
    );
  }

  const seen = new Set<string>();
  for (const row of rows) {
    if (seen.has(row.slug)) continue;
    seen.add(row.slug);
    const lastmod = (row.postedAt instanceof Date ? row.postedAt : new Date(row.postedAt)).toISOString();
    urls.push(
      `  <url>\n    <loc>${site}/info-dw/${escapeXml(row.slug)}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.8</priority>\n  </url>`
    );
  }

  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;

  return new Response(body, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
