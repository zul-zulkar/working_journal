# Jurnal Kegiatan — Bukti Dukung SKP

Aplikasi jurnaling kegiatan kerja sebagai bukti dukung laporan SKP. Single-user.
Diimplementasikan dari prototipe Claude Design (`prototype/`) sesuai brief di
[CLAUDE.md](CLAUDE.md).

## Tech stack

- **Next.js 14** (App Router) + **TypeScript** + **Tailwind CSS**
- **Google Sheets** untuk data (activities + categories) — via `googleapis`, service account
- **Vercel Blob** untuk gambar bukti dukung (CDN publik; Google Drive tetap
  didukung sebagai fallback legacy)
- Antarmuka: **Lucide** (ikon), **Radix** (menu & popover), **Motion** (animasi),
  **Recharts** (grafik; hanya dimuat di Dashboard dan Laporan)
- Deploy: **Vercel**

## Arsitektur (aturan yang dipertahankan)

- Semua kredensial (service account, token Blob) **hanya di server** (env var) —
  tidak pernah dikirim ke client.
- Client hanya memanggil API route internal (`/api/*`) — tidak pernah memanggil
  Google API langsung.
- Seluruh aplikasi & API dikunci satu kata sandi pemilik (`APP_PASSWORD`,
  `middleware.ts` + cookie sesi httpOnly bertanda tangan HMAC, 30 hari bergeser).
- Yang tetap publik tanpa login: `/share/[token]` (tampilan sama dengan aplikasi
  utama — Kalender dan Jurnal Kegiatan, dibuka di Kalender — dalam mode
  hanya-baca, membaca data live dari Sheets; server hanya mengirim kegiatan
  dalam rentang tanggal tautan, dan token ditandatangani per rentang sehingga
  rentangnya tidak bisa diubah penerima), `/demo` (contoh tampilan publik dengan
  data fiktif), `/login`, dan `/api/image/*` (gambar Drive legacy untuk laporan).
- Sinkron lintas perangkat: setiap tab memeriksa perubahan tiap 15 detik (dan
  saat tab kembali aktif). Simpan memakai revisi (`baseRev`); jika perangkat lain
  sudah menyimpan duluan, server menolak (409) dan client menggabungkan
  perubahannya per-ID (`lib/merge.ts`) lalu menyimpan ulang. Penulisan ke Sheets
  atomik (satu `batchUpdate`), jadi pembaca tak pernah melihat sheet setengah jadi.

### Peta kode

