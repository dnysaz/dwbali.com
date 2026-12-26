type EnvSource = Record<string, string | undefined>;

function readProcessEnv(key: string): string {
  if (typeof process === 'undefined') return '';
  return String(process.env?.[key] ?? '').trim();
}

// Utamakan env runtime server (process.env), lalu fallback ke env build-time Vite.
// Ini penting karena nilai import.meta.env ikut ter-bake ke bundle saat `astro build`.
export function envValue(key: string): string {
  const runtime = readProcessEnv(key);
  if (runtime) return runtime;
  try {
    const vite = (import.meta.env as unknown as EnvSource)?.[key];
    return String(vite ?? '').trim();
  } catch {
    return '';
  }
}

const LOCAL_URL_RE = /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;

export function isLocalUrl(value: string): boolean {
  return LOCAL_URL_RE.test(value.replace(/\/+$/, ''));
}

// URL publik situs untuk OAuth/canonical. Jika PUBLIC_SITE_URL masih berisi
// localhost tetapi request datang dari domain publik (mis. domain testing/deploy),
// pakai origin request agar redirect OAuth tidak mengarah ke localhost.
export function resolveSiteUrl(url: URL, request?: Request): string {
  const configured = envValue('PUBLIC_SITE_URL').replace(/\/+$/, '');
  const requestOrigin = buildRequestOrigin(url, request);
  if (!configured || isLocalUrl(configured)) {
    if (!isLocalUrl(requestOrigin)) return requestOrigin;
    return configured || requestOrigin;
  }
  return configured;
}

function buildRequestOrigin(url: URL, request?: Request): string {
  const rawHost = request?.headers.get('x-forwarded-host') || request?.headers.get('host') || '';
  const host = rawHost.split(',')[0]?.trim();
  if (!host) return url.origin.replace(/\/+$/, '');
  const forwardedProto = request?.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  let proto = forwardedProto === 'http' || forwardedProto === 'https'
    ? forwardedProto
    : url.protocol.replace(/:$/, '') || 'https';
  if (proto === 'http' && !isLocalUrl(url.origin)) proto = 'https';
  return `${proto}://${host}`.replace(/\/+$/, '');
}
