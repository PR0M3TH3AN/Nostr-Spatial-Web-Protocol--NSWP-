// The Docent as the only standard body (docs/plans/docent-figure.md, phase 3, slice 3): where the Docent's file can't
// be had, what stands for a person is a plain stand-in (stand-in.ts), never the old figure of parts. Two guests, Ada
// and Ben, in this checkout's build of the Grove, under its rules; the world's own /docent/kit/docent.glb answers 404.
// At a desk, then with Ben on a phone-sized screen: each sees the other as the stand-in, and what it costs to draw.
// A picture of Ben's view goes to SHOTS.
//
//   npm run build && npm run trial -- trials/docent-stand-in.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SHOTS, siteRules } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const core = await import(`${NSWP}/packages/core/dist/index.js`);
const WORLD = "https://grove.test";
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg", ".md": "text/plain" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const shots = join(SHOTS, "docent-stand-in");
mkdirSync(shots, { recursive: true });
const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`docent-stand-in: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--disable-features=WebRtcHideLocalIpsWithMdns", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
try {
  // ------------------------------------------------------------------ the room
  const relay = [];
  const subs = new Set();
  const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f.since || e.created_at >= f.since) && Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));
  const fetched = [];
  const elsewhere = new Set();
  const visitor = async (name, arrival = null, phone = false) => {
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 960, height: 640 } }) });
    await ctx.routeWebSocket(/^wss?:\/\//, (ws) =>
      ws.onMessage((raw) => {
        let m;
        try {
          m = JSON.parse(String(raw));
        } catch {
          return;
        }
        if (m[0] === "EVENT") {
          const e = m[1];
          if (!(e.kind >= 20000 && e.kind < 30000)) relay.push(e);
          ws.send(JSON.stringify(["OK", e.id, true, ""]));
          for (const s of subs) if (s.filters.some((f) => matches(f, e))) try { s.ws.send(JSON.stringify(["EVENT", s.id, e])); } catch {}
        } else if (m[0] === "REQ") {
          const filters = m.slice(2);
          for (const e of relay) if (filters.some((f) => matches(f, e))) ws.send(JSON.stringify(["EVENT", m[1], e]));
          ws.send(JSON.stringify(["EOSE", m[1]]));
          subs.add({ ws, id: m[1], filters });
        } else if (m[0] === "CLOSE") for (const s of subs) if (s.ws === ws && s.id === m[1]) subs.delete(s);
      }),
    );
    await ctx.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      if (url.origin !== WORLD) {
        elsewhere.add(url.origin);
        return route.abort();
      }
      if (url.pathname.startsWith("/docent/")) fetched.push(`${name}:${url.pathname}`);
      // The Docent's file can't be had here: what stands for each person is the stand-in, never the old figure.
      if (url.pathname.endsWith("/docent.glb")) return route.fulfill({ status: 404, contentType: "text/plain", body: "not here" });
      const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
      if (!on.startsWith(DIST) || !existsSync(on)) return route.fulfill({ status: 404, contentType: "text/plain", body: "not here" });
      return route.fulfill({ status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(`${name}: ${String(e).slice(0, 200)}`));
    page.on("console", (m) => { if (m.type() === "error" && /shader|THREE\.WebGLProgram/i.test(m.text())) errors.push(`${name}: ${m.text().slice(0, 300)}`); });
    await page.goto(arrival ? core.buildArrivalUrl(`${WORLD}/`, { entry: "main-entrance", ...arrival }) : `${WORLD}/`, { timeout: 60000 });
    for (let i = 0; i < 200; i++) {
      if (await page.evaluate(() => window.__nswpTest?.crossing?.() === "none").catch(() => false)) break;
      await page.waitForTimeout(300);
    }
    await page.waitForTimeout(800);
    const ev = (fn, arg) => page.evaluate(fn, arg);
    return { name, page, errors, ev, info: () => ev(() => window.__nswpTest.roomInfo()) };
  };
  const until = async (who, ask, ms = 30000) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await who.info().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await who.page.waitForTimeout(250);
    }
  };
  for (const phone of [false, true]) {
    const where = phone ? "on a phone" : "at a desk";
    const ada = await visitor("Ada");
    const ben = await visitor("Ben", null, phone);
    await ada.ev(() => window.__nswpTest.controls.run("room-join"));
    await ada.page.waitForTimeout(2000);
    await ben.ev(() => window.__nswpTest.controls.run("room-join"));
    check(`${where}: Ben sees Ada as the stand-in, never the old figure`, !!(await until(ben, (people) => people.length === 1 && people[0].figure === "stand-in")), (await ben.info()).map((p) => p.figure));
    check(`${where}: and Ada sees Ben so`, !!(await until(ada, (people) => people.length === 1 && people[0].figure === "stand-in")), (await ada.info()).map((p) => p.figure));
    // Ada a step in front of Ben, facing him, for a picture and what drawing costs.
    const at = await ben.ev(() => window.__nswpTest.where());
    await ben.ev(() => window.__nswpTest.face(0, -8));
    await ada.ev(([x, z]) => window.__nswpTest.teleport(x, z), [at[0], at[1] - 1.8]);
    await ada.ev(() => window.__nswpTest.face(180));
    await ben.page.waitForTimeout(2500);
    results[`${where}: what Ben's view draws with Ada's stand-in in it`] = await ben.ev(() => window.__nswpTest.drawn?.() ?? null);
    await ben.page.screenshot({ path: join(shots, `ben-sees-ada-${phone ? "phone" : "desk"}.png`) });
    check(`${where}: the Docent's file was asked for and refused, and nothing else of it fetched`, fetched.every((f) => f.endsWith("/docent.glb")), fetched);
    check(`${where}: no page errors and no shader errors`, ada.errors.length + ben.errors.length === 0, [...ada.errors, ...ben.errors]);
    await ada.page.context().close();
    await ben.page.context().close();
    fetched.length = 0;
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`docent-stand-in: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`docent-stand-in: ${Object.keys(results).filter((k) => results[k] === "ok").length} checks, all as expected`);
