# TODO Perbaikan dwbali.com

## Fase 1 — Keamanan BE & Pusat Gambar (prioritas)
- [x] Wajibkan `SESSION_SECRET` (tidak boleh sign token dengan secret kosong)
- [x] Satukan semua proses gambar (upload/get/delete) ke `src/pages/api/image.ts`
- [x] Semua pemanggilan upload/get/delete gambar di FE & BE pakai `/api/image`
- [x] Legacy `/api/avatar` & `/api/job-image` hanya kompatibilitas `GET`, upload/delete ditolak (410)
- [x] Batasi akses & hapus gambar lowongan ke owner/admin + owner-scoped key
- [x] Cegah hapus gambar lama sebelum form tersimpan
- [x] Verifikasi identitas Google lewat `userinfo` + `email_verified` (tidak percaya decode `id_token` mentah)
- [x] Rate limiting dasar untuk upload, auth, dan request mengubah data + proteksi CSRF origin
- [x] Tambah header keamanan (HSTS di production, nosniff, frame-ancestors, dll.) di middleware

## Fase 2 — Validasi, Reliabilitas & Data
- [x] Validasi form Info DW memakai schema `zod`
- [x] Retry saat generate kode Info DW bentrok (race condition)
- [x] `noindex` pada halaman dashboard
- [x] Sinkronkan filter `/semua-dw` ke query URL + pagination server-side
- [x] Aktifkan alur `reports` (form laporan di detail + panel admin) agar tabel terpakai
- [x] Dokumentasikan ketergantungan `employers`/`otp_codes` vs data denormalized di `src/db/schema.ts`

## Fase 3 — FE & Maintainability
- [x] `JobCard` keyboard-friendly (native stretched link, tanpa click handler JS)
- [x] `lastmod` sitemap lebih akurat (tidak selalu `now`)
- [x] Refaktor CSS kartu/list-grid (hapus duplikasi blok mobile 2 kolom)
- [x] Audit konsistensi mobile + safety net overflow teks/URL & tap target
- [x] PWA offline fallback (`public/offline.html` + navigasi network-first di `public/sw.js`)
- [x] Tambah script `npm test` (sanity check validasi, magic bytes, rate limit, pusat upload)

## Catatan
- Semua upload gambar sekarang **wajib** lewat `POST /api/image` (`src/pages/api/image.ts`),
  dengan kompresi browser tetap di `src/lib/image.ts`.
- `putObject()`/`getObject()`/`deleteObject()` hanya dipanggil dari `src/pages/api/image.ts` (ditegakkan oleh `npm test`).
- Setiap hapus lowongan, ganti/hapus thumbnail, hapus avatar, dan hapus akun ikut menghapus objek fisik dari bucket lewat helper `removeJobImage` / `removeAvatar` / `removeAccountImages`.
- Dev server lokal di HP: `http://192.168.101.30:4321/`.
- Fitur Laporan: API `/api/report` aktif, form laporan di halaman detail Info DW (login & guest), data disimpan ke DB beserta snapshot iklan dan identitas pelapor. Panel admin `/admin/laporan` menampilkan laporan dikelompokkan per Info DW dengan layout/hero/nav/footer yang sama seperti tab admin lain, badge jumlah laporan di semua tab, dan aksi "Tandai selesai".
- Manajemen user `/admin/users`: admin selalu di atas + baris biru + kolom `Admin = True`, tombol salin email di semua area email, dan kolom `Action` (Suspend/Active) untuk user biasa. Kolom `users.status` (`active`/`suspended`) ditegakkan di middleware, `getDashboardUser`, dan callback Google; akun suspend diarahkan ke `/akun-suspend`.
- `/admin/laporan` direka ulang: satu kartu per Info DW (judul/link/kode/status + daftar pelapor & alasan tanpa judul diulang + copy email/kontak), filter `Menunggu`/`Selesai`/`Semua`, action jelas `Tolak Info DW & Tutup Laporan` (membuka modal alasan penolakan yang tersimpan ke `info_dw.rejection_reason` dan tampil di `/dashboard` pemilik), `Abaiarkan Laporan`, dan `Buka Moderasi` (`/admin/info-dw?focus=<id>` yang langsung membuka modal detail + footer aksi `Setujui`/`Tolak`/`Hapus`; tolak dari moderasi juga menutup laporan pending terkait). Kolom `reports.status`/`resolution`/`resolved_at`/`resolved_by` menyimpan penanganan; badge laporan di nav admin menghitung yang `pending` saja.
