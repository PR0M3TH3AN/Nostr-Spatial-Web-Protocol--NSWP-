// A world's first open in the browser, split: before the first question to a helper, the helpers, copying, the page.
// node --import tsx trials/forge-open-split.mjs     (after building Forge; DIST=<folder> for another build, ROUNDS=3)
//
// Three maps, each in a new browser context every time: Bellwater and Palm Bay as a visitor opens them, and a crowded map in
// the editor. Every helper is listened to from outside: what it was asked, when, when each answer came, and how long it says
// it worked. A helper's `fieldMs` and `meshMs` are added up here and not told apart: hillside heights are counted as mesh.
// Sealed: nothing leaves the page. Flat, without a headset.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright-core";
import { crowdedCave } from "../sites/forge/src/crowded.ts";
import { GRAPHICS, SEALED, SHOTS, siteRules } from "./lib.mjs";
const root = process.cwd(), dist = process.env.DIST ?? join(root, "sites/forge/dist"), site = "https://forge.bitblocks.network", rounds = Number(process.env.ROUNDS ?? 3);
const made = JSON.stringify(crowdedCave());
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png" };
setTimeout(() => { console.error("over 9 minutes"); process.exit(2); }, 540000).unref();
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
let bad = 0;
const check = (what, ok, got) => { console.log(ok ? "ok  " : "FAIL", what, ok ? "" : got ?? ""); if (!ok) bad++; };
const mid = (v) => (v.length ? Math.round([...v].sort((a, b) => a - b)[v.length >> 1]) : null);
const rows = [];
try {
  console.log("build", readFileSync(join(dist, "nswp-build.json"), "utf8").trim());
  for (let n = 0; n < rounds; n++) for (const [name, address] of [["bellwater", "/?example=stress640"], ["palm bay", "/?example=palmbay640"], ["crowded", "/?recipe=/made.json"]]) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" }), errors = [];
    await ctx.addInitScript(() => {
      const asked = (window.__asked = []), told = (window.__told = []), Real = window.Worker;
      window.__long = [];
      new PerformanceObserver((list) => { for (const e of list.getEntries()) window.__long.push([e.startTime, e.duration]); }).observe({ entryTypes: ["longtask"] });
      window.Worker = class extends Real {
        constructor(url, options) {
          super(url, options);
          this.is = String(url).split("/").at(-1).split("?")[0];
          // Before the page's own listener: the first look at `data` is where the answer is unpacked.
          super.addEventListener("message", (e) => { const from = performance.now(), d = e.data, at = performance.now(); told.push({ is: this.is, job: d?.job, at, copy: at - from, work: (d?.fieldMs ?? 0) + (d?.meshMs ?? 0) }); });
        }
        postMessage(m, ...rest) {
          const from = performance.now();
          super.postMessage(m, ...rest);
          const at = performance.now();
          asked.push({ is: this.is, job: m?.job, at: from, copy: at - from, kind: m?.shores ? "shore" : m?.places ? "heights" : m?.prepare ? "prepare" : m?.preview ? "preview" : "ground", keys: m?.keys?.length ?? 0 });
        }
      };
    });
    await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
    await ctx.route("**/*", (route) => {
      const u = new URL(route.request().url());
      if (["data:", "blob:"].includes(u.protocol)) return route.continue();
      if (u.origin !== site) return route.abort();
      if (u.pathname === "/made.json") return route.fulfill({ status: 200, contentType: types[".json"], body: made });
      const file = normalize(join(dist, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
      if (!file.startsWith(dist) || !existsSync(file)) return route.fulfill({ status: 404, body: "not here" });
      return route.fulfill({ status: 200, contentType: types[extname(file)] ?? "application/octet-stream", headers: siteRules(dist)(u.pathname), body: readFileSync(file) });
    });
    const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a);
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
    await page.goto(site + address);
    // In the page, so that the moment isn't a question's round trip late.
    const got = await ev(() => new Promise((done) => {
      const end = performance.now() + 90000, look = () => {
        const t = window.__nswpTest?.state, now = performance.now();
        if (t?.["forge-ready"] === true && t.forge?.ready) return requestAnimationFrame(() => requestAnimationFrame(() => done({ ready: now, seen: performance.now(), ms: t.forge.ms, helpers: t.forge.workers, asked: window.__asked, told: window.__told, long: window.__long })));
        if (now > end) return done(null);
        requestAnimationFrame(look);
      };
      look();
    }));
    check(name + " opens", !!got);
    if (got) {
      const ground = got.asked.filter((a) => a.is === "forge-worker.js"), answers = got.told.filter((a) => a.is === "forge-worker.js" && a.at <= got.seen), kindOf = new Map(ground.map((a) => [a.job, a.kind]));
      const first = Math.min(...ground.map((a) => a.at)), last = Math.max(...answers.map((a) => a.at)), work = (kind) => answers.filter((a) => !kind || kindOf.get(a.job) === kind).reduce((s, a) => s + a.work, 0);
      // Where the ground alone is the last thing waited for, and where something else is.
      const groundLast = Math.max(...answers.filter((a) => kindOf.get(a.job) === "ground").map((a) => a.at)), others = got.told.filter((a) => a.is !== "forge-worker.js" && a.at <= got.seen);
      const long = got.long.filter(([at, ms]) => at + ms > first && at < got.seen), before = got.long.filter(([at, ms]) => at + ms <= first);
      check(name + ": the helpers were asked for ground", work("ground") > 0);
      rows.push({ name, "page start to first question": first, "first question to last ground": groundLast - first, "first question to last helper answer": last - first, "of it other helpers (plants, pictures), last answer": others.length ? Math.max(...others.map((a) => a.at)) - first : 0,
        "last helper answer to ready": got.ready - last, "ready to seen": got.seen - got.ready, "helpers": got.helpers, "work on ground, all helpers": work("ground"), "work on the shore": work("shore"), "work on heights": work("heights"),
        "sending": ground.reduce((s, a) => s + a.copy, 0), "unpacking": answers.reduce((s, a) => s + a.copy, 0), "page's long tasks before": before.reduce((s, [, ms]) => s + ms, 0), "page's long tasks after": long.reduce((s, [, ms]) => s + ms, 0), "longest of them": Math.max(0, ...long.map(([, ms]) => ms)), "whole": got.seen });
    }
    check(name + ": no page errors", !errors.length, errors.join(" ; "));
    await ctx.close();
  }
  for (const name of new Set(rows.map((r) => r.name))) {
    const mine = rows.filter((r) => r.name === name);
    console.log(`${name}, middle of ${mine.length}, ms: ` + Object.keys(mine[0]).slice(1).map((k) => `${k} ${mid(mine.map((r) => r[k]))}`).join(" · "));
  }
  mkdirSync(SHOTS, { recursive: true });
  writeFileSync(process.env.OUT ?? join(SHOTS, "forge-open-split.json"), JSON.stringify(rows));
} finally { await browser.close(); }
process.exitCode = bad ? 1 : 0;
