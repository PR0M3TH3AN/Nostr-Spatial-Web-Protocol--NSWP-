// A world with no client putting one thing it offers in its visitor's bag (BitLogin's `bagAdd`; the kit's bag-add.ts,
// bag.ts `addOne`, bagging.ts `bagIt`, `kit.offerItem`), in this checkout's Grove under its built rules, at a casual
// desk in Chrome. The world offers two things (in these browsers only, as its manifest would say): the dart blaster,
// as a tile in the Bag, and the brass lantern, as a thing set in the world by its code.
//   - an account: the first press holds the blaster and asks once to let this world add things (BitLogin's window);
//     allowed, it is in their bag, published; then a click on the lantern in the world holds it and adds it at once;
//   - a guest: never asked; the blaster from its tile and the lantern from the world, each held and added in one press.
//
// What is real: the Grove as built, its rules, the kit in it, every click and key. Stand-ins: the sign-in address,
// answering as BitLogin's docs/bag-add.md gives (the newest bag, the item put last, signed with a key made for the
// run; only what the world's file offers; an account let `items` when the window's Allow is pressed, which this script
// does for them); the relay, kept in memory by this script; the two items, signed by a key made for the run from the
// kit's own descriptions; and the world's offer, which no live world makes. Nothing is fetched from anywhere but the
// Grove's own files and the items' own models from this checkout; nothing is published anywhere real.
//
// With `as-built`, the Grove's own offer instead (its world.json's items_offered, the dart blaster, in its manifest as
// built), the items' own signed notes from sites/items/, and no override: the blaster from its tile, and the lantern,
// which no world offers, refused as a thing.
//
//   npm run build && npm run trial -- trials/bag-add.mjs [as-built]
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, HOST, ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const core = await import(`${NSWP}/packages/core/dist/index.js`);

// This machine's own address (a local host), so the page takes the trial's offer (`__nswpTrial.itemsOffered`).
const WORLD = `https://${HOST}:4396`;
const SIGN_IN = "https://bitlogin.network";
const REAL = "https://grove.bitblocks.network";
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");

const key = (words) => new Uint8Array(createHash("sha256").update(words).digest());
const described = JSON.parse(readFileSync(join(NSWP, "sites", "items", "items.json"), "utf8"));
const MAKER = key("bag-add trial stand-in maker");
const itemEvent = (d) => core.finalizeEvent(core.buildItem({ ...described.find((i) => i.d === d), now: Math.floor(Date.now() / 1000) }), MAKER);
// `as-built`: the Grove's own offer as built (its world.json's items_offered, in its manifest), with the items' own signed
// notes from sites/items/, and no override; the lantern, which no world offers, is then refused rather than clicked.
const AS_BUILT = process.argv.includes("as-built");
const ITEMS = AS_BUILT ? ["dart-blaster", "brass-lantern"].map((d) => JSON.parse(readFileSync(join(NSWP, "sites", "items", `${d}.event.json`), "utf8"))) : [itemEvent("dart-blaster"), itemEvent("brass-lantern")];
const [BLASTER, LANTERN] = ITEMS.map((e) => `${e.kind}:${e.pubkey}:${e.tags.find((t) => t[0] === "d")[1]}`);
const OFFERED = AS_BUILT ? core.itemsOffered(JSON.parse(readFileSync(join(DIST, ".well-known", "nswp.json"), "utf8"))) : [BLASTER, LANTERN];
if (AS_BUILT && JSON.stringify(OFFERED) !== JSON.stringify([BLASTER])) throw new Error(`The Grove as built offers ${JSON.stringify(OFFERED)}, not the dart blaster alone.`);

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

