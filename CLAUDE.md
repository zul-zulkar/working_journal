# Jurnal Kinerja — project brief

Aplikasi jurnaling kegiatan kerja sebagai bukti dukung laporan SKP. Single-user.

## Tech stack
Next.js 14+ (App Router), TypeScript, Tailwind CSS. Data via Google Sheets
(googleapis, service account). Gambar via Vercel Blob (CDN publik); Google Drive
hanya fallback legacy untuk data lama. Deploy: Vercel.

## Aturan arsitektur — jangan dilanggar
- Kredensial (service account, token Blob) CUMA di server (env var), tidak pernah ke client.
- Client fetch lewat API routes internal (/api/*) — tidak pernah panggil Google API langsung.
- /share/[token] harus bisa diakses publik tanpa login.

## Desain
Referensi visual ada di /prototype (hasil Claude Design). Pertahankan warna,
spacing, komponen yang sudah ada — jangan redesign dari nol kecuali diminta.

Token warna, radius, dan tipografi: `app/globals.css` + `tailwind.config.ts`;
komponen dasar: `components/ui/`. Pakai itu, jangan nilai lepas.

## Menjalankan & menguji
- `.env.local` menunjuk ke spreadsheet PRODUKSI yang sedang dipakai. Jangan uji
  simpan/hapus/impor lewat `npm run dev`; pakai `npm run dev:mock` (port 3100,
  kata sandi `uji`, Google tiruan di memori; preview: konfigurasi `mock`).
- `npm test` (analitik, filter, kalender), `npm run typecheck`. ESLint tidak dikonfigurasi.
- Jangan `next build` saat dev server hidup: keduanya memakai `.next`.

## Peta kode (graphify) — pakai ini dulu, hemat token
Graf kode ada di `graphify-out/` (lokal, tidak di-commit). Sebelum membaca berkas
besar (`components/JurnalApp.tsx` ±1.750 baris), tanyakan ke graf lalu baca
hanya baris yang perlu:

```bash
export PATH="$HOME/.local/bin:$PATH"
graphify outline components/JurnalApp.tsx   # simbol + nomor baris
graphify def commitData                     # lokasi definisi
graphify callers buildReport                # siapa yang memanggil
graphify query "bagaimana konflik 409 digabung"
graphify update .                           # setelah mengubah kode (~12 dtk, tanpa LLM)
```

Belum terpasang: `uv tool install graphifyy`, lalu `graphify update .`.
Peta folder dan alur data: README.md bagian "Peta kode".

## Skema data
Lihat panduan-prompt-claude-code.md bagian "Skema data" di root project.