```
app/
  (app)/layout.tsx          Aplikasi pemilik (client) → memanggil /api/*; tetap terpasang
                            saat berpindah halaman
  (app)/<bagian>/page.tsx   / · /jurnal · /kalender · /laporan · /rencana-kinerja ·
                            /tautan · /pengaturan (hanya judul; isi dari JurnalApp)
  login/page.tsx            Halaman masuk (kata sandi pemilik)
  demo/page.tsx             Contoh tampilan publik (data fiktif lib/seed.ts)
  share/[token]/page.tsx    Tampilan publik read-only (JurnalApp mode `shared`)
  api/
    auth/login · logout     POST → set / hapus cookie sesi
    data/route.ts           GET (baca semua + rev; ?since=rev) · PUT (simpan, cek baseRev → 409)
    upload/route.ts         POST multipart → simpan gambar / notulen PDF (Blob / Drive fallback)
    image/[id]/route.ts     GET → proxy stream gambar Drive legacy (publik)
    export/route.ts         GET → unduh seluruh data sebagai Excel (.xlsx)
    template/route.ts       GET → unduh template Excel kosong (+ contoh & petunjuk)
    import/route.ts         POST → impor .xlsx, gabung ke data, simpan ke Sheets
    share/route.ts          POST → buat token Bagikan bertanda tangan (server-only secret)
    shares/route.ts         GET daftar tautan · POST catat tautan · PATCH cabut / aktifkan lagi
components/
  JurnalApp.tsx             Pengendali: state, sinkron, simpan/hapus/urungkan, draf, navigasi, share
                            (prop `shared` = mode hanya-baca untuk /share & /demo)
  types.ts                  `Actions`: semua yang boleh dipanggil tampilan ke pengendali
  shell/                    Sidebar, topbar, tab bawah (ponsel), kerangka muat, galat muat
  dashboard/ · reports/     Dashboard; Laporan & Analitik
  journal/                  Tabel/daftar/galeri, filter, detail, form kegiatan
  calendar/                 Bulan/minggu/hari dan panel tanggal
  manage/                   Rencana Kinerja & Periode, Tautan, panel Bagikan, Pengaturan
  charts/                   Kartu grafik, tren, batang peringkat, KPI
  ui/                       Tombol, kartu, menu, popover, dialog, toast, pemilih rentang
  Motion.tsx                Animasi: Presence (animasi keluar), sheet tarik-tutup, segmented, tema
  LoginForm.tsx             Form masuk
  ReportView.tsx            Laporan ringkas siap cetak (tombol "Versi Cetak" di panel Bagikan)
  Lightbox.tsx              Penampil gambar
lib/
  google.ts                 Auth service account + OAuth Drive (server-only, lazy)
  sheets.ts                 Baca/tulis Google Sheets (+ seed data awal)
  storage.ts                Simpan gambar: Vercel Blob, fallback Google Drive
  drive.ts                  Unggah & stream gambar Google Drive (legacy)
  excel.ts                  Ekspor/impor Excel (.xlsx) + template (server-only)
  report.ts                 buildReport() (isomorphic)
  shareToken.ts             codec token share (HMAC, server-only)
  session.ts                Sesi pemilik (HMAC, Web Crypto — dipakai middleware & API)
  merge.ts                  Penggabungan 3 arah saat dua perangkat menyimpan bersamaan
  analytics.ts              Semua angka dashboard & laporan (murni, dihitung dari data jurnal)
  filters.ts                Filter, urutan, halaman untuk Jurnal
  calendar.ts               Tata letak kalender bulan dan jam
  nav.ts · prefs.ts · draft.ts   Rute bagian; preferensi dan draf per perangkat (localStorage)
  enrich.ts / format.ts     View-model & util tanggal (aman di server + client)
scripts/dev-mock/           Google Sheets & Drive tiruan untuk `npm run dev:mock`
tests/                      Uji unit (analitik, filter, kalender, bot Kinerja Pegawai)
```

### Skema data (Google Sheets)

Satu spreadsheet, lima tab (tab yang belum ada dibuat otomatis):

- **Categories** (Rencana Kinerja) — `id | name | color | groupId`
- **Groups** (Periode) — `id | name | startDate | endDate`
- **Activities** — `id | categoryId | startDate | endDate | startTime | endTime | title | capaian | evidence`
  - `evidence` disimpan sebagai JSON di satu sel. Gambar baru menyimpan `url`
    (CDN Vercel Blob); gambar lama menyimpan `fileId` Drive dan tetap dirender
    lewat `/api/image/[fileId]`. Link menyimpan `url`; link notulen rapat
    bertanda `notulen: true`.
- **Details** — `id | uraian | jumlahCapaian`
  - Isian opsional, satu baris per kegiatan yang mengisinya, dipasangkan lewat
    `id` kegiatan (bukan kolom tambahan di Activities) supaya versi aplikasi lama
    yang masih terbuka tidak bisa menukar isinya.
- **Shares** (tautan Bagikan) — `id | token | title | from | to | createdAt | revokedAt`
  - Bukan bagian dokumen jurnal (simpan biasa tidak menyentuh tab ini). Baris
    tidak dihapus; mencabut tautan mengisi `revokedAt`, dan `/share/[token]`
    menolak token yang dicabut.

Pada run pertama (tab belum ada), aplikasi membuat tab dan mengisi contoh data
(lihat `lib/seed.ts`). Sheet yang sudah ada tidak pernah diisi ulang contoh data.

## Setup

### 1. Google Cloud (untuk Sheets saja)

