// Where the time goes before a thing in the Bag shows its picture (docs/backlog/item-pictures-fast.md, step 1: measure
// first). For a fresh guest opening the Bag with the six starter items in it, in a world alone (this checkout's Grove)
// and under a stand-in client whose Bag draws pictures (trials/stand-in-client, built from `with-pictures.ts`), on a first visit and
// a second (the page loaded again, the browser's own cache kept). And a third: a page of its client's own origin (as a
// client's room is), its own Bag said up to the client above, with its pictures: the client is served at the world's
// origin, `/client/`, and the world told it is the client's own (`__nswpTrial.own`); the tiles are read from the
// client's menu, so a tile counts as pictured only once the world has said its picture up (the live portal, 0.103.0).
//
// For each tile: when its item's note came from the relays, when its model's file was asked for and came, and when
// its picture was there; the rest of the time after the file is reading the model and drawing the still. And
// whether any tile never had a picture.
//
// What is real: this checkout's Grove and kit, the six starter items as they are signed (sites/items/*.event.json)
// and their model files (sites/items/models/), a real Chrome. What is a stand-in, and how it is set:
// - **The relays:** the kit's four default relays answered by this script, each as fast as `RELAY_MS` says, and one
//   never answering at all (as some don't): the note's own words, from its signed event.
// - **The file host:** the kit's own (`grove.bitblocks.network/items/`), served by a local HTTPS server this script
//   starts, with the real host's caching (`public, max-age=31536000, immutable`), after `FILE_MS` and at `FILE_BPS`.
//   Chrome is pointed at it by its own host rules, so its HTTP cache works as it does on the real site (Playwright's
//   own routing would switch that cache off). The server's certificate is made for this run and thrown away, and
//   Chrome is told to trust its key, since Chrome keeps nothing in its cache from a site whose certificate it
//   doesn't. The world and the client are served by the same server.
// Nothing is fetched from or sent anywhere else.
//
//   npm run build && npm run trial -- trials/bag-timing.mjs
import { createServer } from "node:https";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { build } = await import(`${NSWP}/node_modules/esbuild/lib/main.js`);

const DIST = join(NSWP, "sites", "grove", "dist");
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the sites first: npm run build");
const WORLD = "grove.localhost";
const CLIENT = "client.localhost";
const FILES = "grove.bitblocks.network";
/** How long each of the kit's default relays takes to answer, in ms; null never answers. */
const RELAY_MS = { "nos.lol": 250, "relay.primal.net": 600, "relay.snort.social": 1800, "nostr.mom": null };
/** The file host: how long before the first byte, and how fast after it. */
const FILE_MS = 300;
const FILE_BPS = 2_000_000;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg", ".woff2": "font/woff2" };

// The six starter items, as signed.
const events = readdirSync(join(NSWP, "sites", "items")).filter((f) => f.endsWith(".event.json")).map((f) => JSON.parse(readFileSync(join(NSWP, "sites", "items", f), "utf8")));
const coordOf = (e) => `${e.kind}:${e.pubkey}:${e.tags.find((t) => t[0] === "d")[1]}`;
const nameOf = (e) => e.tags.find((t) => t[0] === "d")[1];
const shaOf = (e) => e.tags.find((t) => t[0] === "model").find((x) => /^[0-9a-f]{64}$/.test(x));
const coords = events.map(coordOf);

// The stand-in client, with pictures.
const bundle = await build({ entryPoints: [join(NSWP, "trials", "stand-in-client", "with-pictures.ts")], bundle: true, format: "esm", target: "es2022", write: false, logLevel: "warning", absWorkingDir: NSWP });
const clientJs = bundle.outputFiles[0].text;
const clientPage = (at) => `<!doctype html><meta charset="utf-8"><title>stand-in client</title>
<style>html,body{margin:0;height:100%;background:#000}iframe{border:0;width:100%;height:100%;display:block}</style>
<iframe id="view" src="https://${WORLD}/"></iframe>
<script type="module" src="${at}app.js"></script>`;

/** What happened, by the clock, for the visit going on now. */
let log = [];
const mark = (what, item, extra = {}) => log.push({ at: Date.now(), what, item, ...extra });

