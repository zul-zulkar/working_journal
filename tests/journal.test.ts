import assert from "node:assert/strict";
import { test } from "node:test";
import type { Activity, Category, Group } from "../lib/types";
import {
  byCategory, clip, comparisonRanges, daysBetween, foldTail, grainFor, pctChange, presetRange, previousRange, summarize, totalMinutes, trend, weekdayHours, weekStart,
} from "../lib/analytics";
import { NO_FILTERS, applyFilters, catMap, pageWindow, paginate, sortActivities, toCsv } from "../lib/filters";
import { dayBlocks, monthRows } from "../lib/calendar";
import { mergeJournal } from "../lib/merge";

const img = [{ id: "e", type: "image" as const, name: "f.jpg", url: "https://x.test/f.jpg" }];
let n = 0;
const act = (p: Partial<Activity>): Activity => ({
  id: `a${++n}`, categoryId: "c1", startDate: "2026-07-01", endDate: p.startDate || "2026-07-01",
  startTime: "", endTime: "", title: "Kegiatan", capaian: "", evidence: [], ...p,
});
const cats: Category[] = [
  { id: "c1", name: "Beta", color: "#111111", groupId: "g" },
  { id: "c2", name: "Alfa", color: "#222222", groupId: "g" },
];
const JULY = { from: "2026-07-01", to: "2026-07-31" };

test("jam hanya dihitung bila kedua jam terisi dan selesai > mulai", () => {
  const s = summarize([
    act({ startTime: "08:00", endTime: "10:30", evidence: img }),
    act({ startTime: "08:00" }),
    act({ startTime: "10:00", endTime: "09:00", evidence: img }),
    act({}),
  ], JULY);
  assert.equal(s.count, 4);
  assert.equal(s.minutes, 150);
  assert.equal(s.avgMinutes, 150);
  assert.equal(s.timed, 1);
  assert.equal(s.invalidTime, 1);
  assert.equal(s.withEvidence, 2);
  assert.equal(s.complete, 1);
});

test("kegiatan berentang dihitung per hari dan dipotong ke rentang", () => {
  const a = act({ startDate: "2026-06-30", endDate: "2026-07-02", startTime: "10:00", endTime: "12:00" });
  assert.equal(totalMinutes(a), 360);
  assert.deepEqual(clip(a, JULY), { from: "2026-07-01", to: "2026-07-02", days: 2 });
  const s = summarize([a], JULY);
  assert.equal(s.minutes, 240);
  assert.equal(s.avgMinutes, 120);
  assert.equal(s.activeDays, 2);
  assert.equal(clip(a, { from: "2026-07-03", to: "2026-07-31" }), null);
});

test("jumlah pada tren selalu sama dengan ringkasan, di semua butir waktu", () => {
  const acts = [
    act({ startDate: "2026-06-29", endDate: "2026-07-03", startTime: "08:00", endTime: "09:00" }),
    act({ startDate: "2026-07-15", endDate: "2026-07-15" }),
    act({ startDate: "2026-07-31", endDate: "2026-08-02", startTime: "13:00", endTime: "15:00" }),
  ];
  for (const g of ["day", "week", "month"] as const) {
    const t = trend(acts, JULY, g);
    const s = summarize(acts, JULY);
    assert.equal(t.reduce((x, b) => x + b.count, 0), s.count, g);
    assert.equal(t.reduce((x, b) => x + b.minutes, 0), s.minutes, g);
    assert.equal(t[0].from, JULY.from);
    assert.equal(t[t.length - 1].to, JULY.to);
  }
  assert.equal(trend([], JULY, "day").length, 31);
  assert.equal(grainFor(JULY), "day");
  assert.equal(grainFor({ from: "2026-01-01", to: "2026-12-31" }), "month");
});

test("sebaran RK: urut, kategori terhapus tetap terhitung, ekor dilipat tanpa kehilangan jumlah", () => {
  const acts = [act({}), act({}), act({ categoryId: "c2" }), act({ categoryId: "hilang" })];
  const rows = byCategory(acts, cats, JULY);
  assert.deepEqual(rows.map((r) => [r.id, r.count]), [["c1", 2], ["c2", 1], ["none", 1]]);
  assert.equal(Math.round(rows.reduce((x, r) => x + r.share, 0) * 100), 100);
  const many = Array.from({ length: 9 }, (_, i) => ({ ...rows[0], id: `x${i}`, count: 9 - i }));
  const f = foldTail(many, 5, "count");
  assert.equal(f.rows.length, 6);
  assert.equal(f.folded, 4);
  assert.equal(f.rows.reduce((x, r) => x + r.count, 0), 45);
  assert.equal(foldTail(many.slice(0, 6), 5, "count").folded, 0);
});

