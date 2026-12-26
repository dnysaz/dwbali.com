-- Skema lengkap database dwbali.com (PostgreSQL / Neon).
-- Dipakai oleh scripts/restore.mjs untuk menyiapkan database tujuan sebelum restore data.

CREATE TABLE IF NOT EXISTS employers (
  id serial PRIMARY KEY,
  name varchar(160) NOT NULL,
  type varchar(60) NOT NULL,
  whatsapp varchar(32),
  email varchar(160),
  verified boolean DEFAULT false NOT NULL,
  created_at timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id serial PRIMARY KEY,
  email varchar(160) NOT NULL UNIQUE,
  name varchar(160),
  picture text,
  status varchar(20) DEFAULT 'active' NOT NULL,
  session_version integer DEFAULT 0 NOT NULL,
  last_login_at timestamp,
  created_at timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS info_dw (
  id serial PRIMARY KEY,
  slug varchar(180) NOT NULL UNIQUE,
  code varchar(20) NOT NULL UNIQUE,
  title varchar(180) NOT NULL,
  category varchar(60) NOT NULL,
  area varchar(80) NOT NULL,
  address text DEFAULT '' NOT NULL,
  maps_url varchar(500) DEFAULT '' NOT NULL,
  employer_id integer REFERENCES employers(id),
  employer_name varchar(160) NOT NULL,
  employer_type varchar(60) NOT NULL,
  work_date varchar(60) NOT NULL,
  shift varchar(60) NOT NULL,
  rate integer NOT NULL,
  quota integer DEFAULT 1 NOT NULL,
  benefits jsonb DEFAULT '[]'::jsonb NOT NULL,
  requirements jsonb DEFAULT '[]'::jsonb NOT NULL,
  description text NOT NULL,
  image_key varchar(255),
  whatsapp varchar(32),
  email varchar(160),
  owner_email varchar(160),
  status varchar(20) DEFAULT 'pending' NOT NULL,
  rejection_reason text,
  verified_at timestamp,
  posted_at timestamp DEFAULT now() NOT NULL,
  view_count integer DEFAULT 0 NOT NULL
);

CREATE TABLE IF NOT EXISTS reports (
  id serial PRIMARY KEY,
  info_dw_id integer REFERENCES info_dw(id),
  job_title varchar(180),
  job_slug varchar(180),
  reporter_email varchar(160),
  reporter_name varchar(160),
  reason text NOT NULL,
  contact varchar(160),
  status varchar(20) DEFAULT 'pending' NOT NULL,
  resolution varchar(20),
  resolved_at timestamp,
  resolved_by varchar(160),
  created_at timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS products (
  id serial PRIMARY KEY,
  slug varchar(180) NOT NULL UNIQUE,
  title varchar(180) NOT NULL,
  short_desc text NOT NULL,
  description text NOT NULL,
  category varchar(60) NOT NULL,
  price integer DEFAULT 0 NOT NULL,
  original_price integer,
  format varchar(120) NOT NULL,
  features jsonb DEFAULT '[]'::jsonb NOT NULL,
  badge varchar(60),
  featured boolean DEFAULT false NOT NULL,
  icon varchar(30) DEFAULT 'file' NOT NULL,
  image text NOT NULL,
  rating integer DEFAULT 4 NOT NULL,
  review_count integer DEFAULT 0 NOT NULL,
  download_url text,
  view_count integer DEFAULT 0 NOT NULL,
  download_count integer DEFAULT 0 NOT NULL,
  status varchar(20) DEFAULT 'active' NOT NULL,
  created_at timestamp DEFAULT now() NOT NULL,
  updated_at timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS product_events (
  id serial PRIMARY KEY,
  product_id integer NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  event_type varchar(20) NOT NULL,
  created_at timestamp DEFAULT now() NOT NULL
);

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
);

CREATE TABLE IF NOT EXISTS auth_transfers (
  id varchar(64) PRIMARY KEY,
  token text NOT NULL,
  next varchar(500) DEFAULT '' NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS oauth_states (
  nonce varchar(64) PRIMARY KEY,
  expires_at timestamptz NOT NULL,
  created_at timestamptz DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS checkout_locks (
  key varchar(220) PRIMARY KEY,
  expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id serial PRIMARY KEY,
  admin_email varchar(160) NOT NULL,
  action varchar(80) NOT NULL,
  target_type varchar(60),
  target_id varchar(120),
  summary text,
  created_at timestamptz DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS rate_limits (
  key varchar(255) PRIMARY KEY,
  count integer NOT NULL,
  reset_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS otp_codes (
  id serial PRIMARY KEY,
  email varchar(160) NOT NULL,
  code varchar(8) NOT NULL,
  expires_at timestamp NOT NULL,
  used_at timestamp,
  created_at timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS users_session_version_idx ON users (session_version);
CREATE INDEX IF NOT EXISTS info_dw_owner_email_idx ON info_dw (owner_email);
CREATE INDEX IF NOT EXISTS info_dw_status_idx ON info_dw (status);
CREATE INDEX IF NOT EXISTS reports_info_dw_id_idx ON reports (info_dw_id);
CREATE INDEX IF NOT EXISTS reports_status_idx ON reports (status);
CREATE INDEX IF NOT EXISTS product_events_created_at_idx ON product_events (created_at);
CREATE INDEX IF NOT EXISTS product_events_type_created_idx ON product_events (event_type, created_at);
CREATE INDEX IF NOT EXISTS product_events_product_idx ON product_events (product_id);
CREATE INDEX IF NOT EXISTS orders_user_email_idx ON orders (user_email);
CREATE INDEX IF NOT EXISTS orders_status_idx ON orders (status);
CREATE INDEX IF NOT EXISTS orders_status_created_at_idx ON orders (status, created_at);
CREATE INDEX IF NOT EXISTS auth_transfers_expires_at_idx ON auth_transfers (expires_at);
CREATE INDEX IF NOT EXISTS oauth_states_expires_at_idx ON oauth_states (expires_at);
CREATE INDEX IF NOT EXISTS checkout_locks_expires_at_idx ON checkout_locks (expires_at);
CREATE INDEX IF NOT EXISTS admin_audit_logs_created_at_idx ON admin_audit_logs (created_at);
CREATE INDEX IF NOT EXISTS admin_audit_logs_admin_email_idx ON admin_audit_logs (admin_email);
