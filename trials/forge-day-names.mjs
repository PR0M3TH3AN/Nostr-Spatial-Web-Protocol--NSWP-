// A world nobody has named is called by the day and time it was begun: before its first save, after coming back, and in My Worlds.
// The clock is made up. No outside network. After building Forge: node --import tsx trials/forge-day-names.mjs     (DIST=<folder>, SHOTS=<folder>)
import { readFileSync, existsSync } from "node:fs";
import { join, extname, normalize, resolve } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, SEALED, GRAPHICS, siteRules, fulfill } from "./lib.mjs";
import { reveal } from "./forge-tools.mjs";

const dist = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist")), origin = "https://forge.test";
setTimeout(() => { console.error("forge-day-names: over 4 minutes"); process.exit(2); }, 240000).unref();
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm", ".webp": "image/webp", ".ogg": "audio/ogg", ".svg": "image/svg+xml" };
let bad = 0;
const check = (name, ok, got = "") => { console.log(ok ? "ok  " : "FAIL", name, ok ? "" : JSON.stringify(got)); if (!ok) bad++; };
const until = async (what, ok = Boolean, ms = 12000) => { const end = performance.now() + ms; for (;;) { const got = await Promise.resolve().then(what).catch(() => undefined); if (ok(got) || performance.now() > end) return got; await new Promise((r) => setTimeout(r, 100)); } };
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
const errors = [];
/** A browser of its own, with nothing in it. */
async function somebody() {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1280, height: 900 }, timezoneId: "Europe/Berlin" });
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.protocol === "blob:" || u.protocol === "data:") return route.continue();
    if (u.origin !== origin) return route.abort();
    const file = normalize(join(dist, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
    if (!file.startsWith(dist + "/") || !existsSync(file)) return route.abort();
    return fulfill(route, { status: 200, headers: siteRules(dist)(u.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
  });
  return ctx;
}
const ctx = await somebody();
const SHOTS = process.env.SHOTS;
const KEY = { before: "2026-12-24T18:10:00+01:00",  thursday: "2026-12-31T19:30:00+01:00", friday: "2027-01-01T09:15:00+01:00" };

/** A visit at that time: the clock goes on from there. */
async function visit(when, q = "", on = ctx) {
  const page = await on.newPage(), ev = (f, a) => page.evaluate(f, a);
  await page.addInitScript((at) => {
    const Real = Date, by = at - Real.now();
    window.Date = class extends Real { constructor(...a) { a.length ? super(...a) : super(Real.now() + by); } static now() { return Real.now() + by; } };
  }, Date.parse(KEY[when]));
  page.on("pageerror", (e) => errors.push(e.message)); page.on("dialog", (d) => void d.accept().catch(() => {}));
  await page.goto(origin + "/" + q); await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 90000 }); await page.waitForTimeout(500);
  const forge = () => ev(() => window.__nswpTest.state.forge);
  const rows = () => ev(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds").items.map((i) => [i.id, i.label]));
  const press = async (name) => { await reveal(page.getByLabel("Forge workspace"), name); await page.getByLabel("Forge workspace").getByRole("button", { name, exact: true }).click(); await page.waitForTimeout(250); };
  const room = async (x) => {
    const had = (await forge()).blocks;
    await press("Room"); await page.mouse.move(x, 380); await page.mouse.down(); await page.mouse.move(x + 100, 460, { steps: 6 }); await page.waitForTimeout(100); await page.mouse.up();
    await until(forge, (f) => f.ready && f.saved && f.blocks > had); await press("Select");
  };
  /** What the button that saves calls it. */
  const called = async () => (await rows()).find(([id]) => id === "fg-save")?.[1].split(" · ").slice(1).join(" · ");
  const save = async () => { await ev(() => window.__nswpTest.controls.run("fg-save")); await until(names, (n) => n.length > 0); await page.waitForTimeout(600); };
  const names = () => ev(() => JSON.parse(localStorage.getItem("forge:library") ?? "[]")).then((l) => (Array.isArray(l) ? l : l.revisions ?? l.rows ?? []).map((r) => r.name));
  return { page, ev, forge, press, room, called, save, names, rows };
}

try {
  let v = await visit("thursday"); await v.room(480);
  check("begun on a Thursday evening, and called that before any save", (await v.called()) === "Thursday evening", await v.called());
  await v.page.close();

  v = await visit("friday", "?resume=1");
  check("on Friday morning their room is there", (await v.forge()).blocks === 1, (await v.forge()).blocks);
  check("and it's still Thursday evening's", (await v.called()) === "Thursday evening", await v.called());
  await v.room(680);
  check("also after building on", (await v.called()) === "Thursday evening", await v.called());
  await v.page.close();

  v = await visit("friday");
  check("an empty map is Friday's", (await v.called()) === "Friday morning", await v.called());
  const found = await until(v.names, (n) => n.length === 1);
  check("the one left unsaved stands in My Worlds under its own day", found?.join() === "Thursday evening", found);
  await v.room(480); await v.save();
  check("saved, it has that name", (await v.names()).slice().sort().join() === "Friday morning,Thursday evening", await v.names());
  check("and nothing is kept beside it any more", !(await v.ev(() => localStorage.getItem("forge:begun"))), await v.ev(() => localStorage.getItem("forge:begun")));
  await v.room(680); await v.save();
  check("and keeps it when saved again", new Set(await v.names()).size === 2, await v.names());
  await v.page.close();

  v = await visit("friday"); await v.room(560); await v.save();
  check("the second that morning says its date", (await v.names()).includes("Friday morning, 1 January"), await v.names());
  await v.page.close();
  check("nobody meets the old names", !(await (async () => { const w = await visit("friday"); const all = JSON.stringify(await w.rows()); await w.page.close(); return /Recovered draft|Landscape \d/.test(all); })()));
  // Three on one screen: another Thursday's, this one's, and a second on the same evening.
  const three = await somebody();
  for (const [when, x] of [["before", 480], ["thursday", 560], ["thursday", 680]]) { const w = await visit(when, "", three); await w.room(x); await w.save(); await w.page.close(); }
  v = await visit("friday", "", three);
  check("three evenings are told apart", (await v.names()).slice().sort().join("|") === "Thursday evening|Thursday evening 2, 31 December|Thursday evening, 31 December", await v.names());
  if (SHOTS) {
    await v.press("Worlds"); await v.page.waitForTimeout(1200); await v.page.screenshot({ path: join(SHOTS, "names-desk.png") });
    await v.page.setViewportSize({ width: 390, height: 844 }); await v.page.waitForTimeout(1200); await v.page.screenshot({ path: join(SHOTS, "names-phone.png") });
  }
  await v.page.close();
  check("no page errors", !errors.length, errors);
} catch (e) { bad++; console.log("STOPPED", String(e.stack ?? e).slice(0, 900)); }
finally { await browser.close(); }
console.log(bad ? "bad " + bad : "all good"); process.exit(bad ? 1 : 0);
