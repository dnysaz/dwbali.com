import { createHash, timingSafeEqual } from 'node:crypto';

function envStr(key: string): string {
  const fromVite = (import.meta.env as Record<string, string | undefined>)[key];
  const fromProcess = typeof process !== 'undefined' ? process.env?.[key] : undefined;
  return String(fromVite || fromProcess || '').trim();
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
export async function createQrisCharge(input: QrisChargeInput): Promise<QrisChargeResult> {
  const { serverKey, baseUrl } = midtransConfig();
  if (!serverKey) return { ok: false, error: 'Pembayaran QRIS belum dikonfigurasi.' };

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

// Verifikasi signature_key dari webhook Midtrans: SHA512(order_id + status_code + gross_amount + secret).
// Terima Signature Secret Key (aturan terbaru) maupun Server Key (aturan lama) agar tetap kompatibel.
export function verifyNotificationSignature(payload: {
  order_id?: string;
  status_code?: string;
  gross_amount?: string;
  signature_key?: string;
}): boolean {
  const secrets = [envStr('MIDTRANS_SIGNATURE_SECRET_KEY'), envStr('MIDTRANS_SERVER_KEY')].filter(Boolean);
  if (secrets.length === 0) return false;
  const { order_id = '', status_code = '', gross_amount = '', signature_key = '' } = payload;
  if (!order_id || !status_code || !gross_amount || !signature_key) return false;

  const provided = Buffer.from(signature_key.toLowerCase(), 'utf8');
  for (const secret of secrets) {
    const expected = createHash('sha512')
      .update(`${order_id}${status_code}${gross_amount}${secret}`)
      .digest('hex');
    const a = Buffer.from(expected, 'utf8');
    if (a.length === provided.length && timingSafeEqual(a, provided)) return true;
  }
  return false;
}
