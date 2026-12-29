// Taking a published world down, from My Worlds, by real presses: a mouse, a finger, and in a made-up headset, once with
// BitLogin's question drawn there and once out of VR for it. The relays are made up: one deletes, one keeps, one is silent and
// comes back. No account and no outside network. After building Forge:
// node --import tsx trials/forge-take-down.mjs [desk] [phone] [headset] [aside] [--vulkan]     (SHOTS=<folder>)
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, extname, normalize } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, SEALED, GRAPHICS, siteRules, fulfill } from "./lib.mjs";
import { simulateAccount, kept } from "./forge-private.mjs";
import { DEFAULT_RELAYS } from "@nswp/core";
import { publicNote } from "../sites/forge/src/cloud.ts";
import { checked, thumbnail } from "../sites/forge/src/library.ts";
import { newRecipe, normalize as recipeOf, stateRoot } from "../sites/forge/src/voxel/recipe.ts";

const dist = join(ROOT, "sites/forge/dist"), origin = "https://forge.bitblocks.network", shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const asked = process.argv.slice(2).filter((a) => !a.startsWith("-")), modes = asked.length ? asked : ["desk", "phone", "headset", "aside"];
setTimeout(() => { console.error("forge-take-down: over 8 minutes"); process.exit(2); }, 480000).unref();
console.log("build", readFileSync(join(dist, "nswp-build.json"), "utf8").slice(0, 120));
if (!readFileSync(join(dist, "app.js"), "utf8").includes("fg-down-yes")) { console.error("forge-take-down: this build isn't made from this code"); process.exit(2); }
const IWER = readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8");
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm", ".webp": "image/webp", ".ogg": "audio/ogg", ".svg": "image/svg+xml", ".glb": "model/gltf-binary" };
let bad = 0;
const check = (name, ok, got = "") => { console.log(ok ? "ok  " : "FAIL", name, ok ? "" : typeof got === "string" ? got : JSON.stringify(got).slice(0, 900)); if (!ok) bad++; };
const until = async (what, ok = Boolean, ms = 20000) => { const end = performance.now() + ms; for (;;) { const got = await Promise.resolve().then(what).catch(() => undefined); if (ok(got) || performance.now() > end) return got; await new Promise((r) => setTimeout(r, 100)); } };
const recipe = checked(recipeOf({ ...newRecipe(5), edits: Array.from({ length: 4 }, (_, i) => ({ id: i + 1, op: "add", pointsMm: [[(i + 1) * 2500, 0, i % 2 ? 6000 : -6000]], radiusMm: 4000 })) }));

// The relays: what each holds, and how it behaves.
const relays = new Map(DEFAULT_RELAYS.map((u) => [new URL(u).host, { posts: new Map(), dels: [] }])), at = (i) => relays.get(new URL(DEFAULT_RELAYS[i]).host);
const meets = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.ids || f.ids.includes(e.id)) && (!f.authors || f.authors.includes(e.pubkey)) &&
  Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k[1] && v.includes(t[1])));
kept.relay = (url, t, id, filters, send) => {
  const r = relays.get(new URL(url).host), kinds = [1, 5];
  if (t === "EVENT" && kinds.includes(id.kind)) {
    if (!r || r.silent) return true;
    if (id.kind === 1) r.posts.set(id.id, id);
    else { r.dels.push(id); if (!r.keeps) for (const [k, v] of id.tags) if (k === "e") r.posts.delete(v); }
    send("OK", id.id, true, "");
    return true;
  }
  if (t !== "REQ" || !filters.every((f) => f.kinds?.every((k) => kinds.includes(k)))) return false;
  if (r?.silent) return true;
  for (const e of r ? [...r.posts.values(), ...r.dels] : []) if (filters.some((f) => meets(f, e))) send("EVENT", id, e);
  send("EOSE", id);
  return true;
};

