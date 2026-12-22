// The one item a visitor followed a link to see (protocol/02-doors.md, "A door to one thing"), in this checkout's Grove as
// built, arrived at with `item` in the arrival, as an Airlock hands it on:
//   - at a desk and on a phone: it stands in reach of the arrival and in view, off the way straight ahead, with its
//     card; nothing is in hand, bagged or run by it; it is offered in the Bag; a real click or tap on it takes it;
//   - refused by the Grove's own lists, by the visitor's items switch, or with no note found: nothing stands, one line
//     says so, no model is fetched, and the visit is as any other;
//   - no page errors.
//
// What is real: the Grove as built, under its own rules, the kit in it, and the mug's model. Stand-ins: the mug's note,
// signed by a key made for the run (never the publisher's) and answered by this script as every relay; the lists.
// Nothing leaves this machine. In a headset the same press is the trigger's (`meanThere`), tried in trials/item-presses.
//
//   npm run build && npm run trial -- trials/item-in-reach.mjs
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, HOST, SHOTS, ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const core = await import(`${NSWP}/packages/core/dist/index.js`);

const WORLD = `https://${HOST}:4397`;
const REAL = "https://grove.bitblocks.network";
const DIST = join(NSWP, "sites", "grove", "dist");
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const standIn = new Uint8Array(createHash("sha256").update("item-in-reach trial stand-in maker").digest());
const described = JSON.parse(readFileSync(join(NSWP, "sites", "items", "items.json"), "utf8")).find((i) => i.d === "tin-mug");
const MUG = core.finalizeEvent(core.buildItem({ ...described, now: Math.floor(Date.now() / 1000) }), standIn);
const MAKER = MUG.pubkey;
const COORD = `${MUG.kind}:${MAKER}:tin-mug`;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg", ".txt": "text/plain; charset=utf-8" };

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`item-in-reach: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(HOST), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
mkdirSync(SHOTS, { recursive: true });
const visit = async ({ itemLists, off = false, found = true, phone = false, intense = false } = {}) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1100, height: 700 } }) });
  await ctx.addInitScript((o) => {
    window.__nswpTrial = { gate: true, ...(o.itemLists ? { itemLists: o.itemLists } : {}) };
    // A frame closed off from the page has no storage. The casual way at a desk, where a click is a press on the thing.
    try {
      localStorage.setItem("nswp:fps", o.intense ? "1" : "0");
      if (o.off) localStorage.setItem("nswp:items", "off");
    } catch {
      /* none here */
    }
    window.__said = [];
    const hearing = setInterval(() => {
      if (!window.__nswpTest?.controls?.onSay) return;
      clearInterval(hearing);
      window.__nswpTest.controls.onSay((t) => window.__said.push(t));
    }, 20);
  }, { itemLists, off, intense });
  const models = [];
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => {
    ws.onMessage((m) => {
      let msg;
      try {
        msg = JSON.parse(String(m));
      } catch {
        return;
      }
      if (msg[0] !== "REQ") return;
      const [, sub, ...filters] = msg;
      if (found && filters.some((f) => f.kinds?.includes(MUG.kind) && f.authors?.includes(MAKER))) ws.send(JSON.stringify(["EVENT", sub, MUG]));
      ws.send(JSON.stringify(["EOSE", sub]));
    });
  });
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== WORLD && !(url.origin === REAL && url.pathname.startsWith("/items/"))) return route.abort();
    if (url.pathname.endsWith(".glb") && url.pathname.includes(described.model.sha256)) models.push(url.href);
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: { ...siteRules(DIST)(url.pathname), "access-control-allow-origin": "*" }, body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => m.type() === "error" && /^(TypeError|ReferenceError|RangeError):/.test(m.text()) && errors.push(m.text().slice(0, 200)));
  await page.goto(core.buildArrivalUrl(`${WORLD}/`, { item: COORD }), { timeout: 180000 });
  const end = Date.now() + 180000;
  while (Date.now() < end && !(await page.evaluate(() => window.__nswpTest?.state?.ready === true).catch(() => false))) await page.waitForTimeout(250);
  const ev = (fn, a) => page.evaluate(fn, a);
  const offeredInBag = () => ev((name) => (window.__nswpTest.controls.view().sections.find((s) => s.id === "bag")?.items ?? []).some((i) => i.label.startsWith(name) && /offered here/.test(i.label)), described.title);
  const settled = async () => {
    for (let k = 0; k < 80; k++) {
      const s = await ev(() => window.__nswpTest.state.itemInReach ?? null);
      if (s) return s;
      await page.waitForTimeout(250);
    }
    return null;
  };
  return { ctx, page, ev, errors, offeredInBag, models, settled };
};

try {
  for (const phone of [false, true]) {
    const on = phone ? "on a phone" : "at a desk";
    const v = await visit({ phone });
    const s = await v.settled();
    const from = await v.ev(() => window.__nswpTest.state.entryPoint);
    check(`${on}: it stands, by its own coordinate, arrived at the main entrance`, s?.item === COORD && from === "main-entrance", { s, from });
    await v.page.waitForTimeout(1200);
    const seen = await v.ev(() => window.__nswpTest.itemInReach());
    check(`${on}: in reach, off the way straight ahead, and all of it in view`, !!seen && seen.far <= 3.9 && Math.abs(seen.aside) > 0.5 && seen.inView, seen);
    const says = await v.ev(() => window.__nswpTest.state.itemInReach?.says);
    check(`${on}: its card says how to take it here`, says === (phone ? "Tap it to take it." : "Click it to take it."), says);
    const hand = await v.ev(() => window.__nswpTest.state.holding ?? null);
    check(`${on}: nothing in hand by the link alone, and it is offered in the Bag`, !hand && (await v.offeredInBag()), hand);
    await v.page.screenshot({ path: join(SHOTS, `item-in-reach-${phone ? "phone" : "desk"}.png`) });
    if (seen) await (phone ? v.page.touchscreen.tap(seen.screen[0], seen.screen[1]) : v.page.mouse.click(seen.screen[0], seen.screen[1]));
    let held = null;
    for (let k = 0; k < 40 && !held; k++) (held = await v.ev(() => window.__nswpTest.state.holding ?? null)) || (await v.page.waitForTimeout(250));
    check(`${on}: a real ${phone ? "tap" : "click"} on it takes it in hand`, held === COORD, held);
    check(`${on}: no page errors`, v.errors.length === 0, v.errors);
    await v.ctx.close();
  }
  {
    // The intense way, as a new visitor at a desk moves: turned until it is under the dot, and pressed there.
    const v = await visit({ intense: true });
    await v.settled();
    await v.page.waitForFunction(() => window.__nswpTest.crossing() === "none", null, { timeout: 30000 });
    await v.page.waitForTimeout(1200);
    // The mouse is where it will press before they are turned, as in this way of moving a mouse that moves turns them.
    await v.page.mouse.move(550, 350);
    await v.page.waitForTimeout(400);
    const under = await v.ev(() => {
      const it = window.__nswpTest.itemInReach();
      if (!it) return false;
      window.__nswpTest.face(...it.look.map((a) => (a * 180) / Math.PI));
      return true;
    });
    await v.page.waitForTimeout(600);
    const before = await v.ev(() => window.__nswpTest.state.holding ?? null);
    // Their first click also takes the mouse, and may be meant for that alone: taking the item signs their bag, so it waits.
    await v.page.mouse.down();
    await v.page.mouse.up();
    const taken = await v.page.waitForFunction(() => !!document.pointerLockElement, null, { timeout: 10000 }).then(() => true, () => false);
    await v.page.waitForTimeout(2500);
    const first = await v.ev(() => window.__nswpTest.state.holding ?? null);
    check("at a desk, the intense way: the click that takes the mouse doesn't take it", taken && !first, { taken, first });
    await v.page.mouse.down();
    await v.page.mouse.up();
    let held = null;
    for (let k = 0; k < 40 && !held; k++) (held = await v.ev(() => window.__nswpTest.state.holding ?? null)) || (await v.page.waitForTimeout(250));
    check("at a desk, the intense way: the next click, with it under the dot, takes it in hand", under === true && !before && held === COORD, { under, before, held, far: await v.ev(() => window.__nswpTest.itemInReach()) });
    check("at a desk, the intense way: no page errors", v.errors.length === 0, v.errors);
    await v.ctx.close();
  }
  for (const [how, o, why] of [
    ["refused by the world's lists", { itemLists: { items_refused: [COORD] } }, "not taken here"],
    ["with the visitor's items off", { off: true }, "items off"],
    ["with no note found", { found: false }, "no note"],
  ]) {
    const v = await visit(o);
    const s = await v.settled();
    const said = await v.page.waitForFunction(() => window.__nswpTest.crossing() === "none" && window.__said.some((t) => t.includes("isn't shown here")), null, { timeout: 30000 }).then(() => true, () => false);
    check(`${how}: nothing stands, and one line says so`, s?.why === why && said, { s, said });
    check(`${how}: no model fetched, not offered in the Bag, no page errors`, v.models.length === 0 && !(await v.offeredInBag()) && v.errors.length === 0, { models: v.models, errors: v.errors });
    await v.ctx.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`item-in-reach: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`item-in-reach: ${Object.keys(results).length} checks, all as expected`);
