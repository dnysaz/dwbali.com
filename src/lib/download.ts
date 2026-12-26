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

// Ambil ID file dari link Google Drive (format /file/d/<id>/view, /open?id=<id>, /uc?id=<id>).
export function googleDriveFileId(value: string): string | null {
  const target = (value ?? '').trim();
  if (!/^https:\/\//i.test(target)) return null;
  let url: URL;
  try {
    url = new URL(target);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  if (host !== 'drive.google.com' && host !== 'drive.usercontent.google.com') return null;
  const fromPath = url.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fromPath) return fromPath[1];
  const id = url.searchParams.get('id');
  return id && /^[a-zA-Z0-9_-]+$/.test(id) ? id : null;
}

// URL unduhan langsung Google Drive (langsung mengembalikan isi file, bukan halaman viewer).
export function googleDriveDirectUrl(fileId: string): string {
  return `https://drive.usercontent.google.com/download?id=${encodeURIComponent(fileId)}&export=download&confirm=t`;
}