// ---- The local server: the world, the client, and the file host.
const dir = mkdtempSync(join(tmpdir(), "bag-timing-"));
writeFileSync(join(dir, "names.cnf"), `[req]\ndistinguished_name=n\n[n]\n[x]\nsubjectAltName=DNS:${WORLD},DNS:${CLIENT},DNS:${FILES}\n`);
execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", join(dir, "key.pem"), "-out", join(dir, "cert.pem"), "-days", "1", "-subj", "/CN=bag-timing", "-config", join(dir, "names.cnf"), "-extensions", "x"], { stdio: "ignore" });
const spki = execFileSync("sh", ["-c", `openssl x509 -in "${join(dir, "cert.pem")}" -pubkey -noout | openssl pkey -pubin -outform der | openssl dgst -sha256 -binary | base64`]).toString().trim();
const server = createServer({ cert: readFileSync(join(dir, "cert.pem")), key: readFileSync(join(dir, "key.pem")) }, (req, res) => {
  const host = (req.headers.host ?? "").split(":")[0];
  const url = new URL(req.url ?? "/", `https://${host}`);
  if (/\.glb$/.test(url.pathname)) mark("glb asked", `${host}${url.pathname.slice(0, 30)}`);
  if (host === FILES && url.pathname.startsWith("/items/")) {
    const sha = url.pathname.slice("/items/".length).replace(/\.glb$/, "");
    const file = join(NSWP, "sites", "items", "models", `${sha}.glb`);
    const item = events.find((e) => shaOf(e) === sha);
    mark("file asked", item ? nameOf(item) : sha);
    if (!/^[0-9a-f]{64}$/.test(sha) || !existsSync(file)) return void (res.writeHead(404).end());
    const body = readFileSync(file);
    setTimeout(() => {
      res.writeHead(200, { "content-type": "model/gltf-binary", "cache-control": "public, max-age=31536000, immutable", "access-control-allow-origin": "*", "content-length": body.length });
      res.end(body);
      mark("file sent", item ? nameOf(item) : sha, { bytes: body.length });
    }, FILE_MS + (body.length / FILE_BPS) * 1000);
    return;
  }
  if (host === CLIENT) {
    if (url.pathname === "/app.js") return void res.writeHead(200, { "content-type": TYPES[".js"] }).end(clientJs);
    return void res.writeHead(200, { "content-type": TYPES[".html"] }).end(clientPage("/"));
  }
  // The client at the world's own origin: the world below is its own page.
  if (host === WORLD && url.pathname.startsWith("/client/")) {
    if (url.pathname === "/client/app.js") return void res.writeHead(200, { "content-type": TYPES[".js"] }).end(clientJs);
    return void res.writeHead(200, { "content-type": TYPES[".html"] }).end(clientPage("/client/"));
  }
  if (host === WORLD) {
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return void res.writeHead(404).end();
    return void res.writeHead(200, { ...siteRules(DIST)(url.pathname), "content-type": TYPES[extname(on)] ?? "application/octet-stream", "cache-control": "no-cache" }).end(readFileSync(on));
  }
  res.writeHead(404).end();
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const PORT = server.address().port;

const browser = await pw.chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", `--ignore-certificate-errors-spki-list=${spki}`, `--host-resolver-rules=MAP ${WORLD} 127.0.0.1:${PORT}, MAP ${CLIENT} 127.0.0.1:${PORT}, MAP ${FILES} 127.0.0.1:${PORT}, MAP * ~NOTFOUND`],
});
const results = {};
// Each case `RUNS` times (a fresh guest each time), as this machine's load swings: the median, and the range.
const RUNS = Number(process.env.RUNS ?? 3);
const summary = {};
const median = (xs) => {
  const v = xs.filter((x) => typeof x === "number").sort((a, b) => a - b);
  return v.length ? v[Math.floor((v.length - 1) / 2)] : null;
};
try {
  /** A fresh guest's browser: its own storage and cache, kept across the two visits. */
  const guest = async (kind) => {
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 } });
    if (kind === "world") await ctx.addInitScript(`if (location.hostname === ${JSON.stringify(WORLD)}) window.__nswpTrial = { has: ${JSON.stringify(coords)} };`);
    if (kind === "own") await ctx.addInitScript(`if (location.hostname === ${JSON.stringify(WORLD)} && !location.pathname.startsWith("/client/")) window.__nswpTrial = { has: ${JSON.stringify(coords)}, own: true };`);
    // In the world's page: each time the brass lantern's or the dart blaster's tile is taken away or put in, and by what.
    if (kind === "own" && process.env.WATCH_TILES) await ctx.addInitScript(`if (!location.pathname.startsWith("/client/")) { window.__tiles = []; const t = setInterval(() => { const c = window.__nswpTest?.controls; if (!c) return; clearInterval(t); for (const m of ["add", "remove"]) { const was = c[m].bind(c); c[m] = (...a) => { const ids = m === "remove" ? [a[0]] : a.map((x) => x && x.id); if (ids.some((id) => /brass-lantern|dart-blaster/.test(String(id)) && !/kept/.test(String(id)))) window.__tiles.push([Date.now(), m, ids.filter((id) => /brass-lantern|dart-blaster/.test(String(id))).join(","), (new Error().stack || "").split("\\n").slice(2, 6).map((l) => l.trim().slice(0, 90)).join(" < ")]); return was(...a); }; } }, 5); }`);
    // In the client's page: each picture word it hears from the world below, by id and when, and each world word's
    // Bag rows: what the client could have let go and when.
    if (kind === "own") await ctx.addInitScript(`if (location.pathname.startsWith("/client/")) { window.__heard = []; addEventListener("message", (e) => { const d = e.data; if (!d || d.nswp !== "menu") return; if (d.picture) window.__heard.push([Date.now(), "picture", d.id]); else if (d.world) window.__heard.push([Date.now(), "world", (d.world.sections.find((s) => s.id === "bag")?.rows ?? []).map((r) => r.id + ":" + (r.kind ?? "") + (r.picture !== undefined ? ":p" : "")).join(",")]); }); }`);
    await ctx.routeWebSocket(/^wss?:\/\//, (ws) => {
      const relay = new URL(ws.url()).host;
      const wait = RELAY_MS[relay];
      ws.onMessage((raw) => {
        let m;
        try { m = JSON.parse(String(raw)); } catch { return; }
        if (m[0] !== "REQ") return;
        const [, sub, ...filters] = m;
        const wanted = events.filter((e) => filters.some((f) => f.kinds?.includes(e.kind) && (!f.authors || f.authors.includes(e.pubkey)) && (!f["#d"] || f["#d"].includes(nameOf(e)))));
        for (const e of wanted) mark("note asked", nameOf(e), { relay });
        if (wait === null || wait === undefined) return;
        setTimeout(() => {
          try {
            for (const e of wanted) {
              ws.send(JSON.stringify(["EVENT", sub, e]));
              mark("note sent", nameOf(e), { relay });
            }
            ws.send(JSON.stringify(["EOSE", sub]));
          } catch { /* closed meanwhile */ }
        }, wait);
      });
    });
    return ctx;
  };
  /** One visit: open the page, the Bag up as soon as it can be, and the time each tile's picture was there. */
  const visit = async (ctx, kind, page) => {
    const asClient = kind !== "world";
    log = [];
    const start = Date.now();
    const p = page ?? (await ctx.newPage());
    const errors = [];
    p.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
    if (page) await p.reload({ timeout: 60000 });
    else await p.goto(kind === "client" ? `https://${CLIENT}/?bag=${coords.join(",")}&relays=${Object.keys(RELAY_MS).map((r) => `wss://${r}`).join(",")}` : kind === "own" ? `https://${WORLD}/client/` : `https://${WORLD}/`, { timeout: 60000 });
    const ready = Date.now();
    // The Bag's tiles: the world's own, the client's, or the world's own as the client above draws them (its merged
    // view: a picture only once the world has said it up).
    const tiles = kind === "own" ? () => window.__client.below.port.view().sections.find((s) => s.id === "bag")?.items ?? [] : asClient ? () => window.__client.controls.view().sections.find((s) => s.id === "bag")?.items ?? [] : () => window.__nswpTest.controls.view().sections.find((s) => s.id === "bag")?.items ?? [];
    await p.waitForFunction(asClient ? () => !!window.__client?.controls : () => !!window.__nswpTest?.controls, null, { timeout: 60000 });
    const opened = Date.now();
    // Asked for each tile's picture every 30 ms from the moment the Bag is up, as the menu asks while it draws them.
    await p.evaluate(`(() => {
      const tiles = ${tiles.toString()};
      if (${asClient}) window.__client.menu.setOpen(true, "bag"); else window.__nswpTest.hud.setOpen(true, "bag");
      window.__seen = {};
      window.__named = {};
      window.__watch = setInterval(() => {
        for (const t of tiles()) {
          if (t.kind !== "tile") continue;
          // Named: its label is its note's title, not the name in its address: the note is known.
          const label = typeof t.label === "function" ? t.label() : t.label;
          if (!window.__named[t.id] && /^[A-Z]/.test(label)) window.__named[t.id] = Date.now();
          if (!window.__seen[t.id] && t.picture?.()) window.__seen[t.id] = Date.now();
        }
      }, 30);
    })()`);
    // As long as a minute for the slowest, then whatever there is.
    for (let i = 0; i < 120; i++) {
      const seen = await p.evaluate(() => Object.keys(window.__seen).length);
      if (seen >= coords.length) break;
      await p.waitForTimeout(500);
    }
    const seen = await p.evaluate(() => ({ ...window.__seen }));
    const named = await p.evaluate(() => ({ ...window.__named }));
    const tileIds = await p.evaluate(`(${tiles.toString()})().filter((t) => t.kind === "tile").map((t) => t.id)`);
    const per = Object.fromEntries(events.map((e) => {
      const name = nameOf(e);
      const id = tileIds.find((t) => t.endsWith(`-${name}`));
      const first = (what) => log.find((l) => l.item === name && l.what === what)?.at ?? null;
      const ms = (t) => (t === null || t === undefined ? null : t - opened);
      const fileSent = first("file sent");
      const picture = id ? seen[id] ?? null : null;
      return [name, {
        noteAsked: ms(first("note asked")),
        noteCame: ms(first("note sent")),
        named: ms(id ? (named[id] ?? null) : null),
        fileAsked: ms(first("file asked")),
        fileCame: ms(fileSent),
        bytes: log.find((l) => l.item === name && l.what === "file sent")?.bytes ?? null,
        picture: ms(picture),
        readAndDraw: picture && fileSent ? picture - fileSent : null,
        why: picture ? undefined : !id ? "no tile for it" : "no picture within a minute",
      }];
    }));
    const heard = kind === "own" ? await p.evaluate(() => window.__heard ?? null) : null;
    const tilesLog = kind === "own" ? await p.frames().find((f) => !f.url().includes("/client/") && f.url().includes(WORLD))?.evaluate(() => window.__tiles ?? null).catch(() => null) : null;
    const marks = await p.evaluate(() => performance.getEntriesByType("mark").filter((m) => m.name.startsWith("TIMING")).map((m) => [Math.round(performance.timeOrigin + m.startTime), m.name.slice(7)]));
    return { tilesLog: tilesLog && tilesLog.map(([at, ...rest]) => [at - opened, ...rest]), heard: heard && heard.map(([at, what, id]) => [at - opened, what, id]), openedAt: opened, marks: marks.map(([at, n]) => `${at - opened} ${n}`), page: p, loadedMs: ready - start, openedMs: opened - start, per, errors, glbs: log.filter((l) => l.what === "glb asked").map((l) => `${l.at - opened} ${l.item}`) };
  };
  const KINDS = (process.env.KINDS ?? "world,client,own").split(",");
  // "held": a thing taken in hand in a world alone, on a first visit and on one after the browser's HTTP cache was
  // cleared (as browsers do under pressure, and as a site in another's frame has its own): how long until it is in
  // hand, its model fetched or read from the device (item pictures C), and whether its file was asked for again.
  if (KINDS.includes("held")) {
    const blaster = coords.find((c) => c.endsWith(":dart-blaster"));
    const holdOnce = async (p) => {
      await p.waitForFunction(() => !!window.__nswpTest?.hold, null, { timeout: 60000 });
      log = [];
      const at = Date.now();
      let said = await p.evaluate((item) => window.__nswpTest.hold(item), blaster);
      // A thing that runs logic of its own is asked about first; the second press is the visitor's yes.
      const asked = said.ok ? null : said.said;
      if (!said.ok) said = await p.evaluate((item) => window.__nswpTest.hold(item), blaster);
      return { ms: Date.now() - at, ok: said.ok, asked, said: said.said, glbAsked: log.filter((l) => l.what === "glb asked").length };
    };
    const held = [];
    for (let run = 0; run < RUNS; run++) {
      const ctx = await guest("world");
      const p = await ctx.newPage();
      await p.goto(`https://${WORLD}/`, { timeout: 60000 });
      const first = await holdOnce(p);
      await p.waitForTimeout(1500);
      const cdp = await ctx.newCDPSession(p);
      await cdp.send("Network.clearBrowserCache");
      await p.reload({ timeout: 60000 });
      const second = await holdOnce(p);
      held.push({ first, second });
      await ctx.close();
    }
    results["a thing held, a second visit with the HTTP cache cleared"] = {
      runs: held,
      medianFirstMs: median(held.map((h) => h.first.ms)),
      medianSecondMs: median(held.map((h) => h.second.ms)),
      secondVisitsThatAskedForTheFile: held.filter((h) => h.second.glbAsked > 0).length,
    };
  }
  for (let run = 0; run < RUNS; run++) for (const kind of KINDS.filter((k) => k !== "held")) {
    const where = { world: "a world alone", client: "under a stand-in client", own: "an own page under its client" }[kind];
    const ctx = await guest(kind);
    const first = await visit(ctx, kind);
    // A moment on the open Bag before leaving, as a visitor looks (what the Bag keeps is written meanwhile).
    await first.page.waitForTimeout(1000);
    const second = await visit(ctx, kind, first.page);
    for (const [visitName, v] of [["first", first], ["second", second]]) {
      const tiles = Object.values(v.per);
      const most = (k) => (tiles.every((t) => typeof t[k] === "number") ? Math.max(...tiles.map((t) => t[k])) : null);
      const key = `${where}, ${visitName} visit`;
      (summary[key] ??= []).push({ named: most("named"), filesAsked: most("fileAsked"), allPictures: most("picture"), never: tiles.filter((t) => t.picture === null).length });
      if (tiles.some((t) => t.picture === null)) (results.unpictured ??= []).push({ key, run, tiles: v.per, heard: v.heard ?? null, tilesLog: v.tilesLog ?? null, openedAt: v.openedAt });
    }
    if (run < RUNS - 1) {
      await ctx.close();
      continue;
    }
    results[where] = { marksFirst: first.marks, marksSecond: second.marks, first: { loadedMs: first.loadedMs, openedMs: first.openedMs, tiles: first.per, errors: first.errors, glbs: first.glbs }, second: { loadedMs: second.loadedMs, openedMs: second.openedMs, tiles: second.per, errors: second.errors, glbs: second.glbs } };
    await ctx.close();
  }
} finally {
  await browser.close();
  server.close();
}
results.stand_ins = { RELAY_MS, FILE_MS, FILE_BPS };
// The medians over every run: the last of each tile known, asked for and drawn, in ms after the Bag opened.
results.medians = Object.fromEntries(Object.entries(summary).map(([key, runs]) => [key, {
  runs: runs.length,
  allNamed: median(runs.map((r) => r.named)),
  allFilesAsked: median(runs.map((r) => r.filesAsked)),
  allPictures: median(runs.map((r) => r.allPictures)),
  allPicturesRange: [Math.min(...runs.map((r) => r.allPictures ?? Infinity)), Math.max(...runs.map((r) => r.allPictures ?? -Infinity))],
  tilesNeverPictured: Math.max(...runs.map((r) => r.never)),
}]));
console.log(JSON.stringify(results, null, 1));
