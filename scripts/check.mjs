import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { isValidImageBytes, safeImageContentType } from '../src/lib/validate.ts';
import { checkRateLimit } from '../src/lib/rate-limit.ts';
import { isValidDownloadTarget } from '../src/lib/download.ts';
import { firstZodError, jobDraftSchema, jobPublishSchema } from '../src/lib/validation.ts';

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
