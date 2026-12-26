import { SignJWT, jwtVerify } from 'jose';
import { envValue } from './env';

function getSecret(): Uint8Array | null {
  const secret = envValue('SESSION_SECRET');
  if (!secret) return null;
  return new TextEncoder().encode(secret);
}

interface SessionPayload {
  email: string;
  name?: string;
  picture?: string;
}

export async function createSessionToken(
  email: string,
  options: { name?: string; picture?: string } = {},
  expiresInSeconds = 60 * 60 * 24 * 7,
): Promise<string> {
  const secret = getSecret();
  if (!secret) {
    throw new Error('SESSION_SECRET belum dikonfigurasi.');
  }
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({ email, ...options })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt(now)
    .setExpirationTime(now + expiresInSeconds)
    .sign(secret);
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const secret = getSecret();
    if (!secret) return null;
    const { payload } = await jwtVerify(token, secret, { algorithms: ['HS256'] });
    const email = typeof payload.email === 'string' ? payload.email : null;
    if (!email) return null;
    return {
      email,
      name: typeof payload.name === 'string' ? payload.name : undefined,
      picture: typeof payload.picture === 'string' ? payload.picture : undefined,
    };
  } catch {
    return null;
  }
}

// Hanya izinkan path relatif same-origin untuk redirect setelah login.
export function safeRedirectPath(value: string | null | undefined): string | null {
  if (!value) return null;
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return null;
  if (/[\\\r\n]/.test(value)) return null;
  return value;
}

const SECURE_ATTR = import.meta.env.DEV ? '' : '; Secure';

export function sessionCookie(token: string): string {
  return `dwbali_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800${SECURE_ATTR}`;
}

export function clearSessionCookie(): string {
  return `dwbali_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${SECURE_ATTR}`;
}
