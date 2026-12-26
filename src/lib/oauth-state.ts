import { and, eq, gt, lt } from 'drizzle-orm';
import { db } from '../db/client';
import { oauthStates } from '../db/schema';
import { envValue } from './env';
import {
  signOAuthStateTokenWithSecret,
  validLoginFlow,
  verifyOAuthStateTokenWithSecret,
  type OAuthState,
} from './oauth-state-token';

export { validLoginFlow };
export type { OAuthState };

function getSecret(): string | null {
  const secret = envValue('SESSION_SECRET');
  return secret || null;
}

const STATE_TTL_MS = 10 * 60 * 1000;

export async function signOAuthStateToken(payload: OAuthState): Promise<string | null> {
  const secret = getSecret();
  if (!secret) return null;
  return signOAuthStateTokenWithSecret(secret, payload);
}

// Verifikasi tanda tangan/expiry saja (belum mengonsumsi nonce).
export async function verifyOAuthStateToken(state: string): Promise<OAuthState | null> {
  const secret = getSecret();
  if (!secret) return null;
  return verifyOAuthStateTokenWithSecret(secret, state);
}

// Buat state OAuth dan simpan nonce sekali pakai di database.
export async function createOAuthState(next: string | null, flow: string | null = null): Promise<string | null> {
  const nonce = crypto.randomUUID();
  const token = await signOAuthStateToken({ nonce, next, flow });
  if (!token) return null;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + STATE_TTL_MS);
  try {
    void db.delete(oauthStates).where(lt(oauthStates.expiresAt, now)).catch(() => {});
    await db.insert(oauthStates).values({ nonce, expiresAt });
    return token;
  } catch (err) {
    console.error('Simpan state OAuth gagal', err);
    return null;
  }
}

// Verifikasi sekaligus konsumsi nonce (atomik: DELETE ... RETURNING).
// State yang sudah dipakai akan ditolak sehingga replay/login CSRF tidak mungkin.
export async function verifyOAuthState(state: string): Promise<OAuthState | null> {
  const verified = await verifyOAuthStateToken(state);
  if (!verified) return null;
  try {
    const [row] = await db
      .delete(oauthStates)
      .where(and(eq(oauthStates.nonce, verified.nonce), gt(oauthStates.expiresAt, new Date())))
      .returning({ nonce: oauthStates.nonce });
    return row ? verified : null;
  } catch (err) {
    console.error('Verifikasi state OAuth gagal', err);
    return null;
  }
}
