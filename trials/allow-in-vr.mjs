// BitLogin's Allow answered in VR, from a world's press (docs/backlog/allow-in-vr.md, "Done looks like"; the kit's
// signer-ask.ts, `signer.askAllow`, and the card in ui/vr-way.ts), in this checkout's Grove under its built rules, in
// a made-up Quest 3 (iwer), in a session started by a real mouse press. Signed in as an account that hasn't let this
// world put things in their bag; the press is the dart blaster's tile in the Bag, which asks for `items`. Three runs,
// one for each thing the sign-in address can say:
//   - no `allowInVr` (a stranger's world, or a headset with no grant): the window, out of VR, exactly as before; no
//     `allow` is ever sent;
//   - `allowInVr`, and the frame answers `refused`: the window, at once, out of VR, with the line why;
//   - `allowInVr`, and the frame answers `confirm` (`what: "allow"`): the card is drawn in the headset's menu, once,
//     with no window and the session going on; Allow, pressed after the guard, sends `confirmed` with the answer and
//     the account's `n`; the frame's next `state` (now letting `items`) is taken, and the press that asked is done:
//     the blaster is in their bag, and they are still in VR.
// In every run nothing goes to the frame for the Allow before the visitor's press.
//
// What is real: this checkout's build of the Grove, its kit, a real Chrome, a real mouse press into VR. Made up: the
// headset (iwer); BitLogin (a stand-in signer, answering as docs/backlog/allow-in-vr.md and BitLogin's docs/bag-add.md
// give, its every message noted with when it came); the relay, kept in memory here; the two items, signed with a key
// made for the run; and the world's offer. The presses in the headset's menu are scripted calls (`controls.run`), as
// a hand's trigger on a row is. Sealed: nothing resolves but this machine's address, and the rooms ask for no TURN.
//
//   npm run build && npm run trial -- trials/allow-in-vr.mjs
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { HOST, NO_ICE, ROOT as NSWP, SEALED, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const core = await import(`${NSWP}/packages/core/dist/index.js`);

// This machine's own address (a local host), so the page takes the trial's offer (`__nswpTrial.itemsOffered`).
const WORLD = `https://${HOST}:${process.env.PORT ?? 4398}`;
const SIGN_IN = "https://bitlogin.network";
const REAL = "https://grove.bitblocks.network";
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wasm": "application/wasm" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");

const key = (words) => new Uint8Array(createHash("sha256").update(words).digest());
const described = JSON.parse(readFileSync(join(NSWP, "sites", "items", "items.json"), "utf8"));
const MAKER = key("allow-in-vr trial stand-in maker");
const itemEvent = (d) => core.finalizeEvent(core.buildItem({ ...described.find((i) => i.d === d), now: Math.floor(Date.now() / 1000) }), MAKER);
const ITEMS = [itemEvent("dart-blaster"), itemEvent("brass-lantern")];
const [BLASTER] = ITEMS.map((e) => `${e.kind}:${e.pubkey}:${e.tags.find((t) => t[0] === "d")[1]}`);
const OFFERED = ITEMS.map((e) => `${e.kind}:${e.pubkey}:${e.tags.find((t) => t[0] === "d")[1]}`);
const TILE = `bag-offer-${BLASTER.split(":")[1].slice(0, 8)}-${BLASTER.split(":")[2]}`.slice(0, 60);

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

/**
 * The stand-in sign-in address, in its frame: an account signed in, letting this world nothing yet. `allowInVr` in its
 * state where the run says; `allow` answered as the run says (`confirm` for the card, or `refused`); `confirmed`
 * answered by `state` under the ask's id, now letting `items` where they allowed. Every message is told to the trial.
 */
