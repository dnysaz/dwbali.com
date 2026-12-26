import type { APIRoute } from 'astro';
import { sql } from 'drizzle-orm';
import { db } from '../../db/client';
import { logError } from '../../lib/logger';

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

// Health check untuk uptime monitor: memastikan aplikasi hidup dan database bisa diakses.
export const GET: APIRoute = async () => {
  const started = Date.now();
  try {
    await db.execute(sql`select 1`);
    return json({
      ok: true,
      db: 'ok',
      latencyMs: Date.now() - started,
      time: new Date().toISOString(),
    });
  } catch (err) {
    logError('health.db_failed', { error: err instanceof Error ? err.message : String(err) });
    return json({ ok: false, db: 'error', time: new Date().toISOString() }, 503);
  }
};
