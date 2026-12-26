# dwbali.com — Info Daily Worker (DW) Bali

Portal informasi kerja harian (Daily Worker) hospitality di Bali. Pencari kerja bisa melihat Info DW aktif, memfilter per area dan posisi, lalu menghubungi pemberi Info DW lewat WhatsApp atau email setelah login dengan Google. Pemberi kerja bisa memasang Info DW lewat dashboard, dan admin memoderasi Info DW serta laporan pengguna.

## Fitur

- Halaman publik: beranda, semua Info DW, halaman per area, detail Info DW, FAQ, bantuan, tips keamanan, tentang, kontak, dan halaman legal.
- Pencarian dan filter Info DW: kata kunci, area, posisi, urutan rate, tampilan list/grid.
- Login dengan Google (OAuth 2.0 + state CSRF) dan sesi JWT HttpOnly.
- Dashboard pengguna: buat/edit Info DW (form 3 langkah, draft, unggah thumbnail), profil, avatar, hapus akun.
- Produk digital berbayar dengan pembayaran QRIS Midtrans: checkout idempoten (lock per user+produk), link unduh 24 jam, invoice PDF, webhook bertanda tangan, deteksi refund/chargeback, rekonsiliasi order pending otomatis.
- Admin (`ADMIN_EMAIL`): dasbor statistik, moderasi Info DW (setujui/tolak dengan alasan/draft/hapus), laporan pengguna, daftar user (suspend/aktif), pesanan produk (sync/refund/rekonsiliasi), audit log aksi admin, ekspor user ke Excel (XLSX), profil admin.
- Keamanan: header keamanan + CSP production, validasi origin/CSRF, rate limit global berbasis Postgres, validasi magic bytes gambar, proteksi sesi akun suspended/terhapus, pencabutan sesi server-side saat logout, state OAuth sekali pakai, escaping JSON-LD.
- SEO: meta statis dan dinamis, canonical, Open Graph, Twitter Card, JSON-LD, `robots.txt`, sitemap otomatis, `llms.txt`.
- PWA: manifest, service worker, halaman offline, navigasi bawah untuk mobile.
- Laporan Info DW dari pengguna dengan snapshot iklan.
- Operasional: health check `/api/health`, log JSON, alert webhook opsional, migrasi skema, backup/restore, cron maintenance (lihat [docs/RUNBOOK.md](docs/RUNBOOK.md)).

## Teknologi

