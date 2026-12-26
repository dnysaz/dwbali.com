import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { db } from '../db/client';
import { orders, type OrderRow } from '../db/schema';
import { getTransactionStatus } from './midtrans';
import {
  amountMatchesValue,
  mapTransactionStatus,
  normalizeOrderStatus,
  orderStatusLabel,
  parseMidtransTimestamp,
  QRIS_PAYMENT_TTL_MINUTES,
  type OrderStatus,
} from './payment-status';

export type { OrderStatus };
export { mapTransactionStatus };

export const ORDER_DOWNLOAD_TTL_MS = 24 * 60 * 60 * 1000; // link unduh berlaku 1 hari (24 jam)
export const QRIS_PAYMENT_TTL_MS = QRIS_PAYMENT_TTL_MINUTES * 60 * 1000; // disamakan dengan expiry QRIS Midtrans

export interface Order {
  id: number;
  orderId: string;
  userEmail: string;
  productId: number;
  productSlug: string;
  productTitle: string;
  amount: number;
  status: OrderStatus;
  paymentType: string;
  transactionId: string | null;
  qrUrl: string | null;
  expiresAt: Date | null;
  paidAt: Date | null;
  refundedAt: Date | null;
  downloadExpiresAt: Date | null;
  createdAt: Date;
}

export function mapOrder(row: OrderRow): Order {
  return {
    id: row.id,
    orderId: row.orderId,
    userEmail: row.userEmail,
    productId: row.productId,
    productSlug: row.productSlug,
    productTitle: row.productTitle,
    amount: row.amount,
    status: normalizeOrderStatus(row.status),
    paymentType: row.paymentType,
    transactionId: row.transactionId ?? null,
    qrUrl: row.qrUrl ?? null,
    expiresAt: row.expiresAt ?? null,
    paidAt: row.paidAt ?? null,
    refundedAt: row.refundedAt ?? null,
    downloadExpiresAt: row.downloadExpiresAt ?? null,
    createdAt: row.createdAt,
  };
}

export function statusLabel(status: OrderStatus): string {
  return orderStatusLabel(status);
}

export function isDownloadActive(order: Order, now = new Date()): boolean {
  return (
    order.status === 'paid' &&
    !!order.downloadExpiresAt &&
    order.downloadExpiresAt.getTime() > now.getTime()
  );
}

export async function getOrderByOrderId(orderId: string): Promise<Order | null> {
  if (!orderId) return null;
  const [row] = await db.select().from(orders).where(eq(orders.orderId, orderId)).limit(1);
  return row ? mapOrder(row) : null;
}

export async function getOrdersByUser(email: string): Promise<Order[]> {
  const rows = await db
    .select()
    .from(orders)
    .where(eq(orders.userEmail, email))
    .orderBy(desc(orders.createdAt), desc(orders.id));
  return rows.map(mapOrder);
}

export interface PaymentNotification {
  order_id?: string;
  status_code?: string;
  gross_amount?: string;
  transaction_status?: string;
  fraud_status?: string;
  transaction_id?: string;
}

// Terapkan status pembayaran ke order. Aman dipanggil berulang/bersamaan (idempoten).
export async function applyPaymentUpdate(order: Order, data: PaymentNotification): Promise<Order> {
  if (!data.transaction_status) return order;

  const status = mapTransactionStatus(data.transaction_status, data.fraud_status);
  if (!status) return order;

  if (status === 'refunded') {
    const now = new Date();
    const [row] = await db
      .update(orders)
      .set({
        status: 'refunded',
        refundedAt: now,
        downloadExpiresAt: null,
        transactionId: data.transaction_id ?? order.transactionId,
        updatedAt: now,
      })
      .where(and(eq(orders.id, order.id), eq(orders.status, 'paid')))
      .returning();
    if (row) return mapOrder(row);
    return (await getOrderByOrderId(order.orderId)) ?? order;
  }

  // Jangan turunkan order yang sudah lunas atau sudah direfund.
  if (order.status === 'paid' && status !== 'paid') return order;
  if (order.status === 'refunded' && status !== 'paid') return order;

  if (status === 'paid') {
    if (order.status === 'paid') return order;
    // Refunded hanya boleh kembali paid lewat chargeback_reversal (bukan settlement ulang).
    if (order.status === 'refunded' && data.transaction_status !== 'chargeback_reversal') return order;
    const now = new Date();
    // Bersyarat agar dua notifikasi/sinkronisasi bersamaan tidak menimpa paidAt dua kali.
    const allowedFrom =
      order.status === 'refunded'
        ? eq(orders.status, 'refunded')
        : inArray(orders.status, ['pending', 'expired', 'failed']);
    const [row] = await db
      .update(orders)
      .set({
        status: 'paid',
        paidAt: order.paidAt ?? now,
        refundedAt: null,
        downloadExpiresAt: new Date(now.getTime() + ORDER_DOWNLOAD_TTL_MS),
        transactionId: data.transaction_id ?? order.transactionId,
        updatedAt: now,
      })
      .where(and(eq(orders.id, order.id), allowedFrom))
      .returning();
    if (row) return mapOrder(row);
    return (await getOrderByOrderId(order.orderId)) ?? order;
  }

  if (order.status === 'pending' && status !== 'pending') {
    const [row] = await db
      .update(orders)
      .set({
        status,
        transactionId: data.transaction_id ?? order.transactionId,
        updatedAt: new Date(),
      })
      .where(and(eq(orders.id, order.id), eq(orders.status, 'pending')))
      .returning();
    if (row) return mapOrder(row);
    return (await getOrderByOrderId(order.orderId)) ?? order;
  }

  return order;
}

