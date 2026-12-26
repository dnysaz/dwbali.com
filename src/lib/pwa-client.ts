const FLOW_KEY = 'dwbali_pwa_login_flow';
const FLOW_TTL_MS = 10 * 60 * 1000;

interface PendingFlow {
  id: string;
  createdAt: number;
}

function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints ?? 0) > 1);
}

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) return true;
  return typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches;
}

function isIosStandalone(): boolean {
  return isIosDevice() && isStandalone();
}

function readFlow(): PendingFlow | null {
  try {
    const raw = localStorage.getItem(FLOW_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingFlow> | null;
    if (!parsed || typeof parsed.id !== 'string' || typeof parsed.createdAt !== 'number') return null;
    if (Date.now() - parsed.createdAt > FLOW_TTL_MS) {
      localStorage.removeItem(FLOW_KEY);
      return null;
    }
    return { id: parsed.id, createdAt: parsed.createdAt };
  } catch {
    return null;
  }
}

function createFlowId(): string {
  try {
    if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch {
    // fallback di bawah
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function ensureFlow(): PendingFlow {
  const existing = readFlow();
  if (existing) {
    startFlowWatcher();
    return existing;
  }
  const flow: PendingFlow = { id: createFlowId(), createdAt: Date.now() };
  try {
    localStorage.setItem(FLOW_KEY, JSON.stringify(flow));
  } catch {
    // localStorage tidak tersedia: login tetap jalan seperti biasa (cookie browser).
  }
  startFlowWatcher();
  return flow;
}

// Tambahkan parameter flow ke URL login Google saat dibuka dari PWA iOS standalone.
export function withLoginFlow(href: string): string {
  if (typeof window === 'undefined' || !isIosStandalone()) return href;
  try {
    const url = new URL(href, window.location.origin);
    if (url.origin !== window.location.origin) return href;
    if (url.pathname !== '/api/auth/google') return href;
    url.searchParams.set('flow', ensureFlow().id);
    return url.pathname + url.search + url.hash;
  } catch {
    return href;
  }
}

// Halaman login internal sebagai fallback bila popup diblokir: tetap di PWA
// standalone sampai pengguna menekan tombol login (gestur langsung).
function loginPageHref(href: string): string {
  try {
    const url = new URL(href, window.location.origin);
    const next = url.searchParams.get('next');
    return `/login${next ? `?next=${encodeURIComponent(next)}` : ''}`;
  } catch {
    return '/login';
  }
}

// Buka login Google di jendela browser dalam-aplikasi agar window PWA tetap
// standalone. Jika window PWA sendiri yang dinavigasi ke Google, iOS membawa
// pengguna kembali ke jendela browser (dengan bar atas/bawah) setelah OAuth.
export function openLoginFlow(href: string): void {
  if (typeof window === 'undefined') return;
  const target = withLoginFlow(href);
  if (!isIosStandalone()) {
    window.location.assign(target);
    return;
  }
  const opened = window.open(target, '_blank');
  if (!opened) window.location.assign(loginPageHref(href));
}

let completing = false;
let watchTimer: number | null = null;

function startFlowWatcher(): void {
  if (typeof window === 'undefined' || watchTimer !== null) return;
  watchTimer = window.setInterval(() => {
    if (document.visibilityState === 'hidden') return;
    if (readFlow()) void tryCompletePwaLogin();
  }, 2500);
}

async function tryCompletePwaLogin(): Promise<void> {
  if (completing) return;
  const pending = readFlow();
  if (!pending) return;
  completing = true;
  try {
    const res = await fetch(`/api/auth/transfer?id=${encodeURIComponent(pending.id)}`, {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return;
    const data = await res.json().catch(() => ({})) as { next?: unknown };
    try {
      localStorage.removeItem(FLOW_KEY);
    } catch {
      // abaikan
    }
    const next =
      typeof data.next === 'string' && data.next.startsWith('/') && !data.next.startsWith('//')
        ? data.next
        : '/dashboard';
    window.location.replace(next);
  } catch {
    // Offline / server sementara gagal: coba lagi saat halaman aktif kembali.
  } finally {
    completing = false;
  }
}

export function initPwaAuth(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  // Login dari link mana pun di halaman PWA iOS: sertakan flow id dan buka
  // Google di jendela browser terpisah agar halaman PWA tetap standalone.
  document.addEventListener(
    'click',
    (event) => {
      if (!isIosStandalone()) return;
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target as Element | null;
      const anchor = target?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!anchor) return;
      let url: URL;
      try {
        url = new URL(anchor.getAttribute('href') || '', window.location.origin);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin || url.pathname !== '/api/auth/google') return;
      event.preventDefault();
      openLoginFlow(url.pathname + url.search + url.hash);
    },
    true,
  );

  // Link internal dengan target="_blank" di iOS standalone akan membuka Safari.
  // Paksa tetap di window PWA agar tidak keluar ke mode browser.
  document.addEventListener(
    'click',
    (event) => {
      if (!isStandalone()) return;
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target as Element | null;
      const anchor = target?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!anchor || anchor.target !== '_blank') return;
      if (anchor.hasAttribute('download')) return;
      let url: URL;
      try {
        url = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      event.preventDefault();
      window.location.href = url.href;
    },
    true,
  );

  // Saat kembali dari in-app browser OAuth (tombol Selesai / app kembali aktif),
  // tukar sesi yang tersimpan di server menjadi cookie PWA.
  const check = () => {
    if (document.visibilityState === 'visible') void tryCompletePwaLogin();
  };
  window.addEventListener('pageshow', check);
  window.addEventListener('focus', check);
  document.addEventListener('visibilitychange', check);

  if (readFlow()) {
    startFlowWatcher();
    check();
  }
}
