# Runbook Operasional & Production Hardening — dwbali.com

Dokumen ini melengkapi `README.md` untuk operasi produksi: deploy, migrasi, cron, backup/restore, monitoring, dan penanganan insiden.

## 1. Checklist konfigurasi production

### Wajib
- `DATABASE_URL`: connection string Neon Postgres (gunakan direct/pooled sesuai rekomendasi Neon untuk serverless HTTP).
- `SESSION_SECRET`: minimal 32 karakter acak; dipakai untuk JWT sesi dan state OAuth.
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`: OAuth client Google dengan Authorized redirect URI `https://<domain>/api/auth/google/callback`.
- `ADMIN_EMAIL`: email admin (boleh dipisahkan koma).
- `PUBLIC_SITE_URL`: domain final, misal `https://dwbali.com`. **Variabel `PUBLIC_*` di-bake saat build**, jadi harus diisi sebelum `npm run build` lalu rebuild saat berubah.
- `MIDTRANS_SERVER_KEY`, `MIDTRANS_IS_PRODUCTION=true` (produksi) atau `false` (sandbox).
- `MIDTRANS_SIGNATURE_SECRET_KEY`: opsional; disarankan diisi agar verifikasi webhook memakai Signature Secret Key.
- `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`: Neon Object Storage.
- `PUBLIC_WHATSAPP_NUMBER`, `PUBLIC_CONTACT_EMAIL`, `PUBLIC_INSTAGRAM_URL`, `PUBLIC_TIKTOK_URL`: isi nilai asli, jangan `#`.

### Opsional tetapi disarankan
- `CRON_SECRET`: token untuk `/api/cron/maintenance` (tanpa ini endpoint 404).
- `ALERT_WEBHOOK_URL`: webhook Slack/Discord/custom untuk alert error kritikal.
- `BACKUP_DIR` (default `backups/`), `BACKUP_KEEP_DAYS` (default 14).
- `RESTORE_DATABASE_URL`: hanya untuk `scripts/restore.mjs` ke staging.

### Konfigurasi Midtrans
1. Dashboard Midtrans > Settings > Configuration: isi Payment Notification URL `https://<domain>/api/midtrans/notification`.
2. Pastikan Server Key production sesuai environment (`MIDTRANS_IS_PRODUCTION=true`).
3. Uji transaksi nyata: checkout → scan QRIS → bayar → webhook `settlement` masuk → order `paid` → unduh produk → invoice.
4. Refund/chargeback: lakukan refund di dashboard Midtrans, lalu admin klik **Sinkronkan** di `/admin/orders` atau tandai Refund/Chargeback manual.

## 2. Deploy

```sh
npm ci
npm run migrate      # idempoten: kolom, tabel, index hardening
npm run build        # pastikan env PUBLIC_* sudah benar sebelum langkah ini
# restart proses Node standalone, mis.:
node ./dist/server/entry.mjs
```

Verifikasi setelah deploy:

```sh
npm run test:smoke -- https://<domain>
curl -fsS https://<domain>/api/health
```

Pastikan `Content-Security-Policy` production aktif (cek header respons di browser/devtools) dan login Google, dashboard, checkout, serta PWA iOS tetap berjalan.

## 3. Cron maintenance

Endpoint `/api/cron/maintenance` (GET/POST, header `Authorization: Bearer <CRON_SECRET>` atau `X-Cron-Secret`) menjalankan:
- Rekonsiliasi order `pending` dengan Midtrans (termasuk menandai expired bila sudah lewat > 1 jam dan Midtrans tidak bisa dihubungi).
- Hapus `oauth_states`, `rate_limits`, `checkout_locks`, `auth_transfers` yang kedaluwarsa.
- Hapus `product_events` lebih dari 180 hari.

Contoh crontab (setiap 15 menit):

```cron
*/15 * * * * curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://<domain>/api/cron/maintenance >/dev/null
```

Bisa juga dijalankan manual dari admin: tombol **Sinkronkan Pending** di `/admin/orders`.

## 4. Backup dan restore

Neon menyediakan Point-in-Time Restore; backup lokal tetap dibuat sebagai lapisan tambahan.

```sh
npm run backup
# menghasilkan backups/dwbali-YYYYMMDDTHHMMSS.json (ekspor tabel + rowCounts)
node scripts/restore.mjs --file backups/dwbali-XXXX.json --check   # verifikasi arsip
```

Format backup JSON portabel (`dwbali-json-backup-v1`) agar tidak terikat versi `pg_dump`/`pg_restore`. Skema target disiapkan otomatis oleh `scripts/restore.mjs` dari `scripts/schema.sql` (idempoten).

