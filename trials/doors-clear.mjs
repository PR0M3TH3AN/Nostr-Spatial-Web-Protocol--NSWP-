// Doors show their 360 picture clearly again (docs/backlog/doors-clear-again.md; the owner, 2026-12-16: "I decided that
// i no longer like that shader over the door images ... accept the cyberspace door"). In this checkout's Gallery and
// Grove as built, run once on the build before the change and once after (`LABEL=before` / `LABEL=after`):
//   - pictures of a hall door close by (a hall of our worlds' doors, stood with the kit's defaults), and of a room door
//     (the world's own doorway with its picture), at a desk, to SHOTS/doors-clear/; the main door's are main-door.mjs's;
//   - what each window is: water or glass, and whether its picture is the full one or the soft stand-in;
//   - how many full pictures a hall loads at once at a desk and in a made-up Quest 3 (iwer), and the hall's draw calls
//     at the Grove, looking down it;
//   - no page errors.
// After the change it checks: every window glass, every nearest door's full picture over its soft one, the hall still
// drawn in a handful of calls (glass windows batched as water ones were). Before, it only reports.
// What is real: the worlds as built, their rules, the kit. Stand-ins: the hall's doors (our worlds' own pictures) and
// every host (refused). The graphics are made up (SwiftShader).
//
//   LABEL=after npm run trial -- trials/doors-clear.mjs
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const LABEL = process.env.LABEL || "now";
const AFTER = LABEL !== "before";
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const PREVIEWS = join(NSWP, "sites", "previews");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".webp": "image/webp", ".wasm": "application/wasm", ".ogg": "audio/ogg", ".mp3": "audio/mpeg", ".jpg": "image/jpeg" };
const index = JSON.parse(readFileSync(join(PREVIEWS, "index.json"), "utf8"));
const places = Object.values(index).filter((p) => p.soft);
// A Cyberspace-sized page: 24 doors, every one with a full picture and its soft stand-in.
const doors = Array.from({ length: 24 }, (_, i) => {
  const p = places[i % places.length];
  return { destination: { url: `https://world-${i}.test/` }, label: `Place ${i + 1}`, pictureNow: true, picture: { url: `/previews/${p.sha256}.webp`, sha256: p.sha256 }, soft: { url: `/previews/${p.soft.sha256}.webp`, sha256: p.soft.sha256 } };
});
const shots = join(SHOTS, "doors-clear");
mkdirSync(shots, { recursive: true });
const results = { label: LABEL };
const checks = [];
const check = (name, ok, got) => {
  checks.push({ name, ok: !!ok });
  console.log(`${ok ? "ok" : "FAILED"}: ${name}${ok ? "" : ` ${JSON.stringify(got)}`}`);
};
const errors = [];
setTimeout(() => {
  console.error("doors-clear: over nine minutes, stopped: something waited with no end");
  process.exit(2);
}, 9 * 60 * 1000).unref();

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const open = async (site, { headset = false } = {}) => {
  const WORLD = `https://${site}.localhost`;
  const DIST = join(NSWP, "sites", site, "dist");
  if (!existsSync(join(DIST, "app.js"))) throw new Error(`Build ${site} first: node scripts/build-sites.mjs ${site}`);
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  if (headset) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== WORLD) return route.abort();
    // The hall's pictures, our worlds' own, from the checkout's previews wherever the world keeps its own.
    const fromPreviews = url.pathname.startsWith("/previews/") && !existsSync(join(DIST, url.pathname));
    const root = fromPreviews ? PREVIEWS : DIST;
    const on = normalize(join(root, fromPreviews ? url.pathname.slice("/previews".length) : url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(root) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`${site}: ${String(e).slice(0, 200)}`));
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const until = async (ask, ms) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(250); } };
  await page.goto(`${WORLD}/`, { timeout: 120000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 90000);
  if (headset) {
    await ev(() => window.__nswpTest.hud.setOpen(true, "look"));
    const box = await page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first().boundingBox({ timeout: 15000 }).catch(() => null);
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000);
    await ev(() => window.__nswpTest.hud.setOpen(false));
  }
  return { ctx, page, ev, until };
};
/** What a window is, read from its own shader's settings: water or glass, and how much of each picture shows. */
const LOOK = (w) => {
  const u = w?.material?.uniforms;
  return u ? { water: u.water.value > 0.5, full: Math.round(u.amount.value * 100) / 100, soft: Math.round(u.softAmount.value * 100) / 100 } : null;
};
/** Every window in the scene but the room's own, as LOOK reads it: the scene found from a room window up (the page has no hook for it). */
const hallLooks = (look) => {
  const out = [];
  const room = window.__nswpTest.windows().filter(Boolean);
  let root = room[0];
  while (root?.parent) root = root.parent;
  root?.traverse?.((o) => {
    if (room.includes(o)) return;
    if (o.isMesh && o.material?.uniforms?.water && o.parent && o.visible) out.push(o);
  });
  return out.map(eval(look));
};
const stand = (v) =>
  v.ev((d) => {
    const t = window.__nswpTest;
    t.face(0);
    const [x, z] = t.where();
    t.standHall({ at: [x, z], heading: 0, pages: [{ doors: d, next: null }] });
    return [x, z];
  }, doors);
