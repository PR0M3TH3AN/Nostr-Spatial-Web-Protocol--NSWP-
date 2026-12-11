// Our worlds' page taking a hall of doors (`kit.useHall`, follow-hall.ts; the hall of doors, step 3), in this
// checkout's Grove under its built rules, at a casual desk in Chrome, with a hall stood in by the page's trial hook
// (`standHall`) where the visitor arrives, fed eight pages of ten doors. No live world has a hall.
//   - its doorways listed in the menu's own section, "Doors here", as they stand;
//   - one pointed at, near enough: named as its sign names it;
//   - walked along, past where the Grove itself lets anyone stand: more doors come, the visitor kept to the corridor;
//   - a held picture from a door's card ("See where it leads"): fetched then, once, and never before;
//   - "Check this site" from a door's card: its site's manifest fetched then, once; the card then says it is verified;
//     a door whose announcement didn't come signed has nothing to check with;
//   - "Travel here" from a card, and walking into a doorway: each goes to the visitor's Airlock;
//   - no page errors.
//
// What is real: the Grove as built, its rules, the kit in it, every click and key. Stand-ins: the hall's doors and
// their announcements and list (signed with keys made for the run), each door's site and its manifest, the pictures
// (real 360° pictures from sites/previews/, checked by their hashes), and the Airlock (refused, and counted). Every
// relay is closed.
//
//   npm run build && npm run trial -- trials/world-hall.mjs
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, HOST, ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const core = await import(`${NSWP}/packages/core/dist/index.js`);

