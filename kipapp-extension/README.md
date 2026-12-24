# Jurnal → KipApp & Kinerja Pegawai (ekstensi Chrome)

Satu ekstensi, dua tujuan. Bagian ini sampai **Berkas** membahas KipApp; bot untuk
aplikasi Kinerja Pegawai ada di [bagian tersendiri](#kinerja-pegawai-google-apps-script).

Bot untuk menginput otomatis kegiatan dari **Jurnal Kinerja** ke
**KipApp → Pelaksanaan Kinerja → Pelaksanaan** (`kipapp.bps.go.id/#/pelaksanaan-aksi`).

Panel muncul langsung di halaman KipApp (tombol **Jurnal → KipApp** di pojok
kanan bawah). Alurnya: pilih tahun & **periode SKP**, cek pemasangan Rencana Kinerja,
tinjau daftar kegiatan, lalu kirim.

## Kenapa ekstensi (bukan GUI desktop / web)

- KipApp memakai token sesi (`X-Auth`) yang hanya ada di tab KipApp yang sudah
  login. Ekstensi berjalan di tab itu dan memakai token yang sama, jadi tidak perlu
  menyimpan kata sandi SSO BPS di mana pun.
- Web Jurnal (Vercel) tidak bisa memanggil API KipApp langsung (CORS + tidak punya
  token). Server harus memegang kredensial KipApp, dan itu melanggar aturan
  arsitektur proyek.
- GUI desktop (Python/Selenium) perlu login ulang SSO dan instalasi tambahan, dan
  mudah rusak bila tampilan KipApp berubah.

## Pasang

1. Buka `chrome://extensions`, nyalakan **Developer mode** (kanan atas).
2. Klik **Load unpacked** dan pilih folder `kipapp-extension/` ini.
3. Halaman **Pengaturan** ekstensi terbuka lewat *Details → Extension options*
   (atau klik **Atur URL Jurnal** dari panel). Isi URL Jurnal Kinerja, misalnya
   `https://jurnal-kamu.vercel.app`, lalu klik **Simpan & uji koneksi** dan
   izinkan akses ke domain tersebut.
4. Pastikan sudah login di Jurnal Kinerja pada Chrome yang sama.
5. Buka/muat ulang (F5) tab KipApp **Pelaksanaan Kinerja → Pelaksanaan**.

Setelah mengubah file di folder ini, klik ikon ↻ ekstensi di `chrome://extensions`,
lalu muat ulang tab KipApp.

## Pemetaan data

| Jurnal Kinerja | KipApp (`POST /api/v1/kegiatan`) |
|---|---|
| Rencana Kinerja (kategori) | `rkid`. Dipasangkan otomatis dari kemiripan nama; pilihan manual diingat antar periode |
| `startDate` | `tanggal` |
| `endDate` (bila lebih dari 1 hari) | `tanggalselesai`, dipotong di akhir periode SKP |
| `startTime` / `endTime` (bila keduanya terisi) | `jammulai` / `jamselesai` |
| `title` | `kegiatan` (minimal 10 karakter, aturan KipApp) |
| `capaian` | `capaian` (wajib) |
| bukti | `datadukung`, lihat opsi di bawah |
| — | `progres` = 100, `iscapaianskp` sesuai centang "Masukkan ke capaian SKP" |

Yang diambil hanya kegiatan dengan tanggal mulai di dalam periode SKP terpilih.

**Data dukung** (pilih di panel):

- *Otomatis* (bawaan): kegiatan dengan tepat 1 bukti memakai link bukti itu.
  Kegiatan tanpa bukti atau dengan banyak bukti memakai **link laporan Jurnal**
  (`/share/<token>` untuk tanggal kegiatan, publik dan read-only).
- *Selalu link laporan Jurnal*, *Link bukti pertama saja*, *Satu link tetap*
  (misalnya `s.bps.go.id/...` per triwulan), atau *Kosongkan*.

Link laporan Jurnal dibuat saat **Kirim** (satu link per tanggal) dan dicatat di
**Daftar Tautan** Jurnal, jadi bisa dilihat dan dicabut dari sana. Link yang sudah
dicabut tidak diaktifkan lagi oleh ekstensi: kegiatan pada tanggal itu gagal dengan
pesan "sudah dicabut". Aktifkan lagi link-nya di Jurnal, atau pilih opsi data
dukung lain.

## Pengaman

- **Tidak menggandakan kegiatan:** sebelum mengirim, daftar kegiatan KipApp untuk
  SKP itu dimuat ulang. Kegiatan dengan tanggal dan teks yang sama ditandai
  *sudah ada* dan dilewati.
- Kegiatan yang tidak lolos validasi (RK belum dipasangkan, kegiatan < 10
  karakter, capaian kosong, duplikat di Jurnal) masuk tab **Perlu perbaikan** dan
  tidak ikut terkirim. Perbaiki di Jurnal, lalu klik **Muat ulang**.
- **Simulasi** menampilkan JSON yang akan dikirim tanpa mengirim apa pun.
- Pengiriman berjalan satu per satu (jeda ±0,35 detik) dan bisa **Hentikan**
  kapan saja. Bila sesi KipApp habis (401), pengiriman berhenti.
- Token KipApp tidak pernah keluar dari tab KipApp (`bridge.js`). Bridge hanya
  mengizinkan endpoint `GET /tahun`, `GET /skp`, `GET /skp/rk`, `GET /kegiatan`,
  dan `POST /kegiatan`.
- Bot hanya **menambah** kegiatan. Mengirim kegiatan untuk dinilai, mengedit, atau
  menghapus tetap dilakukan manual di KipApp.

## Kinerja Pegawai (Google Apps Script)

Mengisikan kegiatan Jurnal ke aplikasi **Kinerja Pegawai** BPS Kabupaten Buleleng
(`script.google.com/macros/…/exec`), beserta foto dan notulennya.

1. Muat ulang ekstensi (↻ di `chrome://extensions`). Karena izinnya bertambah,
   Chrome bisa meminta ekstensi diaktifkan lagi.
2. Buka aplikasinya, masuk, lalu klik **Jurnal → Kinerja Pegawai** di bawah layar.
3. Atur tanggal (bawaan 1 Oktober – 18 November 2026) dan cek pasangan Rencana Kinerja.
4. Tinjau daftarnya, klik **Kirim**, lalu **Ya, kirim**.

| Jurnal | Kinerja Pegawai |
|---|---|
| `startDate`–`endDate` | satu baris per hari; Sabtu/Minggu di tengah rentang dilewati (bisa dimatikan), kecuali rentangnya memang mulai/berakhir di hari itu |
| `startTime` / `endTime` | kelipatan 15 menit (mulai dibulatkan ke bawah, selesai ke atas); jam selesai yang tidak setelah jam mulai dikosongkan |
| Rencana Kinerja | dipasangkan dari kemiripan nama; tanpa padanan memakai nama dari Jurnal |
| `title`, `capaian`, `uraian`, `jumlahCapaian` | isian yang sama; tautan bukti ditambahkan di akhir Uraian |
| gambar | maksimal 5 foto, dikecilkan oleh aplikasinya sendiri; hari kedua dst. memakai foto yang sudah terunggah |
| notulen PDF | Notulen rapat |

- Hari yang sudah berisi kegiatan bernama sama dilewati, dan daftarnya dibaca ulang
  sesaat sebelum kirim. Jadi pengiriman yang terputus aman dilanjutkan.
- Bot hanya menambah; tidak ada operasi ubah atau hapus. Token sesi aplikasi tidak
  dibaca (`kinerja/bridge.js` memanggil fungsi `api()` milik halaman).
- Notulen terkirim sebagai PDF bila berkasnya tersimpan di Jurnal. Notulen berupa
  link lain (misalnya Google Drive) ditulis sebagai tautan di Uraian.

## Berkas

```
manifest.json   MV3: content script di kipapp.bps.go.id dan *.googleusercontent.com
bridge.js       MAIN world: tangkap X-Auth & pegawaiid, jalankan panggilan API yang diizinkan
core.js         logika murni: pemasangan RK, validasi, payload (bisa diuji dengan Node)
panel.js        UI panel (Shadow DOM) + alur kirim
ui.js           pembuat elemen & gaya panel, dipakai kedua bot
kinerja/        bot Kinerja Pegawai: bridge.js · core.js · panel.js (susunan yang sama)
background.js   ambil /api/data & buat link /api/share dari Jurnal (pakai cookie login Jurnal)
options.html/js pengaturan URL Jurnal + izin host
icons/          ikon ekstensi
```

## Kalau ada masalah

- **"Sesi KipApp belum terbaca"**: muat ulang tab KipApp (F5). Token dibaca saat
  KipApp memanggil API-nya sendiri ketika halaman dimuat.
- **"ID pegawai belum terbaca"**: buka menu *Pelaksanaan Kinerja → Pelaksanaan*,
  lalu klik **Coba lagi**.
- **"Belum masuk ke Jurnal Kinerja"**: klik **Masuk ke Jurnal**, login, biarkan tab
  Jurnal terbuka, lalu klik **Coba lagi**. Bila Chrome tidak mengirim cookie Jurnal
  dari ekstensi, data diambil lewat tab Jurnal yang terbuka itu.
- KipApp menolak satu kegiatan: pesan dari server tampil di baris kegiatan tersebut
  (tab **Baru**). Kegiatan lain tetap dikirim.