test("pola waktu: Senin di baris 0, jam di luar jam kerja melebarkan sumbu", () => {
  const w = weekdayHours([act({ startDate: "2026-07-06", endDate: "2026-07-06", startTime: "05:30" }), act({})], JULY);
  assert.equal(w.cells[0][5], 1);
  assert.equal(w.from, 5);
  assert.equal(w.to, 17);
  assert.equal(w.total, 1);
});

test("rentang & pembanding", () => {
  const groups: Group[] = [{ id: "g", name: "S2", startDate: "2026-07-01", endDate: "2026-12-31" }];
  const today = "2026-12-24";
  assert.deepEqual(presetRange("month", [], groups, today), { from: "2026-12-01", to: "2026-12-31" });
  assert.deepEqual(presetRange("last-month", [], groups, "2026-01-15"), { from: "2025-12-01", to: "2025-12-31" });
  assert.deepEqual(presetRange("period", [], groups, today), { from: "2026-07-01", to: "2026-12-31" });
  assert.equal(presetRange("period", [], [], today), null);
  assert.equal(weekStart("2026-12-27"), "2026-12-21");
  assert.deepEqual(previousRange({ from: "2026-07-01", to: "2026-12-31" }), { from: "2026-01-01", to: "2026-06-30" });
  assert.deepEqual(previousRange({ from: "2026-03-01", to: "2026-03-31" }), { from: "2026-02-01", to: "2026-02-28" });
  assert.deepEqual(previousRange({ from: "2026-12-21", to: "2026-12-27" }), { from: "2026-12-14", to: "2026-12-20" });
  assert.equal(daysBetween("2026-02-27", "2026-03-01"), 3);
  assert.equal(pctChange(3, 0), null);
  assert.equal(pctChange(3, 2), 50);
});

test("filter: teks (termasuk nama RK), kelengkapan, rentang tanggal", () => {
  const acts = [
    act({ id: "x", title: "Rapat", evidence: img, startTime: "08:00", endTime: "09:00" }),
    act({ id: "y", categoryId: "c2", startDate: "2026-07-10", endDate: "2026-07-12" }),
    act({ id: "z", categoryId: "hilang", evidence: img }),
  ];
  const m = catMap(cats);
  const ids = (f: object) => applyFilters(acts, { ...NO_FILTERS, ...f }, m).map((a) => a.id).join();
  assert.equal(ids({ q: "alfa" }), "y");
  assert.equal(ids({ cat: "none" }), "z");
  assert.equal(ids({ completeness: "complete" }), "x");
  assert.equal(ids({ completeness: "no-evidence" }), "y");
  assert.equal(ids({ completeness: "no-time" }), "y,z");
  assert.equal(ids({ from: "2026-07-12", to: "2026-07-20" }), "y");
  assert.equal(ids({ to: "2026-07-09" }), "x,z");
});

test("urutan: kegiatan tanpa jam / durasi selalu di akhir", () => {
  const acts = [
    act({ id: "p" }),
    act({ id: "q", startTime: "13:00", endTime: "14:00" }),
    act({ id: "r", startTime: "08:00", endTime: "12:00" }),
  ];
  const m = catMap(cats);
  const s = (k: Parameters<typeof sortActivities>[1]) => sortActivities(acts, k, m, totalMinutes).map((a) => a.id).join("");
  assert.equal(s("time"), "rqp");
  assert.equal(s("time-desc"), "qrp");
  assert.equal(s("duration-desc"), "rqp");
  assert.equal(s("date-desc"), "pqr");
});

test("paginasi", () => {
  const xs = Array.from({ length: 51 }, (_, i) => i);
  assert.deepEqual(paginate(xs, 3, 25), { items: [50], page: 3, pages: 3, from: 51, to: 51, total: 51 });
  assert.equal(paginate(xs.slice(0, 50), 3, 25).page, 2);
  assert.deepEqual(paginate([], 1, 25), { items: [], page: 1, pages: 1, from: 0, to: 0, total: 0 });
  assert.deepEqual(pageWindow(1, 1), [1]);
  assert.deepEqual(pageWindow(5, 10), [1, 0, 4, 5, 6, 0, 10]);
  assert.deepEqual(pageWindow(1, 5), [1, 2, 3, 4, 5]);
});

