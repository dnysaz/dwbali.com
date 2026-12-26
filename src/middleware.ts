import { defineMiddleware } from 'astro:middleware';
import { isAdminEmail } from './lib/admin';
import { clientIp } from './lib/rate-limit';
import { checkRateLimitGlobal } from './lib/rate-limit-db';
import { getActiveUserEmail } from './lib/user';
import { isSuspendedSession } from './lib/user-status';

const AUTHENTICATED_PREFIXES = [
  '/admin',
  '/dashboard',
  '/pasang-lowongan',
  '/info-dw-preview',
  '/api/admin',
  '/api/image',
  '/api/avatar',
  '/api/job-image',
  '/api/report',
];

const STATE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const MINUTE = 60 * 1000;

// Samakan host: huruf kecil, tanpa port default (80/443).
function normalizeHost(host: string): string {
  const value = host.trim().toLowerCase();
  if (!value) return '';
  try {
    const parsed = new URL(`http://${value}`);
    const port = parsed.port === '80' ? '' : parsed.port;
    return port ? `${parsed.hostname}:${port}` : parsed.hostname;
  } catch {
    return '';
  }
}

// Lindungi request yang mengubah data dari CSRF lintas situs.
function isSameOrigin(request: Request, url: URL): boolean {
  const origin = request.headers.get('origin');
  // Form biasa / request same-origin tanpa Origin; tetap tolak yang jelas cross-site.
  if (!origin) return request.headers.get('sec-fetch-site') !== 'cross-site';
  let originUrl: URL;
  try {
    originUrl = new URL(origin);
  } catch {
    return false;
  }
  const originHost = normalizeHost(originUrl.host);
  if (!originHost) return false;

  // Di belakang proxy, url.host bisa berisi localhost sedangkan browser memakai domain publik.
  // Bandingkan dengan Host, X-Forwarded-Host, dan host situs dari env.
  const allowedHosts = new Set<string>([normalizeHost(url.host)]);
  const hostHeader = request.headers.get('host');
  if (hostHeader) allowedHosts.add(normalizeHost(hostHeader));
  const forwardedHost = request.headers.get('x-forwarded-host');
  if (forwardedHost) {
    for (const part of forwardedHost.split(',')) {
      allowedHosts.add(normalizeHost(part));
    }
  }
  const siteUrl = import.meta.env.PUBLIC_SITE_URL;
  if (siteUrl) {
    try {
      allowedHosts.add(normalizeHost(new URL(siteUrl).host));
    } catch {
      // abaikan URL env yang tidak valid
    }
  }
  return allowedHosts.has(originHost);
}

export const onRequest = defineMiddleware(async (context, next) => {
  const { request, url } = context;
  const pathname = url.pathname;
  const ip = clientIp(request);

  // Rate limiting dasar berbasis IP (per-isolate; cukup untuk menahan spam dasar).
  let rateScope: string | null = null;
  let rateLimit = 0;
  let rateWindow = 0;
  if (STATE_METHODS.has(request.method)) {
    if (pathname === '/api/midtrans/notification') {
      // Midtrans mengirim notifikasi dari server; signature yang melindungi endpoint ini.
      rateScope = 'midtrans-webhook';
      rateLimit = 600;
      rateWindow = 5 * MINUTE;
    } else if (pathname.startsWith('/api/image')) {
      rateScope = 'image';
      rateLimit = 20;
      rateWindow = 10 * MINUTE;
    } else {
      rateScope = 'write';
      rateLimit = 60;
      rateWindow = 5 * MINUTE;
    }
  } else if (pathname.startsWith('/api/auth/google/callback')) {
    rateScope = 'auth';
    rateLimit = 15;
    rateWindow = 10 * MINUTE;
  } else if (pathname === '/api/auth/transfer') {
    rateScope = 'transfer';
    rateLimit = 120;
    rateWindow = 10 * MINUTE;
  } else if (pathname === '/api/auth/google') {
    rateScope = 'auth-start';
    rateLimit = 60;
    rateWindow = 10 * MINUTE;
  } else if (pathname === '/api/checkout/status') {
    rateScope = 'checkout-poll';
    rateLimit = 180;
    rateWindow = 5 * MINUTE;
  }
  if (rateScope) {
    const result = await checkRateLimitGlobal(`${rateScope}:${ip}`, rateLimit, rateWindow);
    if (!result.allowed) {
      return new Response('Terlalu banyak permintaan. Coba beberapa saat lagi.', {
        status: 429,
        headers: { 'Retry-After': String(result.retryAfterSeconds) },
      });
    }
  }

  const isMidtransWebhook = pathname === '/api/midtrans/notification';
  if (STATE_METHODS.has(request.method) && !isMidtransWebhook && !isSameOrigin(request, url)) {
    return new Response('Permintaan ditolak: origin tidak valid.', { status: 403 });
  }

  // Akun yang di-suspend admin tidak bisa memakai fitur login/dashboard/API.
  if (AUTHENTICATED_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    const token = context.cookies.get('dwbali_session')?.value;
    if (token && (await isSuspendedSession(token))) {
      if (pathname.startsWith('/api/') || STATE_METHODS.has(request.method)) {
        return new Response('Akun Anda telah ditangguhkan oleh admin.', { status: 403 });
      }
      return new Response(null, {
        status: 302,
        headers: { Location: '/akun-suspend' },
      });
    }
  }

  // Semua endpoint /api/admin/* hanya untuk email admin di env ADMIN_EMAIL.
  if (pathname.startsWith('/api/admin')) {
    const token = context.cookies.get('dwbali_session')?.value;
    const email = await getActiveUserEmail(token);
    if (!email || !isAdminEmail(email)) {
      return new Response('Halaman tidak ditemukan', { status: 404 });
    }
  }

  const response = await next();

  // Headers dari Response.redirect() bersifat immutable, jadi salin dulu ke headers baru.
  const headers = new Headers(response.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  if (!import.meta.env.DEV) {
    headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  if (!headers.has('Content-Security-Policy')) {
    if (import.meta.env.DEV) {
      headers.set('Content-Security-Policy', "frame-ancestors 'self'");
    } else {
      headers.set(
        'Content-Security-Policy',
        [
          "default-src 'self'",
          "base-uri 'self'",
          "object-src 'none'",
          "frame-ancestors 'self'",
          "img-src 'self' data: blob: https:",
          "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
          "script-src 'self' 'unsafe-inline' https://app.midtrans.com https://app.sandbox.midtrans.com",
          "frame-src https://app.midtrans.com https://app.sandbox.midtrans.com",
          "font-src 'self' data: https://fonts.gstatic.com",
          "connect-src 'self' https://fonts.googleapis.com https://fonts.gstatic.com https://app.midtrans.com https://app.sandbox.midtrans.com",
          "form-action 'self'",
          "manifest-src 'self'",
          "worker-src 'self'",
          "media-src 'self'",
          'upgrade-insecure-requests',
        ].join('; '),
      );
    }
  }

  // Halaman dan API privat tidak boleh disimpan di cache browser/proxy.
  const isPrivatePath =
    pathname.startsWith('/dashboard') ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/api/') ||
    pathname.startsWith('/info-dw-preview') ||
    pathname.startsWith('/akun-suspend');
  if (isPrivatePath && !headers.has('Cache-Control')) {
    headers.set('Cache-Control', 'no-store');
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
});
