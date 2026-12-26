// Restore backup JSON ke database target (staging/baru) lewat koneksi Neon HTTP.
// Cek arsip: node scripts/restore.mjs --file backups/dwbali-XXXX.json --check
// Restore  : RESTORE_DATABASE_URL="postgres://..." node scripts/restore.mjs --file backups/dwbali-XXXX.json --yes
import fs from 'node:fs';
import path from 'node:path';
import { config } from 'dotenv';
import { neon } from '@neondatabase/serverless';

config({ path: '.env.local' });
config();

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
const SERIAL_TABLES = ['employers', 'users', 'info_dw', 'reports', 'products', 'product_events', 'orders', 'admin_audit_logs', 'otp_codes'];
const SCHEMA_FILE = path.resolve('scripts/schema.sql');

const args = process.argv.slice(2);
const fileIndex = args.indexOf('--file');
const fileArg = fileIndex >= 0 ? args[fileIndex + 1] : args.find((arg) => !arg.startsWith('--'));
const checkOnly = args.includes('--check');
const confirmed = args.includes('--yes');
const force = args.includes('--force');

if (!fileArg) {
  console.error('Pemakaian: node scripts/restore.mjs --file <backup.json> [--check | --yes]');
  process.exit(1);
}

const file = path.resolve(fileArg);
if (!fs.existsSync(file)) {
  console.error(`File backup tidak ditemukan: ${file}`);
  process.exit(1);
}

let backup;
try {
  backup = JSON.parse(fs.readFileSync(file, 'utf8'));
} catch (err) {
  console.error('File backup bukan JSON yang valid:', err instanceof Error ? err.message : String(err));
  process.exit(1);
}

if (backup?.format !== 'dwbali-json-backup-v1' || typeof backup.tables !== 'object') {
  console.error('Format backup tidak dikenal.');
  process.exit(1);
}

const rowCounts = Object.fromEntries(
  Object.entries(backup.tables).map(([name, rows]) => [name, Array.isArray(rows) ? rows.length : -1]),
);
if (checkOnly) {
  for (const [name, rows] of Object.entries(backup.tables)) {
    if (!TABLES.includes(name) || !Array.isArray(rows)) {
      console.error(`Tabel tidak valid di backup: ${name}`);
      process.exit(1);
    }
  }
  console.log(`Arsip valid: ${file}`);
  console.log('Dibuat:', backup.createdAt, '| baris:', rowCounts);
  process.exit(0);
}

const target = process.env.RESTORE_DATABASE_URL;
if (!target) {
  console.error('RESTORE_DATABASE_URL belum diset. Arahkan ke database staging/baru, BUKAN production yang sama.');
  process.exit(1);
}

function dbIdentity(value) {
  try {
    const u = new URL(value);
    return `${u.hostname}${u.port ? `:${u.port}` : ''}${u.pathname}`;
  } catch {
    return null;
  }
}

const source = process.env.DATABASE_URL;
if (source && dbIdentity(source) === dbIdentity(target) && !force) {
  console.error('Target restore sama dengan DATABASE_URL aktif. Gunakan database terpisah atau tambahkan --force.');
  process.exit(1);
}

if (!confirmed) {
  console.error('Restore akan menulis data ke target. Tambahkan --yes untuk melanjutkan.');
  process.exit(1);
}

const sql = neon(target);

try {
  // 1. Siapkan skema di database target (idempoten).
  const schema = fs.readFileSync(SCHEMA_FILE, 'utf8');
  for (const statement of schema.split(';').map((s) => s.trim()).filter(Boolean)) {
    if (statement.startsWith('--')) {
      const cleaned = statement.split('\n').filter((line) => !line.trim().startsWith('--')).join('\n').trim();
      if (!cleaned) continue;
      await sql.query(cleaned);
    } else {
      await sql.query(statement);
    }
  }

  // 2. Tulis data tabel per tabel sesuai urutan dependensi.
  let totalInserted = 0;
  for (const table of TABLES) {
    const rows = Array.isArray(backup.tables[table]) ? backup.tables[table] : [];
    if (rows.length === 0) continue;

    const columns = await sql.query(
      `SELECT column_name, data_type FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = $1
       ORDER BY ordinal_position`,
      [table],
    );
    const colTypes = new Map(columns.map((col) => [col.column_name, col.data_type]));
    if (colTypes.size === 0) {
      throw new Error(`Tabel target tidak ditemukan: ${table}`);
    }

    let inserted = 0;
    for (const row of rows) {
      const names = Object.keys(row).filter((name) => colTypes.has(name));
      if (names.length === 0) continue;
      const params = names.map((name) => {
        const value = row[name];
        if (value === null || value === undefined) return null;
        const type = colTypes.get(name);
        if (type === 'json' || type === 'jsonb') {
          return typeof value === 'string' ? value : JSON.stringify(value);
        }
        if (value instanceof Date) return value.toISOString();
        return value;
      });
      const placeholders = names.map((_, index) => `$${index + 1}`).join(', ');
      const colList = names.map((name) => `"${name.replace(/"/g, '""')}"`).join(', ');
      const result = await sql.query(
        `INSERT INTO "${table}" (${colList}) VALUES (${placeholders}) ON CONFLICT DO NOTHING RETURNING 1`,
        params,
      );
      inserted += result.length;
    }
    totalInserted += inserted;
    console.log(`- ${table}: ${inserted}/${rows.length} baris ditulis`);
  }

  // 3. Selaraskan sequence serial agar insert berikutnya tidak bentrok.
  for (const table of SERIAL_TABLES) {
    await sql.query(
      `SELECT setval(pg_get_serial_sequence('"${table}"', 'id'), COALESCE((SELECT MAX(id) FROM "${table}"), 0) + 1, false)`,
    );
  }

  console.log(`Restore selesai: ${totalInserted} baris ditulis ke target.`);
  console.log('Verifikasi login, produk, pesanan, dan halaman publik di target sebelum mengarahkan trafik.');
} catch (err) {
  console.error('Restore gagal:', err instanceof Error ? err.message : String(err));
  process.exit(1);
}
