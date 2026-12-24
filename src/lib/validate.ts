const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

// Cek isi file gambar dari magic bytes, bukan hanya MIME dari klien.
export function isValidImageBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;
  const isPng = PNG_SIGNATURE.every((b, i) => bytes[i] === b);
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isWebp =
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50;
  return isPng || isJpeg || isWebp;
}

export function safeImageContentType(value: string | null): string {
  const allowed = ['image/webp', 'image/jpeg', 'image/png'];
  const type = (value ?? '').split(';')[0].trim().toLowerCase();
  return allowed.includes(type) ? type : 'image/webp';
}
