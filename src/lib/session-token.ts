import { SignJWT, jwtVerify } from 'jose';

export interface SessionPayload {
  email: string;
  name?: string;
  picture?: string;
  sv?: number;
}

function secretKey(secret: string): Uint8Array {
  return new TextEncoder().encode(secret);
}

// Fungsi murni agar mudah diuji tanpa env/DB.
export async function signSessionToken(
  secret: string,
  email: string,
  options: { name?: string; picture?: string } = {},
  expiresInSeconds = 60 * 60 * 24 * 7,
  sessionVersion = 0,
): Promise<string> {
  if (!secret) throw new Error('SESSION_SECRET belum dikonfigurasi.');
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({ email, ...options, sv: sessionVersion })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt(now)
    .setExpirationTime(now + expiresInSeconds)
    .sign(secretKey(secret));
}

export async function verifySessionTokenWithSecret(
  secret: string,
  token: string,
): Promise<SessionPayload | null> {
  try {
    if (!secret || !token) return null;
    const { payload } = await jwtVerify(token, secretKey(secret), { algorithms: ['HS256'] });
    const email = typeof payload.email === 'string' ? payload.email : null;
    if (!email) return null;
    return {
      email,
      name: typeof payload.name === 'string' ? payload.name : undefined,
      picture: typeof payload.picture === 'string' ? payload.picture : undefined,
      sv: typeof payload.sv === 'number' ? payload.sv : 0,
    };
  } catch {
    return null;
  }
}
