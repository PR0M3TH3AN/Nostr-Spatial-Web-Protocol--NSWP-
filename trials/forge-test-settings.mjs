// "Test this map" in a made-up headset, by somebody who has switched all there is to switch: the test sets its own settings, and theirs
// are back after its end, after a stop and after the page was closed in the middle. Sealed: every host but Forge is refused.
// node trials/forge-test-settings.mjs [dist] [out]      (after building Forge). About a minute and a half.
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";
import { ROOT, GRAPHICS, SEALED } from "./lib.mjs";

const [distArg = join(ROOT, "sites/forge/dist"), out = join(ROOT, ".shots/test-settings")] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
setTimeout(() => { console.error("forge-test-settings: over 5 minutes"); process.exit(2); }, 300000).unref();
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
let bad = 0, sends = 0;
const told = [];
const check = (n, ok, got) => { console.log(ok ? "ok  " : "FAIL", n, ok ? "" : JSON.stringify(got) ?? ""); if (!ok) bad++; };
try {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, serviceWorkers: "block" });
  await headset(ctx);
  // What their rows keep on the device.
  await ctx.addInitScript(() => { if (window === top && !localStorage.length) for (const [k, v] of [["forge.lowPolyTrees", "1"], ["forge.middlePlants", "0"], ["forge.buttonNames", "always"], ["forge.waterReflectionsVR", "0"], ["forge:share-told", "1"]]) localStorage.setItem(k, v); });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await serveForge(ctx, resolve(distArg));
  // What the page would send. It is turned away here: no trial reaches the real collector.
  ctx.on("request", (r) => { if (new URL(r.url()).hostname.startsWith("collect.") && r.method() === "POST") { sends++; try { told.push(r.postDataJSON()); } catch { told.push(null); } } });
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("dialog", (d) => void d.accept().catch(() => {}));
  const ev = (f, a) => page.evaluate(f, a);
  const until = async (f, ms) => { for (const end = Date.now() + ms; ; await page.waitForTimeout(100)) { const g = await Promise.resolve().then(f).catch(() => null); if (g || Date.now() > end) return g; } };
  const row = (id) => ev((id) => window.__nswpTest.controls.view().sections.flatMap((s) => s.items).find((i) => i.id === id)?.label ?? null, id);
  const press = (id) => ev((id) => window.__nswpTest.controls.run(id), id);
  const now = () => ev(() => {
    const f = window.__forge.theForge(), b = f.blockout, r = b.coatings.shade.rooms;
    return { lowPoly: b.planting.lowPoly, middle: b.planting.middleLOD, baked: f.bakedGround, rooms: r.enabled, bounce: r.bounce, mirrors: r.reflections, names: f.handButtons.setting, water: f.reflections.shows, drawn: f.surroundings.showing, sun: b.atmosphere.shadowsHere ?? "as the map asks" };
  });
  const stored = () => ev(() => JSON.stringify(Object.fromEntries(["forge.lowPolyTrees", "forge.middlePlants", "forge.buttonNames", "forge.waterReflectionsVR", "forge.sunShadows", "nswp:comfort"].map((k) => [k, localStorage.getItem(k)]))));
  const wanted = { lowPoly: false, middle: true, baked: false, rooms: false, bounce: false, mirrors: false, names: "off", water: "shore", drawn: false, sun: "as the map asks" }, theirs = { lowPoly: true, middle: false, baked: true, rooms: true, bounce: true, mirrors: true, names: "always", water: "sky", drawn: true, sun: true };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), test = "fg-access-test-map";
  const open = async () => {
    await page.goto(origin + "/?recipe=/lantern-tarn.json");
    check("the Forge is ready", await until(() => ev(() => window.__nswpTest?.state?.["forge-ready"] === true), 60000));
    await ev(() => window.__xr.position.set(0, 1.6, 0));
    await press("vr");
    check("in VR", await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000));
  };
  const switchAll = () => ev(() => { const f = window.__forge.theForge(), b = f.blockout, r = b.coatings.shade.rooms; f.bakedGround = r.enabled = r.bounce = r.reflections = b.atmosphere.shadowsHere = true; });
  await open();
  const fresh = await now();
  check("what their rows kept is as they left it", fresh.lowPoly && !fresh.middle && fresh.names === "always" && fresh.water === "sky" && fresh.drawn, fresh);
  await switchAll();
  const kept = await stored();
  await page.screenshot({ path: join(out, "theirs.png") });

  await press(test);
  await page.waitForTimeout(2500);
  check("the test sets the whole list", same(await now(), wanted), await now());
  await page.screenshot({ path: join(out, "in-the-test.png") });
  await press(test);
  await page.waitForTimeout(300);
  check("theirs again after a stop", same(await now(), theirs), await now());

  // Only results of the Forge's own public maps, measured in Play, are sent: this small one stands in for one of them.
  await ev(() => { history.replaceState(null, "", "/"); window.__forge.theForge().openSample("bellwater640"); });
  await press("fg-explore");
  check("Play", await until(() => ev(() => window.__forge.theForge().playing && !window.__forge.theForge().switching), 15000));
  await page.waitForTimeout(2000); await switchAll();
  await press(test);
  check("it comes to its end by itself", await until(async () => !!(await row(test + "-verdict")), 90000), [await row(test + "-result"), await now()]);
  console.log("    ", await row(test + "-verdict"), "|", await row(test + "-result"), "|", await row(test + "-local"));
  check("its result says what the water showed", /reflections in water: trees and shore/i.test(await ev(() => JSON.stringify(window.__nswpTest.controls.view()))), await row(test + "-result"));
  check("theirs again after its end", same(await now(), theirs), await now());
  await page.waitForTimeout(1500);
  check("one result is on its way, and says the test's own settings were on", sends >= 1 && told.every((b) => b?.v === 4 && b.settings === "set"), [sends, told.map((b) => b && [b.v, b.settings]), await row(test + "-local")]);

  await press(test);
  await page.waitForTimeout(1500);
  check("the test's settings hold once more", same(await now(), wanted), await now());
  check("nothing of it is written down", (await stored()) === kept, [kept, await stored()]);
  await open();
  check("after the page was closed in the middle, all is as they had left it", same(await now(), fresh) && (await stored()) === kept, [await now(), await stored()]);
  check("no faults on the page", !errors.length, errors);
} catch (e) { check("the trial ran through", false, String(e?.message ?? e).slice(0, 400)); } finally { await browser.close(); }
console.log(bad ? bad + " red" : "all green");
process.exit(bad ? 1 : 0);
