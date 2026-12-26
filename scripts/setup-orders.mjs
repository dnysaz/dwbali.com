// Buat tabel orders untuk pembelian produk (Midtrans QRIS).
// Jalankan: npm run seed:orders
import { config } from 'dotenv';
import { neon } from '@neondatabase/serverless';

config({ path: '.env.local' });
config();

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL belum diset.');
  process.exit(1);
}

const sql = neon(process.env.DATABASE_URL);

await sql`
  CREATE TABLE IF NOT EXISTS orders (
    id serial PRIMARY KEY,
    order_id varchar(80) NOT NULL UNIQUE,
    user_email varchar(160) NOT NULL,
    product_id integer NOT NULL,
    product_slug varchar(180) NOT NULL,
    product_title varchar(180) NOT NULL,
    amount integer NOT NULL,
    status varchar(20) DEFAULT 'pending' NOT NULL,
    payment_type varchar(20) DEFAULT 'qris' NOT NULL,
    transaction_id varchar(80),
    qr_url text,
    snap_token text,
    expires_at timestamptz,
    paid_at timestamptz,
    refunded_at timestamptz,
    download_expires_at timestamptz,
    created_at timestamptz DEFAULT now() NOT NULL,
    updated_at timestamptz DEFAULT now() NOT NULL
  )
`;

// Tabel lama bisa belum punya kolom refunded_at.
await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS refunded_at timestamptz`;
await sql`ALTER TABLE orders ADD COLUMN IF NOT EXISTS snap_token text`;

// Kunci idempotensi checkout (cegah dua tagihan untuk produk yang sama).
await sql`
  CREATE TABLE IF NOT EXISTS checkout_locks (
    key varchar(220) PRIMARY KEY,
    expires_at timestamptz NOT NULL
  )
`;

await sql`CREATE INDEX IF NOT EXISTS orders_user_email_idx ON orders (user_email)`;
await sql`CREATE INDEX IF NOT EXISTS orders_status_idx ON orders (status)`;
await sql`CREATE INDEX IF NOT EXISTS orders_status_created_at_idx ON orders (status, created_at)`;
await sql`CREATE INDEX IF NOT EXISTS checkout_locks_expires_at_idx ON checkout_locks (expires_at)`;

const rows = await sql`SELECT count(*)::int AS total FROM orders`;
console.log(`Tabel orders siap. Total order di DB: ${rows[0]?.total ?? 0}.`);
