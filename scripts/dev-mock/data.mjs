// Data contoh fiktif untuk `npm run dev:mock`. Bentuknya meniru pemakaian nyata:
// banyak Rencana Kinerja bernama panjang, satu RK dominan, sebagian kegiatan
// tanpa jam / berentang / tanpa bukti. Deterministik (PRNG berseed).
const PALETTE = ["#0A84FF", "#FF9F0A", "#34C759", "#BF5AF2", "#FF375F", "#30B0C7", "#5E5CE6", "#FFD60A", "#AC8E68", "#64D2FF"];
const RK = [
  "Terlaksananya pengawasan lapangan Sensus Ekonomi 2026 di wilayah kerja kabupaten",
  "Tersusunnya publikasi Kecamatan Dalam Angka yang berkualitas dan tepat waktu",
  "Terselenggaranya pembinaan statistik sektoral pada organisasi perangkat daerah",
  "Tersedianya sistem informasi pemantauan kegiatan lapangan",
  "Terlaksananya rapat koordinasi dan evaluasi kinerja bulanan",
  "Terlaksananya pelatihan petugas pendataan lapangan",
  "Tersusunnya laporan kinerja triwulanan satuan kerja",
  "Terlayaninya permintaan data dan konsultasi statistik",
  "Terpeliharanya jaringan dan perangkat teknologi informasi kantor",
  "Tersusunnya berita resmi statistik inflasi kabupaten",
  "Terlaksananya survei harga konsumen",
  "Terlaksananya pemutakhiran kerangka sampel wilayah, mencakup verifikasi batas satuan lingkungan setempat bersama perangkat desa serta penyelarasan peta digital dengan kondisi lapangan terkini",
  "Terkelolanya arsip dan dokumen kepegawaian",
  "Terlaksananya Survei Angkatan Kerja Nasional",
];
const TITLES = [
  "Mengawasi pendataan petugas di {d}", "Memeriksa kelengkapan dokumen hasil pendataan {d}", "Rapat koordinasi persiapan lapangan bersama tim {d}",
  "Memperbaiki dashboard pemantauan progres {d}", "Menyusun bahan paparan evaluasi {d}", "Melayani permintaan data dari mahasiswa dan dinas {d}",
  "Memvalidasi isian kuesioner dan menindaklanjuti anomali {d}", "Menyusun tabel pokok dan narasi publikasi {d}", "Melatih petugas baru mengenai konsep dan definisi {d}",
];
const DESA = ["Desa Sambangan", "Desa Panji", "Kecamatan Sukasada", "Kecamatan Banjar", "Kelurahan Kampung Baru", "Desa Lovina", "Kecamatan Seririt"];
const CAP = [
  "Terselesaikannya pemeriksaan 24 dokumen, 3 dikembalikan untuk perbaikan.",
  "Tersusunnya notula dan 6 poin tindak lanjut yang disepakati seluruh peserta.",
  "Progres pendataan naik menjadi 82 persen; kendala akses di dua blok sudah ditangani bersama kepala lingkungan setempat.",
  "Dashboard dapat menampilkan progres harian per petugas.",
];

function prng(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const hm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export function sampleTabs(today = new Date()) {
  const r = prng(20261224);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const year = today.getFullYear();
  const groups = [
    ["g1", `Semester I ${year}`, `${year}-01-01`, `${year}-06-30`],
    ["g2", `Semester II ${year}`, `${year}-07-01`, `${year}-12-31`],
  ];
  const cats = RK.map((name, i) => [`c${i}`, name, PALETTE[i % PALETTE.length], i === 12 ? "" : i === 13 ? "g1" : "g2"]);
  const acts = [];
  const start = new Date(year, 6, 1);
  let n = 0;
  for (const d = new Date(start); d <= today; d.setDate(d.getDate() + 1)) {
    const weekend = d.getDay() === 0 || d.getDay() === 6;
    const count = weekend ? (r() < 0.12 ? 1 : 0) : Math.floor(r() * 3.2);
    let t = 450 + Math.floor(r() * 3) * 30;
    for (let k = 0; k < count; k++) {
      n++;
      const cat = r() < 0.42 ? 0 : 1 + Math.floor(r() * 11);
      const timed = r() < 0.72;
      const len = 60 + Math.floor(r() * 6) * 30;
      const ranged = r() < 0.14;
      const end = new Date(d);
      if (ranged) end.setDate(end.getDate() + 1 + Math.floor(r() * 3));
      const bad = timed && r() < 0.03;
      const ev = [];
      if (r() > 0.08) for (let i = 0; i <= Math.floor(r() * 2.4); i++) ev.push({ id: `e${n}-${i}`, type: "image", name: `foto-${n}-${i}.jpg`, fileId: `mock-${n}-${i}` });
      if (r() < 0.15) ev.push({ id: `l${n}`, type: "link", name: "drive.google.com", url: "https://drive.google.com/" });
      acts.push([
        `a${n}`, `c${cat}`, iso(d), iso(end < today ? end : d),
        timed ? hm(t) : "", timed ? hm(bad ? t - 30 : t + len) : "",
        pick(TITLES).replace("{d}", pick(DESA)), pick(CAP), JSON.stringify(ev),
      ]);
      t += len + 30;
    }
  }
  acts.reverse();
  return {
    Categories: [["id", "name", "color", "groupId"], ...cats],
    Groups: [["id", "name", "startDate", "endDate"], ...groups],
    Activities: [["id", "categoryId", "startDate", "endDate", "startTime", "endTime", "title", "capaian", "evidence"], ...acts],
    Shares: [["id", "token", "title", "from", "to", "createdAt", "revokedAt"]],
  };
}
