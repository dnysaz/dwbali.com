import { SignJWT, jwtVerify } from 'jose';

const SESSION_SECRET = import.meta.env.SESSION_SECRET ?? '';

function getSecret(): Uint8Array | null {
  if (!SESSION_SECRET) return null;
  return new TextEncoder().encode(SESSION_SECRET);
}

export interface OAuthState {
  nonce: string;
  next: string | null;
}

// State OAuth bertanda tangan: tetap bisa diverifikasi walau cookie hilang
// (misalnya saat login dari PWA yang cookie jar-nya terpisah dari browser in-app).
export async function createOAuthState(next: string | null): Promise<string | null> {
  const secret = getSecret();
  if (!secret) return null;
  const nonce = crypto.randomUUID();
  return new SignJWT({ purpose: 'oauth', nonce, next })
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
    };
  } catch {
    return null;
  }
}
