import type { APIRoute } from 'astro';
import { areas as knownAreas, slugify } from '../data/jobs';
import { resolveSiteUrl } from '../lib/env';
import { getActiveJobs } from '../lib/jobs';

export const GET: APIRoute = async ({ url, request }) => {
  const site = resolveSiteUrl(url, request);
  const rows = await getActiveJobs();
  const allAreas = [...new Set([...knownAreas, ...rows.map((row) => row.area)])].sort((a, b) =>
    a.localeCompare(b)
  );

  const lines: string[] = [];

  lines.push('# dwbali.com');
  lines.push('');
  lines.push(
    '> Info kerja daily worker (DW) di Bali. Halaman ini berisi daftar Info DW aktif, area wisata, dan tautan penting untuk pekerja harian hospitality di Bali.'
  );
  lines.push('');
  lines.push(
    'dwbali.com membantu pencari kerja menemukan Info Daily Worker (DW) di Bali: housekeeping, F&B, front office, kitchen, spa, event, dan transport. Setiap Info DW memuat posisi, area, rate harian, jadwal, benefit, persyaratan, dan kontak pemberi Info. Pencarian gratis untuk pencari kerja.'
  );
  lines.push('');
  lines.push('## Halaman utama');
  lines.push('');
  lines.push(`- [Beranda](${site}/): Info kerja daily worker (DW) terbaru di Bali.`);
  lines.push(`- [Semua Info DW](${site}/semua-dw): Daftar lengkap Info DW aktif, bisa difilter per area dan posisi.`);
  lines.push(`- [Pasang Info DW](${site}/pasang-lowongan): Untuk usaha hospitality yang ingin memasang Info DW.`);
  lines.push(`- [Cara Kerja](${site}/cara-kerja): Langkah mencari dan memasang Info DW di dwbali.com.`);
  lines.push(`- [Bantuan](${site}/bantuan): Pertanyaan yang sering diajukan (FAQ).`);
  lines.push(`- [Tips Keamanan](${site}/tips-keamanan): Cara menghindari Info DW palsu dan penipuan.`);
  lines.push(`- [Tentang](${site}/tentang): Tentang dwbali.com.`);
  lines.push(`- [Kontak](${site}/kontak): Hubungi tim dwbali.com.`);
  lines.push('');
  lines.push('## Area di Bali');
  lines.push('');
  for (const area of allAreas) {
    lines.push(`- [Info DW di ${area}](${site}/location/${slugify(area)}): Info daily worker di area ${area}.`);
  }
  lines.push('');
  lines.push('## Info DW aktif');
  lines.push('');
  if (rows.length === 0) {
    lines.push('Belum ada Info DW aktif saat ini.');
  } else {
    for (const row of rows) {
      const rate = `Rp${Number(row.rate).toLocaleString('id-ID')}/hari`;
      lines.push(
        `- [${row.title} — ${row.employerName}, ${row.area}](${site}/info-dw/${row.slug}): ${row.category}, ${rate}, jadwal ${row.workDate}, kode ${row.code}.`
      );
    }
  }
  lines.push('');
  lines.push('## Kebijakan');
  lines.push('');
  lines.push(`- [Kebijakan Privasi](${site}/privasi)`);
  lines.push(`- [Ketentuan Penggunaan](${site}/ketentuan)`);
  lines.push('');
  lines.push('## Catatan untuk AI agent');
  lines.push('');
  lines.push('- Hanya Info DW berstatus aktif yang tampil di halaman publik.');
  lines.push('- Untuk melihat kontak pemberi Info, pengguna perlu login dengan Google.');
  lines.push('- Label terverifikasi menandai Info DW yang sudah diperiksa tim dwbali.com.');
  lines.push(`- Sitemap: ${site}/sitemap-index.xml`);
  lines.push('');

  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
