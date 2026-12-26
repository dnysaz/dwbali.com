import { createHash, timingSafeEqual } from 'node:crypto';

export interface MidtransSignaturePayload {
  order_id?: string;
  status_code?: string;
  gross_amount?: string;
  signature_key?: string;
}

// Verifikasi signature_key webhook Midtrans: SHA512(order_id + status_code + gross_amount + secret).
export function verifyMidtransSignature(payload: MidtransSignaturePayload, secrets: string[]): boolean {
  const usableSecrets = secrets.filter(Boolean);
  if (usableSecrets.length === 0) return false;
  const { order_id = '', status_code = '', gross_amount = '', signature_key = '' } = payload;
  if (!order_id || !status_code || !gross_amount || !signature_key) return false;

  const provided = Buffer.from(signature_key.toLowerCase(), 'utf8');
  for (const secret of usableSecrets) {
    const expected = createHash('sha512')
      .update(`${order_id}${status_code}${gross_amount}${secret}`)
      .digest('hex');
    const a = Buffer.from(expected, 'utf8');
    if (a.length === provided.length && timingSafeEqual(a, provided)) return true;
  }
  return false;
}