- [Astro 7](https://astro.build) dengan adapter Node (`@astrojs/node`, mode standalone, `output: server`)
- [Neon Postgres](https://neon.com) + Drizzle ORM (`@neondatabase/serverless`)
- Google OAuth 2.0 + `jose` (JWT)
- Neon Object Storage (S3-compatible, tanda tangan SigV4 manual)
- `zod` untuk validasi, `fflate` untuk ekspor XLSX

## Menjalankan secara lokal

Butuh Node.js >= 22.23.4.

```sh
npm install
cp .env.example .env
# isi variabel di .env
npm run dev
```

Untuk menjalankan dev server di latar belakang:

```sh
npx astro dev --background --port 4321
npx astro dev status
npx astro dev logs
npx astro dev stop
```

Perintah lain:

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Jalankan dev server di `http://localhost:4321` |
| `npm run build` | Build produksi |
| `npm run preview` | Preview hasil build |
| `npm test` | Jalankan unit test (`scripts/check.mjs`) |
| `npm run test:smoke -- http://localhost:4321` | Smoke test HTTP terhadap server berjalan |
| `npm run migrate` | Migrasi kolom, tabel, dan index production hardening ke database |
| `npm run backup` | Backup data database ke `backups/*.json` (portabel, lihat runbook) |
| `npm run restore -- --file ...` | Restore backup ke database staging/baru (lihat runbook) |
| `npm run seed` | Isi data contoh Info DW (butuh `DATABASE_URL`) |
| `npm run setup:auth` | Buat tabel `auth_transfers` untuk login PWA iOS (opsional, otomatis juga dibuat saat login) |
| `npx astro check` | Cek tipe TypeScript |

## Variabel lingkungan

Salin dari `.env.example`. Jangan pernah commit file `.env` atau `.env.*` (hanya `.env.example` yang diikutsertakan).

| Variabel | Keterangan |
| --- | --- |
| `DATABASE_URL` | Connection string Postgres (Neon) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Kredensial Google OAuth |
| `SESSION_SECRET` | Kunci penandatanganan JWT sesi |
| `PUBLIC_SITE_URL` | URL situs produksi, mis. `https://dwbali.com` (di-bake saat build) |
| `ADMIN_EMAIL` | Email admin (boleh lebih dari satu, pisahkan dengan koma) |
| `MIDTRANS_SERVER_KEY`, `MIDTRANS_IS_PRODUCTION`, `MIDTRANS_SIGNATURE_SECRET_KEY` | Kredensial QRIS Midtrans (`true` untuk production, `false` untuk sandbox) |
| `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Kredensial Neon Object Storage untuk unggah gambar |
| `PUBLIC_INSTAGRAM_URL`, `PUBLIC_TIKTOK_URL`, `PUBLIC_WHATSAPP_NUMBER`, `PUBLIC_CONTACT_EMAIL` | Kontak CS di footer dan halaman kontak (di-bake saat build) |
| `CRON_SECRET` | Token header `Authorization: Bearer` untuk `/api/cron/maintenance` |
| `ALERT_WEBHOOK_URL` | Opsional: URL webhook untuk alert error kritikal |
| `BACKUP_DIR`, `BACKUP_KEEP_DAYS` | Opsional: lokasi dan retensi backup lokal (default `backups/`, 14 hari) |
| `RESTORE_DATABASE_URL` | Hanya untuk `scripts/restore.mjs` (database staging/baru) |

## Database

Skema tabel ada di `src/db/schema.ts` (`users`, `info_dw`, `reports`, `rate_limits`, `employers`, `otp_codes`, `products`, `product_events`, `orders`, `auth_transfers`, `oauth_states`, `checkout_locks`, `admin_audit_logs`). Jalankan `npm run migrate` setelah deploy untuk memastikan kolom baru (`users.session_version`, `orders.refunded_at`), tabel baru, dan index tersedia secara idempoten.

```sql
CREATE TABLE IF NOT EXISTS auth_transfers (
  id varchar(64) PRIMARY KEY,
  token text NOT NULL,
  next varchar(500) DEFAULT '' NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz DEFAULT now() NOT NULL
);
```

Tabel `rate_limits` dipakai untuk rate limit global:

```sql
CREATE TABLE IF NOT EXISTS rate_limits (
  key varchar(255) PRIMARY KEY,
  count integer NOT NULL,
  reset_at timestamptz NOT NULL
);
```

## Struktur proyek

```text
/
├── public/                 # aset statis, ikon PWA, service worker, offline.html
├── scripts/                # seed dan sanity test
├── src/
│   ├── components/         # komponen Astro (JobCard, Footer, modal, nav, dll.)
│   ├── data/               # data area, kategori, tipe Job
│   ├── db/                 # client Drizzle dan skema database
│   ├── layouts/            # Layout utama (SEO, header, footer, PWA)
│   ├── lib/                # auth, admin, validasi, rate limit, storage, dll.
│   ├── middleware.ts       # header keamanan, CSRF, rate limit, proteksi admin
│   ├── pages/              # halaman publik, dashboard, admin, API
│   └── styles/             # global.css
├── .env.example
├── astro.config.mjs
└── package.json
```

## Deploy

Build dengan `npm run build`, jalankan migrasi `npm run migrate`, lalu jalankan server Node standalone:

```sh
node ./dist/server/entry.mjs
```

Atur seluruh variabel lingkungan sebelum build. Variabel `PUBLIC_*` (mis. `PUBLIC_SITE_URL`, kontak CS) **di-bake saat build** sehingga perubahan nilainya wajib rebuild, sedangkan kode server membaca env runtime terlebih dahulu untuk variabel non-publik (`envValue`).

Jalankan cron maintenance ke `/api/cron/maintenance` dengan `CRON_SECRET`, daftarkan `/api/health` di uptime monitor, atur `ALERT_WEBHOOK_URL`, dan siapkan backup. Detail langkah deploy, cron, backup/restore, monitoring, serta penanganan insiden ada di [docs/RUNBOOK.md](docs/RUNBOOK.md).

CI GitHub Actions (`.github/workflows/ci.yml`) menjalankan `npm test`, `npx astro check`, dan `npm run build` pada setiap push/PR ke `main`.

## Lisensi

Dirilis di bawah lisensi [GNU General Public License v3.0](LICENSE) (GPL-3.0). Copyright (C) 2026 Ketut Dana / dwbali.com.
