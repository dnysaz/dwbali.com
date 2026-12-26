// Logger terstruktur (JSON) agar mudah dibaca agregator log.
export type LogLevel = 'info' | 'warn' | 'error';

function write(level: LogLevel, event: string, context: Record<string, unknown> = {}): void {
  const entry = { ts: new Date().toISOString(), level, event, ...context };
  const line = JSON.stringify(entry, (_key, value) => {
    if (value instanceof Error) {
      return { name: value.name, message: value.message };
    }
    return value;
  });
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

export function logInfo(event: string, context: Record<string, unknown> = {}): void {
  write('info', event, context);
}

export function logWarn(event: string, context: Record<string, unknown> = {}): void {
  write('warn', event, context);
}

export function logError(event: string, context: Record<string, unknown> = {}): void {
  write('error', event, context);
}

// Kirim peringatan ke webhook (Slack/Discord/custom) jika ALERT_WEBHOOK_URL diisi.
// Kegagalan notifikasi tidak boleh menggagalkan alur utama.
export async function alertCritical(event: string, context: Record<string, unknown> = {}): Promise<void> {
  logError(event, context);
  const url = typeof process !== 'undefined' ? (process.env?.ALERT_WEBHOOK_URL ?? '').trim() : '';
  if (!url) return;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: `[dwbali.com ALERT] ${event}: ${JSON.stringify(context)}`,
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) console.error('Alert webhook gagal', res.status);
  } catch (err) {
    console.error('Alert webhook tidak terkirim', err instanceof Error ? err.message : String(err));
  }
}
