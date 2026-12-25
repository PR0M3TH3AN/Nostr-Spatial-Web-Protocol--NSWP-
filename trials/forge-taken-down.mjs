// A shared world that its maker took down: what its old link says, the lists, and what somebody built there. The built Forge,
// made-up people, relays and file server on this machine only. SHOTS=<folder>
// node --import tsx trials/forge-taken-down.mjs [--vulkan]      (after building Forge)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { finalizeEvent, getPublicKey, prepareForWorld } from "@nswp/core";
import { GRAPHICS, ROOT, SEALED, SHOTS, siteRules, fulfill } from "./lib.mjs";
import { eventRef, publicNote } from "../sites/forge/src/cloud.ts";
import { checked, thumbnail } from "../sites/forge/src/library.ts";
import { stateRoot, newRecipe } from "../sites/forge/src/voxel/recipe.ts";
import { prepareParts } from "../sites/forge/src/release.ts";
const { chromium } = await import(ROOT + "/node_modules/playwright-core/index.mjs");
const dist = join(ROOT, "sites/forge/dist"), rules = siteRules(dist), origin = "https://forge.bitblocks.network", files = "https://files.example.org";
const IWER = readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8");
setTimeout(() => { console.error("over 5 minutes"); process.exit(2); }, 300_000).unref();
mkdirSync(SHOTS, { recursive: true });
let bad = 0;
const check = (n, ok, got) => { console.log(ok ? "ok  " : "FAIL", n, ok ? "" : JSON.stringify(got ?? "").slice(0, 700)); if (!ok) bad++; };

const ada = crypto.getRandomValues(new Uint8Array(32)), stranger = crypto.getRandomValues(new Uint8Array(32)), author = getPublicKey(ada);
const now = Math.floor(Date.now() / 1000) - 5000, blobs = new Map();
async function publish(name, id, recipe, when, large) {
  const doc = { recipe: checked(recipe), info: { name, world: id.repeat(24), root: "", seed: recipe.seed, count: recipe.edits.length, parent: null, thumb: "", date: when * 1000 } };
  doc.info.root = await stateRoot(doc.recipe);
  doc.info.thumb = thumbnail([], doc.recipe);
  let pins;
  if (large) pins = (await prepareParts(doc, true)).map(({ body, ...p }) => { blobs.set("/" + p.hash, Buffer.from(body)); return { ...p, url: files + "/" + p.hash }; });
  return finalizeEvent(prepareForWorld(await publicNote(doc, undefined, pins), origin, when), ada);
}
const takeDown = (e, by = ada) => finalizeEvent({ kind: 5, created_at: now + 900, content: "", tags: [["e", e.id], ["k", "1"]] }, by);
const small = await publish("Harbor", "4", newRecipe(61), now, false);
const spots = [17000, 141000, 276000, -140000, -274000].map((x, i) => ({ id: i + 1, op: "add", radiusMm: 1200, pointsMm: [[x, 4000, 0], [x + 2000, 4000, 0]] }));
const island = await publish("Island", "5", { ...newRecipe(573, 640), edits: spots, terrain: { heightMm: 0 } }, now + 10, true);
const profile = finalizeEvent({ kind: 0, created_at: now, content: JSON.stringify({ name: "Ada" }), tags: [] }, ada);
/** What the relays hold. `mute`: nobody answers about deletions. */
let held = [], mute = false;
const wanted = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.ids || f.ids.includes(e.id)) && (!f.authors || f.authors.includes(e.pubkey)) &&
  Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k[1] && v.includes(t[1])));