/** The hall stood, and its pictures settled: as many full ones as it will show, held for 3 s. */
const settle = async (v) => {
  let last = -1;
  let since = Date.now();
  const end = Date.now() + 60000;
  for (;;) {
    const h = await v.ev(() => window.__nswpTest.hall()).catch(() => null);
    if (h && h.gates > 0 && h.softs === h.gates) {
      if (h.pictures !== last) (last = h.pictures), (since = Date.now());
      else if (Date.now() - since > 3000) return h;
    }
    if (Date.now() > end) return h;
    await v.page.waitForTimeout(300);
  }
};
const cropAt = async (v, screen, name) => {
  const size = v.page.viewportSize();
  const w = 380;
  const h = 460;
  const x = Math.max(0, Math.min(size.width - w, screen[0] - w / 2));
  const y = Math.max(0, Math.min(size.height - h, screen[1] - h / 2));
  const file = join(shots, `${LABEL}-${name}.png`);
  writeFileSync(file, await v.page.screenshot({ clip: { x, y, width: w, height: h } }));
  return file;
};

// ---- The Gallery at a desk: a room door, then a hall door close by.
{
  const v = await open("gallery");
  const spawn = await v.ev(() => window.__nswpTest.where());
  const door = await v.ev(() => window.__nswpTest.doors()[0]);
  // Its picture, as the world loads it.
  await v.until(() => v.ev(() => (window.__nswpTest.state.previews ?? 0) > 0), 30000);
  await v.ev((d) => {
    const t = window.__nswpTest;
    // 2.4 m in front of it, facing it: its front is its own +z.
    t.teleport(d.at[0] + Math.sin(d.turn) * 2.4, d.at[2] + Math.cos(d.turn) * 2.4);
    t.face((d.turn * 180) / Math.PI);
  }, door);
  await v.page.waitForTimeout(2000);
  const room = await v.ev((look) => window.__nswpTest.windows().filter(Boolean).map(eval(look)), String(LOOK));
  writeFileSync(join(shots, `${LABEL}-room.png`), await v.page.screenshot());
  results["room doors"] = room;
  if (AFTER) check("the Gallery's own doors: every window glass", room.length > 0 && room.every((w) => !w.water), room);

  // Stand the test hall at spawn. Starting it in front of the Gallery's
  // working Grove door sends the next three-metre step through that door.
  await v.ev((at) => window.__nswpTest.teleport(...at), spawn);
  const origin = await stand(v);
  const h = await settle(v);
  await v.ev((at) => (window.__nswpTest.teleport(at[0] - 0.2, at[1] - 3), window.__nswpTest.face(-90)), origin);
  await v.page.waitForTimeout(2500);
  writeFileSync(join(shots, `${LABEL}-hall.png`), await v.page.screenshot());
  const near = await v.ev((w) => {
    const on = window.__nswpTest.hall().standing.filter((s) => s.screen).sort((a, b) => Math.abs(a.screen[0] - w / 2) - Math.abs(b.screen[0] - w / 2))[0];
    return on ? on.screen : null;
  }, 1100);
  if (near) await cropAt(v, near, "hall-door");
  const looks = await v.ev(({ f, look }) => eval(f)(look), { f: String(hallLooks), look: String(LOOK) });
  results["Gallery hall, desk"] = { gates: h?.gates, softs: h?.softs, fullPictures: h?.pictures, windows: looks.length, water: looks.filter((w) => w.water).length, fullShown: looks.filter((w) => w.full > 0.99).length };
  if (AFTER) {
    check("a hall stood with the kit's defaults: every window glass", looks.length > 0 && looks.every((w) => !w.water), results["Gallery hall, desk"]);
    check("its nearest doors show their full picture over the soft one, at most 8 at a desk", h && h.pictures > 0 && h.pictures <= 8, h);
  }
  await v.ctx.close();
}

// ---- A Cyberspace-sized hall in a made-up Quest 3: how many full pictures at once.
{
  const v = await open("gallery", { headset: true });
  await stand(v);
  const h = await settle(v);
  const d = await v.ev(() => window.__nswpTest.drawn());
  results["Gallery hall, headset"] = { gates: h?.gates, softs: h?.softs, fullPictures: h?.pictures, calls: d.calls, views: d.views };
  if (AFTER) check("in a headset, at most 4 full pictures at once", h && h.pictures > 0 && h.pictures <= 4, h);
  await v.ctx.close();
}

// ---- The Grove: the hall's draw calls, looking down it, against the Grove with no hall.
{
  const v = await open("grove");
  await v.ev(() => window.__nswpTest.face(0));
  await v.page.waitForTimeout(1500);
  const bare = await v.ev(() => window.__nswpTest.drawn());
  await stand(v);
  const h = await settle(v);
  await v.page.waitForTimeout(1000);
  const withHall = await v.ev(() => window.__nswpTest.drawn());
  writeFileSync(join(shots, `${LABEL}-grove-hall.png`), await v.page.screenshot());
  // Each window showing a full picture draws itself; the rest are one batch.
  results["Grove, draw calls"] = { without: bare.calls, withHall: withHall.calls, hall: withHall.calls - bare.calls, gates: h?.gates, fullPictures: h?.pictures };
  // Glass windows still batch: the hall costs its batch plus one draw for each window showing a full picture, and its
  // frames and signs, as water did; never a draw for every window.
  if (AFTER) check("at the Grove, glass windows still batch: the hall is not a draw for every window", h && withHall.calls - bare.calls < h.gates * 2, results["Grove, draw calls"]);
  await v.ctx.close();
}

await browser.close();
check("no page errors", errors.length === 0, errors);
console.log(JSON.stringify(results, null, 1));
const failed = checks.filter((c) => !c.ok);
console.log(`${failed.length ? `${failed.length} of ${checks.length} checks failed` : `all ${checks.length} checks passed`} (${LABEL}); pictures in ${shots}`);
process.exit(failed.length ? 1 : 0);
