import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";

// Logika bot Kinerja Pegawai (ekstensi Chrome, JavaScript biasa).
const K = require(path.resolve("kipapp-extension/kinerja/core.js"));

const act = (p: object) => ({
  id: "a", categoryId: "c", startDate: "2026-10-02", endDate: "2026-10-02", startTime: "", endTime: "", title: "Rapat", capaian: "", evidence: [], ...p,
});
const build = (activities: object[], extra: object = {}) =>
  K.buildRows({ activities, categories: [{ id: "c", name: "RK" }], existing: [], from: "2026-10-01", to: "2026-11-18", skipWeekend: true, rkText: { c: "RK" }, origin: "https://j.test", ...extra });

test("rentang diuraikan per hari kerja; akhir pekan di ujung rentang tetap ikut", () => {
  // Jumat 2 Okt – Minggu 11 Okt 2026
  const a = act({ endDate: "2026-10-11" });
  assert.deepEqual(build([a])[0].days, ["2026-10-02", "2026-10-05", "2026-10-06", "2026-10-07", "2026-10-08", "2026-10-09", "2026-10-11"]);
  assert.equal(build([a], { skipWeekend: false })[0].days.length, 10);
  // dipotong di batas tanggal yang dipilih
  assert.deepEqual(build([act({ startDate: "2026-09-29", endDate: "2026-10-01" })])[0].days, ["2026-10-01"]);
});

test("hari yang sudah ada dan judul kembar tidak dikirim lagi", () => {
  const existing = [{ tanggal: "2026-10-05", kegiatan: " rapat  " }];
  const [r] = build([act({ endDate: "2026-10-06" })], { existing });
  assert.deepEqual([r.status, r.days], ["partial", ["2026-10-02", "2026-10-06"]]);
  const twins = build([act({ id: "1" }), act({ id: "2" })]);
  assert.deepEqual(twins.map((x: { status: string }) => x.status), ["new", "invalid"]);
});

test("jam mengikuti aturan form: kelipatan 15 menit, selesai setelah mulai", () => {
  const jam = (startTime: string, endTime: string) => { const { mulai, selesai } = K.jamOf({ startTime, endTime }); return [mulai, selesai]; };
  assert.deepEqual(jam("08:10", "10:05"), ["08:00", "10:15"]);
  assert.deepEqual(jam("11:00", "00:00"), ["11:00", ""]);
  assert.deepEqual(jam("08:00", ""), ["08:00", ""]);
  assert.deepEqual(jam("", ""), ["", ""]);
});

test("notulen di Jurnal dikirim sebagai PDF, notulen di luar Jurnal jadi tautan di uraian", () => {
  const ev = (url: string) => [{ id: "n", type: "link", name: "Notulen", url, notulen: true }];
  const [a] = build([act({ evidence: ev("https://x.public.blob.vercel-storage.com/n.pdf") })]);
  assert.deepEqual([a.notulen, a.data.uraian], ["https://x.public.blob.vercel-storage.com/n.pdf", ""]);
  const [b] = build([act({ uraian: "Rinci", evidence: ev("https://drive.google.com/file/d/1/view") })]);
  assert.deepEqual([b.notulen, b.data.uraian], [null, "Rinci\nhttps://drive.google.com/file/d/1/view"]);
});

test("rentang berjam dikirim per hari, tanpa jam sekali kirim; foto maksimal lima", () => {
  const evidence = Array.from({ length: 6 }, (_, i) => ({ id: String(i), type: "image", name: "f", url: `https://b.test/${i}.jpg` }));
  const [t] = build([act({ endDate: "2026-10-05", startTime: "08:00", evidence })]);
  assert.deepEqual(K.callsFor(t).map((c: { op: string }) => c.op), ["day", "day"]);
  assert.equal(t.fotos.length, 5);
  const [u] = build([act({ endDate: "2026-10-05" })]);
  assert.deepEqual(K.callsFor(u).map((c: { op: string; dates: string[] }) => [c.op, c.dates.length]), [["range", 2]]);
});
