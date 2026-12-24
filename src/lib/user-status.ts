import { eq } from 'drizzle-orm';
import { db } from '../db/client';
import { users } from '../db/schema';
import { verifySessionToken } from './auth';

export async function isSuspendedSession(cookieValue?: string): Promise<boolean> {
  if (!cookieValue) return false;
  const session = await verifySessionToken(cookieValue);
  if (!session?.email) return false;
  const [row] = await db
    .select({ status: users.status })
    .from(users)
    .where(eq(users.email, session.email))
    .limit(1);
  return row?.status === 'suspended';
}
