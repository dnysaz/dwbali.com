import { count, eq } from 'drizzle-orm';
import { db } from '../db/client';
import { reports } from '../db/schema';

export async function getAdminReportCount(): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(reports)
    .where(eq(reports.status, 'pending'));
  return Number(row?.total ?? 0);
}
