// ── Jurnal → Kinerja Pegawai · logika inti (tanpa DOM) ───────────────────────
// Dipakai kinerja/panel.js dan diuji di Node (tests/kinerja-bot.test.ts).
//
// Aplikasi Kinerja Pegawai menyimpan satu baris per hari, sedangkan Jurnal
// menyimpan satu kegiatan berentang. Di sini tiap kegiatan Jurnal diuraikan
// menjadi hari-harinya, dengan isi dan bukti yang sama, sehingga kegiatan yang
// sama tetap menyambung dari hari ke hari.
(function (root) {
  "use strict";

  const SKIP = "__skip__";
  /** Batas form Kinerja Pegawai: "Bukti dukung (foto, maks 5)". */
  const MAX_FOTO = 5;
  const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
  const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
  const pad = (n) => String(n).padStart(2, "0");

  function norm(s) {
    return String(s || "").toLowerCase().replace(/\s+/g, " ").trim();
  }
  const key = (tanggal, kegiatan) => String(tanggal || "").slice(0, 10) + "|" + norm(kegiatan);

  const utc = (iso) => new Date(iso + "T00:00:00Z");
  const isWeekend = (iso) => [0, 6].includes(utc(iso).getUTCDay());
  function nextDay(iso) {
    const d = utc(iso);
    d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString().slice(0, 10);
  }

  /**
   * Hari-hari satu kegiatan yang jatuh di [from, to]. Dengan `skipWeekend`,
   * Sabtu/Minggu di tengah rentang dilewati; bila rentangnya memang dimulai atau
   * berakhir di akhir pekan, hari itu sengaja dicatat, jadi tetap ikut.
   */
  function daysOf(a, from, to, skipWeekend) {
    const end = a.endDate && a.endDate > a.startDate ? a.endDate : a.startDate;
    const out = [];
    for (let d = a.startDate; d <= end; d = nextDay(d)) {
      if (d < from || d > to) continue;
      if (skipWeekend && isWeekend(d) && d !== a.startDate && d !== end) continue;
      out.push(d);
    }
    return out;
  }

  /** Aturan form: kelipatan 15 menit, jam selesai (opsional) setelah jam mulai. */
  function jamOf(a) {
    if (!TIME_RE.test(a.startTime || "")) {
      return { mulai: "", selesai: "", note: a.startTime || a.endTime ? "Jam diabaikan (jam mulai tidak terisi)" : null };
    }
    const bulat = (t, atas) => {
      const [h, m] = t.split(":").map(Number);
      const x = Math.min((atas ? Math.ceil : Math.floor)((h * 60 + m) / 15) * 15, 23 * 60 + 45);
      return pad(Math.floor(x / 60)) + ":" + pad(x % 60);
    };
    const mulai = bulat(a.startTime, false);
    if (!TIME_RE.test(a.endTime || "")) return { mulai, selesai: "", note: null };
    const selesai = bulat(a.endTime, true);
    if (a.endTime <= a.startTime || selesai <= mulai) return { mulai, selesai: "", note: "Jam selesai " + a.endTime + " tidak setelah jam mulai, jadi dikosongkan" };
    const geser = mulai !== a.startTime || selesai !== a.endTime;
    return { mulai, selesai, note: geser ? "Jam dibulatkan ke kelipatan 15 menit: " + mulai + "–" + selesai : null };
  }

  function imageUrl(e, origin) {
    return e.url || (e.fileId && origin ? origin + "/api/image/" + encodeURIComponent(e.fileId) : null);
  }

  /** Berkas yang bisa diambil background.js: penyimpanan Jurnal, bukan Drive dsb. */
  function isJurnalFile(url, origin) {
    return /^https:\/\/[^/]+\.public\.blob\.vercel-storage\.com\//.test(url) || url.startsWith("/") || (!!origin && url.startsWith(origin + "/"));
  }

  /**
   * Kegiatan Jurnal di [from, to] → baris siap kirim.
   * status: "new" (belum ada) | "partial" (sebagian harinya sudah ada) |
   *         "exists" | "invalid". Yang dikirim hanya `days`, yaitu hari yang belum ada.
   * `rkText`: { [categoryId]: teks Rencana Kinerja | "" | SKIP }.
   */
  function buildRows({ activities, categories, existing, from, to, skipWeekend, rkText, origin }) {
    const cats = new Map((categories || []).map((c) => [c.id, c]));
    const ada = new Set((existing || []).map((x) => key(x.tanggal, x.kegiatan)));
    const seen = new Set();
    const acts = (activities || [])
      .filter((a) => ISO_RE.test(a.startDate || "") && a.startDate <= to && (a.endDate || a.startDate) >= from)
      .sort((a, b) => a.startDate.localeCompare(b.startDate) || (a.startTime || "99").localeCompare(b.startTime || "99") || String(a.title).localeCompare(String(b.title)));

    return acts.map((a) => {
      const title = String(a.title || "").trim();
      const notes = [];
      const issues = [];
      const all = daysOf(a, from, to, skipWeekend);
      const taken = all.filter((d) => ada.has(key(d, title)));
      // Judul sama di hari yang sama pada dua kegiatan Jurnal: kirim sekali saja.
      const twice = all.filter((d) => !ada.has(key(d, title)) && seen.has(key(d, title)));
      const days = all.filter((d) => !ada.has(key(d, title)) && !seen.has(key(d, title)));
      days.forEach((d) => seen.add(key(d, title)));

      const rk = rkText ? rkText[a.categoryId] : "";
      if (!title) issues.push("Nama kegiatan kosong");
      if (rk === SKIP) issues.push("Rencana Kinerja dilewati");
      if (!all.length) issues.push("Tidak ada hari kerja di rentang ini");
      if (twice.length && !days.length) issues.push("Sama dengan kegiatan Jurnal lain di hari yang sama");
      else if (twice.length) notes.push(twice.length + " hari dilewati karena sama dengan kegiatan Jurnal lain");

      const jam = jamOf(a);
      if (jam.note) notes.push(jam.note);

      const ev = a.evidence || [];
      const fotos = ev.filter((e) => e.type === "image").map((e) => imageUrl(e, origin)).filter(Boolean);
      if (fotos.length > MAX_FOTO) notes.push("Hanya " + MAX_FOTO + " foto pertama yang ikut (batas aplikasi)");
      const nt = ev.find((e) => e.type === "link" && e.notulen && isJurnalFile(e.url, origin));
      const links = ev.filter((e) => e.type === "link" && e !== nt).map((e) => e.url);
      if (links.length) notes.push("Tautan bukti ditulis di Uraian (form tidak punya isian tautan)");

      return {
        id: a.id,
        act: a,
        categoryName: (cats.get(a.categoryId) || {}).name || "",
        days,
        taken,
        status: issues.length ? "invalid" : !days.length ? "exists" : taken.length ? "partial" : "new",
        issues,
        notes,
        fotos: fotos.slice(0, MAX_FOTO),
        notulen: nt ? nt.url : null,
        // Bentuk yang sama dengan yang dikirim form aplikasi (tombol Simpan).
        data: {
          kegiatan: title,
          capaian: String(a.capaian || "").trim(),
          uraian: [String(a.uraian || "").trim()].concat(links).filter(Boolean).join("\n"),
          rencanaKinerja: rk && rk !== SKIP ? rk : "",
          jumlahCapaian: String(a.jumlahCapaian || "").replace(",", "."),
        },
        jam: { mulai: jam.mulai, selesai: jam.selesai },
      };
    });
  }

  /**
   * Panggilan untuk satu baris. Tanpa jam, semua hari dikirim sekaligus (seperti
   * "Rentang tanggal" di form). Form membuang jam pada rentang, jadi kegiatan
   * berjam dikirim per hari; hari kedua dst. memakai foto yang sudah terunggah.
   */
  function callsFor(row) {
    if (row.days.length > 1 && !row.jam.mulai) return [{ op: "range", dates: row.days, data: Object.assign({}, row.data, { tanggal: row.days[0] }) }];
    return row.days.map((d) => ({ op: "day", dates: [d], data: Object.assign({}, row.data, { tanggal: d, jamMulai: row.jam.mulai, jamSelesai: row.jam.selesai }) }));
  }

  const api = { SKIP, MAX_FOTO, norm, key, daysOf, jamOf, buildRows, callsFor };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.JKKinerja = api;
})(typeof self !== "undefined" ? self : this);
