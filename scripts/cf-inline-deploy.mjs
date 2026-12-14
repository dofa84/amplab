// Deploys an OpenNext build without Workers Static Assets: assets are bundled into the
// worker and served by a wrapper. Needed because this environment's proxy rewrites the
// Authorization header that the asset-upload step relies on.
// Usage: node scripts/cf-inline-deploy.mjs <appDir> <workerName> [--dry-run]
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const [appDir, name, flag] = process.argv.slice(2);
const app = path.resolve(appDir);
const assetsDir = path.join(app, ".open-next/assets");
const TYPES = { ".js": "application/javascript", ".css": "text/css", ".ico": "image/x-icon", ".svg": "image/svg+xml",
  ".png": "image/png", ".woff2": "font/woff2", ".json": "application/json", ".txt": "text/plain", ".html": "text/html" };
const TEXT = new Set([".js", ".css", ".svg", ".json", ".txt", ".html", ""]);

const files = {};
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { walk(p); continue; }
    const rel = "/" + path.relative(assetsDir, p).split(path.sep).join("/");
    const ext = path.extname(p);
    const text = TEXT.has(ext);
    files[rel] = { t: TYPES[ext] ?? "application/octet-stream", s: text ? fs.readFileSync(p, "utf8") : fs.readFileSync(p).toString("base64"), b: !text };
  }
})(assetsDir);

const out = path.join(app, ".open-next/inline");
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, "assets.js"), `export default ${JSON.stringify(files)};`);
fs.writeFileSync(path.join(out, "entry.js"), `
import worker from "../worker.js";
import FILES from "./assets.js";
export * from "../worker.js";
function serve(raw) {
  let pathname = raw;
  try { pathname = decodeURIComponent(raw); } catch {}
  const f = FILES[pathname] ?? FILES[pathname.replace(/\\/$/, "") + "/index.html"];
  if (!f) return null;
  const body = f.b ? Uint8Array.from(atob(f.s), (c) => c.charCodeAt(0)) : f.s;
  const immutable = pathname.startsWith("/_next/static/");
  return new Response(body, { headers: { "content-type": f.t,
    "cache-control": immutable ? "public, max-age=31536000, immutable" : "public, max-age=0, must-revalidate" } });
}
const ASSETS = { fetch: async (req) => serve(new URL(typeof req === "string" ? req : req.url).pathname) ?? new Response("Not found", { status: 404 }) };
export default {
  async fetch(request, env, ctx) {
    const hit = request.method === "GET" || request.method === "HEAD" ? serve(new URL(request.url).pathname) : null;
    if (hit) return hit;
    return worker.fetch(request, { ...env, ASSETS }, ctx);
  },
  ...(worker.scheduled ? { scheduled: worker.scheduled } : {}),
};
`);

const base = JSON.parse(fs.readFileSync(path.join(app, "wrangler.jsonc"), "utf8").replace(/^\s*\/\/.*$/gm, ""));
delete base.assets;
const cfg = { ...base, name, main: "entry.js", no_bundle: false };
const deployDir = path.join(app, ".cfdeploy");
fs.mkdirSync(deployDir, { recursive: true });
fs.writeFileSync(path.join(deployDir, "wrangler.json"), JSON.stringify({ ...cfg, main: "../.open-next/inline/entry.js" }, null, 2));
const args = ["wrangler", "deploy", "-c", path.join(deployDir, "wrangler.json"), ...(flag === "--dry-run" ? ["--dry-run", "--outdir", path.join(deployDir, "dist")] : [])];
execFileSync("npx", args, { cwd: deployDir, stdio: "inherit" });
