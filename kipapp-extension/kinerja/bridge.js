// ── Jurnal → Kinerja Pegawai · bridge (MAIN world) ───────────────────────────
// Berjalan di frame aplikasi "Kinerja Pegawai" (Google Apps Script) dan hanya
// memanggil fungsi yang juga dipakai tombol-tombolnya sendiri: api() menambahkan
// sesi login, prepImage() mengecilkan foto. Token sesi tidak dibaca dan tidak
// pernah keluar dari halaman. Yang bisa diminta panel hanya operasi di OPS;
// tidak ada operasi ubah atau hapus.
(() => {
  /* global api, prepImage, syncNow, S */
  if (window.__jkKinerjaBridge) return;
  window.__jkKinerjaBridge = true;

  const isApp = () =>
    typeof api === "function" && typeof prepImage === "function" && typeof S === "object" && !!document.getElementById("fKegiatan");

  function toFile(f) {
    const bin = atob(f.b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new File([bytes], f.name || "bukti", { type: f.mime });
  }

  // Sama dengan isi tombol Simpan: foto disiapkan dulu, lalu satu panggilan server.
  async function files(q) {
    const imgs = [];
    for (const f of q.fotos || []) {
      const im = await prepImage(toFile(f));
      imgs.push({ b64: im.b64, mime: im.mime, ext: im.ext });
    }
    return [imgs, q.notulen ? { b64: q.notulen.b64, mime: "application/pdf", ext: "pdf" } : null];
  }
  const saved = (r) => ({ link: (r && r.link) || "", fotoLain: (r && r.fotoLain) || [], notulen: (r && r.notulen) || "" });

  const OPS = {
    async status() {
      return { app: isApp(), user: (isApp() && S.user && S.user.nama) || null };
    },
    async list() {
      return (await api("getActivities")).map((a) => ({ tanggal: a.tanggal, kegiatan: a.kegiatan, rk: a.rencanaKinerja || "" }));
    },
    async rk(q) {
      const [beban, kip] = await Promise.all([
        api("getBebanKerja", q.tahun).catch(() => []),
        api("getRkKipApp").catch(() => []),
      ]);
      const names = (beban || []).map((b) => b.rencanaKinerja).concat(kip || []);
      return Array.from(new Set(names.map((n) => String(n || "").trim()).filter(Boolean)));
    },
    async day(q) {
      const [imgs, notulen] = await files(q);
      const r = await api("addActivity", q.data, imgs, notulen);
      if (!r || r.success === false) throw new Error((r && r.message) || "Aplikasi tidak mengonfirmasi penyimpanan.");
      return saved(r);
    },
    async range(q) {
      const [imgs, notulen] = await files(q);
      const r = await api("addActivities", q.data, q.dates, imgs, notulen);
      if (!r || r.success === false || !Array.isArray(r.items)) throw new Error((r && r.message) || "Aplikasi tidak mengonfirmasi penyimpanan.");
      if (r.items.length !== q.dates.length) throw new Error("Hanya " + r.items.length + " dari " + q.dates.length + " hari yang tersimpan.");
      return saved(r);
    },
    async refresh() {
      if (typeof syncNow === "function") await syncNow(true);
      return true;
    },
  };

  async function onReq(ev) {
    let q;
    try {
      q = JSON.parse(ev.detail);
    } catch (_) {
      return;
    }
    const reply = (res) => document.dispatchEvent(new CustomEvent("jkk:res", { detail: JSON.stringify(Object.assign({ id: q.id }, res)) }));
    if (!Object.prototype.hasOwnProperty.call(OPS, q.op)) return reply({ ok: false, error: "Operasi tidak diizinkan: " + q.op });
    try {
      reply({ ok: true, data: await OPS[q.op](q) });
    } catch (e) {
      reply({ ok: false, error: String((e && e.message) || e).replace(/^(Exception|Error):\s*/, "") });
    }
  }

  // Apps Script mengisi frame ini dengan document.write setelah skrip dimuat, dan
  // itu membuang listener yang sudah ada. Pasang begitu aplikasinya siap.
  let tries = 0;
  const timer = setInterval(() => {
    if (isApp()) {
      clearInterval(timer);
      document.addEventListener("jkk:req", onReq);
    } else if (++tries > 240) clearInterval(timer);
  }, 250);
})();
