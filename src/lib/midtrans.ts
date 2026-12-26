import { envValue } from './env';
import { verifyMidtransSignature } from './midtrans-signature';
import { QRIS_PAYMENT_TTL_MINUTES } from './payment-status';

const MIDTRANS_FETCH_TIMEOUT_MS = 8000;

function envStr(key: string): string {
  return envValue(key);
}

export function midtransConfig() {
  const serverKey = envStr('MIDTRANS_SERVER_KEY');
  const isProduction = envStr('MIDTRANS_IS_PRODUCTION').toLowerCase() === 'true';
  return {
    serverKey,
    isProduction,
    baseUrl: isProduction ? 'https://api.midtrans.com' : 'https://api.sandbox.midtrans.com',
  };
}

export function isMidtransConfigured(): boolean {
  return !!midtransConfig().serverKey;
}

function authHeader(serverKey: string): string {
  return 'Basic ' + Buffer.from(`${serverKey}:`).toString('base64');
}

export interface QrisChargeInput {
  orderId: string;
  amount: number;
  productTitle: string;
  productId: number;
  email: string;
  name: string;
}

export type QrisChargeResult =
  | { ok: true; transactionId?: string; qrUrl: string }
  | { ok: false; error: string };

// Buat transaksi QRIS lewat Midtrans Core API (/v2/charge). Hanya QRIS, tanpa metode lain.
// Server Key sandbox diawali "SB-Mid-server-", Server Key production diawali "Mid-server-".
// Cegah transaksi masuk ke sandbox saat produksi (atau sebaliknya).
function keyEnvMismatch(serverKey: string, isProduction: boolean): boolean {
  const isSandboxKey = serverKey.startsWith('SB-Mid-server-');
  if (isProduction) return isSandboxKey;
  return serverKey.startsWith('Mid-server-');
}

export async function createQrisCharge(input: QrisChargeInput): Promise<QrisChargeResult> {
  const { serverKey, baseUrl, isProduction } = midtransConfig();
  if (!serverKey) return { ok: false, error: 'Pembayaran QRIS belum dikonfigurasi.' };
  if (keyEnvMismatch(serverKey, isProduction)) {
    console.error('Midtrans: MIDTRANS_SERVER_KEY tidak cocok dengan MIDTRANS_IS_PRODUCTION.', {
      isProduction,
    });
    return { ok: false, error: 'Pembayaran QRIS belum siap. Silakan hubungi admin.' };
  }

  const payload = {
    payment_type: 'qris',
    transaction_details: {
      order_id: input.orderId,
      gross_amount: input.amount,
    },
    item_details: [
      {
        id: `P${input.productId}`,
        price: input.amount,
        quantity: 1,
        name: input.productTitle.slice(0, 50),
      },
    ],
    customer_details: {
      first_name: input.name.slice(0, 50) || 'Pelanggan',
      email: input.email,
    },
    // Samakan expiry QRIS di Midtrans dengan hitungan mundur lokal.
    expiry: { unit: 'minute', duration: QRIS_PAYMENT_TTL_MINUTES },
    qris: { acquirer: 'gopay' },
  };

  let res: Response;
  try {
    res = await fetch(`${baseUrl}/v2/charge`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: authHeader(serverKey),
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(MIDTRANS_FETCH_TIMEOUT_MS),
    });
  } catch (err) {
    console.error('Midtrans charge gagal (jaringan)', err);
    return { ok: false, error: 'Tidak bisa terhubung ke layanan pembayaran. Coba lagi.' };
  }

  const data = (await res.json().catch(() => ({}))) as {
    status_code?: string;
    status_message?: string;
    transaction_id?: string;
    actions?: Array<{ name?: string; url?: string }>;
  };

  if (!res.ok && !data.transaction_id) {
    console.error('Midtrans charge ditolak', data.status_code, data.status_message);
    return { ok: false, error: 'Gagal membuat transaksi QRIS. Coba lagi.' };
  }

  const actions = Array.isArray(data.actions) ? data.actions : [];
  const qrAction =
    actions.find((a) => a.name === 'generate-qr-code') ||
    actions.find((a) => a.name === 'generate-qr-code-v2') ||
    actions.find((a) => typeof a.url === 'string');
  const qrUrl = qrAction?.url ?? '';

  if (!qrUrl) {
    console.error('Midtrans charge tidak mengembalikan QR', data.status_code, data.status_message);
    return { ok: false, error: 'QRIS gagal dibuat. Coba lagi.' };
  }

  return { ok: true, transactionId: data.transaction_id, qrUrl };
}

export interface MidtransStatusResult {
  ok: boolean;
  transactionStatus?: string;
  fraudStatus?: string;
  grossAmount?: string;
  transactionId?: string;
  expiryTime?: string;
}

// Cek status transaksi langsung ke Midtrans.
export async function getTransactionStatus(orderId: string): Promise<MidtransStatusResult> {
  const { serverKey, baseUrl } = midtransConfig();
  if (!serverKey) return { ok: false };

  try {
    const res = await fetch(`${baseUrl}/v2/${encodeURIComponent(orderId)}/status`, {
      headers: { Accept: 'application/json', Authorization: authHeader(serverKey) },
      signal: AbortSignal.timeout(MIDTRANS_FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return { ok: false };
    const data = (await res.json().catch(() => ({}))) as {
      status_code?: string;
      transaction_status?: string;
      fraud_status?: string;
      gross_amount?: string;
      transaction_id?: string;
      expiry_time?: string;
    };
    if (!data.transaction_status) return { ok: false };
    return {
      ok: true,
      transactionStatus: data.transaction_status,
      fraudStatus: data.fraud_status,
      grossAmount: data.gross_amount,
      transactionId: data.transaction_id,
      expiryTime: data.expiry_time,
    };
  } catch (err) {
    console.error('Cek status Midtrans gagal', err);
    return { ok: false };
  }
}

export function verifyNotificationSignature(payload: {
  order_id?: string;
  status_code?: string;
  gross_amount?: string;
  signature_key?: string;
}): boolean {
  const secrets = [envStr('MIDTRANS_SIGNATURE_SECRET_KEY'), envStr('MIDTRANS_SERVER_KEY')];
  return verifyMidtransSignature(payload, secrets);
}
