// ── Jurnal → Kinerja Pegawai · panel (content script, isolated world) ────────
// Panel samping di aplikasi "Kinerja Pegawai" (Google Apps Script): pilih rentang
// tanggal → pasangkan Rencana Kinerja → tinjau → kirim beserta fotonya lewat
// bridge.js. Aplikasinya ada di dalam iframe *-script.googleusercontent.com, jadi
// skrip ini dimuat di semua frame domain itu dan hanya aktif di frame yang tepat.
(() => {
  if (window.__jkKinerjaPanel) return;
  window.__jkKinerjaPanel = true;

  const K = window.JKKinerja;
  const JK = window.JKCore;
  const { h, selectEl, CSS } = window.JKUI;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ── jembatan ───────────────────────────────────────────────────────────────
  let seq = 0;
  const pending = new Map();
  function onRes(ev) {
    let m;
    try {
      m = JSON.parse(ev.detail);
    } catch (_) {
      return;
    }
    const done = pending.get(m.id);
    if (done) {
      pending.delete(m.id);
      done(m);
    }
  }
  /** Unggah ke Drive lewat Apps Script bisa puluhan detik, jadi batasnya longgar. */
  function bridge(op, extra, ms = 180000) {
    return new Promise((resolve, reject) => {
      const id = "k" + ++seq + Math.random().toString(36).slice(2, 8);
      const t = setTimeout(() => {
        pending.delete(id);
        const e = new Error("Aplikasi tidak merespons. Muat ulang halaman (F5), lalu lanjutkan: yang sudah masuk tidak dikirim ulang.");
        e.timeout = true;
        reject(e);
      }, ms);
      pending.set(id, (m) => {
        clearTimeout(t);
        m.ok ? resolve(m.data) : reject(new Error(m.error || "Gagal."));
      });
      document.dispatchEvent(new CustomEvent("jkk:req", { detail: JSON.stringify(Object.assign({ id, op }, extra)) }));
    });
  }
  function bg(msg) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(msg, (res) => {
          const err = chrome.runtime.lastError;
          resolve(res || { ok: false, code: "ext", error: err ? err.message : "Ekstensi tidak merespons." });
        });
      } catch (_) {
        resolve({ ok: false, code: "ext", error: "Ekstensi diperbarui. Muat ulang halaman ini (F5)." });
      }
    });
  }

  // ── state ──────────────────────────────────────────────────────────────────
  const S = {
    open: false,
    inited: false,
    busy: null,
    appError: null,
    user: null,
    jurnal: null,
    jurnalOrigin: "",
    jurnalErr: null,
    existing: null,
    rks: [],
    rkMap: {},
    usedCats: [],
    rows: [],
    deselected: new Set(),
    results: new Map(),
    filter: "new",
    // Bawaan: rentang yang belum ada di Kinerja Pegawai saat bot ini dibuat.
    opts: { from: "2026-10-01", to: "2026-11-18", skipWeekend: true },
    picks: {},
    confirm: false,
    sending: false,
    stopReq: false,
    progress: null,
    summary: null,
  };

  // ── data ───────────────────────────────────────────────────────────────────
  async function init() {
    if (S.inited) return;
    S.inited = true;
    const loc = await chrome.storage.local.get(["jkk_opts", "jkk_picks"]);
    Object.assign(S.opts, loc.jkk_opts || {});
    S.picks = loc.jkk_picks || {};
    await reload();
  }

  async function reload() {
    S.busy = "Membaca Jurnal dan Kinerja Pegawai…";
    S.appError = null;
    S.jurnalErr = null;
    render();
    const [jr, app] = await Promise.allSettled([
      bg({ type: "jurnal:data" }),
      (async () => {
        const st = await bridge("status", null, 10000);
        if (!st.user) throw new Error("Belum masuk ke Kinerja Pegawai. Masuk dulu di halaman ini, lalu klik Coba lagi.");
        S.user = st.user;
        const [list, rks] = await Promise.all([bridge("list"), S.rks.length ? S.rks : bridge("rk", { tahun: Number(S.opts.from.slice(0, 4)) })]);
        S.existing = list;
        // Daftar RK aplikasi ditambah RK yang pernah diketik sendiri di sana.
        S.rks = Array.from(new Set(rks.concat(list.map((x) => x.rk.trim()).filter((n) => n.length > 3))));
      })(),
    ]);
    if (app.status === "rejected") S.appError = app.reason.message;
    const j = jr.value || { ok: false, error: "Ekstensi tidak merespons." };
    if (j.ok) {
      S.jurnal = j.data;
      S.jurnalOrigin = j.origin;
    } else {
      S.jurnal = null;
      S.jurnalErr = j;
    }
    S.busy = null;
    recompute();
    render();
  }

  const validRange = () => S.opts.from && S.opts.to && S.opts.from <= S.opts.to;

  function recompute() {
    S.rows = [];
    S.usedCats = [];
    if (!S.jurnal || !S.existing || !validRange()) return;
    const { from, to } = S.opts;
    const counts = new Map();
    for (const a of S.jurnal.activities) {
      if (a.startDate <= to && (a.endDate || a.startDate) >= from) counts.set(a.categoryId, (counts.get(a.categoryId) || 0) + 1);
    }
    S.usedCats = S.jurnal.categories.filter((c) => counts.has(c.id)).map((c) => Object.assign({}, c, { count: counts.get(c.id) }));
    // Pemasangan memakai pencocokan yang sama dengan bot KipApp (core.js). Isian
    // RK di sini teks bebas, jadi tanpa pasangan dipakai nama dari Jurnal.
    const auto = JK.matchCategories(S.usedCats, S.rks.map((n) => ({ rkid: n, rencanakinerja: n })), {});
    S.rkMap = {};
    const rkText = {};
    for (const c of S.usedCats) {
      const pick = S.picks[c.id];
      const m =
        pick === K.SKIP ? { how: "skip", text: K.SKIP }
        : pick === "" ? { how: "manual", text: "" }
        : pick != null ? { how: "manual", text: pick }
        : auto[c.id].rkid ? { how: "auto", text: auto[c.id].rkid, score: auto[c.id].score }
        : { how: "jurnal", text: c.name };
      S.rkMap[c.id] = m;
      rkText[c.id] = m.text;
    }
    S.rows = K.buildRows({
      activities: S.jurnal.activities,
      categories: S.jurnal.categories,
      existing: S.existing,
      from,
      to,
      skipWeekend: S.opts.skipWeekend,
      rkText,
      origin: S.jurnalOrigin,
    });
  }

  function setOpt(patch) {
    Object.assign(S.opts, patch);
    chrome.storage.local.set({ jkk_opts: S.opts });
    S.summary = null;
    recompute();
    render();
  }
  function onPick(catId, value) {
    if (value === "__auto__") delete S.picks[catId];
    else S.picks[catId] = value === "__kosong__" ? "" : value;
    chrome.storage.local.set({ jkk_picks: S.picks });
    recompute();
    render();
  }

  const sendable = (r) => r.status === "new" || r.status === "partial";
  const selected = () => S.rows.filter((r) => sendable(r) && !S.deselected.has(r.id));
  const dayCount = (rows) => rows.reduce((n, r) => n + r.days.length, 0);

  // ── kirim ──────────────────────────────────────────────────────────────────
  async function getFile(url, cache) {
    if (!cache.has(url)) {
      const r = await bg({ type: "jurnal:file", url });
      if (!r.ok) throw new Error("Gagal mengambil bukti dari Jurnal: " + r.error);
      cache.set(url, { b64: r.b64, mime: r.mime, name: decodeURIComponent(url.split("/").pop().split("?")[0]) || "bukti" });
    }
    return cache.get(url);
  }

  async function sendRow(row) {
    const cache = new Map();
    const fotos = [];
    for (const u of row.fotos) fotos.push(await getFile(u, cache));
    const notulen = row.notulen ? await getFile(row.notulen, cache) : null;
    let done = 0;
    let up = null; // berkas yang sudah terunggah pada hari pertama
    try {
      for (const c of K.callsFor(row)) {
        const data = Object.assign({}, c.data, up ? { fotoExisting: [up.link].concat(up.fotoLain).filter(Boolean), notulenUrl: up.notulen } : { fotoExisting: [], notulenUrl: "" });
        const r = await bridge(c.op, { data, dates: c.dates, fotos: up ? [] : fotos, notulen: up ? null : notulen });
        if (fotos.length && !r.link) throw new Error("Kegiatan tersimpan, tetapi fotonya tidak. Tambahkan fotonya langsung di aplikasi.");
        up = up || r;
        done += c.dates.length;
        S.progress.days += c.dates.length;
        render();
      }
    } catch (e) {
      if (done) e.message = done + " dari " + row.days.length + " hari tersimpan. " + e.message;
      throw e;
    }
  }

  async function send() {
    S.confirm = false;
    S.summary = null;
    S.results = new Map();
    S.busy = "Memeriksa ulang kegiatan yang sudah ada…";
    render();
    try {
      // Sesaat sebelum kirim, supaya yang baru diinput manual tidak digandakan.
      S.existing = await bridge("list");
      recompute();
    } catch (e) {
      S.busy = null;
      S.appError = e.message;
      return render();
    }
    S.busy = null;
    const rows = selected();
    if (!rows.length) return render();
    S.sending = true;
    S.stopReq = false;
    S.progress = { done: 0, total: rows.length, days: 0, allDays: dayCount(rows), ok: 0, fail: 0 };
    render();
    let streak = 0;
    for (const row of rows) {
      if (S.stopReq) break;
      try {
        await sendRow(row);
        S.results.set(row.id, { ok: true });
        S.progress.ok++;
        streak = 0;
      } catch (e) {
        S.results.set(row.id, { ok: false, error: e.message });
        S.progress.fail++;
        // Tanpa jawaban, simpanannya bisa saja masuk; berhenti dan periksa ulang.
        if (e.timeout || ++streak >= 3) S.stopReq = true;
      }
      S.progress.done++;
      render();
      await sleep(400);
    }
    S.summary = { ok: S.progress.ok, fail: S.progress.fail, days: S.progress.days, stopped: S.progress.done < rows.length };
    S.sending = false;
    S.progress = null;
    try {
      S.existing = await bridge("list");
    } catch (_) {}
    recompute();
    if (!S.summary.fail && !S.summary.stopped) S.filter = "exists";
    render();
    bridge("refresh").catch(() => {});
  }

  // ── tampilan ───────────────────────────────────────────────────────────────
  const D = (iso) => new Date(iso + "T00:00:00");
  const fmt = (iso) => D(iso).toLocaleDateString("id-ID", { weekday: "short", day: "numeric", month: "short" });
  const fmtLong = (iso) => D(iso).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });

  let shadow;
  let mount;
  let bodyScroll = 0;

  function render() {
    if (!mount) return;
    const prev = shadow.querySelector(".body");
    if (prev) bodyScroll = prev.scrollTop;
    mount.replaceChildren(S.open ? drawer() : fab());
    const body = shadow.querySelector(".body");
    if (body) body.scrollTop = bodyScroll;
  }
  function toggle() {
    if (S.sending) return;
    S.open = !S.open;
    render();
    if (S.open) init();
  }
  function fab() {
    return h("button", { class: "fab", title: "Input otomatis dari Jurnal Kinerja", onclick: toggle }, h("span", { class: "fab-dot" }, "J"), "Jurnal → Kinerja Pegawai");
  }
  function card(step, title, ...kids) {
    return h("section", { class: "card" }, h("h3", null, h("span", { class: "step" }, step), title), ...kids);
  }
  function drawer() {
    return h(
      "div",
      { class: "wrap" },
      h("div", { class: "scrim", onclick: toggle }),
      h(
        "aside",
        { class: "drawer", role: "dialog", "aria-label": "Jurnal ke Kinerja Pegawai" },
        h(
          "header",
          { class: "head" },
          h("div", null, h("div", { class: "title" }, "Jurnal → Kinerja Pegawai"), h("div", { class: "sub" }, S.user ? "Masuk sebagai " + S.user : "Input otomatis beserta fotonya")),
          h("button", { class: "icon", title: "Tutup", "aria-label": "Tutup", disabled: S.sending, onclick: toggle }, "×"),
        ),
        h("div", { class: "body" }, rangeCard(), mappingCard(), rowsCard()),
        footer(),
      ),
    );
  }

  function rangeCard() {
    const date = (k, label) =>
      h("label", null, h("span", null, label), h("input", { type: "date", class: "text", value: S.opts[k], disabled: S.sending, onchange: (e) => e.target.value && setOpt({ [k]: e.target.value }) }));
    const e = S.jurnalErr;
    const actions = [];
    if (e && (e.code === "nourl" || e.code === "perm")) actions.push(h("button", { class: "btn sm primary", onclick: () => bg({ type: "openOptions" }) }, "Atur URL Jurnal"));
    if (e && e.code === "auth") actions.push(h("button", { class: "btn sm primary", onclick: () => bg({ type: "openJurnal" }) }, "Masuk ke Jurnal"));
    actions.push(h("button", { class: "btn sm", onclick: reload }, "Coba lagi"));
    return card(
      "1",
      "Rentang tanggal",
      h("div", { class: "grid2 even" }, date("from", "Dari"), date("to", "Sampai")),
      !validRange() ? h("p", { class: "note warn" }, "Tanggal akhir mendahului tanggal awal.") : null,
      h(
        "label",
        { class: "check" },
        h("input", { type: "checkbox", checked: S.opts.skipWeekend, disabled: S.sending, onchange: (ev) => setOpt({ skipWeekend: ev.target.checked }) }),
        "Lewati Sabtu & Minggu di tengah rentang",
      ),
      h("p", { class: "muted" }, "Kegiatan beberapa hari diisikan ke setiap harinya dengan isi dan foto yang sama."),
      S.busy ? h("p", { class: "busy" }, h("span", { class: "spin" }), S.busy) : null,
      S.appError || e ? h("div", { class: "alert" }, [S.appError, e && e.error].filter(Boolean).map((t) => h("p", null, t)), h("div", { class: "row-actions" }, actions)) : null,
      !S.busy && S.jurnal && S.existing
        ? h("div", { class: "between" }, h("p", { class: "muted" }, "Sumber: " + S.jurnalOrigin), h("button", { class: "btn sm ghost", disabled: S.sending, onclick: reload }, "Muat ulang"))
        : null,
    );
  }

  function mappingCard() {
    if (!S.usedCats.length) return null;
    const BADGE = { manual: ["blue", "manual"], skip: ["gray", "dilewati"], jurnal: ["amber", "nama dari Jurnal"] };
    return card(
      "2",
      "Rencana Kinerja",
      h("p", { class: "muted" }, "Dipasangkan otomatis ke daftar Rencana Kinerja di Kinerja Pegawai. Yang tidak ada padanannya memakai nama dari Jurnal."),
      S.usedCats.map((c) => {
        const m = S.rkMap[c.id];
        const [tone, label] = BADGE[m.how] || ["green", "otomatis " + Math.round(m.score * 100) + "%"];
        const opts = [
          { value: "__auto__", label: "Otomatis" + (m.how === "auto" || m.how === "jurnal" ? ": " + m.text : "") },
          { value: c.name, label: "Nama dari Jurnal: " + c.name },
          { value: "__kosong__", label: "Kosongkan" },
          { value: K.SKIP, label: "Lewati (jangan kirim)" },
        ].concat(S.rks.filter((n) => n !== c.name).map((n) => ({ value: n, label: n })));
        const pick = S.picks[c.id];
        return h(
          "div",
          { class: "map" },
          h(
            "div",
            { class: "map-src" },
            h("span", { class: "dot", style: "background:" + (/^#[0-9a-f]{3,8}$/i.test(c.color || "") ? c.color : "#8e8e93") }),
            h("span", { class: "map-name" }, c.name),
            h("span", { class: "count" }, c.count + " kegiatan"),
            h("span", { class: "badge " + tone }, label),
          ),
          selectEl(opts, pick == null ? "__auto__" : pick === "" ? "__kosong__" : pick, (v) => onPick(c.id, v), { disabled: S.sending }),
        );
      }),
    );
  }

  function rowsCard() {
    if (!S.jurnal || !S.existing) return null;
    const groups = { new: S.rows.filter(sendable), invalid: S.rows.filter((r) => r.status === "invalid"), exists: S.rows.filter((r) => r.status === "exists") };
    const tabs = [["new", "Belum ada"], ["invalid", "Tidak dikirim"], ["exists", "Sudah ada"]];
    const list = groups[S.filter];
    const allOn = list.length && list.every((r) => !S.deselected.has(r.id));
    return card(
      "3",
      "Kegiatan",
      h(
        "div",
        { class: "tabs", role: "tablist" },
        tabs.map(([k, label]) =>
          h("button", { class: "tab" + (S.filter === k ? " on" : ""), role: "tab", "aria-selected": String(S.filter === k), onclick: () => ((S.filter = k), render()) }, label, h("span", { class: "n" }, String(groups[k].length))),
        ),
      ),
      S.filter === "new" && list.length
        ? h(
            "label",
            { class: "check all" },
            h("input", {
              type: "checkbox",
              checked: !!allOn,
              disabled: S.sending,
              onchange: (e) => {
                list.forEach((r) => (e.target.checked ? S.deselected.delete(r.id) : S.deselected.add(r.id)));
                render();
              },
            }),
            "Pilih semua (" + list.length + " kegiatan, " + dayCount(list) + " hari)",
          )
        : null,
      list.length ? h("ul", { class: "rows" }, list.map(rowEl)) : h("p", { class: "empty" }, S.rows.length ? "Tidak ada." : "Tidak ada kegiatan Jurnal di rentang ini."),
    );
  }

  function rowEl(r) {
    const a = r.act;
    const res = S.results.get(r.id);
    const can = sendable(r);
    const chip =
      res && !res.ok ? ["red", "gagal"]
      : r.status === "exists" ? ["gray", "sudah ada"]
      : r.status === "invalid" ? ["amber", "tidak dikirim"]
      : r.status === "partial" ? ["amber", r.taken.length + " hari sudah ada"]
      : ["blue", "belum ada"];
    const range = a.endDate && a.endDate > a.startDate ? " s.d. " + fmt(a.endDate) : "";
    const jam = r.jam.mulai ? " · " + r.jam.mulai + (r.jam.selesai ? "–" + r.jam.selesai : "") : "";
    return h(
      "li",
      { class: "r" + (can && S.deselected.has(r.id) ? " off" : "") + (r.status === "exists" ? " exists" : "") },
      h("input", {
        type: "checkbox",
        "aria-label": "Pilih " + a.title,
        checked: can && !S.deselected.has(r.id),
        disabled: !can || S.sending,
        onchange: (e) => {
          e.target.checked ? S.deselected.delete(r.id) : S.deselected.add(r.id);
          render();
        },
      }),
      h(
        "div",
        { class: "r-main" },
        h("div", { class: "r-top" }, h("span", { class: "date" }, fmt(a.startDate) + range + jam), h("span", { class: "badge " + chip[0] }, chip[1])),
        h("div", { class: "r-title" }, a.title || "(tanpa judul)"),
        a.capaian ? h("div", { class: "r-cap" }, a.capaian) : null,
        h("div", { class: "r-meta" }, can ? h("span", null, r.days.length + " hari diisi") : null, h("span", null, r.fotos.length ? r.fotos.length + " foto" : "tanpa foto"), r.notulen ? h("span", null, "notulen PDF") : null),
        r.issues.length ? h("div", { class: "issues" }, r.issues.join(" · ")) : null,
        r.notes.length ? h("div", { class: "notes" }, r.notes.join(" · ")) : null,
        res && !res.ok ? h("div", { class: "issues" }, res.error) : null,
      ),
    );
  }

  function footer() {
    if (!S.jurnal || !S.existing) return null;
    if (S.sending && S.progress) {
      const p = S.progress;
      return h(
        "footer",
        { class: "foot" },
        h(
          "div",
          { class: "prog" },
          h("div", { class: "prog-txt" }, "Kegiatan " + p.done + "/" + p.total + " · " + p.days + "/" + p.allDays + " hari" + (p.fail ? " · " + p.fail + " gagal" : "")),
          h("div", { class: "bar" }, h("i", { style: "width:" + Math.round((p.days / p.allDays) * 100) + "%" })),
        ),
        h("button", { class: "btn", disabled: S.stopReq, onclick: () => ((S.stopReq = true), render()) }, S.stopReq ? "Menghentikan…" : "Hentikan"),
      );
    }
    const sel = selected();
    const s = S.summary;
    const summary = s
      ? h(
          "p",
          { class: "sum " + (s.fail || s.stopped ? "bad" : "good") },
          s.ok + " kegiatan (" + s.days + " hari) tersimpan." + (s.fail ? " " + s.fail + " gagal; pesannya ada di kegiatan itu." : "") + (s.stopped ? " Pengiriman berhenti sebelum selesai. Klik Kirim lagi untuk melanjutkan." : ""),
        )
      : null;
    if (S.confirm) {
      return h(
        "footer",
        { class: "foot col" },
        h("p", { class: "confirm" }, "Isikan ", h("b", null, sel.length + " kegiatan (" + dayCount(sel) + " hari)"), " tanggal " + fmtLong(S.opts.from) + " – " + fmtLong(S.opts.to) + " ke Kinerja Pegawai atas nama " + S.user + "?"),
        h("div", { class: "row-actions end" }, h("button", { class: "btn", onclick: () => ((S.confirm = false), render()) }, "Batal"), h("button", { class: "btn primary", onclick: send }, "Ya, kirim")),
      );
    }
    return h(
      "footer",
      { class: "foot col" },
      summary,
      h("div", { class: "row-actions end" }, h("button", { class: "btn primary", disabled: !sel.length || !!S.busy, onclick: () => ((S.confirm = true), render()) }, sel.length ? "Kirim " + sel.length + " kegiatan" : "Tidak ada yang dipilih")),
    );
  }

  // ── pasang ─────────────────────────────────────────────────────────────────
  // Apps Script menulis ulang dokumen frame setelah skrip ini dimuat (yang juga
  // membuang listener), jadi tunggu sampai form aplikasinya benar-benar ada.
  function start() {
    document.addEventListener("jkk:res", onRes);
    const host = document.createElement("div");
    host.id = "jk-kinerja-bot";
    shadow = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = CSS() + ".fab { right: auto; left: 50%; transform: translateX(-50%); } .fab:hover { transform: translate(-50%, -1px); } .grid2.even { grid-template-columns: 1fr 1fr; }";
    mount = document.createElement("div");
    shadow.append(style, mount);
    document.body.appendChild(host);
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || !S.open || S.sending) return;
      if (S.confirm) S.confirm = false;
      else S.open = false;
      render();
    });
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg && msg.type === "toggle") toggle();
    });
    render();
  }
  let tries = 0;
  const timer = setInterval(() => {
    const app = document.getElementById("fKegiatan") && document.getElementById("fUraian") && document.getElementById("slotPanel");
    if (app) {
      clearInterval(timer);
      start();
    } else if (++tries > 120) clearInterval(timer);
  }, 500);
})();
