import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { isValidImageBytes, safeImageContentType } from '../src/lib/validate.ts';
import { checkRateLimit } from '../src/lib/rate-limit.ts';
import { isValidDownloadTarget } from '../src/lib/download.ts';
import { firstZodError, jobDraftSchema, jobPublishSchema } from '../src/lib/validation.ts';
import {
  amountMatchesValue,
  canApplyStatus,
  mapTransactionStatus,
  normalizeOrderStatus,
  orderStatusLabel,
  parseMidtransTimestamp,
} from '../src/lib/payment-status.ts';
import { signSessionToken, verifySessionTokenWithSecret } from '../src/lib/session-token.ts';
import {
  signOAuthStateTokenWithSecret,
  validLoginFlow,
  verifyOAuthStateTokenWithSecret,
} from '../src/lib/oauth-state-token.ts';
import { verifyMidtransSignature } from '../src/lib/midtrans-signature.ts';
import { safeRedirectPath } from '../src/lib/redirect.ts';

const root = process.cwd();

test('magic bytes gambar tervalidasi', () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(isValidImageBytes(png), true);
  assert.equal(isValidImageBytes(webp), true);
  assert.equal(isValidImageBytes(jpeg), true);
  assert.equal(isValidImageBytes(new TextEncoder().encode('<script>alert(1)</script>')), false);
  assert.equal(safeImageContentType('text/html; charset=utf-8'), 'image/webp');
  assert.equal(safeImageContentType('image/png'), 'image/png');
});

test('rate limit membuka dan menutup bucket', () => {
  const key = `test-${Math.random()}`;
  assert.equal(checkRateLimit(key, 2, 10_000, 1000).allowed, true);
  assert.equal(checkRateLimit(key, 2, 10_000, 2000).allowed, true);
  const blocked = checkRateLimit(key, 2, 10_000, 3000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds > 0);
  assert.equal(checkRateLimit(key, 2, 10_000, 11_001).allowed, true);
});

test('validasi form Info DW', () => {
  const base = {
    title: 'Waiter',
    employer: 'Hotel Bali',
    type: 'Hotel',
    category: 'F&B',
    area: 'Canggu',
    address: 'Jl. Raya Canggu',
    date: '2026-12-24',
    shift: '08.00 - 16.00',
    rate: '150000',
    quota: '2',
    description: 'Bantu service',
    whatsapp: '081234567890',
    email: 'user@example.com',
    agree: 'on',
  };
  assert.equal(jobPublishSchema.safeParse(base).success, true);
  assert.equal(jobDraftSchema.safeParse({ title: '', rate: '', quota: '' }).success, true);

  const noAgree = jobPublishSchema.safeParse({ ...base, agree: '' });
  assert.equal(noAgree.success, false);
  assert.match(firstZodError(noAgree.error), /persetujuan/i);

  const badDate = jobPublishSchema.safeParse({ ...base, dateEnd: '2026-12-20' });
  assert.equal(badDate.success, false);
  assert.match(firstZodError(badDate.error), /tanggal selesai/i);
});

test('status pembayaran Midtrans dipetakan dan divalidasi', () => {
  assert.equal(mapTransactionStatus('settlement'), 'paid');
  assert.equal(mapTransactionStatus('capture', 'accept'), 'paid');
  assert.equal(mapTransactionStatus('capture', 'challenge'), 'pending');
  assert.equal(mapTransactionStatus('capture', 'deny'), 'pending');
  assert.equal(mapTransactionStatus('pending'), 'pending');
  assert.equal(mapTransactionStatus('expire'), 'expired');
  assert.equal(mapTransactionStatus('cancel'), 'failed');
  assert.equal(mapTransactionStatus('deny'), 'failed');
  assert.equal(mapTransactionStatus('failure'), 'failed');
  assert.equal(mapTransactionStatus('refund'), 'refunded');
  assert.equal(mapTransactionStatus('partial_refund'), 'refunded');
  assert.equal(mapTransactionStatus('chargeback'), 'refunded');
  assert.equal(mapTransactionStatus('chargeback_reversal'), 'paid');
  assert.equal(mapTransactionStatus('tidak-dikenal'), null);

  assert.equal(normalizeOrderStatus('paid'), 'paid');
  assert.equal(normalizeOrderStatus('refunded'), 'refunded');
  assert.equal(normalizeOrderStatus('lain'), 'pending');
  assert.equal(orderStatusLabel('paid'), 'Lunas');
  assert.equal(orderStatusLabel('refunded'), 'Refund / Chargeback');

  assert.equal(amountMatchesValue(45000, '45000.00'), true);
  assert.equal(amountMatchesValue(45000, '44000.00'), false);
  assert.equal(amountMatchesValue(45000, ''), false);
  assert.equal(amountMatchesValue(45000, null), false);
  assert.equal(parseMidtransTimestamp('2026-12-26 08:10:18')?.toISOString(), '2026-12-26T01:10:18.000Z');
  assert.equal(parseMidtransTimestamp('bukan tanggal'), null);

  assert.equal(canApplyStatus('pending', 'paid'), true);
  assert.equal(canApplyStatus('paid', 'refunded'), true);
  assert.equal(canApplyStatus('pending', 'refunded'), false);
  assert.equal(canApplyStatus('paid', 'expired'), false);
  assert.equal(canApplyStatus('pending', 'pending'), false);
});

