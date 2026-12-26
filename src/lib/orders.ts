import { and, desc, eq, ne } from 'drizzle-orm';
import { db } from '../db/client';
import { orders, type OrderRow } from '../db/schema';
import { getTransactionStatus } from './midtrans';

export type OrderStatus = 'pending' | 'paid' | 'expired' | 'failed';

export const ORDER_DOWNLOAD_TTL_MS = 24 * 60 * 60 * 1000; // link unduh berlaku 1 hari (24 jam)
export const QRIS_PAYMENT_TTL_MS = 15 * 60 * 1000; // batas tampilan hitung mundur QRIS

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
  downloadExpiresAt: Date | null;
  createdAt: Date;
}

function normalizeStatus(value: string): OrderStatus {
  if (value === 'paid' || value === 'expired' || value === 'failed') return value;
  return 'pending';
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
    status: normalizeStatus(row.status),
    paymentType: row.paymentType,
    transactionId: row.transactionId ?? null,
    qrUrl: row.qrUrl ?? null,
    expiresAt: row.expiresAt ?? null,
    paidAt: row.paidAt ?? null,
    downloadExpiresAt: row.downloadExpiresAt ?? null,
    createdAt: row.createdAt,
  };
}

export function statusLabel(status: OrderStatus): string {
  switch (status) {
    case 'paid':
      return 'Lunas';
    case 'expired':
      return 'Kedaluwarsa';
    case 'failed':
      return 'Gagal';
    default:
      return 'Menunggu Pembayaran';
  }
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

// Status transaksi Midtrans -> status order lokal.
export function mapTransactionStatus(transactionStatus: string, fraudStatus?: string): OrderStatus | null {
  switch (transactionStatus) {
    case 'settlement':
      return 'paid';
    case 'capture':
      return fraudStatus && fraudStatus !== 'accept' ? 'pending' : 'paid';
    case 'pending':
      return 'pending';
    case 'expire':
      return 'expired';
    case 'cancel':
    case 'deny':
    case 'failure':
      return 'failed';
    default:
      return null;
  }
}

// Terapkan status pembayaran ke order. Aman dipanggil berulang (idempoten).
export async function applyPaymentUpdate(order: Order, data: PaymentNotification): Promise<Order> {
  if (!data.transaction_status) return order;

  const status = mapTransactionStatus(data.transaction_status, data.fraud_status);
  if (!status) return order;

  // Jangan turunkan order yang sudah lunas.
  if (order.status === 'paid' && status !== 'paid') return order;

  if (status === 'paid') {
    if (order.status === 'paid') return order;
    const now = new Date();
    const [row] = await db
      .update(orders)
      .set({
        status: 'paid',
        paidAt: now,
        downloadExpiresAt: new Date(now.getTime() + ORDER_DOWNLOAD_TTL_MS),
        transactionId: data.transaction_id ?? order.transactionId,
        updatedAt: now,
      })
      // Bersyarat agar dua notifikasi/sinkronisasi bersamaan tidak menimpa paidAt dua kali.
      .where(and(eq(orders.id, order.id), ne(orders.status, 'paid')))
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

// Sinkronkan order pending dengan status terbaru di Midtrans (cadangan bila webhook belum masuk).
export async function syncOrder(order: Order): Promise<Order> {
  if (order.status !== 'pending') return order;
  try {
    const remote = await getTransactionStatus(order.orderId);
    if (!remote.ok || !remote.transactionStatus) return order;
    if (remote.grossAmount && !amountMatches(order, remote.grossAmount)) return order;
    return await applyPaymentUpdate(order, {
      order_id: order.orderId,
      status_code: '',
      gross_amount: remote.grossAmount,
      transaction_status: remote.transactionStatus,
      fraud_status: remote.fraudStatus,
      transaction_id: remote.transactionId,
    });
  } catch {
    return order;
  }
}

export function amountMatches(order: Order, grossAmount?: string | number): boolean {
  if (grossAmount === undefined || grossAmount === null) return false;
  const numeric = Math.round(Number(grossAmount));
  return Number.isFinite(numeric) && numeric === order.amount;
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
