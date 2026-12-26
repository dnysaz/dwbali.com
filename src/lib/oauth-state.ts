import { SignJWT, jwtVerify } from 'jose';
import { envValue } from './env';

function getSecret(): Uint8Array | null {
  const secret = envValue('SESSION_SECRET');
  if (!secret) return null;
  return new TextEncoder().encode(secret);
}

export interface OAuthState {
  nonce: string;
  next: string | null;
  flow: string | null;
}

export function validLoginFlow(value: string | null | undefined): string | null {
  if (!value) return null;
  return /^[A-Za-z0-9_-]{16,64}$/.test(value) ? value : null;
}

// State OAuth bertanda tangan: tetap bisa diverifikasi walau cookie hilang
// (misalnya saat login dari PWA yang cookie jar-nya terpisah dari browser in-app).
export async function createOAuthState(next: string | null, flow: string | null = null): Promise<string | null> {
  const secret = getSecret();
  if (!secret) return null;
  const nonce = crypto.randomUUID();
  return new SignJWT({ purpose: 'oauth', nonce, next, flow })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(secret);
}

export async function verifyOAuthState(state: string): Promise<OAuthState | null> {
  try {
    const secret = getSecret();
    if (!secret || !state) return null;
    const { payload } = await jwtVerify(state, secret, { algorithms: ['HS256'] });
    if (payload.purpose !== 'oauth' || typeof payload.nonce !== 'string') return null;
    return {
      nonce: payload.nonce,
      next: typeof payload.next === 'string' ? payload.next : null,
      flow: validLoginFlow(typeof payload.flow === 'string' ? payload.flow : null),
    };
  } catch {
    return null;
  }
}