test("CSV: kutip, dan sel berawalan = tidak menjadi rumus", () => {
  const csv = toCsv([act({ title: '=HYPERLINK("x")', capaian: "a, b" })], catMap(cats));
  assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`));
  assert.ok(csv.includes('"a, b"'));
  assert.ok(csv.startsWith("\uFEFF"));
});

test("urungkan hapus tetap selamat saat digabung dengan perubahan perangkat lain", () => {
  const a = act({ id: "u" });
  const b = act({ id: "v" });
  const remote = { activities: [act({ id: "w" }), b], categories: cats, groups: [] };
  const merged = mergeJournal({ activities: [b], categories: cats, groups: [] }, { activities: [a, b], categories: cats, groups: [] }, remote);
  assert.deepEqual(merged.activities.map((x) => x.id), ["u", "w", "v"]);
});

test("pembanding: rentang yang masih berjalan dibandingkan dengan jumlah hari yang sama", () => {
  // 10 Juli: bulan berjalan → 1–10 Juli lawan 1–10 Juni.
  assert.deepEqual(comparisonRanges(JULY, "2026-07-10"), {
    now: { from: "2026-07-01", to: "2026-07-10" }, before: { from: "2026-06-01", to: "2026-06-10" }, partial: true,
  });
  // Rentang yang sudah lewat dibandingkan utuh.
  assert.deepEqual(comparisonRanges(JULY, "2026-08-02"), { now: JULY, before: { from: "2026-06-01", to: "2026-06-30" }, partial: false });
  // 31 Maret lawan Februari: tidak melewati akhir bulan pendek.
  const maret = { from: "2026-03-01", to: "2026-03-31" };
  assert.deepEqual(comparisonRanges(maret, "2026-03-30").before, { from: "2026-02-01", to: "2026-02-28" });
});

test("kalender bulan: jalur tidak bertumpuk dan yang tersembunyi selalu dihitung", () => {
  const acts = [
    ...Array.from({ length: 6 }, () => act({ startDate: "2026-07-15" })),
    act({ startDate: "2026-07-13", endDate: "2026-07-17" }),
    act({ startDate: "2026-06-29", endDate: "2026-07-07" }),
  ];
  const rows = monthRows(acts, "2026-07-20", 4);
  assert.equal(rows.length, 5);
  assert.equal(rows[0].from, "2026-06-29");
  // Menyambung ke minggu berikutnya: dua potong, ujungnya ditandai.
  assert.deepEqual(rows.slice(0, 2).map((r) => [r.bars[0].span, r.bars[0].isStart, r.bars[0].isEnd]), [[7, true, false], [2, false, true]]);
  const w = rows[2];
  for (let c = 0; c < 7; c++) {
    const total = acts.filter((a) => a.startDate <= w.days[c] && a.endDate >= w.days[c]).length;
    const shown = w.bars.filter((b) => b.col <= c && c < b.col + b.span);
    assert.equal(shown.length + w.more[c], total);
    assert.equal(new Set(shown.map((b) => b.lane)).size, shown.length);
    // Bila ada yang disembunyikan, baris terakhir kosong untuk "+n lagi".
    if (w.more[c]) assert.ok(shown.every((b) => b.lane < 3));
  }
});

test("kalender hari: yang tumpang tindih berdampingan, jam terbalik tetap tergambar", () => {
  const b = dayBlocks([
    act({ startTime: "08:00", endTime: "10:00" }), act({ startTime: "09:00", endTime: "11:00" }),
    act({ startTime: "13:00", endTime: "12:00" }), act({}),
  ], "2026-07-01");
  assert.deepEqual(b.map((x) => [x.start, x.end, x.lane, x.lanes]), [[480, 600, 0, 2], [540, 660, 1, 2], [780, 810, 0, 1]]);
});

test("uraian dan jumlah capaian ikut dicari, diekspor, dan bertahan saat digabung", () => {
  const a = act({ id: "u1", title: "Rapat", uraian: "Kendala sambungan server", jumlahCapaian: "12" });
  const b = act({ id: "u2", title: "Rapat" });
  const cm = catMap(cats);
  assert.deepEqual(applyFilters([a, b], { ...NO_FILTERS, q: "sambungan" }, cm).map((x) => x.id), ["u1"]);
  const [head, row, plain] = toCsv([a, b], cm).trim().split("\r\n");
  assert.ok(head.endsWith("Jumlah bukti,Uraian,Jumlah capaian"));
  assert.ok(row.endsWith("Kendala sambungan server,12"));
  assert.ok(plain.endsWith(",0,,"));
  // Perangkat lain mengubah judul u2; di sini uraian u1 yang diubah.
  const base = { activities: [a, b], categories: cats, groups: [] };
  const local = { ...base, activities: [{ ...a, uraian: "Sudah pulih" }, b] };
  const remote = { ...base, activities: [a, { ...b, title: "Rapat rutin" }] };
  const m = mergeJournal(base, local, remote).activities;
  assert.deepEqual(m.map((x) => [x.title, x.uraian]), [["Rapat", "Sudah pulih"], ["Rapat rutin", undefined]]);
});
