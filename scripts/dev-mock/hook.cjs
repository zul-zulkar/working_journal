// Dimuat ke dalam proses Next lewat NODE_OPTIONS=--require (lihat server.mjs).
// Membelokkan SEMUA panggilan Google API ke server tiruan lokal, sehingga
// `npm run dev:mock` tidak mungkin menyentuh spreadsheet atau Drive asli.
const http = require("node:http");
const https = require("node:https");

const PORT = Number(process.env.MOCK_GOOGLE_PORT);
// Bukan semua *.googleapis.com: font Next diunduh dari fonts.googleapis.com.
const HOSTS = new Set([
  "sheets.googleapis.com",
  "www.googleapis.com",
  "oauth2.googleapis.com",
  "drive.googleapis.com",
]);

if (PORT) {
  const original = https.request;
  https.request = function (input, options, cb) {
    if (typeof options === "function") {
      cb = options;
      options = undefined;
    }
    const url = typeof input === "string" ? new URL(input) : input instanceof URL ? input : null;
    const o = url
      ? { hostname: url.hostname, path: url.pathname + url.search, ...(options || {}) }
      : { ...input };
    const host = o.hostname || String(o.host || "").split(":")[0];
    if (!HOSTS.has(host)) return original.apply(https, arguments);
    return http.request(
      {
        method: o.method || "GET",
        path: o.path || "/",
        headers: { ...(o.headers || {}), "x-mock-host": host },
        host: "127.0.0.1",
        port: PORT,
        signal: o.signal,
      },
      cb,
    );
  };
  https.get = function (...args) {
    const req = https.request(...args);
    req.end();
    return req;
  };
}
