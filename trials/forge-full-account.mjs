// A BitRelay account of 2 MB and one large world, saved on eleven days: the account fills, My Worlds says so and asks, and after
// the yes the saves get there again, in the place of the earliest days. No version is lost that the words said would stay.
// A made-up account and a made-up BitRelay that counts bytes as the real one does; no outside network.
// node --import tsx trials/forge-full-account.mjs      (after building Forge; DIST=<folder>, SHOTS=<folder>)
// OLD=<the build to go back to>: that one opens and saves the same account afterwards, and then this one again.
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, extname, normalize, resolve } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, SEALED, GRAPHICS, siteRules, fulfill } from "./lib.mjs";
import { simulateAccount, kept } from "./forge-private.mjs";
import { studio } from "../sites/forge/src/voxel/studio.ts";
import { newRecipe, normalize as recipeOf } from "../sites/forge/src/voxel/recipe.ts";
import { unpackShelf } from "../sites/forge/src/library.ts";
import { unpackOlder } from "../sites/forge/src/older.ts";

const dist = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist")), origin = "https://forge.bitblocks.network", shots = process.env.SHOTS, DAY = 86400_000;
if (shots) mkdirSync(shots, { recursive: true });
setTimeout(() => { console.error("forge-full-account: over 8 minutes"); process.exit(2); }, 480000).unref();
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm",
  ".webp": "image/webp", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".svg": "image/svg+xml" };
let bad = 0, serving = dist;
const check = (name, ok, got = "") => { console.log(ok ? "ok  " : "FAIL", name, ok ? "" : got); if (!ok) bad++; };

kept.replaces = true;
kept.room = 2_000_000;
/** Tufts of grass at places that don't pack. */
const recipe = newRecipe(7), s = (recipe.studio = studio());
let n = 7919;
const next = () => (n = (n * 48271) % 2147483647);
s.plants = Array.from({ length: Number(process.env.PLANTS ?? 16384) }, () => ({ kind: "grass", x: (next() % 60000) - 30000, z: (next() % 60000) - 30000, scale: 60 + (next() % 80) }));
const large = Buffer.from(JSON.stringify(recipeOf(recipe)));
const list = async () => (await unpackShelf(kept.read("forge-library-v1").data)).rows;
/** Whether BitRelay alone has all of a version. */
const whole = (row) => {
  const slots = kept.slots(), ids = new Set(slots.values());
  for (const [slot, id] of slots) if (id === row.event) return JSON.parse(kept.read(slot).data).ids.every((x) => ids.has(x));
  return false;
};
const used = () => [...kept.bitrelay.values()].reduce((n, e) => n + JSON.stringify(e).length, 0);

