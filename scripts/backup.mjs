// Backup data database ke file JSON (portabel, tidak bergantung versi pg_dump).
// Jalankan: npm run backup
import fs from 'node:fs';
import path from 'node:path';
import { config } from 'dotenv';
import { neon } from '@neondatabase/serverless';

config({ path: '.env.local' });
config();

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL belum diset.');
  process.exit(1);
}

// Urutan mengikuti dependensi foreign key.
const TABLES = [
  'employers',
  'users',
  'products',
  'info_dw',
  'reports',
  'product_events',
  'orders',
  'auth_transfers',
  'oauth_states',
  'checkout_locks',
  'admin_audit_logs',
  'rate_limits',
  'otp_codes',
];

const sql = neon(url);
const dir = path.resolve(process.env.BACKUP_DIR || 'backups');
fs.mkdirSync(dir, { recursive: true });

const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*$/, '');
const out = path.join(dir, `dwbali-${stamp}.json`);
const backup = {
  format: 'dwbali-json-backup-v1',
  createdAt: new Date().toISOString(),
  tables: {},
  rowCounts: {},
};

try {
  for (const table of TABLES) {
    const rows = await sql.query(`SELECT * FROM "${table}"`);
    backup.tables[table] = rows;
    backup.rowCounts[table] = rows.length;
  }
  fs.writeFileSync(out, JSON.stringify(backup));
} catch (err) {
  try {
    fs.rmSync(out, { force: true });
  } catch {
    // abaikan file parsial
  }
  console.error('Backup gagal:', err instanceof Error ? err.message : String(err));
  process.exit(1);
}

const stat = fs.statSync(out);
console.log(`Backup selesai: ${out} (${(stat.size / 1024).toFixed(1)} KB)`);
console.log('Jumlah baris:', backup.rowCounts);

const keepDays = Math.max(1, Number(process.env.BACKUP_KEEP_DAYS || 14));
const cutoff = Date.now() - keepDays * 24 * 60 * 60 * 1000;
for (const name of fs.readdirSync(dir)) {
  if (!/^dwbali-.*\.json$/.test(name)) continue;
  const full = path.join(dir, name);
  try {
    if (fs.statSync(full).mtimeMs < cutoff) fs.rmSync(full);
  } catch {
    // abaikan
  }
}