1. Buat project di [Google Cloud Console](https://console.cloud.google.com/),
   aktifkan **Google Sheets API**.
2. Buat **Service Account**, lalu buat **key** JSON.
3. Buat **Spreadsheet** baru → **Share** ke email service account (Editor).
   Catat `SHEET_ID`.

### 2. Vercel Blob (untuk gambar)

1. Buat project di [Vercel](https://vercel.com) (bisa sebelum deploy —
   `vercel link` dari folder project).
2. Di dashboard project → **Storage** → **Create** → **Blob** (akses **Public**),
   lalu di halaman store → tab **Projects** → **Connect to Project**. Centang
   **Development** juga kalau mau dipakai di laptop.
3. Vercel menambahkan `BLOB_STORE_ID` ke project, dan di setiap deployment
   menyuntikkan token OIDC (`VERCEL_OIDC_TOKEN`) yang berputar otomatis —
   tidak ada token yang perlu disalin. (Store lama mungkin masih memakai
   `BLOB_READ_WRITE_TOKEN`; itu juga tetap didukung.)
4. Untuk dev lokal (sekali saja), dari folder project:

   ```bash
   npm i -g vercel
   vercel login
   vercel link
   vercel env pull .env.development.local
   ```

   Perintah terakhir menulis `BLOB_STORE_ID` + `VERCEL_OIDC_TOKEN` ke berkas
   **terpisah** (tidak menimpa `.env.local`) yang ikut dibaca `npm run dev`.
   Token berlaku 12 jam dan diperbarui otomatis oleh SDK lewat login Vercel CLI.

### 3. Environment

```bash
cp .env.local.example .env.local
# isi GOOGLE_SHEET_ID dan kredensial service account (Blob: lihat langkah 2)
# isi APP_PASSWORD (kata sandi pemilik untuk membuka aplikasi)
# lalu isi SHARE_TOKEN_SECRET (wajib untuk fitur Bagikan):
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 4. Jalankan

```bash
npm install
npm run dev        # http://localhost:3000
```

Perintah lain:

```bash
npm run dev:mock   # aplikasi lengkap dengan data tiruan → http://localhost:3100 (kata sandi: uji)
npm test           # uji unit
npm run build      # build produksi
npm run typecheck  # cek TypeScript
```

`npm run dev` membaca dan **menulis** ke spreadsheet di `.env.local`. Untuk mencoba
menyimpan, menghapus, atau mengimpor tanpa menyentuh data asli, pakai
`npm run dev:mock`: semua panggilan ke Google dibelokkan ke server lokal di memori
dan kembali ke data contoh setiap kali dijalankan.

## Deploy ke Vercel

1. Push repo ke GitHub, lalu **Import** di Vercel (framework terdeteksi
   otomatis sebagai Next.js — tanpa konfigurasi tambahan).
2. Hubungkan **Blob store** ke project (store → **Projects** → **Connect to
   Project**) — `BLOB_STORE_ID` dan token OIDC terpasang otomatis.
3. Set env var: `GOOGLE_SHEET_ID` dan `GOOGLE_SERVICE_ACCOUNT_JSON` (gunakan
   bentuk **base64** agar aman dari masalah newline: `base64 -w0 service-account.json`),
   `SHARE_TOKEN_SECRET`, dan **`APP_PASSWORD`** — tanpa `APP_PASSWORD` aplikasi
   tetap terkunci (gagal-tertutup) dan halaman masuk menampilkan peringatan.
   Tanpa `SHARE_TOKEN_SECRET` tombol **Bagikan** tidak bisa membuat tautan (panel
   menampilkan pesan error-nya). Setelah menambah/mengubah env var di Vercel,
   **Redeploy** — nilai baru baru terbaca oleh deployment berikutnya.
4. Deploy. Plan **Hobby** (gratis) cukup: aplikasi single-user, API route
   berjalan sebagai serverless function, gambar dilayani dari CDN Blob.

## Lampiran: fallback Google Drive (legacy)

Jika `BLOB_STORE_ID` dan `BLOB_READ_WRITE_TOKEN` sama-sama kosong, upload
gambar jatuh ke Google Drive.
Service account **tidak punya kuota penyimpanan**, jadi jalur ini butuh OAuth
sebagai akun Google kamu sendiri:

1. Aktifkan **Google Drive API**, buat **OAuth Client ID** (tipe **Web
   application**), tambahkan `http://localhost:53682` sebagai redirect URI.
2. Isi `GOOGLE_DRIVE_FOLDER_ID`, `GOOGLE_OAUTH_CLIENT_ID`,
   `GOOGLE_OAUTH_CLIENT_SECRET` di `.env.local`, lalu jalankan
   `npm run get-drive-token` dan tempel refresh token yang tercetak.

Catatan: refresh token dari OAuth consent screen berstatus **Testing**
kedaluwarsa tiap 7 hari — publish ke Production bila ingin dipakai jangka
panjang. Gambar lama yang masih menyimpan `fileId` Drive tetap tampil lewat
proxy `/api/image/[fileId]` selama kredensial di atas tersedia.

## Halaman

- **Dashboard** — ringkasan periode berjalan (rentangnya bisa diganti), tren,
  minggu ini, sebaran rencana kinerja, kegiatan terakhir. Kolom di atas langsung
  membuka form dengan judul yang diketik.
- **Jurnal Kegiatan** — tabel, daftar, atau galeri dengan pencarian, filter
  (rencana kinerja, tanggal, kelengkapan), urutan, dan halaman. "Kelengkapan"
  dihitung dari isian: lengkap berarti ada bukti dukung dan jam yang sah.
- **Kalender** — bulan, minggu, hari. Ketuk tanggal untuk melihat isinya.
- **Laporan & Analitik** — angka per rentang dengan pembanding periode
  sebelumnya; ekspor CSV/Excel, versi cetak, dan bagikan rentang yang sama.

Jam hanya dihitung dari kegiatan yang jam mulai dan selesainya terisi dan
selesainya setelah mulai; kegiatan beberapa hari dihitung jamnya untuk tiap hari.

Pintasan: `N` kegiatan baru, `/` cari, `←` `→` berpindah di kalender,
`Ctrl`/`⌘` + `Enter` simpan, `Esc` tutup. Form yang ditutup sebelum disimpan
menjadi draf di perangkat itu dan ditawarkan lagi saat form dibuka.

## Rencana Kinerja & Tautan Bagikan

- **Rencana Kinerja** — semua RK per periode (periode berjalan ditandai) dengan
  jumlah kegiatan, jumlah bukti dukung, dan tanggal kegiatan terakhir. Ketuk
  satu RK untuk membuka jurnal yang terfilter ke RK itu; periode dan RK
  ditambah, diubah, dan dihapus di halaman yang sama.
- **Tautan Bagikan** — tautan yang pernah disalin atau dibuka dari panel
  **Bagikan** (tercatat otomatis di tab `Shares`). Tiap tautan bisa disalin,
  dibuka, atau **dicabut** — penerima lalu melihat "Tautan sudah dicabut".
  Tautan yang dicabut bisa diaktifkan lagi (menyalin tautan yang sama dari
  panel Bagikan juga mengaktifkannya lagi). Tautan yang dibuat sebelum fitur ini
  ada tidak tercatat dan tetap berlaku.

## Ekspor / impor Excel

Dari halaman **Pengaturan** (ekspor juga ada di Jurnal dan Laporan):

- **Ekspor Excel** — unduh seluruh data (sheet `Kegiatan` + `Rencana
  Kinerja`). Bisa diedit di Excel/Google Sheets lalu diimpor kembali.
- **Template** — file kosong berisi sheet `Petunjuk`, contoh baris,
  dan dropdown pemilihan rencana kinerja. Cocok untuk input massal.
- **Impor** — impor bersifat **menggabungkan**: baris dengan `ID`
  yang cocok memperbarui kegiatan lama, baris tanpa `ID` ditambahkan sebagai
  kegiatan baru, dan kegiatan yang tidak ada di file **tidak dihapus**. Nama
  rencana kinerja baru otomatis dibuat.

Gambar bukti dukung dikelola langsung di aplikasi (tempel/upload), bukan lewat
Excel; kolom gambar pada file ekspor hanya untuk round-trip dan diisi otomatis.

## Input otomatis ke KipApp dan Kinerja Pegawai

Folder [`kipapp-extension/`](kipapp-extension/README.md) berisi ekstensi Chrome
yang mengirim kegiatan Jurnal ke KipApp (Pelaksanaan Kinerja) per periode SKP,
memakai sesi KipApp yang sudah login di Chrome dan data dari `/api/data`.
Ekstensi yang sama mengisi aplikasi **Kinerja Pegawai** (Google Apps Script) per
rentang tanggal, beserta foto bukti dukungnya. Cara pasang ada di README folder
tersebut.

## Catatan

- Tema (terang/gelap), view aktif, dan urutan disimpan di `localStorage` (preferensi
  UI); data kegiatan & kategori disimpan di Google Sheets.
- Gambar dikompresi di sisi client (maks. 1280 px, JPEG) sebelum diunggah;
  tempel langsung dari clipboard dengan Ctrl / ⌘ + V saat editor terbuka.
- Pemilihan rencana kinerja di editor menggunakan searchable select (ketik untuk
  mencari); tampilan gambar (lightbox) bisa ditutup dengan mengetuk area di luar
  gambar — praktis di mobile.
- Prototipe asli ada di `prototype/` sebagai referensi visual — jangan diubah.
