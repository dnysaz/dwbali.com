import { envValue } from './env';
import { safeRedirectPath } from './redirect';
import {
  signSessionToken,
  verifySessionTokenWithSecret,
  type SessionPayload,
} from './session-token';

export { safeRedirectPath };
export type { SessionPayload };

function getSecret(): string | null {
  const secret = envValue('SESSION_SECRET');
  return secret || null;
}

export async function createSessionToken(
  email: string,
  options: { name?: string; picture?: string } = {},
  expiresInSeconds = 60 * 60 * 24 * 7,
  sessionVersion = 0,
): Promise<string> {
  const secret = getSecret();
  if (!secret) {
    throw new Error('SESSION_SECRET belum dikonfigurasi.');
  }
  return signSessionToken(secret, email, options, expiresInSeconds, sessionVersion);
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  const secret = getSecret();
  if (!secret) return null;
  return verifySessionTokenWithSecret(secret, token);
}

const SECURE_ATTR = import.meta.env.DEV ? '' : '; Secure';

export function sessionCookie(token: string): string {
  return `dwbali_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800${SECURE_ATTR}`;
}

export function clearSessionCookie(): string {
  return `dwbali_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${SECURE_ATTR}`;
}
