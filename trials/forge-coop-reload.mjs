// Two real browsers editing one world, one of them on a page from before this one: water high up and effects of one's own wait, in plain words,
// a world with characters lets no such page in,
// and nothing of anybody's is lost.
//   node --import tsx trials/forge-coop-reload.mjs <a folder with an older Forge's sites/forge/dist> [pictures folder] [water] [effects] [models] [late-models] [characters] [placing] [presses]
// The older one is release 65 or before for the water (it reads neither 49 nor 48), release 70 or before for the effects, and release 72 or before for the models, where this
// build has the Library (--library), and for the characters. "placing" needs a build with --library and --cast at both.
// Sealed: the discovery relay is a stand-in inside this file, the two pages talk over local WebRTC, and every other host is refused.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { pressTool } from "./forge-tools.mjs";
import { ROOT, GRAPHICS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${ROOT}/node_modules/playwright-core/index.mjs`);
const recipes = await import("../sites/forge/src/voxel/recipe.ts"), { studio } = await import("../sites/forge/src/voxel/studio.ts");
setTimeout(() => { console.error("forge-coop-reload: over nine minutes"); process.exit(2); }, 540000).unref();
const WORLD = "https://forge.localhost", NOW = resolve(process.env.FORGE_DIST ?? join(ROOT, "sites/forge/dist")), OLDER = resolve(process.argv[2] ?? ""), SHOTS = process.argv[3], PARTS = process.argv.length > 4 ? process.argv.slice(4) : ["water", "effects", "characters"];
for (const d of [NOW, OLDER]) if (!existsSync(join(d, "app.js"))) throw Error("No Forge build in " + d);
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png" };
const T = 160000, mountain = recipes.recipeText(recipes.normalize({ seed: 4, boundsMm: [-T, -128000, -T, T, 384000, T], terrain: { baseMm: 60000, heightMm: 0 }, studio: studio(),
  edits: [{ id: 1, op: "add", radiusMm: 64000, pointsMm: [[120000, 60000, 120000]], profile: { curve: "linear", core: 0, height: 9000, noise: 0, scale: 8000, pitchMm: 1000 } }] }));
// A model stands no higher than 24 m, so those go into a flat one.
const flat = recipes.recipeText(recipes.normalize({ seed: 4, terrain: { heightMm: 0 }, studio: studio() }));
const LINE = / needs? to reload first\. Your change is kept, and goes in after that\.$/;
let bad = 0, shared = "", v5 = [];
const check = (n, ok, got) => { console.log(ok ? "ok  " : "FAIL", n, got === undefined ? "" : JSON.stringify(got).slice(0, 400)); if (!ok) bad++; };
const until = async (f, ms = 25000) => { for (const end = Date.now() + ms; ; await new Promise((r) => setTimeout(r, 200))) { const g = await Promise.resolve().then(f).catch(() => null); if (g || Date.now() > end) return g; } };

const relay = [], subs = new Set();
const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f.since || e.created_at >= f.since) &&
  Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--disable-features=WebRtcHideLocalIpsWithMdns", ...GRAPHICS, "--mute-audio"] });
async function person(name, dist, url = "/?recipe=/mountain.json", hasTouch = false) {
  const v = { name, dist, errors: [] };
  v.ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1400, height: 900 }, serviceWorkers: "block", hasTouch });
  await v.ctx.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: { writeText: async (t) => { window.__copied = t; } } }));
  await v.ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((raw) => {
    let m; try { m = JSON.parse(String(raw)); } catch { return; }
    if (m[0] === "EVENT") {
      const e = m[1]; if (!(e.kind >= 20000 && e.kind < 30000)) relay.push(e);
      ws.send(JSON.stringify(["OK", e.id, true, ""]));
      for (const s of subs) if (s.filters.some((f) => matches(f, e))) try { s.ws.send(JSON.stringify(["EVENT", s.id, e])); } catch {}
    } else if (m[0] === "REQ") {
      const filters = m.slice(2); for (const e of relay) if (filters.some((f) => matches(f, e))) ws.send(JSON.stringify(["EVENT", m[1], e]));
      ws.send(JSON.stringify(["EOSE", m[1]])); subs.add({ ws, id: m[1], filters });
    } else if (m[0] === "CLOSE") for (const s of subs) if (s.ws === ws && s.id === m[1]) subs.delete(s);
  }));
  await v.ctx.route("**/*", (route) => {
    const at = new URL(route.request().url());
    if (["data:", "blob:"].includes(at.protocol)) return route.continue();
    if (at.origin !== WORLD) return route.abort();
    if (at.pathname === "/shared.json") return fulfill(route, { status: 200, contentType: "application/json", body: shared });
    if (at.pathname === "/flat.json") return fulfill(route, { status: 200, contentType: "application/json", body: flat });
    if (at.pathname === "/mountain.json") return fulfill(route, { status: 200, contentType: "application/json", body: mountain });
    const on = normalize(join(v.dist, at.pathname.endsWith("/") ? at.pathname + "index.html" : at.pathname));
    if (!on.startsWith(v.dist) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    // The editor itself, for what is in hand and what the Library shows.
    const body = on.endsWith("/app.js") ? readFileSync(on, "utf8").replace(/groundHere:\(\)=>([\w$]+)\?\./, "theForge:()=>$1,$&") : readFileSync(on);
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(v.dist)(at.pathname), body });
  });
  v.open = async (to) => {
    v.page = await v.ctx.newPage(); v.page.on("pageerror", (e) => v.errors.push(String(e).slice(0, 200)));
    await v.page.goto(WORLD + to, { timeout: 120000 });
    if (hasTouch) await v.page.getByRole("button", { name: "Continue on mobile" }).click({ timeout: 60000 });
    check(name + ": the Forge is ready", await until(async () => (await v.state())?.ready, 90000));
  };
  v.ev = (f, a) => v.page.evaluate(f, a);
  v.state = () => v.ev(() => window.__nswpTest?.state?.forge);
  v.act = (id, value) => v.ev(([x, y]) => window.__nswpTest.controls.run(x, y), [id, value]);
  v.has = (id) => v.ev((x) => window.__nswpTest.controls.view().sections.flatMap((s) => s.items).some((i) => i.id === x), id);
  v.marks = () => v.ev(() => window.__forge.recipe().studio?.marks?.map((m) => [m.kind, m.points[0][2]]) ?? []);
  v.format = () => v.ev(() => window.__forge.recipe().format);
  v.team = async () => { await v.act("fg-tab-team"); if (!(await v.state()).overview) await v.act("team-view"); await until(async () => (await v.state()).overview); };
  /** A pond with the mouse on the small world on the table. */
  v.pond = async (x, y) => {
    await pressTool(v.page.getByLabel("Forge workspace"), "Water"); await v.page.waitForTimeout(400);
    for (const row of ["fg-land-pond", "fg-water-brush"]) { await v.page.getByLabel("Forge inspector", { exact: true }).locator(`[data-id="${row}"]`).first().click({ timeout: 8000 }); await v.page.waitForTimeout(500); }
    await v.page.mouse.move(x, y); await v.page.mouse.down(); await v.page.mouse.move(x + 60, y + 10, { steps: 6 }); await v.page.waitForTimeout(200); await v.page.mouse.up(); await v.page.waitForTimeout(1500);
  };
  v.hill = async (x, y) => { await pressTool(v.page.getByLabel("Forge workspace"), "Raise"); await v.page.waitForTimeout(400); await v.page.mouse.click(x, y); };
  v.says = (words) => until(() => v.page.getByText(words, typeof words === "string" ? { exact: true } : undefined).first().isVisible(), 6000);
  v.pic = (n) => SHOTS && v.page.screenshot({ path: join(SHOTS, "coop-" + n + ".png") });
  await v.open(url);
  return v;
}
async function together(host, builder) {
  await host.team(); check(host.name + " is in Overview", (await host.state()).overview); await host.act("team-host"); await until(() => host.has("team-copy")); await host.act("team-copy");
  const link = await until(() => host.ev(() => window.__copied));
  check("the host has a link to give", !!link);
  await ask(host, builder, link);
  return link;
}
async function ask(host, builder, link) {
  await builder.team(); await host.team(); await builder.act("team-connect", link);
  check(builder.name + " asks " + host.name, await until(() => host.has("team-allow-0"))); await host.act("team-allow-0");
}
const same = (a, b) => until(async () => { const x = await a.state(), y = await b.state(); return x.ready && y.ready && x.root === y.root; });
try {
  if (PARTS.includes("water")) {
  // 1. The host is on this Forge, the builder on the older one.
  const a = await person("Host", NOW), b = await person("Builder", OLDER), start = (await a.state()).root;
  check("both hold the same world", start === (await b.state()).root);
  const link = await together(a, b);
  check("they edit together", await until(async () => /Revision 0/.test((await b.state()).team)), (await b.state()).team);
  await a.pond(620, 430);
  check("a pond high up says that everyone needs to reload", await a.says(LINE)); await a.pic("1-host-is-told");
  await a.page.waitForTimeout(6000);
  check("and isn't in anybody's world yet", (await a.state()).root === start && (await b.state()).root === start && !(await a.marks()).length, [await a.marks(), await b.marks()]);
  check("the older page goes on without an error", !b.errors.length && /Co-op/.test((await b.state()).team), [b.errors, (await b.state()).team]);
  await b.hill(820, 470);
  check("everything else still goes to both", await until(async () => (await a.state()).strokes === 2 && (await b.state()).strokes === 2) && await same(a, b), [(await a.state()).strokes, (await b.state()).strokes]);
  // The builder reloads, which brings the newer page.
  await b.page.close(); b.dist = NOW; await b.open("/?recipe=/mountain.json");
  await until(async () => !/2 editors/.test((await a.state()).team));
  check("once nobody has an older page, it goes in by itself", await until(async () => (await a.marks()).length === 1), await a.marks()); await a.pic("2-it-is-in");
  await ask(a, b, link);
  check("and the builder who reloaded has it too", await until(async () => (await b.marks()).length === 1) && await same(a, b), [await b.marks(), await b.format()]);
  check("the world is one of the new format", await a.format() === 49 && await b.format() === 49, [await a.format(), await b.format()]);
  await b.pond(760, 380);
  check("now a pond of the builder's goes straight in for both", await until(async () => (await a.marks()).length === 2) && await same(a, b), await a.marks());

  // 2. An older page isn't let into a world that already holds such water.
  const late = await person("Late", OLDER); await late.team(); await a.team(); await late.act("team-connect", link);
  if (await until(() => a.has("team-allow-0"), 8000)) {
    await a.act("team-allow-0");
    check("an older page isn't let in, in plain words", await until(() => a.ev(() => /needs to reload first\./.test(JSON.stringify(window.__nswpTest.controls.view().sections)))) && !/Revision/.test((await late.state()).team ?? ""), (await late.state()).team);
  } else check("an older page isn't let in at all: its world is another one", !/Revision/.test((await late.state()).team ?? ""), (await late.state()).team);
  await late.ctx.close(); await a.act("team-leave"); await b.ctx.close(); await a.ctx.close();

  // 3. The host is the one on the older page; then the builder closes the page while the pond still waits.
  const c = await person("Older host", OLDER), d = await person("Newer builder", NOW);
  await together(c, d); await until(async () => /Revision 0/.test((await d.state()).team));
  await c.hill(820, 470);
  check("they edit together", await until(async () => (await d.state()).strokes === 2) && await same(c, d), [(await c.state()).strokes, (await d.state()).strokes]);
  await d.pond(620, 430);
  check("the builder is told the same", await d.says(LINE)); await d.pic("3-builder-is-told");
  await d.page.waitForTimeout(4000);
  check("nothing of it reached the older page", !(await c.marks()).length && !c.errors.length, [await c.marks(), c.errors]);
  await d.page.close({ runBeforeUnload: true }); await until(() => d.page.isClosed());
  await d.open("/");
  const goOn = d.page.getByRole("button", { name: /^Go on with/ }).first();
  check("after closing the page, the Forge offers that world again", await until(() => goOn.isVisible())); await goOn.click();
  check("and the pond that waited is in it", await until(async () => (await d.marks()).length === 1), [await d.marks(), await d.format(), (await d.state()).strokes]); await d.pic("4-after-closing");
  check("water: no page errors", ![a, b, c, d, late].some((v) => v.errors.length), [a, b, c, d, late].flatMap((v) => v.errors));
  await c.ctx.close(); await d.ctx.close();
  }
  if (PARTS.includes("effects")) {

  // 4. An effect of one's own (format 48), with somebody on a page that reads 49 and not 48.
  const e = await person("Effect maker", NOW), g = await person("Older friend", OLDER), own = (v) => v.ev(() => window.__forge.recipe().studio?.paint?.effects?.own?.map((o) => o.name) ?? []);
  const invite = await together(e, g); await until(async () => /Revision 0/.test((await g.state()).team));
  await pressTool(e.page.getByLabel("Forge workspace"), "Particles");
  const panel = e.page.locator('aside[aria-label="Particle editor"]');
  await panel.getByRole("button", { name: "Candle", exact: true }).click({ timeout: 8000 });
  await panel.getByLabel("First color as a number").first().fill("#40ff70"); await e.page.keyboard.press("Enter");
  check("whoever makes an effect is told that everyone needs to reload", await e.says(LINE)); await e.pic("5-effect-waits");
  await e.page.waitForTimeout(4000);
  check("the older page's person sees none of it, and no error", !(await own(g)).length && !(await own(e)).length && !g.errors.length && /Revision 0/.test((await g.state()).team), [await own(g), await own(e), g.errors, (await g.state()).team]); await g.pic("6-older-friend");
  await e.act("fg-tab-team"); await until(async () => !(await panel.isVisible()));
  await g.hill(820, 470);
  check("their hill goes to both", await until(async () => (await e.state()).strokes === 2 && (await g.state()).strokes === 2) && await same(e, g), [(await e.state()).strokes, (await g.state()).strokes]);
  await g.team(); await g.act("team-leave"); await until(async () => !/Co-op ·/.test((await g.state()).team));
  check("the effect goes in once they have left", await until(async () => (await own(e)).length === 1) && await e.format() === 48, [await own(e), await e.format()]);
  check("and their hill is in both worlds", (await e.state()).strokes === 2 && (await g.state()).strokes === 2, [(await e.state()).strokes, (await g.state()).strokes]);
  await g.team(); await e.team(); await g.act("team-connect", invite); await until(() => e.has("team-allow-0")); await e.act("team-allow-0");
  check("coming back on the older page, they aren't let in, in plain words", await until(() => e.ev(() => /needs to reload first\./.test(JSON.stringify(window.__nswpTest.controls.view().sections)))) && !(await own(g)).length);
  console.log("      the older page says then: " + (await g.state()).team);
  // The same page opens the world by its address.
  const saved = await e.ev(() => JSON.stringify(window.__forge.recipe())); shared = saved;
  const look = await g.ctx.newPage(); await look.goto(WORLD + "/?recipe=/shared.json", { timeout: 120000 });
  const words = look.getByText(/newer Forge/).first();
  check("the world by its address: the older page says why it can't open it", await until(() => words.isVisible(), 40000), await words.textContent({ timeout: 2000 }).catch(() => (null)));
  if (SHOTS) await look.screenshot({ path: join(SHOTS, "coop-7-older-opens.png") });
  await look.close();
  // The reload that brings the newer page.
  await g.page.close({ runBeforeUnload: true }); await until(() => g.page.isClosed()); g.dist = NOW; await g.open("/");
  const theirs = g.page.getByRole("button", { name: /^Go on with/ }).first();
  check("after the reload, the Forge offers their own world", await until(() => theirs.isVisible())); await theirs.click();
  check("with their hill in it", await until(async () => (await g.state())?.ready && (await g.state()).strokes === 2), (await g.state()).strokes);
  await g.page.close(); await g.open("/?recipe=/shared.json");
  check("and opens the one with the effect", (await own(g)).length === 1 && (await g.state()).strokes === 2, [await own(g), (await g.state()).strokes]);
  check("effects: no page errors", ![e, g].some((v) => v.errors.length), [e, g].flatMap((v) => v.errors));
  }
  const count = (v) => v.ev(() => window.__forge.recipe().studio?.models?.map((m) => m.poses.length) ?? []);
  const shelf = async (v) => {
    await pressTool(v.page.getByLabel("Forge workspace"), "Library");
    const panel = v.page.getByRole("dialog", { name: "Library", exact: true });
    await panel.getByRole("button", { name: "Models", exact: true }).first().click({ timeout: 8000 });
    return panel;
  };
  const put = async (v, name, x, y) => {
    await (await shelf(v)).getByRole("button", { name, exact: true }).first().click({ timeout: 8000 });
    await until(() => v.ev(() => !!window.__forge.theForge().placing)); await v.page.mouse.move(x, y); await v.page.waitForTimeout(300); await v.page.mouse.click(x, y); await v.page.waitForTimeout(600);
  };
  if (PARTS.includes("models")) {
  // 5. Ready models from the Library, at two pages that have it: all six go in, whoever of the two puts them down.
  const h = await person("Host", NOW, "/?recipe=/flat.json"), k = await person("Friend", NOW, "/?recipe=/flat.json");
  v5 = [h, k];
  await together(h, k); await until(async () => /Revision 0/.test((await k.state()).team));
  await shelf(h);
  const titles = await h.ev(() => window.__forge.theForge().library.page.items.filter((c) => c.piece).map((c) => c.title)); await h.page.keyboard.press("Escape");
  check("the six ready models", titles.length === 6, titles);
  for (const [i, name] of titles.entries()) {
    const who = i % 2 ? k : h; await put(who, name, 560 + 60 * i, 420 + 25 * (i % 3));
    check(who.name + " puts down " + name + ", and both have it", await until(async () => (await count(h)).length === i + 1 && (await count(k)).length === i + 1) && await same(h, k), [await count(h), await count(k), await who.ev(() => window.__forge.theForge().refused)]);
  }
  await h.pic("8-models-host"); await k.pic("8-models-friend");
  check("models: no page errors", !v5.some((v) => v.errors.length), v5.flatMap((v) => v.errors));
  await k.ctx.close(); await h.ctx.close();
  }
  if (PARTS.includes("late-models")) {
  // 6. With somebody on the page from before: they are named, and nothing is lost.
  const m = await person("Host", NOW, "/?recipe=/flat.json"), o = await person("Older friend", OLDER, "/?recipe=/flat.json"); v5 = [m, o];
  const link = await together(m, o); await until(async () => /Revision 0/.test((await o.state()).team));
  await put(m, "Trestle table", 640, 430);
  check("a model waits, and who has to reload is said", await m.says(LINE)); await m.pic("9-model-waits");
  await m.page.waitForTimeout(3000);
  check("nobody has it yet, and the older page has no error", !(await count(m)).length && !(await count(o)).length && !o.errors.length, [await count(m), await count(o), o.errors]);
  await o.page.close(); o.dist = NOW; await o.open("/?recipe=/flat.json");
  check("it goes in once the older page is gone", await until(async () => (await count(m)).length === 1), await count(m));
  await ask(m, o, link);
  check("and whoever reloaded has it too", await until(async () => (await count(o)).length === 1) && await same(m, o), await count(o)); await o.pic("10-after-reload");
  check("late models: no page errors", !v5.some((v) => v.errors.length), v5.flatMap((v) => v.errors));
  }
  if (PARTS.includes("characters")) {
  // 7. A world with characters (format 50), and somebody on a page that doesn't read it.
  const cast = [{ id: 1, who: "dog", mode: "roam", x: -3000, y: 60000, z: 0, size: 100, ring: 3000, turn: 0 }, { id: 2, who: "mara", mode: "stay", x: 3000, y: 60000, z: 0, size: 100, ring: 3000, turn: 0 }];
  shared = recipes.recipeText(recipes.normalize({ ...JSON.parse(mountain), format: undefined, studio: { ...studio(), cast } }));
  const who = (v) => v.ev(() => window.__forge.recipe().studio?.cast?.map((c) => c.who) ?? []);
  const h = await person("Dog owner", NOW, "/?recipe=/shared.json"), k = await person("Friend", OLDER);
  check("the world opens with its characters", (await who(h)).join() === "dog,mara" && await h.format() === 50, [await who(h), await h.format()]);
  await h.team(); await h.act("team-host"); await until(() => h.has("team-copy")); await h.act("team-copy");
  const door = await until(() => h.ev(() => window.__copied));
  await k.team(); await k.act("team-connect", door); await until(() => h.has("team-allow-0"), 15000); await h.act("team-allow-0");
  check("the older page isn't let in, in plain words", await until(() => h.ev(() => /needs to reload first\./.test(JSON.stringify(window.__nswpTest.controls.view().sections)))) && !/Revision/.test((await k.state()).team ?? ""), (await k.state()).team);
  await h.pic("11-characters-host"); console.log("      the older page says then: " + (await k.state()).team);
  const look = await k.ctx.newPage(); await look.goto(WORLD + "/?recipe=/shared.json", { timeout: 120000 });
  const words = look.getByText(/newer Forge/).first();
  check("the world by its address: the older page says why it can't open it", await until(() => words.isVisible(), 40000), await words.textContent({ timeout: 2000 }).catch(() => null));
  if (SHOTS) await look.screenshot({ path: join(SHOTS, "coop-12-older-opens-characters.png") });
  await look.close();
  await k.page.close({ runBeforeUnload: true }); await until(() => k.page.isClosed()); k.dist = NOW; await k.open("/?recipe=/shared.json");
  await ask(h, k, door);
  check("after the reload they edit together", await until(async () => /Revision 0/.test((await k.state()).team)) && (await who(k)).join() === "dog,mara", [(await k.state()).team, await who(k)]);
  await k.hill(820, 470);
  check("a hill goes to both, and the characters stay", await until(async () => (await h.state()).strokes === 2 && (await k.state()).strokes === 2) && await same(h, k) && (await who(h)).join() === "dog,mara", [(await h.state()).strokes, (await k.state()).strokes, await who(h)]);
  await k.pic("13-characters-together");
  check("characters: no page errors", ![h, k].some((v) => v.errors.length), [h, k].flatMap((v) => v.errors));
  }
  if (PARTS.includes("placing")) {
  // 8. Two people place characters in one world, each from the Library.
  const h = await person("Host", NOW, "/?recipe=/flat.json"), k = await person("Friend", NOW, "/?recipe=/flat.json");
  const cast = (v) => v.ev(() => window.__forge.recipe().studio?.cast?.map((c) => [c.who, c.mode, c.size]) ?? []), both = async (want) => JSON.stringify(await cast(h)) === want && JSON.stringify(await cast(k)) === want;
  const place = async (v, name, x, y) => {
    await pressTool(v.page.getByLabel("Forge workspace"), "Library");
    const panel = v.page.getByRole("dialog", { name: "Library", exact: true });
    await panel.getByRole("button", { name: "Characters", exact: true }).first().click({ timeout: 8000 });
    await panel.getByRole("button", { name, exact: true }).first().click({ timeout: 8000 });
    check(v.name + " has " + name + " in hand", await until(() => v.ev(() => window.__forge.theForge().cast.stats().ready)));
    await v.page.mouse.move(x, y); await v.page.waitForTimeout(300); await v.page.mouse.click(x, y);
  };
  await together(h, k); await until(async () => /Revision 0/.test((await k.state()).team));
  await place(h, "Dog", 620, 430);
  check("the host's dog stands at both", await until(() => both('[["dog","roam",100]]')) && await same(h, k), [await cast(h), await cast(k)]);
  await place(k, "Mara", 800, 450);
  check("the friend's Mara stands at both", await until(() => both('[["dog","roam",100],["mara","stay",100]]')) && await same(h, k), [await cast(h), await cast(k)]);
  // The host's yes comes a moment after she stands; only then she is chosen and the row is there to press.
  check("and she is chosen, so her size is there to change", await until(() => k.ev(() => !!window.__forge.theForge().cast.stats().selected)));
  await k.act("fg-cast-size", "20");
  check("the friend makes her larger", await until(() => both('[["dog","roam",100],["mara","stay",150]]')) && await same(h, k), [await cast(h), await cast(k)]);
  await h.page.waitForTimeout(1500); await h.pic("14-placing-host"); await k.pic("15-placing-friend");
  await h.page.keyboard.press("Delete");
  check("the host takes the dog away", await until(() => both('[["mara","stay",150]]')) && await same(h, k), [await cast(h), await cast(k)]);
  check("placing: no page errors", ![h, k].some((v) => v.errors.length), [h, k].flatMap((v) => v.errors));
  }
  if (PARTS.includes("presses")) {
  // 9. Both put down ten lamps within the same second, one with the mouse and one with the finger. Then each of them with somebody on the page from before.
  const { lantern } = await import("../sites/forge/src/studio-model.ts");
  for (const [title, first, second] of [["both on this page", NOW, NOW], ["a friend on the older page", NOW, OLDER], ["a host on the older page", OLDER, NOW]]) {
    const h = await person("Host", first, "/?recipe=/flat.json"), k = await person("Friend", second, "/?recipe=/flat.json", true);
    await together(h, k); await until(async () => /Revision 0/.test((await k.state()).team));
    for (const v of [h, k]) {
      await v.ev((m) => window.__forge.theForge().placeModel(m, 0, 100), lantern());
      await until(() => v.ev(() => !!window.__forge.theForge().placing));
      await v.ev(() => { window.__said = []; const f = window.__forge.theForge(), was = f.refuse.bind(f); f.refuse = (w, c) => { window.__said.push(w); return was(w, c); };
        // The co-op says its own through its line of status.
        const show = f.team.show.bind(f.team); f.team.show = (w) => { window.__said.push(w); return show(w); }; });
    }
    const spot = (v, i) => [v === h ? 480 + 40 * i : 500 + 40 * i, v === h ? 380 : 520], at = Date.now();
    await Promise.all([...Array(10).keys()].flatMap((i) => [h, k].map(async (v) => {
      await v.page.waitForTimeout(90 * i);
      await (v === h ? v.page.mouse.click(...spot(v, i)) : v.page.touchscreen.tap(...spot(v, i)));
    })));
    const took = Date.now() - at, sum = async (v) => (await count(v)).reduce((a, b) => a + b, 0), said = (v) => v.ev(() => window.__said);
    // Somebody on the older page loses presses there, as they always did: this counts what this page's people pressed.
    const all = first === second;
    const got = await until(async () => (all ? (await sum(h)) === 20 : (await sum(h)) > 10) && await same(h, k), 40000);
    if (!all) await h.page.waitForTimeout(3000);
    check(title + ": " + (all ? "all twenty stand on both pages" : "both hold the same world"), got && await same(h, k), [await sum(h), await sum(k), took + " ms to press", (Date.now() - at) + " ms until both had them", await said(h), await said(k), (await h.state()).team]);
    // The host's row is the one farther off.
    const own = (v) => v.ev((far) => window.__forge.recipe().studio?.models?.flatMap((m) => m.poses).filter((p) => p.z < 0 === far).length, v === h);
    for (const v of [h, k]) if (v.dist === NOW) check(title + ": all ten of the " + v.name.toLowerCase() + "'s stand", (await own(v)) === 10, await own(v));
    for (const v of [h, k]) if (v.dist === NOW) check(title + ": nothing was refused to " + v.name, !(await said(v)).length, await said(v));
    if (all) { await h.pic("14-ten-each-host"); await k.pic("15-ten-each-friend"); }
    check(title + ": no page errors", ![h, k].some((v) => v.errors.length), [h, k].flatMap((v) => v.errors));
    await k.ctx.close(); await h.ctx.close();
  }
  }
} catch (e) { check("the trial ran to its end", false, String(e).slice(0, 400)); }
await browser.close();
console.log("bad", bad);
process.exitCode = bad ? 1 : 0;
