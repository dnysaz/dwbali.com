export const QRIS_PAYMENT_TTL_MINUTES = 15;

export type OrderStatus = 'pending' | 'paid' | 'expired' | 'failed' | 'refunded';

export function normalizeOrderStatus(value: string | null | undefined): OrderStatus {
  if (value === 'paid' || value === 'expired' || value === 'failed' || value === 'refunded') return value;
  return 'pending';
}

// Status transaksi Midtrans -> status order lokal.
export function mapTransactionStatus(transactionStatus: string, fraudStatus?: string): OrderStatus | null {
  switch (transactionStatus) {
    case 'settlement':
    case 'capture':
      return transactionStatus === 'capture' && fraudStatus && fraudStatus !== 'accept' ? 'pending' : 'paid';
    case 'pending':
      return 'pending';
    case 'expire':
      return 'expired';
    case 'cancel':
    case 'deny':
    case 'failure':
      return 'failed';
    case 'refund':
    case 'partial_refund':
    case 'chargeback':
      return 'refunded';
    case 'chargeback_reversal':
      return 'paid';
    default:
      return null;
  }
}

export function orderStatusLabel(status: OrderStatus): string {
  switch (status) {
    case 'paid':
      return 'Lunas';
    case 'expired':
      return 'Kedaluwarsa';
    case 'failed':
      return 'Gagal';
    case 'refunded':
      return 'Refund / Chargeback';
    default:
      return 'Menunggu Pembayaran';
  }
}

export function amountMatchesValue(orderAmount: number, grossAmount?: string | number | null): boolean {
  if (grossAmount === undefined || grossAmount === null || grossAmount === '') return false;
  const numeric = Math.round(Number(grossAmount));
  return Number.isFinite(numeric) && numeric === orderAmount;
}

// Midtrans mengirim waktu dalam zona Asia/Jakarta (UTC+7) dengan format "YYYY-MM-DD HH:mm:ss".
export function parseMidtransTimestamp(value: string | null | undefined): Date | null {
  if (!value) return null;
  const trimmed = value.trim();
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})$/);
  const parsed = match ? new Date(`${match[1]}T${match[2]}+07:00`) : new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

// Transisi status yang diizinkan agar notifikasi ganda/terlambat tidak menurunkan status paid
// kecuali untuk refund/chargeback.
export function canApplyStatus(current: OrderStatus, next: OrderStatus): boolean {
  if (current === next) return false;
  if (next === 'refunded') return current === 'paid';
  if (next === 'paid') return current !== 'paid';
  if (current === 'pending') return next === 'expired' || next === 'failed';
  return false;
}
