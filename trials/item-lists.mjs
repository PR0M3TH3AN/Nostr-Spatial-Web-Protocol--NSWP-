// A world's own lists of the items it takes (protocol/17-items.md, "A world's lists"), in this checkout's Grove as
// built, at a desk in Chrome. The lists are stood in by the page's trial hook (`itemLists`), as its world.json and
// announcement would say them, with the dart blaster offered here (`itemsOffered`):
//   - refused by its coordinate, by an only-these list naming another maker, and by a refusal beating an allowing:
//     not held ("Dart blaster: Not allowed here."), nothing in hand, its script never run, and not offered in the Bag;
//   - allowed by its maker's key and by its own coordinate: offered in the Bag, and taken in hand;
//   - no page errors.
//
// What is real: the Grove as built, under its own rules, and the kit in it. Stand-ins: the blaster's note, signed by
// a key made for the run (never the publisher's) and answered by this script as every relay; the lists. Nothing
// leaves this machine.
//
//   npm run build && npm run trial -- trials/item-lists.mjs
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, HOST, ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const core = await import(`${NSWP}/packages/core/dist/index.js`);

const WORLD = `https://${HOST}:4398`;
const REAL = "https://grove.bitblocks.network";
const DIST = join(NSWP, "sites", "grove", "dist");
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const standIn = new Uint8Array(createHash("sha256").update("item-lists trial stand-in maker").digest());
const described = JSON.parse(readFileSync(join(NSWP, "sites", "items", "items.json"), "utf8")).find((i) => i.d === "dart-blaster");
const BLASTER = core.finalizeEvent(core.buildItem({ ...described, now: Math.floor(Date.now() / 1000) }), standIn);
const MAKER = BLASTER.pubkey;
const COORD = `${BLASTER.kind}:${MAKER}:dart-blaster`;
const OTHER = "b".repeat(64);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg", ".txt": "text/plain; charset=utf-8" };

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`item-lists: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(HOST), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const visit = async (itemLists) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript((o) => (window.__nswpTrial = { gate: true, itemLists: o.itemLists, itemsOffered: [o.offered] }), { itemLists, offered: COORD });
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
      if (filters.some((f) => f.kinds?.includes(BLASTER.kind) && f.authors?.includes(MAKER))) ws.send(JSON.stringify(["EVENT", sub, BLASTER]));
      ws.send(JSON.stringify(["EOSE", sub]));
    });
  });
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== WORLD && !(url.origin === REAL && url.pathname.startsWith("/items/"))) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: { ...siteRules(DIST)(url.pathname), "access-control-allow-origin": "*" }, body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => m.type() === "error" && /^(TypeError|ReferenceError|RangeError):/.test(m.text()) && errors.push(m.text().slice(0, 200)));
  await page.goto(`${WORLD}/`, { timeout: 180000 });
  const end = Date.now() + 180000;
  while (Date.now() < end && !(await page.evaluate(() => window.__nswpTest?.state?.ready === true).catch(() => false))) await page.waitForTimeout(250);
  const ev = (fn, a) => page.evaluate(fn, a);
  const offeredInBag = () => ev(() => (window.__nswpTest.controls.view().sections.find((s) => s.id === "bag")?.items ?? []).some((i) => /offered here/.test(i.label)));
  return { ctx, page, ev, errors, offeredInBag };
};

try {
  const refusing = [
    ["by its coordinate", { items_refused: [COORD] }],
    ["by an only-these list naming another maker", { items_only: [OTHER] }],
    ["by a refusal beating an allowing", { items_only: [MAKER], items_refused: [COORD] }],
  ];
  for (const [how, itemLists] of refusing) {
    const v = await visit(itemLists);
    const held = await v.ev((c) => window.__nswpTest.hold(c), COORD);
    const again = await v.ev((c) => window.__nswpTest.hold(c), COORD);
    await v.page.waitForTimeout(800);
    const after = await v.ev(() => ({ holding: window.__nswpTest.state.holding ?? null, play: window.__nswpTest.play?.() ?? null }));
    check(`refused ${how}: not held, "Dart blaster: Not allowed here.", nothing in hand, nothing run`, !held.ok && held.said === "Dart blaster: Not allowed here." && !again.ok && !after.holding && !JSON.stringify(after.play ?? {}).includes('"running"'), { held, again, after });
    check(`refused ${how}: not offered in the Bag`, !(await v.offeredInBag()), null);
    check(`refused ${how}: no page errors`, v.errors.length === 0, v.errors);
    await v.ctx.close();
  }
  const allowing = [
    ["by its maker's key", { items_only: [MAKER] }],
    ["by its own coordinate", { items_only: [COORD], items_refused: [OTHER] }],
  ];
  for (const [how, itemLists] of allowing) {
    const v = await visit(itemLists);
    let offered = false;
    for (let k = 0; k < 40 && !offered; k++) (offered = await v.offeredInBag()) || (await v.page.waitForTimeout(250));
    const first = await v.ev((c) => window.__nswpTest.hold(c), COORD);
    // Its script is asked about once: a second press is the visitor's yes.
    const second = first.ok ? first : await v.ev((c) => window.__nswpTest.hold(c), COORD);
    check(`allowed ${how}: offered in the Bag, and taken in hand`, offered && second.ok === true, { offered, first, second });
    check(`allowed ${how}: no page errors`, v.errors.length === 0, v.errors);
    await v.ctx.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`item-lists: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`item-lists: ${Object.keys(results).length} checks, all as expected`);
