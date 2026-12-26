import { lt } from 'drizzle-orm';
import { db } from '../db/client';
import {
  authTransfers,
  checkoutLocks,
  oauthStates,
  productEvents,
  rateLimits,
} from '../db/schema';
import { logInfo } from './logger';
import { reconcilePendingOrders, type ReconcileResult } from './orders';

const PRODUCT_EVENT_RETENTION_DAYS = 180;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface MaintenanceResult {
  cleaned: {
    oauthStates: number;
    rateLimits: number;
    checkoutLocks: number;
    authTransfers: number;
    productEvents: number;
  };
  reconcile: ReconcileResult;
  finishedAt: string;
}

// Pembersihan data kedaluwarsa + rekonsiliasi order pending.
// Dipanggil oleh cron eksternal lewat /api/cron/maintenance.
export async function runMaintenance(): Promise<MaintenanceResult> {
  const now = new Date();
  const eventCutoff = new Date(now.getTime() - PRODUCT_EVENT_RETENTION_DAYS * DAY_MS);

  const oauth = await db
    .delete(oauthStates)
    .where(lt(oauthStates.expiresAt, now))
    .returning({ nonce: oauthStates.nonce });
  const limits = await db
    .delete(rateLimits)
    .where(lt(rateLimits.resetAt, now))
    .returning({ key: rateLimits.key });
  const locks = await db
    .delete(checkoutLocks)
    .where(lt(checkoutLocks.expiresAt, now))
    .returning({ key: checkoutLocks.key });
  const transfers = await db
    .delete(authTransfers)
    .where(lt(authTransfers.expiresAt, now))
    .returning({ id: authTransfers.id });
  const events = await db
    .delete(productEvents)
    .where(lt(productEvents.createdAt, eventCutoff))
    .returning({ id: productEvents.id });

  const reconcile = await reconcilePendingOrders(200);
  const result: MaintenanceResult = {
    cleaned: {
      oauthStates: oauth.length,
      rateLimits: limits.length,
      checkoutLocks: locks.length,
      authTransfers: transfers.length,
      productEvents: events.length,
    },
    reconcile,
    finishedAt: new Date().toISOString(),
  };
  logInfo('maintenance.completed', result as unknown as Record<string, unknown>);
  return result;
}