const WORLD = `https://${HOST}:4392`;
const AIRLOCK = "https://portal.bitblocks.network";
const PICTURES = "https://pictures.test";
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const PREVIEWS = readdirSync(join(NSWP, "sites", "previews")).filter((f) => /^[0-9a-f]{64}\.webp$/.test(f));
const key = (w) => new Uint8Array(createHash("sha256").update(w).digest());
const MAKER = key("world-hall trial: the worlds' maker");
const CURATOR = key("world-hall trial: a curator");
const maker = core.getPublicKey(MAKER);
const urlOf = (i) => `https://world-${i}.example/`;
const announce = (i) => core.finalizeEvent(core.buildWorldEvent({ d: `world-${i}`, title: `World ${i}`, url: urlOf(i), modes: ["inline-3d"], capabilities: ["rooms"], createdAt: 1_800_000_000 }), MAKER);
const list = core.finalizeEvent(core.buildListEvent({ d: "favourites", title: "Favourites", worlds: [0, 1, 2].map((i) => `37300:${maker}:world-${i}`), createdAt: 1_800_000_000 }), CURATOR);
const door = (i) => {
  const f = PREVIEWS[i % PREVIEWS.length];
  return { destination: { url: urlOf(i) }, label: `World ${i}`, why: `Here because of #tag${i % 4}`, picture: { url: `${PICTURES}/${f}?door=${i}`, sha256: f.slice(0, 64) }, pictureNow: i % 2 === 0, ...(i % 3 === 0 ? { announcement: announce(i) } : {}), ...(i === 0 ? { listedBy: list } : {}) };
};
const PAGES = Array.from({ length: 8 }, (_, p) => ({ doors: Array.from({ length: 10 }, (_, k) => door(p * 10 + k)), next: p < 7 ? String(p + 1) : null }));

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`world-hall: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(HOST), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  const open = async () => {
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
    await ctx.addInitScript(() => {
      window.__nswpTrial = { gate: true };
      const media = window.matchMedia.bind(window);
      window.matchMedia = (q) => (/pointer:\s*fine/.test(q) ? media("all") : media(q));
    });
    const asked = { pictures: new Map(), manifests: new Map(), airlock: 0 };
    await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
    await ctx.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      if (url.origin === PICTURES) {
        const i = Number(url.searchParams.get("door"));
        asked.pictures.set(i, (asked.pictures.get(i) ?? 0) + 1);
        return fulfill(route, { status: 200, contentType: "image/webp", headers: { "access-control-allow-origin": "*" }, body: readFileSync(join(NSWP, "sites", "previews", url.pathname.slice(1))) });
      }
      const site = /^https:\/\/world-(\d+)\.example$/.exec(url.origin);
      if (site && url.pathname === "/.well-known/nswp.json") {
        const i = Number(site[1]);
        asked.manifests.set(i, (asked.manifests.get(i) ?? 0) + 1);
        const manifest = { schema: "nswp/manifest/0.3", publishers: { [maker]: { worlds: [`world-${i}`] } }, worlds: { [`world-${i}`]: { entry: { url: urlOf(i), modes: ["inline-3d"] } } } };
        return fulfill(route, { status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(manifest) });
      }
      if (url.origin === AIRLOCK) {
        if (route.request().isNavigationRequest()) asked.airlock++;
        return route.abort();
      }
      if (url.origin !== WORLD) return route.abort();
      const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
      if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
      return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
    page.on("console", (m) => m.type() === "error" && /^(TypeError|ReferenceError|RangeError):/.test(m.text()) && errors.push(m.text().slice(0, 200)));
    const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(150); } };
    const ev = (fn, a) => page.evaluate(fn, a);
    await page.goto(`${WORLD}/`, { timeout: 120000 });
    await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 120000);
    // The hall stood where they are, running ahead of them.
    const at = await ev(() => window.__nswpTest.where());
    await ev(() => window.__nswpTest.face(0));
    await ev((o) => window.__nswpTest.standHall(o), { at, heading: 0, pages: PAGES });
    await until(() => ev(() => window.__nswpTest.hall().gates > 0), 10000);
    return { ctx, page, ev, until, errors, asked, at };
  };
  // A door's card in the menu's "Doors here": the list first ("Back to every door" where a card is open), then its row.
  const openCard = async (page, label) => {
    if (!(await page.evaluate(() => window.__nswpTest.hud.open))) await page.keyboard.press("m");
    const hud = page.locator("nswp-hud");
    const back = hud.getByRole("button", { name: "Back to every door" });
    if (await back.count()) await back.first().click({ timeout: 5000 });
    const row = hud.getByRole("button", { name: new RegExp(`^${label}$`) }).first();
    // Not on its section: its tab, pressed as a visitor would.
    if (!(await row.count())) await hud.locator("button", { hasText: /^Doors here$/ }).first().click({ timeout: 5000 });
    await row.click({ timeout: 5000 }).catch(async (e) => {
      const names = await page.evaluate(() => JSON.stringify({ open: window.__nswpTest.hud.open, sections: window.__nswpTest.controls.view().sections.map((x) => `${x.id}:${x.items.length}`) }) + [...document.querySelector("nswp-hud").shadowRoot.querySelectorAll("button")].map((b) => b.getAttribute("aria-label") || b.textContent.trim()).join(" | "));
      throw new Error(`no row for ${label}: ${names.slice(0, 1500)}`, { cause: e });
    });
    await hud.getByRole("button", { name: "Travel here" }).first().waitFor({ timeout: 5000 });
  };
  const hudText = (page) => page.evaluate(() => document.querySelector("nswp-hud")?.shadowRoot?.textContent ?? "");
  const hall = (ev) => ev(() => window.__nswpTest.hall());
  const menuRows = (ev) => ev(() => { const s = window.__nswpTest.controls.view().sections.find((x) => x.id === "hall-doors"); return s ? { label: s.label, rows: s.items.map((i) => i.label) } : null; });

  // ---- A: the menu, pointing, walking along, the cards, and travel from a card.
  {
    const { ctx, page, ev, until, errors, asked, at } = await open();
    const rows = await until(() => menuRows(ev).then((m) => (m && m.rows.length ? m : null)), 8000);
    const standing = (await hall(ev)).standing;
    check("its doorways are listed in the menu's own section, 'Doors here', as they stand", rows?.label === "Doors here" && standing.length > 0 && standing.every((d) => rows.rows.some((r) => r.includes(d.label))), { rows, standing: standing.map((d) => d.label) });
    // Abreast of the first pair, near enough to choose; the pointer on the right-hand one.
    await ev((at) => window.__nswpTest.teleport(at[0], at[1] - 3), at);
    await ev(() => window.__nswpTest.face(0));
    await page.waitForTimeout(400);
    // Turned to face the right-hand door of the first pair.
    await ev(() => window.__nswpTest.face(-60));
    await page.waitForTimeout(400);
    const first = (await hall(ev)).standing.find((d) => d.label === "World 1");
    if (first?.screen) await page.mouse.move(first.screen[0], first.screen[1]);
    await page.waitForTimeout(400);
    const said = await ev(() => window.__nswpTest.controls.view().target);
    check("a doorway pointed at, near enough: named as its sign names it", !!first?.screen && JSON.stringify(said).includes("World 1, at world-1.example"), { first, said });
    // Walked along: well past where the Grove lets anyone stand, and more doors come.
    await ev(() => window.__nswpTest.face(0));
    const before = await ev(() => window.__nswpTest.where());
    await page.mouse.move(550, 120);
    await page.keyboard.down("w");
    await until(async () => (await ev(() => window.__nswpTest.where()))[1] < before[1] - 45, 60000);
    await page.keyboard.up("w");
    await page.waitForTimeout(400);
    const after = await ev(() => window.__nswpTest.where());
    mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: join(SHOTS, "world-hall-grove.png") });
    const along = await hall(ev);
    check("walked along the hall past the Grove's own reach, more doors coming, kept to the corridor", before[1] - after[1] > 40 && Math.abs(after[0] - at[0]) < 2.1 && along.doors > 10 && along.standing.every((d) => Math.abs(d.at[2] - after[1]) < 40), { walked: Math.round(before[1] - after[1]), x: after[0] - at[0], doors: along.doors });
    // A held picture, from its door's card: fetched then, and only then.
    const heldBefore = [...asked.pictures.keys()].filter((i) => i % 2 === 1);
    const held = along.standing.find((d) => Number(d.label.split(" ")[1]) % 2 === 1)?.label;
    await openCard(page, held);
    await page.locator("nswp-hud").getByRole("button", { name: "See where it leads" }).click({ timeout: 5000 }).catch(() => null);
    const i = Number(held?.split(" ")[1]);
    await until(() => asked.pictures.get(i) === 1, 8000);
    await page.waitForTimeout(500);
    check("a held picture from its door's card ('See where it leads'): fetched then, once, never before", heldBefore.length === 0 && asked.pictures.get(i) === 1, { held, heldBefore, times: asked.pictures.get(i) });
    // "Check this site", from a door whose announcement came signed.
    const signed = along.standing.find((d) => Number(d.label.split(" ")[1]) % 3 === 0)?.label;
    const j = Number(signed?.split(" ")[1]);
    await openCard(page, signed);
    const before2 = asked.manifests.get(j) ?? 0;
    await page.locator("nswp-hud").getByRole("button", { name: "Check this site" }).click({ timeout: 5000 }).catch(() => null);
    const verified = await until(() => page.locator("nswp-hud").getByText("Verified for this site").first().isVisible(), 8000);
    check("'Check this site' from a card: its site's manifest fetched then, once, and the card says it is verified", before2 === 0 && asked.manifests.get(j) === 1 && !!verified, { signed, before2, times: asked.manifests.get(j), verified, card: (await hudText(page)).slice(0, 800) });
    const unsigned = along.standing.find((d) => Number(d.label.split(" ")[1]) % 3 !== 0)?.label;
    await openCard(page, unsigned);
    await page.waitForTimeout(400);
    const offered = await page.locator("nswp-hud").getByRole("button", { name: "Check this site" }).count();
    const notChecked = await page.locator("nswp-hud").getByText("Not checked").first().isVisible().catch(() => false);
    check("a door whose announcement didn't come signed: 'Not checked', and nothing to check with", offered === 0 && notChecked, { unsigned, offered, notChecked });
    // "Travel here": the Airlock.
    await page.locator("nswp-hud").getByRole("button", { name: "Travel here" }).click({ timeout: 5000 }).catch(() => null);
    const went = await until(() => asked.airlock > 0, 15000);
    check("'Travel here' from a hall door's card goes to the visitor's Airlock", !!went, { airlock: asked.airlock });
    check("no page errors (A)", errors.length === 0, errors);
    await ctx.close();
  }
  // ---- B: walking into a doorway goes through it.
  {
    const { ctx, page, ev, until, errors, asked, at } = await open();
    // Beside the right-hand door of the first pair, then a step sideways into it.
    await ev((at) => window.__nswpTest.teleport(at[0] + 1.6, at[1] - 3), at);
    await ev(() => window.__nswpTest.face(0));
    await page.mouse.move(550, 120);
    await page.waitForTimeout(400);
    await page.keyboard.down("d");
    const went = await until(() => asked.airlock > 0, 8000);
    await page.keyboard.up("d").catch(() => null);
    check("walking into a hall doorway goes to the visitor's Airlock", !!went, { airlock: asked.airlock });
    check("no page errors (B)", errors.length === 0, errors);
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`world-hall: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`world-hall: ${Object.keys(results).length} checks, all as expected`);
