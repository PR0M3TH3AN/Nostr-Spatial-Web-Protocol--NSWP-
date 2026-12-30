// Turns a built site with its vercel.json into the same site on Cloudflare: files, and one small helper for sound (cloudflare-sound.js).
//   node scripts/cloudflare-site.mjs <dist> <stage> <worker name> <address> [--test]
// Writes <stage>/site (the files, _headers, _redirects) and <stage>/wrangler.jsonc; sends nothing. `--test` keeps the copy out of search engines.
// Every rule is worked out for every file, written as few patterns, read back the way Cloudflare reads them, and compared: a file whose
// headers would differ stops it. Limits of Cloudflare's own: 100 rules, 2,000 characters a line, 25 MB a file.
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";

const TYPES = { html: "text/html; charset=utf-8", js: "application/javascript; charset=utf-8", json: "application/json; charset=utf-8", css: "text/css; charset=utf-8",
  md: "text/markdown; charset=utf-8", txt: "text/plain; charset=utf-8" };
/** What Vercel adds to a static file by itself. */
const ALWAYS = { "Cache-Control": "public, max-age=0, must-revalidate", "Access-Control-Allow-Origin": "*", "Strict-Transport-Security": "max-age=63072000" };

const under = (dir, base = dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.name === ".vercel" ? [] : e.isDirectory() ? under(join(dir, e.name), base) : [relative(base, join(dir, e.name))]);

/** The headers vercel.json gives an address: every rule that matches, a later one over an earlier one. */
export function headersOf(vercel, path) {
  const out = { ...ALWAYS };
  for (const rule of vercel.headers ?? []) if (new RegExp(`^${rule.source.replaceAll("/(.*)", "/(?:.*)")}$`).test(path)) for (const { key, value } of rule.headers) out[key] = value;
  const type = TYPES[path.endsWith("/") || !/\.[^/]+$/.test(path) ? "html" : path.split(".").pop()];
  if (type && !out["Content-Type"]) out["Content-Type"] = type;
  return out;
}

const matches = (pattern, path) => new RegExp(`^${pattern.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`).test(path);
/** What Cloudflare makes of the rules for one address: a rule's own values stand over what came before, and null takes one away. */
export function read(rules, path) {
  const out = {};
  for (const { pattern, headers } of rules) if (matches(pattern, path)) for (const [k, v] of Object.entries(headers)) if (v === null) delete out[k]; else out[k] = v;
  return out;
}

/** As few rules as give every address its headers: one for all, then by kind, by folder and kind, and at last by name. */
export function rulesFor(wanted) {
  const paths = Object.keys(wanted), rules = [], text = (o) => JSON.stringify(Object.entries(o).sort());
  const most = (list) => { const n = new Map(); for (const p of list) n.set(text(wanted[p]), (n.get(text(wanted[p])) ?? 0) + 1); return Object.fromEntries(JSON.parse([...n].sort((a, b) => b[1] - a[1])[0][0])); };
  const all = most(paths);
  delete all["Content-Type"];
  rules.push({ pattern: "/*", headers: all });
  const add = (pattern, want, whole = true) => {
    const at = paths.filter((p) => matches(pattern, p));
    const now = at.map((p) => read(rules, p)), headers = {};
    for (const [k, v] of Object.entries(want)) if (now.some((h) => h[k] !== v)) headers[k] = v;
    if (whole) for (const h of now) for (const k of Object.keys(h)) if (!(k in want)) headers[k] = null;
    if (Object.keys(headers).length) rules.push({ pattern, headers });
  };
  const wrong = (p) => text(read(rules, p)) !== text(wanted[p]);
  const groups = (key) => { const g = new Map(); for (const p of paths) { const k = key(p); if (k) g.set(k, [...(g.get(k) ?? []), p]); } return g; };
  const kind = (p) => /\.([^/.]+)$/.exec(p)?.[1];
  for (const [k, list] of groups((p) => kind(p) && `/*.${kind(p)}`)) if (list.some(wrong) && TYPES[k.slice(3)]) add(k, { "Content-Type": most(list)["Content-Type"] }, false);
  for (const [k, list] of groups((p) => { const d = p.split("/")[1]; return kind(p) && p.split("/").length > 2 && `/${d}/*.${kind(p)}`; }))
    if (list.filter(wrong).length > 1 && new Set(list.map((p) => text(wanted[p]))).size === 1) add(k, wanted[list[0]]);
  for (const p of paths) if (wrong(p)) add(p, wanted[p]);
  return rules;
}

