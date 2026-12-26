import { envValue } from './env';
import { verifyMidtransSignature } from './midtrans-signature';
import { QRIS_PAYMENT_TTL_MINUTES } from './payment-status';

const MIDTRANS_FETCH_TIMEOUT_MS = 8000;

function envStr(key: string): string {
  return envValue(key);
}

export function midtransConfig() {
  const serverKey = envStr('MIDTRANS_SERVER_KEY');
  const clientKey = envStr('MIDTRANS_CLIENT_KEY');
  const isProduction = envStr('MIDTRANS_IS_PRODUCTION').toLowerCase() === 'true';
  return {
    serverKey,
    clientKey,
    isProduction,
    baseUrl: isProduction ? 'https://app.midtrans.com' : 'https://app.sandbox.midtrans.com',
  };
}

export function midtransApiBaseUrl(): string {
  return midtransConfig().isProduction ? 'https://api.midtrans.com' : 'https://api.sandbox.midtrans.com';
}

export function snapJsUrl(): string {
  return `${midtransConfig().baseUrl}/snap/snap.js`;
}

export function isMidtransConfigured(): boolean {
  return !!midtransConfig().serverKey;
}

function authHeader(serverKey: string): string {
  return 'Basic ' + Buffer.from(`${serverKey}:`).toString('base64');
}

export interface SnapTransactionInput {
  orderId: string;
  amount: number;
  productTitle: string;
  productId: number;
  email: string;
  name: string;
}

export type SnapTransactionResult =
  | { ok: true; token: string; redirectUrl: string }
  | { ok: false; error: string };

// Buat transaksi lewat Midtrans Snap (/snap/v1/transactions). Pembayaran (QRIS) tampil di halaman Snap.
// Server Key sandbox diawali "SB-Mid-server-", Server Key production diawali "Mid-server-".
// Cegah transaksi masuk ke sandbox saat produksi (atau sebaliknya).
function keyEnvMismatch(serverKey: string, isProduction: boolean): boolean {
  const isSandboxKey = serverKey.startsWith('SB-Mid-server-');
  if (isProduction) return isSandboxKey;
  return serverKey.startsWith('Mid-server-');
}

export async function createSnapTransaction(input: SnapTransactionInput): Promise<SnapTransactionResult> {
  const { serverKey, clientKey, isProduction } = midtransConfig();
  if (!serverKey || !clientKey) {
    console.error('Midtrans: MIDTRANS_SERVER_KEY atau MIDTRANS_CLIENT_KEY belum diset.');
    return { ok: false, error: 'Pembayaran belum dikonfigurasi. Silakan hubungi admin.' };
  }
  if (keyEnvMismatch(serverKey, isProduction)) {
    console.error('Midtrans: MIDTRANS_SERVER_KEY tidak cocok dengan MIDTRANS_IS_PRODUCTION.', {
      isProduction,
    });
    return { ok: false, error: 'Pembayaran belum siap. Silakan hubungi admin.' };
  }
  const isSandboxClientKey = clientKey.startsWith('SB-Mid-client-');
  if ((isProduction && isSandboxClientKey) || (!isProduction && clientKey.startsWith('Mid-client-'))) {
    console.error('Midtrans: MIDTRANS_CLIENT_KEY tidak cocok dengan MIDTRANS_IS_PRODUCTION.', {
      isProduction,
    });
    return { ok: false, error: 'Pembayaran belum siap. Silakan hubungi admin.' };
  }

  const payload = {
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
    // Samakan expiry di Midtrans dengan hitungan mundur lokal.
    expiry: { unit: 'minute', duration: QRIS_PAYMENT_TTL_MINUTES },
  };

  let res: Response;
  try {
    res = await fetch(`${midtransApiBaseUrl()}/snap/v1/transactions`, {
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
    console.error('Midtrans Snap gagal (jaringan)', err);
    return { ok: false, error: 'Tidak bisa terhubung ke layanan pembayaran. Coba lagi.' };
  }

  const data = (await res.json().catch(() => ({}))) as {
    token?: string;
    redirect_url?: string;
    status_code?: string;
    status_message?: string;
    error_messages?: string[];
  };

  if (!res.ok || !data.token) {
    const detail = data.status_message || (Array.isArray(data.error_messages) ? data.error_messages.join(' ') : '');
    console.error('Midtrans Snap ditolak', res.status, data.status_code, detail);
    if (data.status_code === '402' || /not activated/i.test(detail)) {
      return { ok: false, error: 'Pembayaran QRIS belum aktif di akun Midtrans. Silakan hubungi admin.' };
    }
    return { ok: false, error: 'Gagal membuat transaksi pembayaran. Coba lagi.' };
  }

  return { ok: true, token: data.token, redirectUrl: data.redirect_url ?? '' };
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
  const { serverKey } = midtransConfig();
  if (!serverKey) return { ok: false };

  try {
    const res = await fetch(`${midtransApiBaseUrl()}/v2/${encodeURIComponent(orderId)}/status`, {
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