// Sinkronkan order dengan status terbaru di Midtrans (cadangan bila webhook belum masuk).
// force=true dipakai admin agar order paid juga bisa terdeteksi refund/chargeback.
export async function syncOrder(order: Order, force = false): Promise<Order> {
  if (!force && order.status !== 'pending') return order;
  try {
    const remote = await getTransactionStatus(order.orderId);
    if (!remote.ok || !remote.transactionStatus) return order;
    if (remote.grossAmount && !amountMatches(order, remote.grossAmount)) return order;
    const updated = await applyPaymentUpdate(order, {
      order_id: order.orderId,
      status_code: '',
      gross_amount: remote.grossAmount,
      transaction_status: remote.transactionStatus,
      fraud_status: remote.fraudStatus,
      transaction_id: remote.transactionId,
    });
    // Samakan expiry lokal dengan expiry_time dari Midtrans agar hitungan mundur konsisten.
    if (updated.status === 'pending' && remote.expiryTime) {
      const expiry = parseMidtransTimestamp(remote.expiryTime);
      if (expiry && (!updated.expiresAt || Math.abs(expiry.getTime() - updated.expiresAt.getTime()) > 1000)) {
        await db
          .update(orders)
          .set({ expiresAt: expiry, updatedAt: new Date() })
          .where(and(eq(orders.id, order.id), eq(orders.status, 'pending')));
        return { ...updated, expiresAt: expiry };
      }
    }
    return updated;
  } catch {
    return order;
  }
}

export interface ReconcileResult {
  checked: number;
  updated: number;
  paid: number;
  failed: number;
  expired: number;
  refunded: number;
  pending: number;
  errors: number;
}

// Rekonsiliasi batch order pending dengan Midtrans; dipakai admin/cron.
export async function reconcilePendingOrders(limit = 100): Promise<ReconcileResult> {
  const safeLimit = Math.max(1, Math.min(500, Math.trunc(limit)));
  const rows = await db
    .select()
    .from(orders)
    .where(eq(orders.status, 'pending'))
    .orderBy(asc(orders.createdAt))
    .limit(safeLimit);

  const result: ReconcileResult = { checked: 0, updated: 0, paid: 0, failed: 0, expired: 0, refunded: 0, pending: 0, errors: 0 };
  for (const row of rows) {
    const before = mapOrder(row);
    result.checked += 1;
    try {
      let after = await syncOrder(before);
      // Jika Midtrans tak bisa dihubungi, kedaluwarsakan order yang sudah lewat > 1 jam.
      // Pembayaran terlambat tetap bisa mengubah expired -> paid lewat webhook/sync.
      if (after.status === 'pending' && after.expiresAt && after.expiresAt.getTime() < Date.now() - 60 * 60 * 1000) {
        after = await applyPaymentUpdate(after, {
          order_id: after.orderId,
          status_code: '',
          gross_amount: String(after.amount),
          transaction_status: 'expire',
        });
      }
      if (after.status !== before.status) {
        result.updated += 1;
        if (after.status === 'paid') result.paid += 1;
        else if (after.status === 'failed') result.failed += 1;
        else if (after.status === 'expired') result.expired += 1;
        else if (after.status === 'refunded') result.refunded += 1;
      } else {
        result.pending += 1;
      }
    } catch {
      result.errors += 1;
    }
  }
  return result;
}

export function amountMatches(order: Order, grossAmount?: string | number): boolean {
  return amountMatchesValue(order.amount, grossAmount);
}

export function formatRupiah(amount: number): string {
  return `Rp${amount.toLocaleString('id-ID')}`;
}

export function formatDateTime(date: Date | null | undefined): string {
  if (!date) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  }).format(date) + ' WIB';
}