async function visit(what, browser) {
  const xr = what === "headset" || what === "aside", mode = what === "phone" ? "phone" : "desk", name = (words) => what + ": " + words, errors = [], questions = [];
  kept.db.clear();
  for (const r of relays.values()) { r.posts.clear(); r.dels.length = 0; r.silent = r.keeps = false; }
  kept.vr = what === "headset" ? ["post"] : undefined;
  let yes = false, waiting;
  kept.proposed = (d) => {
    if (d.t === "propose") {
      questions.push(d.event);
      waiting = d.event;
      if (kept.vr) return { t: "confirm", confirm: questions.length.toString(16).padStart(24, "0"), what: "sign", title: "Ask relays to delete these " + d.event.tags.filter((t) => t[0] === "e").length + " things?", warning: "A deletion can't be undone.", words: ["Island"] };
      return yes ? { t: "signed", event: kept.signCareful(d.event) } : { t: "refused" };
    }
    return d.yes ? { t: "signed", event: kept.signCareful(waiting) } : { t: "refused", words: "Nothing was done." };
  };
  const ctx = await browser.newContext({ serviceWorkers: "block", ...(mode === "phone" ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 900 } }) });
  if (xr) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.protocol === "blob:" || u.protocol === "data:") return route.continue();
    if (u.origin !== origin) return route.abort();
    if (u.pathname === "/island.json") return fulfill(route, { status: 200, headers: siteRules(dist)("/"), contentType: "application/json", body: Buffer.from(JSON.stringify(recipe)) });
    const file = normalize(join(dist, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
    if (!file.startsWith(dist + "/") || !existsSync(file)) return route.abort();
    return fulfill(route, { status: 200, headers: siteRules(dist)(u.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
  });
  await simulateAccount(ctx);
  const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => void d.accept().catch(() => {}));
  let n = 0;
  const rows = () => ev(() => { const is = (v) => (typeof v === "function" ? v() : v); return window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds").items.filter((i) => !is(i.hidden)).map((i) => [i.id, String(is(i.label))]); });
  const note = () => ev(() => { const s = window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds"); return String(typeof s.note === "function" ? s.note() : s.note); });
  const label = async (id) => (await rows()).find(([i]) => i === id)?.[1] ?? "";
  const run = (id, value) => ev(([id, value]) => window.__nswpTest.controls.run(id, value), [id, value]);
  /** The page, or in a headset the menu on the wrist as it is drawn. */
  const picture = async (of) => {
    if (!shots) return;
    await page.waitForTimeout(700);
    const path = join(shots, "take-down-" + what + "-" + ++n + "-" + of + ".png");
    if (!xr || await ev(() => window.__nswpTest.state.xr !== "presenting")) return void await page.screenshot({ path });
    const url = await ev(() => { let best; window.__nswpTest.console.group.traverse((o) => { const c = o.material?.map?.image; if (o.visible && c?.toDataURL && c.width * c.height > (best ? best.width * best.height : 0)) best = c; }); return best?.toDataURL("image/png"); });
    if (url) (await import("node:fs")).writeFileSync(path, Buffer.from(url.split(",")[1], "base64"));
  };
  const panel = page.getByLabel("Forge worlds");
  async function press(id) {
    if (!await until(() => label(id))) { check(name(id + " is there"), false, await rows()); throw Error("no further"); }
    if (xr) return void await run(id);
    // The panel may be drawn anew just then: the press is made again.
    for (let left = 4; ; left--) {
      const b = panel.locator('[data-id="' + id + '"]');
      try { await b.scrollIntoViewIfNeeded({ timeout: 3000 }); return await (mode === "phone" ? b.tap({ timeout: 3000 }) : b.click({ timeout: 3000 })); }
      catch (e) { if (!left) throw e; }
    }
  }
  const go = async (path) => {
    await page.goto(origin + path);
    await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 90000 });
    const begin = page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ });
    if (await begin.isVisible().catch(() => false)) await (mode === "phone" ? begin.tap() : begin.click());
  };
  const enter = async () => {
    await ev(() => window.__xr.position.set(0, 1.6, 0));
    await run("vr");
    await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting", null, { timeout: 30000 });
    await page.waitForTimeout(1500);
  };
  const island = async () => {
    if (xr) { await enter(); await ev(() => { window.__nswpTest.console.setOpen(true, "here"); window.__nswpTest.controls.signal("show:my-worlds"); }); }
    else { const b = page.getByLabel("Forge workspace").getByRole("button", { name: "Worlds", exact: true }); await (mode === "phone" ? b.tap() : b.click()); }
    await until(note, (s) => /(?:versions?|Nothing) in your account/.test(s));
    await until(async () => await label("fg-details") || (await label("fg-tile-0")).startsWith("Island"));
    if (!await label("fg-details")) await press("fg-tile-0");
  };
  /** BitLogin's own question, drawn in the headset. */
  const answer = async (id) => {
    if (!kept.vr) return;
    await until(() => ev((id) => window.__nswpTest.controls.view().sections.some((s) => s.items.some((i) => i.id === id)), "bitlogin-asks-yes"));
    // A yes isn't taken in the question's first 0.9 seconds, nor in the first of coming into sight.
    await page.waitForTimeout(1200);
    await picture("bitlogin");
    await run(id);
  };
  const QUESTION = "Take Island down? The link stops working. Copies others made stay. If something private was in it, treat it as seen.";
  try {
    await go("/?recipe=/island.json");
    await until(() => label("fg-as"));
    await run("fg-as", "Island");
    const saved = await until(() => { const d = [...kept.db.values()].map((e) => kept.slotOf(e.id)).find((s) => s?.startsWith("fg-h-")); return d?.slice(5); }, Boolean, 40000);
    check(name("Island is in the account"), !!saved, await rows());
    const root = await stateRoot(recipe), info = { name: "Island", world: saved, root, seed: recipe.seed, count: recipe.edits.length, parent: null, thumb: thumbnail([], recipe), date: Date.now() - 9e6 };
    const posts = [];
    for (let i = 0; i < 5; i++) posts.push(kept.sign(await publicNote({ recipe, info }), Math.floor(Date.now() / 1000) - 9000 + i));
    for (const i of [0, 1, 2]) for (const p of posts) at(i).posts.set(p.id, p);
    at(1).keeps = true;

    await go("/");
    await island();
    check(name("a published world can be taken down, from itself"), await until(() => label("fg-down-world")) === "Take it down…", await rows());
    await picture("the-world");
    await press("fg-down-world");
    check(name("the question"), await until(() => label("fg-down-ask"), (l) => l === QUESTION) === QUESTION, await rows());
    if (!xr) {
      const order = await panel.evaluate((el) => { const all = [...(el.shadowRoot ?? el).querySelectorAll("p,button")], top = (says) => all.find((e) => e.textContent.trim().startsWith(says))?.getBoundingClientRect().top; return [top("Take Island down?"), top("Take it down"), top("Keep it")]; });
      check(name("the question stands first, then its yes, then the way back"), order.every(Number.isFinite) && order[0] < order[1] && order[1] < order[2], order);
    }
    check(name("nothing else is said over it"), !await note(), await note());
    await picture("the-question");

    // No at BitLogin.
    await press("fg-down-yes");
    await answer("bitlogin-asks-no");
    check(name("no: nothing was changed"), await until(note, (s) => s.startsWith("Nothing was changed.")) === "Nothing was changed. Island is still public.", [await note(), questions.length]);
    check(name("and nothing was sent"), [...relays.values()].every((r) => !r.dels.length));
    if (what === "aside") { check(name("out of VR for BitLogin"), await ev(() => window.__nswpTest.state.xr !== "presenting")); await island(); }
    await picture("after-no");
    await press("fg-delete");
    check(name("deleting it asks about the public one too"), (await until(() => label("fg-delete-ask"), (l) => l.endsWith("Take it down too?"))).endsWith("Island is still public. Take it down too?"), await rows());
    await picture("deleting-it");
    await press("fg-keep-it");
    await press("fg-down-world");
    await until(() => label("fg-down-yes"));

    // Yes. One relay keeps it, one says nothing any more.
    yes = true;
    at(2).silent = true;
    const before = questions.length;
    await press("fg-down-yes");
    await answer("bitlogin-asks-yes");
    const two = "The link no longer opens Island. 2 places still keep it, so other apps may still show it.";
    check(name("two places still keep it"), await until(() => label("fg-down-told"), Boolean, 40000) === two, [await rows(), await note()]);
    check(name("one question for all five"), questions.length === before + 1 && questions.at(-1).kind === 5 && posts.every((p) => questions.at(-1).tags.some((t) => t[0] === "e" && t[1] === p.id)), questions);
    check(name("gone where it was deleted"), at(0).posts.size === 0 && at(1).posts.size === 5);
    if (what === "aside") await island();
    if (!xr) check(name("and it is said once"), await page.evaluate((words) => {
      let n = 0;
      const look = (root) => { for (const e of root.querySelectorAll("*")) { if (e.shadowRoot) look(e.shadowRoot); if ([...e.childNodes].some((c) => c.nodeType === 3 && c.data.includes(words)) && e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) n++; } };
      look(document);
      return n;
    }, two) === 1);
    await picture("two-places");

    // The page opens again, and the silent one is back: nobody is asked anything.
    at(2).silent = false;
    if (xr) await ev(() => window.__xr.activeSession?.end?.()).catch(() => {});
    await go("/");
    await island();
    check(name("it goes on by itself, one is left"), (await until(() => label("fg-down-told"), (l) => l.includes(" 1 place "), 30000)).includes(" 1 place still keeps it, so") && at(2).posts.size === 0, await rows());
    at(1).keeps = false;
    await press("fg-down-again");
    check(name("all gone"), await until(note, (s) => s === "Island is taken down.") === "Island is taken down.", await note());
    check(name("no more lines, and no second question"), !await label("fg-down-told") && !await label("fg-down-world") && questions.length === before + 1, await rows());
    await picture("all-gone");
    check(name("no page errors"), !errors.length, errors);
  } catch (e) {
    check(name("went through"), false, String(e.stack ?? e).slice(0, 700));
    await picture("stopped").catch(() => {});
  } finally { await ctx.close(); }
}
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...(process.argv.includes("--vulkan") ? GRAPHICS : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])] });
for (const m of modes) await visit(m, browser);
await browser.close();
console.log(bad ? "bad " + bad : "all good");
process.exit(bad ? 1 : 0);
