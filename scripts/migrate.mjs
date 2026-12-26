// Migrasi skema idempoten untuk fitur production hardening.
// Jalankan: npm run migrate
import { config } from 'dotenv';
import { neon } from '@neondatabase/serverless';

config({ path: '.env.local' });
config();

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL belum diset.');
  process.exit(1);
}

const sql = neon(process.env.DATABASE_URL);

// Kolom baru pada tabel yang sudah ada.
await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS session_version integer DEFAULT 0 NOT NULL`;
await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS refunded_at timestamptz`;

// State OAuth sekali pakai.
await sql`
  CREATE TABLE IF NOT EXISTS oauth_states (
    nonce varchar(64) PRIMARY KEY,
    expires_at timestamptz NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL
  )
`;

// Kunci idempotensi checkout.
await sql`
  CREATE TABLE IF NOT EXISTS checkout_locks (
    key varchar(220) PRIMARY KEY,
    expires_at timestamptz NOT NULL
  )
`;

// Audit aksi admin.
await sql`
  CREATE TABLE IF NOT EXISTS admin_audit_logs (
    id serial PRIMARY KEY,
    admin_email varchar(160) NOT NULL,
    action varchar(80) NOT NULL,
    target_type varchar(60),
    target_id varchar(120),
    summary text,
    created_at timestamptz DEFAULT now() NOT NULL
  )
`;

// Tabel transfer sesi PWA (kompatibilitas deploy baru).
await sql`
  CREATE TABLE IF NOT EXISTS auth_transfers (
    id varchar(64) PRIMARY KEY,
    token text NOT NULL,
    next varchar(500) DEFAULT '' NOT NULL,
    expires_at timestamptz NOT NULL,
    created_at timestamptz DEFAULT now() NOT NULL
  )
`;

const indexes = [
  'CREATE INDEX IF NOT EXISTS users_session_version_idx ON users (session_version)',
  'CREATE INDEX IF NOT EXISTS info_dw_owner_email_idx ON info_dw (owner_email)',
  'CREATE INDEX IF NOT EXISTS info_dw_status_idx ON info_dw (status)',
  'CREATE INDEX IF NOT EXISTS reports_info_dw_id_idx ON reports (info_dw_id)',
  'CREATE INDEX IF NOT EXISTS reports_status_idx ON reports (status)',
  'CREATE INDEX IF NOT EXISTS product_events_created_at_idx ON product_events (created_at)',
  'CREATE INDEX IF NOT EXISTS orders_status_created_at_idx ON orders (status, created_at)',
  'CREATE INDEX IF NOT EXISTS auth_transfers_expires_at_idx ON auth_transfers (expires_at)',
  'CREATE INDEX IF NOT EXISTS oauth_states_expires_at_idx ON oauth_states (expires_at)',
  'CREATE INDEX IF NOT EXISTS checkout_locks_expires_at_idx ON checkout_locks (expires_at)',
  'CREATE INDEX IF NOT EXISTS admin_audit_logs_created_at_idx ON admin_audit_logs (created_at)',
  'CREATE INDEX IF NOT EXISTS admin_audit_logs_admin_email_idx ON admin_audit_logs (admin_email)',
];
for (const statement of indexes) {
  await sql.query(statement);
}

console.log('Migrasi selesai: kolom, tabel, dan index production hardening siap.');
