import { SignJWT, jwtVerify } from 'jose';

export interface OAuthState {
  nonce: string;
  next: string | null;
  flow: string | null;
}

export function validLoginFlow(value: string | null | undefined): string | null {
  if (!value) return null;
  return /^[A-Za-z0-9_-]{16,64}$/.test(value) ? value : null;
}

function secretKey(secret: string): Uint8Array {
  return new TextEncoder().encode(secret);
}

// Tanda tangani payload state OAuth (dipisah dari penyimpanan agar mudah diuji).
export async function signOAuthStateTokenWithSecret(
  secret: string,
  payload: OAuthState,
): Promise<string | null> {
  if (!secret) return null;
  return new SignJWT({
    purpose: 'oauth',
    nonce: payload.nonce,
    next: payload.next,
    flow: payload.flow,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(secretKey(secret));
}

// Verifikasi tanda tangan/expiry saja (konsumsi nonce dilakukan oleh pemanggil DB).
export async function verifyOAuthStateTokenWithSecret(
  secret: string,
  state: string,
): Promise<OAuthState | null> {
  try {
    if (!secret || !state) return null;
    const { payload } = await jwtVerify(state, secretKey(secret), { algorithms: ['HS256'] });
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