test('token sesi JWT ditandatangani, diverifikasi, dan kedaluwarsa', async () => {
  const secret = 'unit-test-session-secret-32-characters-min';
  const token = await signSessionToken(secret, 'user@example.com', { name: 'User', picture: 'data:image/png;base64,AA' }, 3600, 3);
  const payload = await verifySessionTokenWithSecret(secret, token);
  assert.equal(payload?.email, 'user@example.com');
  assert.equal(payload?.name, 'User');
  assert.equal(payload?.sv, 3);

  assert.equal(await verifySessionTokenWithSecret('secret-lain-yang-cukup-panjang-untuk-uji', token), null);
  assert.equal(await verifySessionTokenWithSecret(secret, `${token}x`), null);
  assert.equal(await verifySessionTokenWithSecret(secret, ''), null);

  const expired = await signSessionToken(secret, 'user@example.com', {}, -10, 0);
  assert.equal(await verifySessionTokenWithSecret(secret, expired), null);
});

test('state OAuth ditandatangani dan tahan modifikasi', async () => {
  const secret = 'unit-test-oauth-secret-32-characters-min';
  const flow = 'abcdefghijklmnop1234';
  const token = await signOAuthStateTokenWithSecret(secret, { nonce: 'nonce-1', next: '/dashboard', flow });
  assert.ok(token);
  const verified = await verifyOAuthStateTokenWithSecret(secret, token);
  assert.equal(verified?.nonce, 'nonce-1');
  assert.equal(verified?.next, '/dashboard');
  assert.equal(verified?.flow, flow);

  assert.equal(await verifyOAuthStateTokenWithSecret('secret-lain-yang-cukup-panjang-untuk-uji', token), null);
  assert.equal(await verifyOAuthStateTokenWithSecret(secret, `${token}x`), null);
  assert.equal(validLoginFlow('short'), null);
  assert.equal(validLoginFlow(`${flow}!`), null);
  assert.equal(validLoginFlow(flow), flow);
});

test('signature webhook Midtrans SHA512 tervalidasi', () => {
  const secret = 'server-key-rahasia';
  const payload = { order_id: 'DWB-TEST-1', status_code: '200', gross_amount: '45000.00' };
  const signature = createHash('sha512')
    .update(`${payload.order_id}${payload.status_code}${payload.gross_amount}${secret}`)
    .digest('hex');
  assert.equal(verifyMidtransSignature({ ...payload, signature_key: signature }, [secret]), true);
  assert.equal(verifyMidtransSignature({ ...payload, signature_key: signature.toUpperCase() }, ['', secret]), true);
  assert.equal(
    verifyMidtransSignature({ ...payload, gross_amount: '1.00', signature_key: signature }, [secret]),
    false,
  );
  assert.equal(verifyMidtransSignature({ ...payload, signature_key: signature }, ['salah']), false);
  assert.equal(verifyMidtransSignature({ ...payload, signature_key: signature }, []), false);
  assert.equal(verifyMidtransSignature({ ...payload, signature_key: '' }, [secret]), false);
  assert.equal(verifyMidtransSignature({ ...payload, order_id: '', signature_key: signature }, [secret]), false);
});

test('redirect setelah login hanya path relatif same-origin', () => {
  assert.equal(safeRedirectPath('/dashboard'), '/dashboard');
  assert.equal(safeRedirectPath('/checkout/DWB-1?x=1'), '/checkout/DWB-1?x=1');
  assert.equal(safeRedirectPath('//evil.example'), null);
  assert.equal(safeRedirectPath('/\\evil.example'), null);
  assert.equal(safeRedirectPath('https://evil.example'), null);
  assert.equal(safeRedirectPath('javascript:alert(1)'), null);
  assert.equal(safeRedirectPath('/dashboard\nSet-Cookie: x'), null);
  assert.equal(safeRedirectPath(null), null);
});

test('target unduhan produk tervalidasi', () => {
  assert.equal(isValidDownloadTarget('https://drive.google.com/file/d/abc/view'), true);
  assert.equal(isValidDownloadTarget('/downloads/produk.pdf'), true);
  assert.equal(isValidDownloadTarget('http://drive.google.com/file'), false);
  assert.equal(isValidDownloadTarget('//evil.example/file'), false);
  assert.equal(isValidDownloadTarget('/downloads/../secret.pdf'), false);
  assert.equal(isValidDownloadTarget('javascript:alert(1)'), false);
  assert.equal(isValidDownloadTarget('https://example.com/a\nb'), false);
  assert.equal(isValidDownloadTarget(''), false);
});

test('semua upload gambar melewati /api/image', () => {
  const srcDir = path.join(root, 'src');
  const files = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(astro|ts|js)$/.test(entry.name)) files.push(full);
    }
  };
  walk(srcDir);

  const imageApi = path.join('pages', 'api', 'image.ts');
  const storageLib = path.join('lib', 'storage.ts');
  const outsideImageApi = files.filter(
    (file) =>
      !file.endsWith(imageApi) &&
      !file.endsWith(storageLib) &&
      /\b(putObject|getObject|deleteObject)\s*\(/.test(fs.readFileSync(file, 'utf8'))
  );
  assert.deepEqual(outsideImageApi, [], 'putObject/getObject/deleteObject hanya boleh dipanggil dari src/pages/api/image.ts');

  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    if (/fetch\s*\(\s*['"`]\/api\/(avatar|job-image)/.test(content)) {
      assert.fail(`Upload/fetch legacy masih dipakai di ${file}`);
    }
  }
});
