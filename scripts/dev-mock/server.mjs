// `npm run dev:mock` — jalankan aplikasi lengkap (termasuk simpan / hapus /
// impor / bagikan) terhadap Google Sheets & Drive TIRUAN di memori.
// .env.local menunjuk ke spreadsheet produksi yang sedang dipakai, jadi alur
// tulis selalu diuji di sini. Data kembali ke contoh awal tiap kali dijalankan.
//
//   http://localhost:3100   kata sandi: "uji"
//   GET  http://127.0.0.1:3199/__state   isi spreadsheet tiruan saat ini
//   POST http://127.0.0.1:3199/__fail    {"mode":"write"|"read"|"off"} simulasi gangguan
import { spawn } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sampleTabs } from "./data.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const PORT = Number(process.env.PORT || 3100);
const GPORT = Number(process.env.MOCK_GOOGLE_PORT || 3199);

let fail = "off";
const files = new Map();
const tabs = new Map(
  Object.entries(sampleTabs()).map(([title, rows], i) => [title, { sheetId: i + 1, rowCount: 1000, rows }]),
);

const colIdx = (s) => [...s].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
function parseRange(range) {
  const [tab, ref] = decodeURIComponent(range).split("!");
  const m = /^([A-Z]+)(\d*)(?::([A-Z]+)(\d*))?$/.exec(ref);
  return { tab: tabs.get(tab), c0: colIdx(m[1]), r0: m[2] ? Number(m[2]) - 1 : 0, c1: m[3] ? colIdx(m[3]) : colIdx(m[1]), r1: m[4] ? Number(m[4]) : Infinity };
}
function readRange(range) {
  const { tab, c0, r0, c1, r1 } = parseRange(range);
  const out = tab.rows.slice(r0, r1).map((r) => {
    const row = r.slice(c0, c1 + 1).map((v) => v ?? "");
    while (row.length && row[row.length - 1] === "") row.pop(); // seperti Sheets asli
    return row;
  });
  while (out.length && !out[out.length - 1].length) out.pop();
  return out.length ? { range, values: out } : { range };
}
function writeRange(range, values) {
  const { tab, c0, r0 } = parseRange(range);
  values.forEach((row, i) => {
    const target = (tab.rows[r0 + i] ||= []);
    row.forEach((v, j) => (target[c0 + j] = String(v)));
  });
}
function batchUpdate(requests) {
  for (const q of requests) {
    if (q.addSheet) tabs.set(q.addSheet.properties.title, { sheetId: tabs.size + 1, rowCount: 1000, rows: [] });
    const byId = (id) => [...tabs.values()].find((t) => t.sheetId === id);
    if (q.appendDimension) byId(q.appendDimension.sheetId).rowCount += q.appendDimension.length;
    if (q.updateCells) {
      const { range, rows } = q.updateCells;
      byId(range.sheetId).rows = [
        byId(range.sheetId).rows[0],
        ...rows.map((r) => r.values.map((v) => v.userEnteredValue?.stringValue ?? "")),
      ];
    }
  }
}
const svg = (id) => {
  const h = [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 7);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="720"><rect width="960" height="720" fill="hsl(${h} 28% 72%)"/><circle cx="700" cy="190" r="80" fill="hsl(${h} 40% 86%)"/><path d="M0 720 300 330l180 210 150-160 330 340z" fill="hsl(${h} 26% 48%)"/><text x="40" y="70" font-family="sans-serif" font-size="34" fill="#fff">${id}</text></svg>`;
};

http
  .createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks);
    const json = (o, status = 200) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(o));
    };
    const body = () => (raw.length ? JSON.parse(raw.toString("utf8")) : {});
    const url = new URL(req.url, "http://mock");
    const p = url.pathname;
    try {
      if (p === "/__state") return json(Object.fromEntries([...tabs].map(([k, t]) => [k, t.rows])));
      if (p === "/__fail") return json({ fail: (fail = body().mode || "off") });
      if (p.endsWith("/token")) return json({ access_token: "mock", expires_in: 3600, token_type: "Bearer" });

      if (p.startsWith("/upload/drive/v3/files")) {
        const id = `up-${files.size + 1}`;
        // multipart/related: bagian kedua adalah gambar.
        const boundary = /boundary=([^;]+)/.exec(req.headers["content-type"] || "")?.[1];
        const at = raw.lastIndexOf("\r\n\r\n", raw.lastIndexOf(`--${boundary}`));
        const head = raw.subarray(0, at).toString("latin1");
        const type = [...head.matchAll(/content-type:\s*([^\r\n]+)/gi)].pop()?.[1] || "image/jpeg";
        files.set(id, { type, data: raw.subarray(at + 4, raw.lastIndexOf(`\r\n--${boundary}`)) });
        return json({ id, name: /"name":"([^"]+)"/.exec(head)?.[1] || "gambar.jpg" });
      }
      const f = /^\/drive\/v3\/files\/([^/]+)$/.exec(p);
      if (f) {
        const id = decodeURIComponent(f[1]);
        const up = files.get(id);
        if (url.searchParams.get("alt") !== "media") return json({ mimeType: up ? up.type : "image/svg+xml" });
        res.writeHead(200, { "content-type": up ? up.type : "image/svg+xml" });
        return res.end(up ? up.data : svg(id));
      }

      const s = /^\/v4\/spreadsheets\/[^/:]+(.*)$/.exec(p);
      if (s) {
        const rest = s[1];
        const write = req.method !== "GET";
        if ((write && fail === "write") || (!write && fail === "read")) return json({ error: { code: 500, message: "mock failure" } }, 500);
        if (rest === "" && !write)
          return json({ sheets: [...tabs].map(([title, t]) => ({ properties: { sheetId: t.sheetId, title, gridProperties: { rowCount: t.rowCount } } })) });
        if (rest === ":batchUpdate") return batchUpdate(body().requests), json({});
        if (rest === "/values:batchUpdate") {
          for (const d of body().data) writeRange(d.range, d.values);
          return json({});
        }
        if (rest === "/values:batchGet") return json({ valueRanges: url.searchParams.getAll("ranges").map(readRange) });
        const v = /^\/values\/(.+?)(:append)?$/.exec(rest);
        if (v && v[2]) {
          const { tab } = parseRange(v[1]);
          tab.rows.push(...body().values.map((r) => r.map(String)));
          return json({});
        }
        if (v) return json(readRange(v[1]));
      }
      json({ error: { code: 404, message: `mock: ${req.method} ${req.url}` } }, 404);
    } catch (err) {
      console.error("[mock]", req.method, req.url, err);
      json({ error: { code: 500, message: String(err) } }, 500);
    }
  })
  .listen(GPORT, "127.0.0.1", () => {
    const { privateKey } = generateKeyPairSync("rsa", {
      modulusLength: 2048,
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
    });
    const hook = path.join(here, "hook.cjs").replace(/\\/g, "/");
    const mode = process.argv[2] === "start" ? "start" : "dev";
    const child = spawn(process.execPath, [path.join(root, "node_modules/next/dist/bin/next"), mode, "-p", String(PORT)], {
      cwd: root,
      stdio: "inherit",
      // Nilai di sini mengalahkan .env.local, jadi kredensial asli tak terbaca.
      env: {
        ...process.env,
        NODE_OPTIONS: `--require "${hook}"`,
        MOCK_GOOGLE_PORT: String(GPORT),
        GOOGLE_SHEET_ID: "mock-sheet",
        GOOGLE_SERVICE_ACCOUNT_JSON: JSON.stringify({ client_email: "mock@example.test", private_key: privateKey }),
        GOOGLE_DRIVE_FOLDER_ID: "mock-folder",
        GOOGLE_OAUTH_CLIENT_ID: "mock",
        GOOGLE_OAUTH_CLIENT_SECRET: "mock",
        GOOGLE_OAUTH_REFRESH_TOKEN: "mock",
        BLOB_STORE_ID: "",
        BLOB_READ_WRITE_TOKEN: "",
        SHARE_TOKEN_SECRET: "mock-share-secret",
        APP_PASSWORD: "uji",
      },
    });
    child.on("exit", (code) => process.exit(code ?? 0));
    for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
    console.log(`[mock] Google tiruan di http://127.0.0.1:${GPORT} · aplikasi di http://localhost:${PORT} (kata sandi: uji)`);
  });
