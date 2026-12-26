import type { APIRoute } from 'astro';
import { timingSafeEqual } from 'node:crypto';
import { envValue } from '../../../lib/env';
import { alertCritical, logError } from '../../../lib/logger';
import { runMaintenance } from '../../../lib/maintenance';

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

function authorized(request: Request, secret: string): boolean {
  const header = request.headers.get('authorization') ?? '';
  const bearer = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
  const provided = bearer || (request.headers.get('x-cron-secret') ?? '').trim();
  if (!provided) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(secret, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

async function handle(request: Request): Promise<Response> {
  const secret = envValue('CRON_SECRET');
  if (!secret) return new Response('Not found', { status: 404 });
  if (!authorized(request, secret)) return json({ error: 'Unauthorized' }, 401);

  try {
    const result = await runMaintenance();
    return json({ ok: true, ...result });
  } catch (err) {
    const context = { error: err instanceof Error ? err.message : String(err) };
    logError('cron.maintenance_failed', context);
    await alertCritical('cron.maintenance_failed', context);
    return json({ error: 'Maintenance gagal.' }, 500);
  }
}

export const GET: APIRoute = ({ request }) => handle(request);
export const POST: APIRoute = ({ request }) => handle(request);