/** The stand-in sign-in address, in its frame: who is signed in, and its answers, made by this script. */
const signerPage = `<!doctype html><meta charset="utf-8"><title>stand-in signer</title><script>
const WORLD = ${JSON.stringify(WORLD)};
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, WORLD);
let me = null;
const state = async (id) => { me = await window.__trialState(); say({ t: "state", ...(id ? { id } : {}), unlocked: true, pubkey: me.pubkey, name: me.guest ? "Guest 5bb7" : "Trial visitor", remembered: true, ...(me.guest ? { guest: true } : {}), ...(me.more.length ? { more: me.more } : {}), offers: ["follows", "messages", "items"] }); };
addEventListener("message", async (e) => {
  const d = e.data;
  if (e.origin !== WORLD || !d || d.nswp !== "nswp-signer") return;
  if (d.t === "state") return state(d.id);
  if (d.t === "have") return say({ t: "none", id: d.id });
  // Only an ask for more: the kit's ask at ready for its family and guest asks the person nothing.
  if (d.t === "want") { if (Array.isArray(d.more)) await window.__trialWant(d.more); return; }
  if (d.t === "bagAdd") { const got = JSON.parse(await window.__trialBagAdd(d.item, d.bag ? JSON.stringify(d.bag) : "")); return say({ id: d.id, ...got }); }
  if (d.t === "pass") return say({ t: "refused", id: d.id });
});
window.__trialAllowed = () => state();
state().then(() => say({ t: "ready" }));
</script>`;

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(HOST), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  for (const as of ["account", "guest"]) {
    const n = (s) => `${as}: ${s}`;
    const secret = key(`bag-add trial ${as}`);
    const pubkey = core.getPublicKey(secret);
    const person = { pubkey, guest: as === "guest", more: [], wanted: [] };
    /** The relay, in memory: the items' notes, and whatever bags are published to it. */
    const kept = [...ITEMS];
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
    await ctx.addInitScript((offered) => {
      window.__nswpTrial = { gate: true, ...(offered ? { itemsOffered: offered } : {}) };
      const media = window.matchMedia.bind(window);
      window.matchMedia = (q) => (/pointer:\s*fine/.test(q) ? media("all") : media(q));
    }, AS_BUILT ? null : OFFERED);
    await ctx.exposeFunction("__trialState", () => ({ pubkey: person.pubkey, guest: person.guest, more: person.more }));
    await ctx.exposeFunction("__trialWant", (more) => void person.wanted.push(more));
    // BitLogin's bagAdd, as its docs give it: only what the world's file offers; the newest bag of theirs among the
    // relay's and the one handed over; the item put last, everything else kept; or `had` where it is there already.
    await ctx.exposeFunction("__trialBagAdd", (item, handed) => {
      if (!person.guest && !person.more.includes("items")) return JSON.stringify({ t: "refused" });
      if (!OFFERED.includes(item)) return JSON.stringify({ t: "refused", why: "item" });
      const bags = kept.filter((e) => e.kind === core.BAG_KIND && e.pubkey === pubkey);
      if (handed) bags.push(JSON.parse(handed));
      const newest = core.newestBag(bags.filter((e) => core.verifyEvent(e)), pubkey);
      if (core.bagIn(newest).includes(item)) return JSON.stringify({ t: "bagAdded", event: newest, had: true });
      const made = core.changeBag(newest, { add: item, now: Math.floor(Date.now() / 1000), fromNothing: !newest });
      return JSON.stringify({ t: "bagAdded", event: core.finalizeEvent(made, secret) });
    });
    await ctx.routeWebSocket(/^wss?:\/\//, (ws) =>
      ws.onMessage((m) => {
        let msg;
        try { msg = JSON.parse(String(m)); } catch { return; }
        if (msg[0] === "EVENT") { if (core.verifyEvent(msg[1])) kept.push(msg[1]); return ws.send(JSON.stringify(["OK", msg[1].id, true, ""])); }
        if (msg[0] !== "REQ") return;
        for (const f of msg.slice(2)) for (const e of kept) if ((!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f["#d"] || e.tags.some((t) => t[0] === "d" && f["#d"].includes(t[1])))) ws.send(JSON.stringify(["EVENT", msg[1], e]));
        ws.send(JSON.stringify(["EOSE", msg[1]]));
      }),
    );
    await ctx.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      if (url.origin === SIGN_IN && url.pathname === "/signer/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: signerPage });
      if (url.origin === SIGN_IN) return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: "<p>stand-in sign-in window" });
      if (url.origin === REAL && url.pathname.startsWith("/items/")) {
        const f = join(NSWP, "sites", "items", "models", url.pathname.slice(7));
        return existsSync(f) ? fulfill(route, { status: 200, contentType: TYPES[extname(f)] ?? "application/octet-stream", headers: { "access-control-allow-origin": "*" }, body: readFileSync(f) }) : fulfill(route, { status: 404, body: "" });
      }
      if (url.origin !== WORLD) return route.abort();
      const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
      // The world's file, as these browsers are handed it: it offers the two things.
      if (url.pathname === "/.well-known/nswp.json") return fulfill(route, { status: 200, contentType: TYPES[".json"], headers: { ...siteRules(DIST)(url.pathname), "access-control-allow-origin": "*" }, body: AS_BUILT ? readFileSync(on) : JSON.stringify({ ...JSON.parse(readFileSync(on, "utf8")), items_offered: OFFERED }) });
      if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
      return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
    page.on("console", (m) => m.type() === "error" && /^(TypeError|ReferenceError|RangeError):/.test(m.text()) && errors.push(m.text().slice(0, 300)));
    const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(150); } };
    const ev = (fn, a) => page.evaluate(fn, a);
    await page.goto(`${WORLD}/`, { timeout: 120000 });
    await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 120000);
    await until(() => ev(() => window.__nswpTest.signer()?.state === "unlocked"), 15000);
    const said = () => ev(() => window.__said.slice());
    await ev(() => { window.__said = []; window.__nswpTest.controls.onSay((t) => window.__said.push(t)); });
    const inRelayBag = () => core.bagIn(core.newestBag(kept.filter((e) => e.kind === core.BAG_KIND), pubkey));
    // ---- The Bag, opened from the menu: the blaster's tile, offered here; one real click.
    await page.keyboard.press("m");
    await until(() => ev(() => window.__nswpTest.hud?.open === true), 5000);
    await page.locator("nswp-hud").getByRole("tab", { name: /^Bag/ }).click().catch(() => null);
    const tile = page.locator("nswp-hud").getByRole("button", { name: /Dart blaster, offered here/ });
    if (!(await until(() => tile.isVisible(), 20000))) {
      console.error(JSON.stringify(await ev(() => { const v = window.__nswpTest.controls.view(); const b = v.sections.find((x) => x.id === "bag"); return { note: b?.note, items: b?.items.map((i) => i.label) }; })));
      console.error(JSON.stringify(await page.locator("nswp-hud").getByRole("tab").allTextContents()));
    }
    await tile.click();
    // The blaster runs code of its maker's: the kit asks once before it is held ("Press Hold again to let it"), as
    // for any such item. That ask is the item's, not the bag's: the bag is added to in this same press.
    const codeAsked = await until(async () => (await said()).some((t) => t.includes("Press Hold again to let it")), 10000);
    if (as === "account") {
      // Asked once: BitLogin's window is asked for `items`, and nothing is added until they allow it.
      const asked = await until(() => person.wanted.some((m) => m.includes("items")), 5000);
      const askedWords = (await said()).find((t) => t.includes("needs your say")) ?? null;
      check(n("the first press asks once to let this world put things in their bag; nothing is added yet"), !!codeAsked && !!asked && !!askedWords && !inRelayBag().includes(BLASTER), { codeAsked, wanted: person.wanted, askedWords, bag: inRelayBag() });
      // They press Allow in BitLogin's window: the world may add things now, and the press they made is done.
      person.more = ["items"];
      await page.frames().find((f) => f.url().startsWith(`${SIGN_IN}/signer/`))?.evaluate(() => window.__trialAllowed());
    }
    const added = await until(() => inRelayBag().includes(BLASTER), 15000);
    const words = await until(async () => (await said()).find((t) => t.includes("Dart blaster is in your bag")), 5000);
    // Its code let run with the second press, as the kit asked: then it is in their hand.
    const tileAgain = page.locator("nswp-hud").getByRole("button", { name: /^Dart blaster/ }).first();
    await tileAgain.click().catch(() => null);
    const hold = page.locator("nswp-hud").getByRole("button", { name: /^Hold Dart blaster|^Hold$/ }).first();
    if (!(await until(() => ev((b) => window.__nswpTest.state.holding === b, BLASTER), 3000))) await hold.click({ timeout: 5000 }).catch(() => null);
    const heldBlaster = await until(() => ev((b) => window.__nswpTest.state.holding === b, BLASTER), 15000);
    check(n(as === "account" ? "allowed, the blaster is in their bag, published, and said; held once its code is let run" : "one press on the blaster's tile puts it in their bag, published, never asked; held once its code is let run"), !!codeAsked && !!added && !!words && !!heldBlaster && (as === "guest" ? person.wanted.length === 0 : true), { codeAsked, heldBlaster, bag: inRelayBag(), said: await said(), wanted: person.wanted });
    // ---- A thing in the world, offered by its code: the lantern; one real click on it.
    await page.keyboard.press("Escape");
    await until(() => ev(() => window.__nswpTest.hud?.open === false), 5000);
    if (AS_BUILT) {
      // The Grove's own file offers the blaster alone: the lantern is refused, and the blaster may be offered as a thing.
      const lantern = await ev((l) => window.__nswpTest.offerThing(l), LANTERN);
      const blaster = await ev((b) => window.__nswpTest.offerThing(b), BLASTER);
      check(n("as built, the Grove offers the blaster as a thing, and refuses the lantern it doesn't offer"), lantern === false && blaster === true, { lantern, blaster });
      check(n("no page errors"), errors.length === 0, errors);
      await ctx.close();
      continue;
    }
    const offered = await ev((l) => window.__nswpTest.offerThing(l), LANTERN);
    const refusedOther = await ev(() => window.__nswpTest.offerThing(`37303:${"b".repeat(64)}:not-offered`));
    await page.waitForTimeout(400);
    const spot = await ev(() => window.__nswpTest.screenOf("offered-thing"));
    if (spot) await page.mouse.click(spot[0], spot[1]);
    const heldLantern = await until(() => ev((l) => window.__nswpTest.state.holding === l, LANTERN), 15000);
    const addedLantern = await until(() => inRelayBag().includes(LANTERN), 15000);
    check(n("one click on the lantern in the world: held, and in their bag with the blaster, in the same press"), offered === true && !!spot && !!heldLantern && !!addedLantern && JSON.stringify(inRelayBag()) === JSON.stringify([BLASTER, LANTERN]), { offered, spot, heldLantern, bag: inRelayBag(), said: (await said()).slice(-3) });
    check(n("a thing the world's file doesn't offer is refused by offerItem"), refusedOther === false, refusedOther);
    check(n("no page errors"), errors.length === 0, errors);
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`bag-add: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`bag-add: ${Object.keys(results).length} checks, all as expected`);
