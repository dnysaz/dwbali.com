import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/client';
import { infoDw, reports, users } from '../../db/schema';
import { getActiveUserEmail } from '../../lib/user';
import { firstZodError } from '../../lib/validation';

const reportSchema = z.object({
  infoDwId: z.coerce.number().int().positive(),
  reason: z.string().trim().min(10, 'Jelaskan alasan laporan minimal 10 karakter.').max(1000, 'Alasan maksimal 1000 karakter.'),
  contact: z.string().trim().max(160, 'Kontak maksimal 160 karakter.').optional(),
});

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export async function POST({ request, cookies }: { request: Request; cookies: any }) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Format laporan tidak valid.' }, 400);
  }

  const parsed = reportSchema.safeParse(body);
  if (!parsed.success) {
    return json({ error: firstZodError(parsed.error) }, 400);
  }

  const [job] = await db
    .select({ id: infoDw.id, title: infoDw.title, slug: infoDw.slug })
    .from(infoDw)
    .where(and(eq(infoDw.id, parsed.data.infoDwId), eq(infoDw.status, 'active')))
    .limit(1);
  if (!job) {
    return json({ error: 'Info DW tidak ditemukan.' }, 404);
  }

  // Jika pelapor login, simpan identitas akunnya (bukan hanya kontak bebas).
  const token = cookies.get('dwbali_session')?.value;
  const activeEmail = await getActiveUserEmail(token);
  let reporterEmail: string | null = null;
  let reporterName: string | null = null;
  if (activeEmail) {
    reporterEmail = activeEmail;
    const [account] = await db
      .select({ name: users.name })
      .from(users)
      .where(eq(users.email, activeEmail))
      .limit(1);
    reporterName = account?.name || activeEmail.split('@')[0];
  }

  await db.insert(reports).values({
    infoDwId: job.id,
    jobTitle: job.title,
    jobSlug: job.slug,
    reporterEmail,
    reporterName,
    reason: parsed.data.reason,
    contact: parsed.data.contact || null,
  });

  return json({ ok: true });
}
