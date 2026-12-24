// ── Pembantu DOM + gaya panel ────────────────────────────────────────────────
// Dipakai bersama oleh panel KipApp (panel.js) dan panel Kinerja Pegawai
// (kinerja/panel.js). Dimuat lebih dulu lewat manifest.
window.JKUI = (() => {
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (v == null || v === false) continue;
        if (k === "class") el.className = v;
        else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
        else if (typeof v === "boolean") el[k] = v;
        else el.setAttribute(k, v);
      }
    }
    for (const c of kids.flat(Infinity)) {
      if (c == null || c === false) continue;
      el.append(c instanceof Node ? c : String(c));
    }
    return el;
  }

  function selectEl(options, value, onChange, attrs) {
    const sel = h(
      "select",
      Object.assign({ onchange: (e) => onChange(e.target.value) }, attrs || {}),
      options.map((o) => h("option", { value: o.value, disabled: !!o.disabled }, o.label)),
    );
    sel.value = value;
    return sel;
  }

  // ── gaya (mengikuti token warna Jurnal Kinerja) ────────────────────────────
  function CSS() {
    return `
:host { all: initial; }
* { box-sizing: border-box; }
.wrap, .fab { font: 13px/1.45 -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; color: #1d1d1f; }
button, select, input { font: inherit; color: inherit; }
.fab { position: fixed; right: 20px; bottom: 20px; z-index: 2147483000; display: flex; align-items: center; gap: 8px;
  padding: 9px 16px 9px 9px; border: 0; border-radius: 999px; background: #1d1d1f; color: #fff; font-weight: 600;
  box-shadow: 0 6px 24px rgba(0,0,0,.22); cursor: pointer; transition: transform .15s; }
.fab:hover { transform: translateY(-1px); }
.fab-dot { width: 24px; height: 24px; border-radius: 50%; background: #0a84ff; display: grid; place-items: center; font-size: 12px; }
.scrim { position: fixed; inset: 0; z-index: 2147483000; background: rgba(0,0,0,.18); }
.drawer { position: fixed; top: 0; right: 0; bottom: 0; z-index: 2147483001; width: min(580px, 100vw); background: #f5f5f7;
  display: flex; flex-direction: column; box-shadow: -10px 0 40px rgba(0,0,0,.18); }
.head { display: flex; align-items: center; justify-content: space-between; padding: 16px 18px; background: #fff; border-bottom: 1px solid rgba(0,0,0,.08); }
.title { font-size: 16px; font-weight: 700; letter-spacing: -.01em; }
.sub { font-size: 12px; color: #6e6e73; }
.icon { width: 32px; height: 32px; border: 0; border-radius: 50%; background: rgba(0,0,0,.05); font-size: 20px; line-height: 1; cursor: pointer; }
.icon:hover { background: rgba(0,0,0,.09); }
.body { flex: 1; overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 12px; }
.card { background: #fff; border-radius: 12px; padding: 14px; border: 1px solid rgba(0,0,0,.06); }
.card h3 { margin: 0 0 10px; font-size: 14px; font-weight: 650; display: flex; align-items: center; gap: 8px; }
.step { width: 20px; height: 20px; border-radius: 50%; background: #0a84ff; color: #fff; font-size: 11px; display: grid; place-items: center; }
.grid2 { display: grid; grid-template-columns: 110px 1fr; gap: 10px; }
label > span { display: block; font-size: 12px; color: #6e6e73; margin-bottom: 4px; }
label.stack { display: block; margin-bottom: 10px; }
select, input.text { width: 100%; padding: 8px 10px; border: 1px solid rgba(0,0,0,.14); border-radius: 8px; background: #fff; outline: none; }
select:focus, input.text:focus { border-color: #0a84ff; box-shadow: 0 0 0 3px rgba(10,132,255,.15); }
select.need { border-color: #ff3b30; }
input.text { margin-bottom: 10px; }
.check { display: flex; align-items: center; gap: 8px; cursor: pointer; margin: 4px 0; }
.check input, .r > input { width: 16px; height: 16px; accent-color: #0a84ff; margin: 0; flex: none; }
.muted { color: #6e6e73; margin: 8px 0 0; font-size: 12.5px; }
.src { margin: 0 0 4px; font-size: 12px; color: #0a84ff; word-break: break-all; }
.note { margin: 8px 0 0; font-size: 12.5px; padding: 8px 10px; border-radius: 8px; }
.warn { background: #fff4e5; color: #8a4b00; }
.busy { display: flex; align-items: center; gap: 8px; color: #6e6e73; margin: 10px 0 0; }
.spin { width: 14px; height: 14px; border-radius: 50%; border: 2px solid rgba(0,0,0,.1); border-top-color: #0a84ff; animation: s .8s linear infinite; }
@keyframes s { to { transform: rotate(360deg); } }
.alert { margin-top: 10px; padding: 10px 12px; border-radius: 8px; background: #fff0f0; color: #a1000b; }
.alert p { margin: 0 0 8px; }
.row-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.row-actions.end { justify-content: flex-end; }
.between { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.between .muted { margin: 0; }
.btn { padding: 8px 14px; border-radius: 8px; border: 1px solid rgba(0,0,0,.14); background: #fff; font-weight: 600; cursor: pointer; }
.btn:hover:not(:disabled) { background: #f2f2f7; }
.btn.primary { background: #0a84ff; border-color: #0a84ff; color: #fff; }
.btn.primary:hover:not(:disabled) { background: #0071e3; }
.btn.ghost { border-color: transparent; color: #0a84ff; }
.btn.sm { padding: 5px 10px; font-size: 12.5px; }
.btn:disabled { opacity: .45; cursor: default; }
.map { padding: 10px 0; border-top: 1px solid rgba(0,0,0,.06); }
.map-src { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; flex-wrap: wrap; }
.map-name { font-weight: 600; flex: 1 1 200px; min-width: 0; }
.dot { width: 9px; height: 9px; border-radius: 50%; flex: none; }
.count { font-size: 12px; color: #6e6e73; }
.badge { font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 999px; white-space: nowrap; }
.badge.green { background: #e3f6e8; color: #1b7a34; }
.badge.blue { background: #e5f1ff; color: #0060c7; }
.badge.red { background: #ffe9e8; color: #c4170c; }
.badge.amber { background: #fff1db; color: #9a5300; }
.badge.gray { background: #f0f0f2; color: #6e6e73; }
.tabs { display: flex; gap: 4px; background: #f2f2f7; padding: 3px; border-radius: 9px; margin-bottom: 10px; flex-wrap: wrap; }
.tab { flex: 1; border: 0; background: transparent; padding: 6px 8px; border-radius: 7px; cursor: pointer; font-weight: 600; font-size: 12.5px; color: #3a3a3c; white-space: nowrap; }
.tab.on { background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.12); color: #1d1d1f; }
.tab .n { margin-left: 6px; font-size: 11px; color: #6e6e73; }
.tab.warn .n { color: #c4170c; }
.check.all { margin-bottom: 6px; font-weight: 600; }
.rows { list-style: none; margin: 0; padding: 0; }
.r { display: flex; gap: 10px; padding: 10px 0; border-top: 1px solid rgba(0,0,0,.06); }
.r > input { margin-top: 2px; }
.r.off .r-main { opacity: .5; }
.r.exists .r-main { opacity: .7; }
.r-main { flex: 1; min-width: 0; }
.r-top { display: flex; justify-content: space-between; gap: 8px; align-items: center; }
.date { font-size: 12px; color: #6e6e73; font-variant-numeric: tabular-nums; }
.r-title { font-weight: 600; margin-top: 2px; }
.r-cap { color: #3a3a3c; margin-top: 2px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.r-meta { display: flex; flex-wrap: wrap; gap: 4px 12px; margin-top: 4px; font-size: 11.5px; color: #6e6e73; }
.r-meta span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.issues { margin-top: 4px; font-size: 12px; color: #c4170c; }
.notes { margin-top: 4px; font-size: 12px; color: #9a5300; }
.empty { color: #6e6e73; text-align: center; padding: 18px 0 8px; margin: 0; }
.foot { display: flex; align-items: center; gap: 12px; padding: 12px 14px; background: #fff; border-top: 1px solid rgba(0,0,0,.08); }
.foot.col { flex-direction: column; align-items: stretch; gap: 8px; }
.prog { flex: 1; }
.prog-txt { font-size: 12.5px; margin-bottom: 6px; font-variant-numeric: tabular-nums; }
.bar { height: 6px; background: #f0f0f2; border-radius: 3px; overflow: hidden; }
.bar i { display: block; height: 100%; background: #0a84ff; transition: width .2s; }
.sum { margin: 0; font-size: 12.5px; padding: 8px 10px; border-radius: 8px; }
.sum.good { background: #e3f6e8; color: #1b7a34; }
.sum.bad { background: #fff0f0; color: #a1000b; }
.confirm { margin: 0; }
.modal { position: absolute; inset: 0; background: rgba(0,0,0,.3); display: grid; place-items: center; padding: 16px; }
.modal-box { background: #fff; border-radius: 12px; width: 100%; max-height: calc(100vh - 32px); display: flex; flex-direction: column; gap: 10px; padding: 14px; box-shadow: 0 10px 40px rgba(0,0,0,.25); }
.modal pre { margin: 0; flex: 1; min-height: 0; overflow: auto; background: #f5f5f7; border-radius: 8px; padding: 10px; font: 11.5px/1.5 ui-monospace, SFMono-Regular, Consolas, monospace; white-space: pre-wrap; word-break: break-word; }
@media (max-width: 560px) { .grid2 { grid-template-columns: 1fr; } }
`;
  }

  return { h, selectEl, CSS };
})();
