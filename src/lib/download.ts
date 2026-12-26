// Validasi target unduhan produk: URL eksternal HTTPS atau path lokal same-origin.
export function isValidDownloadTarget(value: string | null | undefined): boolean {
  const target = (value ?? '').trim();
  if (!target || /[\r\n\\]/.test(target)) return false;
  if (/^https:\/\/\S+$/i.test(target)) return true;
  if (!target.startsWith('/') || target.startsWith('//')) return false;
  if (target.includes('..')) return false;
  return true;
}

export function isExternalDownloadTarget(value: string): boolean {
  return /^https?:\/\//i.test(value.trim());
}
