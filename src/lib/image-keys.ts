import { eq } from 'drizzle-orm';
import { db } from '../db/client';
import { infoDw } from '../db/schema';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEX64 = /^[a-f0-9]{64}$/;

export async function ownerHash(email: string): Promise<string> {
  const data = new TextEncoder().encode(email.trim().toLowerCase());
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function avatarObjectKey(email: string): Promise<string> {
  return `avatars/${await ownerHash(email)}.webp`;
}

export function jobKeyOwnerHash(key: string): string | null {
  const parts = key.split('/');
  return parts.length === 3 && parts[0] === 'jobs' ? parts[1] : null;
}

// Format baru: jobs/<ownerHash>/<uuid>.webp
// Format lama (kompatibilitas): jobs/<uuid>.webp
export function isJobImageKey(key: string): boolean {
  if (!key || key.includes('..') || key.includes('\\')) return false;
  const parts = key.split('/');
  if (parts[0] !== 'jobs') return false;
  if (parts.length === 2) {
    return /\.webp$/i.test(parts[1]) && UUID.test(parts[1].replace(/\.webp$/i, ''));
  }
  if (parts.length === 3) {
    return HEX64.test(parts[1]) && /\.webp$/i.test(parts[2]) && UUID.test(parts[2].replace(/\.webp$/i, ''));
  }
  return false;
}

export async function newJobImageKey(email: string): Promise<string> {
  return `jobs/${await ownerHash(email)}/${crypto.randomUUID()}.webp`;
}

// Gambar cover produk digital: products/<uuid>.webp (hanya admin yang bisa upload).
export function isProductImageKey(key: string): boolean {
  if (!key || key.includes('..') || key.includes('\\')) return false;
  const parts = key.split('/');
  return parts.length === 2 && parts[0] === 'products' && /\.webp$/i.test(parts[1]) && UUID.test(parts[1].replace(/\.webp$/i, ''));
}

export function newProductImageKey(): string {
  return `products/${crypto.randomUUID()}.webp`;
}

export function imageKeyFromUrl(url: string | null | undefined): string | null {
  if (!url || !url.startsWith('/api/image?')) return null;
  try {
    const key = new URL(url, 'http://localhost').searchParams.get('key');
    return key || null;
  } catch {
    return null;
  }
}

// Pastikan key yang dipasang di Info DW benar-benar milik user (atau legacy yang sudah terikat).
export async function canUseJobImageKey(key: string, email: string): Promise<boolean> {
  if (!isJobImageKey(key)) return false;
  if (jobKeyOwnerHash(key) === (await ownerHash(email))) return true;
  const [row] = await db
    .select({ ownerEmail: infoDw.ownerEmail })
    .from(infoDw)
    .where(eq(infoDw.imageKey, key))
    .limit(1);
  return row?.ownerEmail?.toLowerCase() === email.trim().toLowerCase();
}
