// Hanya izinkan path relatif same-origin untuk redirect setelah login.
export function safeRedirectPath(value: string | null | undefined): string | null {
  if (!value) return null;
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return null;
  if (/[\\\r\n]/.test(value)) return null;
  return value;
}