const signerPage = (run) => `<!doctype html><meta charset="utf-8"><title>stand-in signer</title><script>
const WORLD = ${JSON.stringify(WORLD)};
const RUN = ${JSON.stringify(run)};
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, WORLD);
let me = null;
const state = async (id) => { me = await window.__trialState(); say({ t: "state", ...(id ? { id } : {}), unlocked: true, pubkey: me.pubkey, name: "Trial visitor", remembered: true, ...(me.more.length ? { more: me.more } : {}), offers: ["follows", "messages", "items"], ...(RUN === "none" ? {} : { allowInVr: true }) }); };
addEventListener("message", async (e) => {
  const d = e.data;
  if (e.origin !== WORLD || !d || d.nswp !== "nswp-signer") return;
  window.__trialHeard(d.t, d.t === "confirmed" ? { yes: d.yes, answer: d.answer, account: d.account, confirm: d.confirm } : d.t === "want" ? { more: d.more } : null);
  if (d.t === "state") return state(d.id);
  if (d.t === "have") return say({ t: "none", id: d.id });
  if (d.t === "want") { await window.__trialWant(d.more ?? []); return; }
  if (d.t === "bagAdd") { const got = JSON.parse(await window.__trialBagAdd(d.item, d.bag ? JSON.stringify(d.bag) : "")); return say({ id: d.id, ...got }); }
  if (d.t === "pass") return say({ t: "refused", id: d.id });
  if (d.t === "allow") {
    if (RUN !== "card") return say({ t: "refused", id: d.id });
    return say({ t: "confirm", id: d.id, confirm: "a1".padStart(24, "0"), what: "allow", site: WORLD, siteName: "The Grove", lasts: 2592000,
      lines: [{ group: "Your things", words: "Put things it offers in your bag", sensitive: false }],
      accounts: [{ n: 1, name: "Trial visitor", short: "npub1tri…", color: "#3a7bd5" }], chosen: 1 });
  }
  if (d.t === "confirmed") {
    if (d.yes && d.answer === "allow") await window.__trialAllowed();
    return state(d.id);
  }
});
state().then(() => say({ t: "ready" }));
</script>`;

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", ...SEALED(HOST)] });
const timer = setTimeout(() => { console.error("allow-in-vr: out of time"); process.exit(2); }, 420000);
timer.unref();
try {
  for (const run of ["none", "refused", "card"]) {
    const n = (s) => `${run === "none" ? "no allowInVr" : run === "refused" ? "allowInVr, refused" : "allowInVr, the card"}: ${s}`;
    const secret = key(`allow-in-vr trial ${run}`);
    const pubkey = core.getPublicKey(secret);
    const person = { pubkey, more: [], wanted: [] };
    /** Every message the stand-in heard, with when (this script's clock). */
    const heard = [];
    const kept = [...ITEMS];
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
    await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
    await ctx.addInitScript((offered) => { window.__nswpTrial = Object.assign(window.__nswpTrial ?? {}, { gate: true, itemsOffered: offered }); }, OFFERED);
    await ctx.addInitScript(NO_ICE);
    await ctx.exposeFunction("__trialState", () => ({ pubkey: person.pubkey, more: person.more }));
    await ctx.exposeFunction("__trialWant", (more) => void person.wanted.push(more));
    await ctx.exposeFunction("__trialHeard", (t, o) => void heard.push({ t, at: Date.now(), ...(o ?? {}) }));
    await ctx.exposeFunction("__trialAllowed", () => void (person.more = [...new Set([...person.more, "items"])]));
    // BitLogin's bagAdd, as its docs give it (and as trials/bag-add.mjs stands it in): only for an account that let
    // `items`, only what the world's file offers, the item put last in the newest bag.
    await ctx.exposeFunction("__trialBagAdd", (item, handed) => {
      if (!person.more.includes("items")) return JSON.stringify({ t: "refused" });
      if (!OFFERED.includes(item)) return JSON.stringify({ t: "refused", why: "item" });
      const bags = kept.filter((e) => e.kind === core.BAG_KIND && e.pubkey === pubkey);
      if (handed) bags.push(JSON.parse(handed));
      const newest = core.newestBag(bags.filter((e) => core.verifyEvent(e)), pubkey);
      if (core.bagIn(newest).includes(item)) return JSON.stringify({ t: "bagAdded", event: newest, had: true });
      return JSON.stringify({ t: "bagAdded", event: core.finalizeEvent(core.changeBag(newest, { add: item, now: Math.floor(Date.now() / 1000), fromNothing: !newest }), secret) });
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
    const elsewhere = new Set();
    await ctx.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      if (url.origin === SIGN_IN && url.pathname === "/signer/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: signerPage(run) });
      if (url.origin === SIGN_IN) return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: "<!doctype html><title>stand-in sign-in window</title>" });
      if (url.origin === REAL && url.pathname.startsWith("/items/")) {
        const f = join(NSWP, "sites", "items", "models", url.pathname.slice(7));
        return existsSync(f) ? fulfill(route, { status: 200, contentType: TYPES[extname(f)] ?? "application/octet-stream", headers: { "access-control-allow-origin": "*" }, body: readFileSync(f) }) : fulfill(route, { status: 404, body: "" });
      }
      if (url.origin !== WORLD) {
        elsewhere.add(url.origin);
        return route.abort();
      }
      const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
      if (url.pathname === "/.well-known/nswp.json") return fulfill(route, { status: 200, contentType: TYPES[".json"], headers: { ...siteRules(DIST)(url.pathname), "access-control-allow-origin": "*" }, body: JSON.stringify({ ...JSON.parse(readFileSync(on, "utf8")), items_offered: OFFERED }) });
      if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
      return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
    page.on("console", (m) => m.type() === "error" && /^(TypeError|ReferenceError|RangeError):/.test(m.text()) && errors.push(m.text().slice(0, 300)));
    const popups = [];
    page.on("popup", (p) => popups.push(p));
    const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(150); } };
    const ev = (fn, a) => page.evaluate(fn, a);
    await page.goto(`${WORLD}/`, { timeout: 120000 });
    await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 120000);
    await until(() => ev(() => window.__nswpTest.signer()?.state === "unlocked"), 15000);
    await ev(() => { window.__said = []; window.__nswpTest.controls.onSay((t) => window.__said.push(t)); });
    const said = () => ev(() => window.__said.slice());
    const inRelayBag = () => core.bagIn(core.newestBag(kept.filter((e) => e.kind === core.BAG_KIND), pubkey));
    const presenting = () => ev(() => window.__nswpTest.state.xr === "presenting");
    check(n(`the signer ${run === "none" ? "doesn't say" : "says"} allowInVr`), (await ev(() => window.__nswpTest.signer().allowInVr)) === (run !== "none"), await ev(() => window.__nswpTest.signer().allowInVr));

    // ---- Into VR, by a real mouse press on the page's Enter VR.
    await ev(() => window.__nswpTest.hud.setOpen(true, "look"));
    const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
    await until(() => enter.isVisible(), 10000);
    const box = await enter.boundingBox();
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    check(n("a real press starts a session in the made-up headset"), !!(await until(presenting, 30000)), await ev(() => window.__nswpTest.state.xr));
    const tile = await until(() => ev((id) => window.__nswpTest.controls.view().sections.find((s) => s.id === "bag")?.items.some((i) => i.id === id), TILE), 20000);
    check(n("the dart blaster's tile is in the Bag, offered here"), !!tile, await ev(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "bag")?.items.map((i) => i.id)));
    await page.waitForTimeout(1000);

    // ---- The press: the blaster's tile, which needs `items`. (A world of ours says at the start that a sign-in is for all
    // of them: a `want` with nothing more in it, which puts no question to anybody.)
    const before = heard.filter((h) => h.t === "allow" || (h.t === "want" && h.more?.length)).length;
    check(n("nothing is asked of the frame for the Allow before the press"), before === 0, heard.map((h) => h.t));
    const pressedAt = Date.now();
    await ev((id) => window.__nswpTest.controls.run(id), TILE);
    const wanted = await until(() => heard.find((h) => h.t === "want" && h.more?.includes("items")), 5000);
    check(n("the press says what is wanted (`want`, with items), from the press"), !!wanted && wanted.at >= pressedAt, heard.map((h) => h.t));

    if (run === "none") {
      await until(() => popups.length > 0, 8000);
      check(n("the window opens, as before"), popups.length === 1 && popups[0].url().startsWith(SIGN_IN), popups.map((p) => p.url()));
      await until(async () => !(await presenting()), 8000);
      check(n("and the session is ended for it, as before"), !(await presenting()), await ev(() => window.__nswpTest.state.xr));
      check(n("no `allow` is ever sent"), !heard.some((h) => h.t === "allow"), heard.map((h) => h.t));
      check(n("the line says it is asked outside VR"), (await said()).some((t) => t.includes("asks it outside VR for a moment")), await said());
    } else if (run === "refused") {
      const allow = await until(() => heard.find((h) => h.t === "allow"), 5000);
      check(n("`allow` is sent, only after the press"), !!allow && allow.at >= pressedAt, heard.map((h) => h.t));
      await until(() => popups.length > 0, 8000);
      check(n("refused: the window opens at once"), popups.length === 1 && popups[0].url().startsWith(SIGN_IN) && !!allow, popups.map((p) => p.url()));
      await until(async () => !(await presenting()), 8000);
      check(n("and the session is ended for it, as before"), !(await presenting()), await ev(() => window.__nswpTest.state.xr));
      check(n("the line says it is asked outside VR for a moment"), (await said()).some((t) => t.includes("asks it outside VR for a moment")), await said());
      check(n("no card was drawn"), !(await ev(() => window.__nswpTest.signer().confirming)), await ev(() => window.__nswpTest.signer().confirming));
    } else {
      const allow = await until(() => heard.find((h) => h.t === "allow"), 5000);
      check(n("`allow` is sent, only after the press"), !!allow && allow.at >= pressedAt, heard.map((h) => h.t));
      const asksTab = () => ev(() => { const s = window.__nswpTest.controls.view().sections.find((x) => x.id === "bl-asks"); return s ? { card: s.card ? { title: s.card.title, sub: s.card.sub } : null, items: s.items.map((i) => i.label) } : null; });
      const card = await until(async () => { const t = await asksTab(); return t?.card?.title?.startsWith("Allow") ? t : null; }, 5000);
      check(n("the card is drawn in the headset's menu, BitLogin's heading and site"), !!card && card.card.title === "Allow The Grove?", card ?? (await asksTab()));
      check(n("the line says it is asked here, in VR"), (await said()).some((t) => t.includes("asks it here, in VR")), await said());
      // Looked at every tenth of a second for three seconds: a session ended even for a moment is caught.
      const looks = [];
      for (let i = 0; i < 30; i++) {
        looks.push(await presenting());
        await page.waitForTimeout(100);
      }
      check(n("the session goes on, looked at every tenth of a second for three seconds"), looks.every(Boolean), { ended: looks.filter((x) => !x).length });
      check(n("no window opens"), popups.length === 0, popups.map((p) => p.url()));
      check(n("the card is asked for once"), heard.filter((h) => h.t === "allow").length === 1, heard.map((h) => h.t));
      // With the menu away the question waits at the wrist until it is opened (ui/vr-way.ts).
      await ev(() => window.__nswpTest.console?.setOpen(true, "here"));
      await page.waitForTimeout(1200);
      const both = await ev(() => [window.__nswpTest.console?.sheet?.whereIs("Allow") ?? null, window.__nswpTest.console?.sheet?.whereIs("Not now") ?? null]);
      check(n("its Allow and Not now are in the headset's menu"), both.every(Array.isArray), both);
      check(n("nothing is in their bag before they answer"), !inRelayBag().includes(BLASTER), inRelayBag());
      await ev(() => window.__nswpTest.controls.run("bitlogin-asks-yes"));
      const confirmed = await until(() => heard.find((h) => h.t === "confirmed"), 5000);
      check(n("Allow sends `confirmed`, the answer allow, as account 1"), confirmed?.yes === true && confirmed.answer === "allow" && confirmed.account === 1, confirmed ?? heard.map((h) => h.t));
      const taken = await until(() => ev(() => window.__nswpTest.signer().more.includes("items")), 5000);
      check(n("the frame's next state is taken: this world may put things in their bag"), !!taken, await ev(() => window.__nswpTest.signer().more));
      const added = await until(() => inRelayBag().includes(BLASTER), 15000);
      check(n("and the press that asked is done: the blaster is in their bag"), !!added, inRelayBag());
      check(n("the card is gone"), !(await ev(() => window.__nswpTest.signer().confirming)), await ev(() => window.__nswpTest.signer().confirming));
      check(n("still in VR, with no window"), (await presenting()) && popups.length === 0, { xr: await ev(() => window.__nswpTest.state.xr), popups: popups.length });
    }
    check(n("nothing went wrong on the page"), errors.length === 0, errors);
    check(n("nothing was asked of anywhere else"), elsewhere.size === 0, [...elsewhere]);
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 2));
const total = Object.keys(results).length;
console.log(fail.length ? `\n${fail.length} of ${total} checks failed: ${fail.join("; ")}` : `\nall ${total} checks passed`);
process.exit(fail.length ? 1 : 0);
