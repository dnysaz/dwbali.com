import { envValue } from './env';

// Daftar email admin dari env ADMIN_EMAIL (boleh lebih dari satu, pisahkan dengan koma).
export function adminEmails(): string[] {
  const raw: string = envValue('ADMIN_EMAIL');
  return raw
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return adminEmails().includes(email.trim().toLowerCase());
}
