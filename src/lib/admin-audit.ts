import { db } from '../db/client';
import { adminAuditLogs } from '../db/schema';

export interface AdminAuditInput {
  adminEmail: string;
  action: string;
  targetType?: string;
  targetId?: string | number | null;
  summary?: string | null;
}

// Catat aksi admin. Kegagalan audit log tidak boleh membatalkan aksi utama.
export async function logAdminAction(input: AdminAuditInput): Promise<void> {
  try {
    await db.insert(adminAuditLogs).values({
      adminEmail: input.adminEmail.trim().toLowerCase().slice(0, 160),
      action: input.action.slice(0, 80),
      targetType: input.targetType ? input.targetType.slice(0, 60) : null,
      targetId: input.targetId !== undefined && input.targetId !== null ? String(input.targetId).slice(0, 120) : null,
      summary: input.summary ? input.summary.slice(0, 1000) : null,
    });
  } catch (err) {
    console.error('Simpan audit log admin gagal', err);
  }
}