const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
const errors = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 900 }, serviceWorkers: "block" });
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.protocol === "blob:" || u.protocol === "data:") return route.continue();
    if (u.origin !== origin) return route.abort();
    if (u.pathname === "/large-world.json") return fulfill(route, { status: 200, headers: siteRules(serving)("/"), contentType: "application/json", body: large });
    const file = normalize(join(serving, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
    if (!file.startsWith(serving + "/") || !existsSync(file)) return route.abort();
    return fulfill(route, { status: 200, headers: siteRules(serving)(u.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
  });
  await simulateAccount(ctx);
  // Days later, without waiting for them.
  await ctx.addInitScript(() => { const real = Date.now.bind(Date); window.later = Number(sessionStorage.getItem("later") ?? 0); Date.now = () => real() + window.later; });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => void d.accept().catch(() => {}));
  const ready = () => page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 90000 });
  await page.goto(origin + "/?recipe=/large-world.json");
  await ready();
  const start = page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ });
  if (await start.isVisible().catch(() => false)) await start.click();
  await page.getByLabel("Forge workspace").getByRole("button", { name: "Worlds", exact: true }).click();
  const label = (id) => page.evaluate((id) => {
    const item = window.__nswpTest.controls.view().sections.flatMap((s) => s.items).find((i) => i.id === id);
    return item && !(typeof item.hidden === "function" ? item.hidden() : item.hidden) ? String(typeof item.label === "function" ? item.label() : item.label) : "";
  }, id);
  const note = () => page.evaluate(() => { const n = window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds")?.note; return String(typeof n === "function" ? n() : n ?? ""); });
  const press = (id, value) => page.evaluate(([id, value]) => window.__nswpTest.controls.run(id, value), [id, value]);
  const until = async (what, ok, ms = 30000) => { const end = performance.now() + ms; let got; do { got = await what(); if (ok(got)) return got; await page.waitForTimeout(100); } while (performance.now() < end); return got; };
  const picture = (name) => shots && page.screenshot({ path: join(shots, name + ".png") });
  const root = () => page.evaluate(() => window.__nswpTest.state.forge?.root);
  let day = 0;
  const days = new Map();
  /** The next day: another sky, and saved. What My Worlds says then. */
  const save = async () => {
    day++;
    if (day > 1) {
      await page.evaluate((ms) => { window.later += ms; sessionStorage.setItem("later", window.later); }, DAY);
      const was = await root();
      await press("fg-tab-lighting");
      await until(() => press("fg-sky", "#1020" + (16 + day).toString(16)), Boolean);
      await until(root, (r) => r !== was);
    }
    const now = await root();
    await until(() => (day > 1 ? press("fg-save") : press("fg-as", "Island")), Boolean);
    await until(list_, (all) => all.some((r) => r.root === now), 60000);
    const said = await until(note, (s) => /^Saved(?! on this device)/.test(s));
    const row = (await list_()).find((r) => r.root === now);
    if (row) days.set(row.event, day);
    return { said, row };
  };
  const list_ = async () => (kept.read("forge-library-v1") ? list() : []);
  const listed = async () => (await list()).map((r) => days.get(r.event)).sort((a, b) => a - b).join();

  let got, filled = 0;
  while (!filled && day < 9) {
    got = await save();
    if (/room for worlds on BitRelay is full/.test(got.said)) filled = day;
    else check("day " + day + ": saved to the account", got.said.startsWith("Saved to your account") && whole(got.row), got.said);
  }
  const pieces = got.row && JSON.parse(kept.read(kept.slotOf(got.row.event)).data).ids.length + 1;
  console.log("     " + pieces + " pieces a version; BitRelay has " + used().toLocaleString("en-US") + " bytes of 2,000,000");
  check("the account is full after about six such versions", filled >= 6 && filled <= 8, filled);
  check("the save says so, and where to go", got.said === "Saved, but your room for worlds on BitRelay is full. Only public relays have this version. My Worlds → Make room.", got.said);
  check("nothing went by itself", (await list()).length === filled && !kept.read("forge-older-v1"));
  check("My Worlds offers it", (await label("fg-room")) === "Make room…", await label("fg-room"));
  await page.waitForTimeout(400);
  await picture("full-1-offer");
  await press("fg-room");
  got = await label("fg-room-ask");
  check("it says what goes and what stays", /^Your room for worlds on BitRelay is full\./.test(got) && got.includes("While it is full, the last saves of earlier days go too.") && /can't be undone/.test(got) && /5 newest saves/.test(await (press("fg-room-which"), label("fg-room-list"))), got);
  await page.waitForTimeout(300);
  await picture("full-2-question");
  await press("fg-room-yes");
  got = await until(note, (s) => /let go|make room/.test(s));
  check("one goes at the press, the first day", got.startsWith("1 older version let go") && !(await listed()).startsWith("1,"), got + " | " + (await listed()));
  check("the offer is gone", !(await label("fg-room")));
  await picture("full-3-done");
  for (let i = 0; i < 3; i++) {
    got = await save();
    check("day " + day + ": saved to the account again, all of it on BitRelay", got.said.startsWith("Saved to your account") && whole(got.row), got.said);
  }
  const now = await listed(), five = [4, 3, 2, 1, 0].map((n) => day - n).join();
  check("the five newest are there", now.endsWith(five), now);
  check("every version in the list can still be read", (await list()).every((r) => kept.db.has(r.event)));
  check("BitRelay never held more than its room", used() <= kept.room, used());
  // Another device: nothing but what the account has.
  await page.evaluate(() => { const later = sessionStorage.getItem("later"); localStorage.clear(); sessionStorage.setItem("later", later); });
  await page.goto(origin + "/");
  await ready();
  got = await until(() => label("fg-tile-0"), Boolean);
  await press("fg-tile-0");
  await press("fg-open");
  const newest = (await list()).sort((a, b) => b.date - a.date)[0].root;
  got = await until(root, (r) => r === newest, 60000);
  check("a new page opens the newest", got === newest, got);
  if (process.env.OLD) {
    const visit = async (build) => {
      serving = resolve(build);
      await page.goto(origin + "/");
      await ready();
      await until(() => label("fg-tile-0"), Boolean);
      await press("fg-tile-0");
      await press("fg-open");
      await until(note, (s) => s.startsWith("Opened"), 60000);
    };
    const before = (await list()).sort((a, b) => b.date - a.date).map((r) => r.event);
    check("the yes is written down", (await unpackOlder(kept.read("forge-older-v1").data)).earlier > 0);
    await visit(process.env.OLD);
    got = await save();
    const all = await list();
    // One that knows of earlier days lets one go for the next save, as this one does. Never one of the newest.
    const gone = before.filter((e) => !all.some((r) => r.event === e));
    check("the build before saves, and nothing is lost or comes back but one earlier day at most", !!got.row && gone.length <= 1 && !before.slice(0, 4).includes(gone[0]) && all.length === before.length + 1 - gone.length, got.said + " " + all.length + " after " + before.length);
    check("every version in the list can still be read", all.every((r) => kept.db.has(r.event)));
    await visit(dist);
    got = await save();
    check("this build goes on from there", !!got.row && (await list()).every((r) => kept.db.has(r.event)), got.said);
  }
  // Somebody claims more room, or deletes something at BitRelay.
  kept.room = 10_000_000;
  const stay = (await list()).map((r) => r.event);
  for (let i = 0; i < 2; i++) {
    got = await save();
    check("day " + day + ", with room again: saved, all of it on BitRelay", got.said.startsWith("Saved to your account") && whole(got.row), got.said);
  }
  const then = await list();
  check("and no earlier day goes any more", stay.every((e) => then.some((r) => r.event === e)) && then.length === stay.length + 2, then.length + " after " + stay.length);
  check("the account no longer counts as full", (await unpackOlder(kept.read("forge-older-v1").data)).full === 0);
  // The plan has ended: less room than when they said yes. Nothing goes for lack of room, and the page says where the save is.
  // A build that didn't know of the size may have written the yes without it: then it is asked for again.
  const forgot = !(await unpackOlder(kept.read("forge-older-v1").data)).room;
  kept.room = 1_000_000;
  for (let i = 0; i < 2; i++) {
    got = await save();
    check("day " + day + ", with less room than before: it says where the save is", got.said === (forgot ? "Saved, but your room for worlds on BitRelay is full. Only public relays have this version. My Worlds → Make room." : "Saved on your other relays, but not on BitRelay: your room there is smaller than before."), got.said);
  }
  const left = await list();
  check("and nothing went for it, " + (forgot ? "and it asks" : "nor is asked for"), then.every((r) => left.some((l) => l.event === r.event)) && !!(await label("fg-room")) === forgot, left.length + " after " + then.length);
  await picture("full-4-less-room");
  if (!process.env.OLD) check("the size was kept with the yes", !forgot);
  check("no page errors", !errors.length, errors.join(" | "));
} finally {
  await browser.close();
}
console.log(bad ? `forge-full-account: ${bad} FAILED` : "forge-full-account: all checks passed");
process.exit(bad ? 1 : 0);