Uji restore wajib ke database **terpisah** (staging/baru), bukan database production yang sedang aktif:

```sh
RESTORE_DATABASE_URL="postgres://user:pass@host:5432/staging" \
  node scripts/restore.mjs --file backups/dwbali-XXXX.json --yes
```

Setelah restore, verifikasi:
- jumlah baris tabel utama (`users`, `info_dw`, `products`, `orders`, `reports`),
- login Google di staging (redirect URI staging harus terdaftar),
- halaman produk/checkout (gunakan Midtrans sandbox di staging),
- `npm run migrate` jika arsip lebih lama dari skema terbaru.

Simpan backup di luar server (object storage/offsite) dan lakukan uji restore berkala (mis. bulanan).

## 5. Monitoring dan alerting

- **Health check**: `GET /api/health` → `200 {"ok":true,"db":"ok"}`; `503` jika database bermasalah. Daftarkan di uptime monitor eksternal.
- **Log terstruktur JSON**: field `ts`, `level`, `event`, `...context`. Event penting:
  - `midtrans.webhook_update_failed` (gagal update order; juga memicu alert webhook),
  - `midtrans.webhook_invalid_signature`, `midtrans.webhook_amount_mismatch`,
  - `cron.maintenance_failed` (memicu alert webhook),
  - `maintenance.completed`,
  - `health.db_failed`.
- **Alert webhook**: set `ALERT_WEBHOOK_URL` agar event kritikal dikirim otomatis.
- **Indikator manual**: halaman `/admin` (pendapatan, produk), `/admin/orders` (pesanan pending/refund), `/admin/audit` (jejak aksi admin).

## 6. Penanganan insiden

### Pembayaran lunas tapi order masih pending
1. Buka `/admin/orders`, klik tombol sinkronisasi pada order, atau jalankan rekonsiliasi.
2. Cek log atau dashboard Midtrans: pastikan signature valid, nominal cocok, dan status transaksi `settlement`.
3. Jika webhook tidak masuk, cek Notification URL Midtrans dan akses jaringan masuk ke `/api/midtrans/notification`.
4. Perintah `curl` cron juga akan merekonsiliasi order pending.

### Midtrans down / error charge
- Pengguna akan menerima pesan gagal dan order pending dibersihkan; lock checkout kedaluwarsa otomatis (60 detik).
- Cek status layanan Midtrans dan kredensial (`MIDTRANS_SERVER_KEY`, `MIDTRANS_IS_PRODUCTION`).
- Jangan menandai order `paid` manual tanpa verifikasi di dashboard Midtrans.

### Database down
- `/api/health` mengembalikan 503, log mencatat `health.db_failed`.
- Cek status Neon, kuota, dan `DATABASE_URL`. Untuk insiden data, restore dari backup/PITR ke database baru lalu arahkan `DATABASE_URL` setelah verifikasi.

### Object storage bermasalah
- Upload gambar gagal dengan pesan error; gambar lama tetap tersaji jika bucket tersedia.
- Cek kunci AWS, endpoint, region, dan izin bucket.

### OAuth gagal / state invalid
- State OAuth berlaku 10 menit dan sekali pakai. Minta pengguna mengulang login dari awal.
- Cek redirect URI Google, `SESSION_SECRET` tidak berubah, dan waktu server (NTP).
- Logout menaikkan `session_version`; JWT lama otomatis tidak berlaku walau masih tersimpan.

### Kebocoran secret
- Rotasi `SESSION_SECRET` (semua sesi logout), `MIDTRANS_SERVER_KEY`/`MIDTRANS_SIGNATURE_SECRET_KEY`, `GOOGLE_CLIENT_SECRET`, kredensial storage, `CRON_SECRET`, dan `ADMIN_EMAIL` bila perlu.
- Perbarui notification URL/signature di Midtrans bila kunci berubah, lalu redeploy.

## 7. Batasan yang masih perlu ditangani manual

- File produk berbayar masih berupa link/path; gunakan object storage privat + streaming via API bila ingin mencegah link dibagikan.
- Uji transaksi QRIS production end-to-end dan uji restore ke staging harus dilakukan dengan kredensial asli.
- Audit aksesibilitas, Lighthouse, dan uji beban dasar belum otomatis di CI.
- CSP memakai `'unsafe-inline'` untuk script/style karena halaman memakai inline style dan script; dapat diperketat bertahap dengan nonce/hash.
