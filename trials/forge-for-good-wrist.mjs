// "Delete for good…" in a made-up headset, with a disposable account: a hand that presses twice on the same spot never says
// yes, and the yes takes a press on itself. No outside network. After building Forge:
// node --import tsx trials/forge-for-good-wrist.mjs     (SHOTS=<folder> keeps pictures)
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, normalize, extname } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, SEALED, GRAPHICS, siteRules, fulfill } from "./lib.mjs";
import { simulateAccount, kept } from "./forge-private.mjs";

const dist = join(ROOT, "sites/forge/dist"), origin = "https://forge.bitblocks.network", shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const IWER = readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8");
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm", ".webp": "image/webp", ".svg": "image/svg+xml" };
setTimeout(() => { console.error("forge-for-good-wrist: over 6 minutes"); process.exit(2); }, 360000).unref();
let bad = 0;
const check = (name, ok, got = "") => { console.log(ok ? "ok  " : "FAIL", name, ok ? "" : got); if (!ok) bad++; };
kept.replaces = true;
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
const errors = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1200 }, serviceWorkers: "block" });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.protocol === "blob:" || u.protocol === "data:") return route.continue();
    if (u.origin !== origin) return route.abort();
    const file = normalize(join(dist, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
    if (!file.startsWith(dist + "/") || !existsSync(file)) return route.abort();
    return fulfill(route, { status: 200, headers: siteRules(dist)(u.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
  });
  await simulateAccount(ctx);
  const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a);
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("dialog", (d) => void d.accept().catch(() => {}));
  const until = async (f, ms = 30000) => { for (const end = Date.now() + ms; ; await page.waitForTimeout(150)) { const g = await Promise.resolve().then(f).catch(() => null); if (g || Date.now() > end) return g; } };
  const run = (id, value) => ev(([id, value]) => window.__nswpTest.controls.run(id, value), [id, value]);
  const note = (words) => until(() => ev((w) => window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds")?.note?.includes(w), words), 60000);
  const label = (id) => ev((id) => { const i = window.__nswpTest.controls.view().sections.flatMap((s) => s.items).find((i) => i.id === id); return i ? String(typeof i.label === "function" ? i.label() : i.label) : ""; }, id);
  await page.goto(origin + "/");
  await until(() => ev(() => window.__nswpTest?.state?.["forge-ready"] === true), 90000);
  for (const name of ["Harbour", "Old mill", "Meadow"]) { await run("fg-as", name); check("saved: " + name, await note("Saved to your account · " + name)); }
  for (const name of ["Meadow", "Old mill"]) {
    for (let i = 0; i < 4; i++) if ((await label("fg-tile-" + i)).startsWith(name)) { await run("fg-tile-" + i); break; }
    await run("fg-delete");
    await run("fg-delete-yes");
    check("deleted: " + name, await note("Deleted " + name));
  }
  await ev(() => window.__xr.position.set(0, 1.6, 0));
  await run("vr");
  check("in VR", await until(() => ev(() => window.__nswpTest.state.xr === "presenting")));
  await page.waitForTimeout(2500);
  await ev(() => window.__nswpTest.controls.signal("show:my-worlds"));
  await ev(() => { const l = window.__xr.controllers.left; l.position.set(.17, 1.24, -.43); l.quaternion.set(-.270598, -.653281, .270598, .653281); });
  await page.waitForTimeout(1200);
  await run("fg-bin");
  await page.waitForTimeout(800);
  const spot = (words) => ev((w) => { const s = window.__nswpTest.console.sheet.whereIs(w); return s ? [...s] : null; }, words);
  // The right hand's ray on this row, from beside the eyes.
  const aim = (words) => until(() => ev((words) => {
    const con = window.__nswpTest.console, at = con.sheet.whereIs(words);
    if (!at) return false;
    let top = con.group; while (top.parent) top = top.parent;
    let c = null; top.traverse((o) => { if (!c && o.isPerspectiveCamera && o.parent && o.parent !== top) c = o; });
    const rig = c.parent; rig.updateMatrixWorld(true);
    const eyes = c.getWorldPosition(c.position.clone()), p = rig.worldToLocal(eyes.clone().set(eyes.x + .2, eyes.y - .2, eyes.z - .1));
    const d = rig.worldToLocal(eyes.clone().set(...at)).sub(p).normalize(), w = 1 - d.z, n = Math.hypot(d.y, -d.x, 0, w) || 1, r = window.__xr.controllers.right;
    r.position.set(p.x, p.y, p.z); r.quaternion.set(d.y / n, -d.x / n, 0, w / n);
    return true;
  }, words), 6000);
  const trigger = async () => {
    await page.waitForTimeout(500);
    await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 1)); await page.waitForTimeout(250);
    await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 0)); await page.waitForTimeout(900);
  };
  const shot = (name) => shots && page.screenshot({ path: join(shots, "wrist-" + name + ".png") });
  // As a hand does it: the stick down, until the row stands there.
  if (!await spot("Delete for good…")) {
    await ev(() => window.__xr.controllers.right.updateAxes("thumbstick", 0, .6));
    await until(() => spot("Delete for good…"), 8000);
    await ev(() => window.__xr.controllers.right.updateAxes("thumbstick", 0, 0));
  }
  await page.waitForTimeout(1500);
  const was = await spot("Delete for good…");
  check("the row stands on the wrist", !!was && await aim("Delete for good…"), JSON.stringify(await ev(() => window.__nswpTest.console.describe())).slice(0, 700));
  await shot("list");
  const signed = kept.db.size, name = (await label("fg-gone-name-0")).split(" · ")[0], yes = "Delete " + name + " for good";
  await trigger();
  check("its press opens the question", await until(async () => (await label("fg-gone-ask-0")).includes("That can't be undone") && (await label("fg-gone-end-0")) === "Keep it", 10000), await label("fg-gone-ask-0"));
  await shot("question");
  const at = await spot(yes);
  console.log("     the press: " + JSON.stringify(was) + ", the yes: " + JSON.stringify(at));
  check("the yes isn't where that press was", !at || Math.hypot(...at.map((v, i) => v - was[i])) > .02, JSON.stringify([was, at]));
  await trigger();
  check("a second press there says no", (await label("fg-gone-end-0")) === "Delete for good…" && kept.db.size === signed, await label("fg-gone-end-0"));
  await shot("kept");
  // On purpose: the question again, and the yes itself.
  await aim("Delete for good…");
  await trigger();
  await until(async () => (await label("fg-gone-ask-0")).includes("That can't be undone"), 10000);
  if (!await spot(yes)) {
    await ev(() => window.__xr.controllers.right.updateAxes("thumbstick", 0, .6));
    await until(() => spot(yes), 8000);
    await ev(() => window.__xr.controllers.right.updateAxes("thumbstick", 0, 0));
  }
  check("the yes can be reached", !!await aim(yes));
  await trigger();
  check("a press on the yes itself does it", await note(name + " is deleted for good"), await label("fg-status"));
  await shot("done");
  check("the other deleted world is still there", (await label("fg-gone-0")).length > 0 || (await label("fg-bin")) === "Deleted worlds · 1", await label("fg-bin"));
  check("no page errors", !errors.length, errors.join(" | "));
} finally {
  await browser.close();
}
console.log(bad ? `forge-for-good-wrist: ${bad} FAILED` : "forge-for-good-wrist: all checks passed");
process.exit(bad ? 1 : 0);