export function stage(dist, out, name, address, test = false) {
  const vercel = JSON.parse(readFileSync(join(dist, "vercel.json"), "utf8")), files = under(dist).filter((f) => f !== "vercel.json");
  const unknown = Object.keys(vercel).filter((k) => !["headers", "redirects", "$schema"].includes(k));
  if (unknown.length) throw new Error(`${unknown.join(", ")} in vercel.json: this script doesn't know it yet`);
  for (const f of files) if (statSync(join(dist, f)).size > 25 * 1024 * 1024) throw new Error(`${f} is over 25 MB`);
  const pages = files.filter((f) => f.endsWith("/index.html")).map((f) => `/${f.slice(0, -11)}`);
  const paths = ["/", ...pages, ...pages.map((p) => `${p}/`), ...files.map((f) => `/${f}`)];
  const wanted = Object.fromEntries(paths.map((p) => [p, headersOf(vercel, p)]));
  const rules = rulesFor(wanted);
  for (const p of paths) {
    const got = read(rules, p), a = JSON.stringify(Object.entries(got).sort()), b = JSON.stringify(Object.entries(wanted[p]).sort());
    if (a !== b) throw new Error(`${p} would get other headers:\n${a}\n${b}`);
  }
  if (test) rules[0].headers["X-Robots-Tag"] = "noindex";
  if (rules.length > 100) throw new Error(`${rules.length} rules, 100 at most`);
  const text = rules.map(({ pattern, headers }, i) => [pattern, ...(i ? Object.keys(headers) : ["Cache-Control"]).map((k) => `  ! ${k}`), ...Object.entries(headers).filter(([, v]) => v !== null).map(([k, v]) => `  ${k}: ${v}`), ""].join("\n")).join("\n");
  const long = text.split("\n").find((l) => l.length > 2000);
  if (long) throw new Error(`a line of ${long.length} characters, 2,000 at most: ${long.slice(0, 60)}`);
  // A redirect from another host (an old address) can't stand in the site's own files: it is returned, for whoever moves the site to see to.
  const hosts = (vercel.redirects ?? []).filter((r) => r.has?.every((h) => h.type === "host"));
  const moved = (vercel.redirects ?? []).filter((r) => !hosts.includes(r)).map((r) => {
    if (/[()[\]\\|]/.test(r.source) || r.has || r.missing) throw new Error(`the redirect from ${r.source} isn't a plain one`);
    return `${r.source} ${r.destination} ${r.statusCode ?? (r.permanent === false ? 307 : 308)}`;
  });
  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(out, "site"), { recursive: true });
  cpSync(dist, join(out, "site"), { recursive: true, filter: (f) => !["vercel.json", ".vercel"].includes(relative(dist, f)) });
  writeFileSync(join(out, "site/_headers"), text);
  writeFileSync(join(out, "site/_redirects"), [...moved, "/ /index.html 200", ...pages.flatMap((p) => [`${p} ${p}/index.html 200`, `${p}/ ${p}/index.html 200`])].join("\n") + "\n");
  const sound = [...new Set(files.filter((f) => /\.(ogg|mp3|m4a|wav|webm|mp4)$/.test(f)).map((f) => `/*.${f.split(".").pop()}`))];
  if (sound.length) cpSync(new URL("./cloudflare-sound.js", import.meta.url), join(out, "sound.js"));
  writeFileSync(join(out, "wrangler.jsonc"), JSON.stringify({ name, ...(sound.length ? { main: "sound.js" } : {}), compatibility_date: "2026-12-17", workers_dev: false, preview_urls: false,
    routes: [{ pattern: address, custom_domain: true }], assets: { directory: "./site", html_handling: "none", not_found_handling: "none", ...(sound.length ? { binding: "ASSETS", run_worker_first: sound } : {}) } }, null, 2) + "\n");
  return { files: files.length, rules: rules.length, paths, hosts: hosts.flatMap((r) => r.has.map((h) => h.value)) };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [dist, out, name, address] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  if (!address) throw new Error("Give <dist> <stage> <worker name> <address> [--test]");
  const { files, rules, hosts } = stage(dist, out, name, address, process.argv.includes("--test"));
  console.log(`${files} files, ${rules} rules, ready in ${out}. Nothing is sent.${hosts.length ? ` Old addresses that forward here and need a home of their own: ${hosts.join(", ")}` : ""}`);
}