const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...(process.argv.includes("--vulkan") ? GRAPHICS : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]), "--mute-audio"] });
const errors = [];
async function person(kind = "desk") {
  const ctx = await browser.newContext(kind === "phone" ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: "block" } : { viewport: { width: 1280, height: 800 }, serviceWorkers: "block" });
  if (kind === "headset") await ctx.addInitScript(IWER + "; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });");
  await ctx.routeWebSocket(/^wss?:/, (ws) => ws.onMessage((m) => {
    const [t, id, ...filters] = JSON.parse(String(m));
    if (t !== "REQ") return;
    if (mute && filters.some((f) => f.kinds?.includes(5))) return;
    for (const e of held) if (filters.some((f) => wanted(f, e))) ws.send(JSON.stringify(["EVENT", id, e]));
    // A careless relay hands out a stranger's deletion too.
    for (const e of held) if (e.kind === 5 && e.pubkey !== author && filters.some((f) => f.kinds?.includes(5))) ws.send(JSON.stringify(["EVENT", id, e]));
    ws.send(JSON.stringify(["EOSE", id]));
  }));
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (["blob:", "data:"].includes(u.protocol)) return route.continue();
    if (u.origin === files && blobs.has(u.pathname)) return fulfill(route, { contentType: "application/gzip", headers: { "Access-Control-Allow-Origin": origin }, body: blobs.get(u.pathname) });
    if (u.origin !== origin) return route.abort();
    const file = join(dist, u.pathname === "/" ? "/index.html" : u.pathname);
    if (!file.startsWith(dist + "/") || !existsSync(file)) return route.abort();
    const types = { ".js": "text/javascript", ".wasm": "application/wasm", ".html": "text/html", ".json": "application/json", ".svg": "image/svg+xml", ".ogg": "audio/ogg", ".png": "image/png", ".webp": "image/webp" };
    return fulfill(route, { headers: rules(u.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: extname(file) === ".js"
      // Lets the trial reach the running Forge.
      ? readFileSync(file, "utf8").replace(/groundHere:\(\)=>([\w$]+)\?\./, "theForge:()=>$1,$&") : readFileSync(file) });
  });
  return ctx;
}
async function visit(ctx, query) {
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(origin + "/?" + query);
  await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 40000 });
  const welcome = page.locator("#forge-welcome button").last();
  if (await welcome.isVisible()) await welcome.click();
  const section = () => page.evaluate(() => { const s = window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds"); return s && { note: s.note, items: s.items.map((i) => ({ id: i.id, label: i.label, tone: i.tone })) }; });
  const until = async (f, ms = 25000) => { for (const end = Date.now() + ms; ;) { const g = await section(); if (g && f(g)) return g; if (Date.now() > end) return Object.assign(g ?? { note: "", items: [] }, { late: true }); await page.waitForTimeout(100); } };
  const has = (s, id) => s.items.find((i) => i.id === id);
  const run = (id) => page.evaluate((id) => window.__nswpTest.controls.run(id), id);
  const forge = () => page.evaluate(() => { const f = window.__nswpTest.state.forge; return { root: f.root, strokes: f.strokes, exploring: f.exploring, ready: f.ready }; });
  const press = async (id, f) => { const s = await until((s) => has(s, id)); if (s.late) console.log("   no row", id, JSON.stringify(s)); await run(id); return f ? until(f) : undefined; };
  /** How often a sentence can be read on the page, in the menu, the panel and the notices. */
  const seen = (words) => page.evaluate((words) => {
    let n = 0;
    const look = (root) => { for (const e of root.querySelectorAll("*")) {
      if (e.shadowRoot) look(e.shadowRoot);
      if ([...e.childNodes].some((c) => c.nodeType === 3 && c.data.includes(words)) && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && e.getBoundingClientRect().width > 2) n++;
    } };
    look(document);
    return n;
  }, words);
  const shot = (name) => page.screenshot({ path: join(SHOTS, name + ".png") });
  return { page, seen, section, until, has, run, forge, press, shot };
}
const says = (s, words) => s.items.some((i) => i.id === "fg-taken-line" && i.label === words) && !s.note.includes(words);
const link = (e) => "open=" + eventRef(e.id, author, 1) + "&latest=1", GONE = "Ada has taken this world down.", YOURS = "What you built here is still yours. Save a full copy.";
try {
  held = [small, island, profile];
  // Somebody opens the small world, and the large one from the list, and builds in it.
  const bo = await person();
  let v = await visit(bo, link(small));
  let s = await v.press("fg-link", (s) => s.note.includes("Opened a new local copy"));
  check("1 a shared world opens as a copy", !s.late, s);
  await v.page.close();
  v = await visit(bo, "");
  await v.press("fg-browse-community", (s) => s.items.some((i) => i.label.includes("Island")));
  s = await v.section();
  await v.run(s.items.find((i) => i.id.startsWith("fg-result-") && i.label.includes("Island"))?.id);
  s = await v.press("fg-travel", (s) => s.note.includes("Streaming "));
  check("2 the large one opens in pieces from the list", !s.late, s);
  await v.page.waitForFunction(() => window.__nswpTest.state.forge.exploring);
  await v.run("fg-explore");
  await v.until((s) => s.note.includes("Regional sculpt"));
  await v.page.waitForFunction(() => window.__nswpTest.state.forge.ready && !window.__nswpTest.state.forge.exploring);
  const before = await v.forge();
  const draw = async () => {
    const { strokes } = await v.forge();
    await v.page.mouse.move(640, 360);
    await v.page.mouse.down();
    await v.page.mouse.move(700, 380, { steps: 8 });
    await v.page.mouse.up();
    await v.page.waitForFunction((n) => window.__nswpTest.state.forge.ready && window.__nswpTest.state.forge.strokes > n, strokes);
    await v.page.waitForTimeout(600);
  };
  await v.page.getByLabel("Forge workspace").locator('[data-tool="Raise"]').click();
  await draw();
  const drawn = await v.forge();
  // Signed in while it is open, the next stroke goes to the account's place, and the post with it.
  const account = "forge:user:" + "a1".repeat(32) + ":";
  await v.page.evaluate((to) => { window.__forge.theForge().prefix = to; }, account);
  await draw();
  const beside = await v.page.evaluate((to) => new Promise((done) => {
    const near = Object.keys(localStorage), open = indexedDB.open("forge-device");
    open.onsuccess = () => { open.result.transaction("revisions").objectStore("revisions").getAllKeys().onsuccess = (e) => {
      open.result.close(); done([...near, ...e.target.result.map(String)].filter((k) => k.includes(to + "regions:")).map((k) => k.split(":").at(-1)).sort()); }; };
  }), account);
  check("2b after signing in the post stands beside the account's strokes too", beside.join() === "from,last", beside);
  await v.page.close();

  // A stranger asks for its deletion: nothing changes. Nobody answers: it opens as before.
  held = [small, island, profile, takeDown(small, stranger)];
  const eve = await person();
  v = await visit(eve, link(small));
  s = await v.press("fg-link", (s) => s.note.includes("Opened a new local copy"));
  check("3 a stranger's deletion changes nothing", !s.late, s);
  await v.page.close();
  mute = true;
  v = await visit(eve, link(small));
  const from = Date.now();
  s = await v.press("fg-link", (s) => s.note.includes("Opened a new local copy"));
  check("4 without an answer it opens after the limit", !s.late && Date.now() - from < 8000, [Date.now() - from, s]);
  await v.page.close();
  mute = false;

  // Ada takes both down. This relay keeps the posts all the same.
  held = [small, island, profile, takeDown(small), takeDown(island)];
  for (const kind of ["desk", "phone"]) {
    const cy = await person(kind);
    v = await visit(cy, link(small));
    const root = (await v.forge()).root;
    s = await v.press("fg-link", (s) => says(s, GONE));
    check("5 " + kind + ": the old link says who took it down, and opens nothing", !s.late && (await v.forge()).root === root && !v.has(s, "fg-link") && !v.has(s, "fg-taken-copy"), s);
    check("6 " + kind + ": the way to other worlds stands there, and is the bright one", v.has(s, "fg-taken-others")?.tone === "primary" && s.items.filter((i) => i.tone === "primary").length === 1, s);
    check("6b " + kind + ": nothing to save on ground nobody touched", !v.has(s, "fg-save") && !v.has(s, "fg-as") && !v.has(s, "fg-count"), s);
    await v.page.waitForTimeout(400);
    check("6c " + kind + ": the sentence stands once", await v.seen(GONE) === 1, await v.seen(GONE));
    await v.shot("taken-" + kind);
    if (kind === "desk") {
      // Somebody who builds something here after all can save it.
      await v.page.keyboard.press("Escape");
      await v.page.getByLabel("Forge workspace").locator('[data-tool="Raise"]').click();
      await v.page.mouse.move(640, 360);
      await v.page.mouse.down();
      await v.page.mouse.move(700, 380, { steps: 8 });
      await v.page.mouse.up();
      s = await v.until((s) => v.has(s, "fg-save") && v.has(s, "fg-as"));
      check("6d the save rows are there once something is built", !s.late, s);
    }
    s = await v.press("fg-taken-others", (s) => v.has(s, "fg-library") && !s.note.includes("Checking"));
    await v.page.waitForTimeout(500);
    s = await v.section();
    check("7 " + kind + ": neither stands in the list", !s.items.some((i) => i.id.startsWith("fg-result-") && /Harbor|Island/.test(i.label)), s);
    await cy.close();
  }
  // Bo has a copy of the small one, and strokes on the large one.
  v = await visit(bo, link(small));
  s = await v.press("fg-link", (s) => says(s, GONE));
  check("8 whoever has a copy finds it there", v.has(s, "fg-taken-copy")?.label === "Open your copy · Harbor copy", s);
  check("8b that is the bright one, the other worlds the quiet one", v.has(s, "fg-taken-copy")?.tone === "primary" && v.has(s, "fg-taken-others")?.tone === "normal" && !v.has(s, "fg-save"), s);
  await v.shot("taken-own-copy");
  s = await v.press("fg-taken-copy", (s) => s.note.includes("Opened Harbor copy"));
  check("9 and it opens", !s.late, s);
  check("10 the large one is offered in My Worlds", (await v.until((s) => v.has(s, "fg-built-0"))).items.some((i) => i.label === "What you built in Island"), await v.section());
  await v.page.close();
  v = await visit(bo, link(island));
  s = await v.press("fg-link", (s) => s.items.some((i) => i.id === "fg-taken-line" && i.label.includes(YOURS)));
  check("11 a world with strokes of theirs still opens, and says so", says(s, GONE + " " + YOURS), s);
  let there = await v.forge();
  check("12 the strokes are there", there.strokes > before.strokes && !there.exploring, [before, drawn, there]);
  check("13 the button is there", v.has(s, "fg-save")?.label === "Save a full copy", s);
  await v.page.waitForTimeout(1500);
  check("13b the sentence and the button are in sight beside the world", await v.page.locator('aside[aria-label="Forge worlds"] [data-id="fg-save"]').isVisible(), "not visible");
  check("13c the sentence stands once", await v.seen(YOURS) === 1, await v.seen(YOURS));
  await v.shot("taken-own-strokes");
  await v.page.close();
  // The relays lose the post, and the deletion with it.
  held = [profile];
  v = await visit(bo, link(island));
  s = await v.press("fg-link", (s) => s.items.some((i) => i.id === "fg-taken-line" && i.label.includes(YOURS)));
  check("14 also when no relay has the post any more", says(s, "This world can't be found right now. " + YOURS), s);
  s = await v.press("fg-save", (s) => s.note.includes("Opened a new local copy"));
  there = await v.forge();
  check("15 saved as a full copy, with the strokes", !s.late && there.strokes === spots.length + drawn.strokes - before.strokes, [there, drawn, before, s]);
  await v.page.close();
  v = await visit(bo, "");
  s = await v.until((s) => s.items.some((i) => i.label.includes("Island copy")));
  check("16 it stands in My Worlds, and the strokes aren't offered twice", !s.late && !v.has(s, "fg-built-0"), s);
  await v.page.close();
  // The copy's file is gone from this browser, and nobody has it in an account: a button that opens nothing isn't offered.
  held = [small, profile, takeDown(small)];
  v = await visit(bo, "");
  await v.until((s) => s.items.some((i) => i.label.startsWith("Harbor copy")));
  const cut = await v.page.evaluate(() => new Promise((done, fail) => {
    const shelf = JSON.parse(localStorage.getItem("forge:library") ?? "[]"), root = (Array.isArray(shelf) ? shelf : Object.values(shelf).flat()).find((r) => r?.name === "Harbor copy")?.root;
    const open = indexedDB.open("forge-device"); open.onerror = fail;
    open.onsuccess = () => {
      const tx = open.result.transaction("revisions", "readwrite"), s = tx.objectStore("revisions"); let n = 0;
      for (const k of Object.keys(localStorage)) if (root && k !== "forge:library" && k.includes(root)) { localStorage.removeItem(k); n++; }
      s.getAllKeys().onsuccess = (e) => { for (const k of e.target.result) if (root && String(k).includes(root)) { s.delete(k); n++; } };
      tx.oncomplete = () => { open.result.close(); done({ root, n, near: Object.keys(localStorage) }); };
    };
  }));
  await v.page.close();
  v = await visit(bo, link(small));
  s = await v.press("fg-link", (s) => says(s, GONE));
  check("16b a copy whose file is gone isn't offered", cut.n > 0 && !v.has(s, "fg-taken-copy") && v.has(s, "fg-taken-others")?.tone === "primary", [cut, s]);
  await v.page.close();
  // On the wrist.
  held = [small, profile, takeDown(small)];
  const di = await person("headset");
  v = await visit(di, link(small));
  await v.page.evaluate(() => { window.__xr.position.set(0, 1.6, 0); window.__nswpTest.controls.run("vr"); });
  await v.page.waitForFunction(() => window.__nswpTest.state.xr === "presenting", null, { timeout: 20000 });
  s = await v.press("fg-link", (s) => v.has(s, "fg-taken-line"));
  check("17 the wrist has the sentence as a row", v.has(s, "fg-taken-line")?.label === GONE && v.has(s, "fg-taken-others")?.tone === "primary" && !v.has(s, "fg-save") && !s.note.includes(GONE), s);
  const wrist = await v.page.evaluate(async () => {
    const t = window.__nswpTest;
    t.console.setOpen(true); t.controls.signal("show:my-worlds");
    await new Promise((r) => setTimeout(r, 1500));
    let best = null;
    t.console.group.traverse((o) => { const c = o.material?.map?.image; if (c?.toDataURL && (!best || c.width * c.height > best.width * best.height)) best = c; });
    return best?.toDataURL("image/png") ?? null;
  });
  if (wrist) writeFileSync(join(SHOTS, "taken-wrist.png"), Buffer.from(wrist.split(",")[1], "base64"));
  check("no errors on the page", !errors.length, errors);
} catch (e) {
  console.error(e);
  bad++;
}
await browser.close();
console.log(bad ? bad + " bad" : "all good");
process.exit(bad ? 1 : 0);
