import { neon } from '@neondatabase/serverless';
import { checkRateLimit, type RateLimitResult } from './rate-limit';
import { envValue } from './env';

const connectionString = envValue('DATABASE_URL');

let client: ReturnType<typeof neon> | null = null;

function getClient(): ReturnType<typeof neon> | null {
  if (!connectionString) return null;
  if (!client) client = neon(connectionString);
  return client;
}

// Rate limit global (lintas isolate) berbasis tabel Postgres `rate_limits`.
// Jika database tidak tersedia, jatuh kembali ke rate limit in-memory.
export async function checkRateLimitGlobal(
  key: string,
  limit: number,
  windowMs: number,
): Promise<RateLimitResult> {
  const sql = getClient();
  if (!sql) return checkRateLimit(key, limit, windowMs);

  try {
    const rows = (await sql`
      INSERT INTO rate_limits (key, count, reset_at)
      VALUES (${key}, 1, now() + (${windowMs}::double precision * interval '1 millisecond'))
      ON CONFLICT (key) DO UPDATE SET
        count = CASE WHEN rate_limits.reset_at <= now() THEN 1 ELSE rate_limits.count + 1 END,
        reset_at = CASE
          WHEN rate_limits.reset_at <= now() THEN now() + (${windowMs}::double precision * interval '1 millisecond')
          ELSE rate_limits.reset_at
        END
      RETURNING count, reset_at
    `) as { count: number; reset_at: Date | string }[];

    const row = rows[0];
    if (!row) return checkRateLimit(key, limit, windowMs);

    const count = Number(row.count);
    const resetAt = row.reset_at instanceof Date ? row.reset_at : new Date(row.reset_at);
    const retryAfterSeconds = Math.max(1, Math.ceil((resetAt.getTime() - Date.now()) / 1000));

    if (Math.random() < 0.01) {
      void sql`DELETE FROM rate_limits WHERE reset_at < now() - interval '1 day'`.catch(() => {});
    }

    if (count > limit) {
      return { allowed: false, remaining: 0, retryAfterSeconds };
    }
    return { allowed: true, remaining: Math.max(0, limit - count), retryAfterSeconds: 0 };
  } catch (err) {
    console.error('Rate limit database gagal, memakai fallback in-memory', err);
    return checkRateLimit(key, limit, windowMs);
  }
}
