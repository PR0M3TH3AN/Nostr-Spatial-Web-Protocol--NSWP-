// A thing made in the Forge's Studio gets a name before it is published: at a desk by mouse and keys, then in a made-up headset by
// ray, trigger and the keyboard on the menu. Nothing is published here (trials/forge.mjs does that with a stand-in signer), and there
// is no outside network. After building Forge:
// node --import tsx trials/forge-studio-name.mjs [desk] [headset]     (DIST=<folder>, SHOTS=<folder>)
import { goTo } from "./forge-tools.mjs";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, extname, normalize, resolve } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, SEALED, GRAPHICS, siteRules, fulfill, releaseRead } from "./lib.mjs";
import { simulateAccount } from "./forge-private.mjs";

const dist = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist")), origin = "https://forge.bitblocks.network", shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const asked = process.argv.slice(2), modes = asked.length ? asked : ["desk", "headset"];
setTimeout(() => { console.error("forge-studio-name: over 6 minutes"); process.exit(2); }, 360000).unref();
const IWER = readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8");
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm", ".webp": "image/webp", ".ogg": "audio/ogg", ".svg": "image/svg+xml" };
const FIRST = "Give it a name first.", VR_FIRST = "Publish: give it a name first";
let bad = 0;
const check = (name, ok, got = "") => { console.log(ok ? "ok  " : "FAIL", name, ok ? "" : typeof got === "string" ? got : JSON.stringify(got)); if (!ok) bad++; };
const until = async (what, ok = Boolean, ms = 12000) => { const end = performance.now() + ms; for (;;) { const got = await Promise.resolve().then(what).catch(() => undefined); if (ok(got) || performance.now() > end) return got; await new Promise((r) => setTimeout(r, 120)); } };

async function visit(mode, browser) {
  const xr = mode === "headset", name = (words) => mode + ": " + words, errors = [];
  const ctx = await browser.newContext({ serviceWorkers: "block", acceptDownloads: true, viewport: { width: 1280, height: 900 } });
  if (xr) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });`);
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
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => void d.accept().catch(() => {}));
  const picture = (what) => shots && page.screenshot({ path: join(shots, "studio-name-" + mode + "-" + what + ".png") });
  const row = (id) => ev((id) => {
    const is = (v) => (typeof v === "function" ? v() : v), i = window.__nswpTest.controls.view().sections.flatMap((s) => s.items).find((i) => i.id === id);
    return i && !is(i.hidden) ? { label: is(i.label), detail: is(i.detail) ?? "", holds: is(i.holds) ?? "" } : null;
  }, "fg-studio-" + id);
  const title = async () => (await row("title"))?.label ?? "";
  const kept = () => ev(() => JSON.parse(localStorage.getItem("forge/studio/names/1") ?? "[]").map(([, n]) => n));
  const said = (words) => until(() => ev((w) => document.body.innerText.includes(w) || [...document.querySelectorAll("*")].some((e) => e.shadowRoot?.textContent.includes(w)), words));
  const open = async () => {
    await page.goto(origin + "/");
    await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 90000 });
    await until(() => ev(() => window.__nswpTest.controls.view().sections.flatMap((s) => s.items).every((i) => i.id !== "fg-login" || (typeof i.hidden === "function" ? i.hidden() : i.hidden))));
    if (xr) return;
    const begin = page.getByRole("button", { name: "Start creating" });
    if (await begin.isVisible().catch(() => false)) await begin.click();
    await goTo(page, "Studio");
  };
  await open();

  if (!xr) {
    const studio = page.locator('aside[aria-label="Studio"]'), field = studio.locator('[id="fg-studio-name"]'), menu = studio.locator(".menu"), files = studio.getByRole("button", { name: "File \u25be" });
    // What saves, opens and publishes stands in the Studio's File menu, and the name with the model's own properties.
    const inFile = async (id) => { if (!(await menu.isVisible())) await files.click(); return menu.locator('[data-id="fg-studio-' + id + '"]'); };
    await files.waitFor();
    check(name("a thing nobody has named says so"), (await title()).startsWith("New model \u00b7 "), await title());
    await (await inFile("public")).click();
    const inField = () => ev(() => { let a = document.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a?.id === "fg-studio-name"; });
    check(name("without a name the press puts the cursor in the field"), await until(inField));
    check(name("and says " + FIRST), await said(FIRST));
    await page.waitForTimeout(500);
    check(name("the cursor stays there"), await inField());
    await picture("asks");
    await page.keyboard.type("Reading lamp");
    // Not entered: the next press is on the menu itself. It is held as long as a hand holds it, while the Studio has news to draw.
    // In Safari on a Mac a pressed button takes no focus, so the field's own blur reaches the page under the press: made here.
    await files.hover(); await page.mouse.down();
    await field.evaluate((f) => f.dispatchEvent(new FocusEvent("blur", { composed: true })));
    await ev(() => window.__nswpTest.controls.add());
    await page.waitForTimeout(300);
    await page.mouse.up();
    check(name("a menu held for a moment opens while the field beside it takes its name"), !!await until(() => menu.isVisible(), Boolean, 2000));
    check(name("a name only typed counts"), !!(await until(title, (t) => t?.startsWith("Reading lamp \u00b7 ")))?.startsWith("Reading lamp \u00b7 "), await title());
    await (await inFile("public")).click();
    const go = await until(() => row("public"), (r) => r?.label === "Publish Reading lamp");
    check(name("the button says the name"), go?.label === "Publish Reading lamp", go);
    const words = await (await inFile("public")).textContent();
    check(name("and says it in the menu"), words === "Publish Reading lamp", words);
    check(name("what is looked over names it too"), (await row("review"))?.label.startsWith("Public \u00b7 Reading lamp \u00b7 "), await row("review"));
    await picture("named");
    await field.fill("Desk lamp"); await field.press("Enter");
    const again = await until(() => row("public"), (r) => r?.label === "Make public \u2026");
    check(name("another name is looked over anew"), again?.label === "Make public \u2026" && !(await row("review")), again);
    check(name("the field shows the name it has"), await until(() => field.inputValue(), (v) => v === "Desk lamp") === "Desk lamp", await field.inputValue());
    const down = page.waitForEvent("download", { timeout: 20000 });
    await (await inFile("export")).click();
    const file = (await down).suggestedFilename();
    check(name("the file is called after it"), file === "desk-lamp.glb", file);
    const parts = (t) => Number(/^Desk lamp \u00b7 (\d+)\//.exec(t ?? "")?.[1]), had = parts(await title());
    await studio.locator(".shelf .tiles button").first().click();
    const more = await until(async () => parts(await title()), (n) => n === had + 1);
    check(name("a changed thing keeps its name"), more === had + 1, await title());
    await (await inFile("save")).click();
    await page.waitForTimeout(300);
    await open();
    await files.waitFor();
    await (await inFile("load")).click();
    const back = await until(title, (t) => parts(t) === had + 1);
    check(name("after a reload the saved draft has its name again"), parts(back) === had + 1, back);
  } else {
    const aim = (target) => ev((target) => {
      const c = window.__nswpTest.console; let top = c.group; while (top.parent) top = top.parent;
      let cam = null; top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; });
      const rig = cam.parent; rig.updateMatrixWorld(true);
      const eyes = cam.getWorldPosition(cam.position.clone()), from = eyes.clone().set(eyes.x + .25, eyes.y - .25, eyes.z);
      const a = rig.worldToLocal(from), d = rig.worldToLocal(eyes.clone().set(...target)).sub(a).normalize(), w = 1 - d.z, n = Math.hypot(d.y, d.x, w) || 1, r = window.__xr.controllers.right;
      r.position.set(a.x, a.y, a.z); r.quaternion.set(d.y / n, -d.x / n, 0, w / n);
    }, target);
    const pull = async () => { await page.waitForTimeout(150); await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 1)); await page.waitForTimeout(130); await releaseRead(page, "right"); await page.waitForTimeout(150); };
    const spot = (words) => ev((w) => { const s = window.__nswpTest.console.sheet?.whereIs(w); return s ? [...s] : null; }, words);
    // The menu glides after the hand that wears it: it is aimed at until it has stood still.
    const press = async (words) => {
      const stick = async (d) => {
        await ev((d) => window.__xr.controllers.right.updateAxes("thumbstick", 0, d), d); await page.waitForTimeout(250);
        await ev(() => window.__xr.controllers.right.updateAxes("thumbstick", 0, 0)); await page.waitForTimeout(200);
      };
      let turned = 0;
      for (let i = 0; i < 16 && !(await spot(words)); i++) await stick(turned = i < 8 ? .6 : -.6);
      // Found by its first few pixels its middle is still past the page's edge, where a press goes to what stands behind.
      if (turned) await stick(turned / 2);
      let was = null, still = 0;
      for (let i = 0; i < 30 && still < 3; i++) {
        const at = await spot(words); if (!at) return false;
        await aim(at); await page.waitForTimeout(150);
        still = was && Math.hypot(...at.map((v, k) => v - was[k])) < .002 ? still + 1 : 0; was = at;
      }
      await pull(); return true;
    };
    const keys = () => ev(() => { const k = window.__nswpTest.panels.keyboard, i = k.info(); return { open: k.open, title: i.title, value: i.value }; });
    const strike = async (key) => { const at = await ev((k) => window.__nswpTest.panels.keyboard.pointOf("kb:" + k)?.toArray() ?? null, key); if (!at) throw Error("no key " + key); await aim(at); await pull(); };
    await ev(() => window.__xr.position.set(0, 1.6, 0)); await ev(() => window.__nswpTest.controls.run("vr"));
    await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting", null, { timeout: 30000 });
    await page.waitForTimeout(2000);
    await ev(() => { const l = window.__xr.controllers.left; l.position.set(.17, 1.24, -.43); l.quaternion.set(-.270598, -.653281, .270598, .653281); });
    // The menu comes up first: coming up, it goes back to where one chooses a tool.
    await ev(() => { if (!window.__nswpTest.console.section) window.__nswpTest.controls.signal("show:forge"); });
    await page.waitForTimeout(900);
    if (await ev(() => !!window.__nswpTest.console.sheet.whereIs("World ▾"))) await press("World ▾");
    check(name("Studio opens on the wrist"), await press("Studio") && !!(await until(() => row("title"))), await ev(() => window.__nswpTest.state.forge.panel));
    await page.waitForTimeout(700); await picture("studio");
    // Finish and shape open all their choices at once. A finish leaves the page open, a shape goes back to "Add part".
    const opens = (what) => ev((id) => { const i = window.__nswpTest.controls.view().sections.flatMap((s) => s.items).find((i) => i.id === id && !(typeof i.hidden === "function" ? i.hidden() : i.hidden)); return i && (typeof i.label === "function" ? i.label() : i.label); }, "fg-wrist-" + what);
    const was = await opens("finish");
    check(name("Finish opens all finishes"), await press(was) && !!await until(() => row("finish-3")), was);
    await page.waitForTimeout(500); await picture("finishes");
    check(name("one press on Iron, and the page stays"), await press("Iron") && !!await until(() => row("finish-0")) && !(await opens("finish")), await opens("finish"));
    await ev(() => window.__nswpTest.controls.run("fg-wrist-back"));
    // A finish goes on everything that is chosen, and the row says on how many parts.
    const iron = was?.replace("Mixed", "Iron");
    check(name("all that was chosen is iron now"), !!iron?.startsWith("Finish · Iron") && await until(() => opens("finish"), (l) => l === iron) === iron, [was, await opens("finish")]);
    await page.waitForTimeout(500);
    check(name("Shape opens all shapes"), await press(await opens("shape")) && !!await until(() => row("shape-4")), await opens("shape"));
    await page.waitForTimeout(500); await picture("shapes");
    check(name("a press on Cone goes back to Add part"), await press("Cone") && await until(() => opens("shape"), (l) => l === "Shape · Cone ›") === "Shape · Cone ›" && !!await row("add"), await opens("shape"));
    await ev(() => window.__nswpTest.controls.run("forge-undo")); await page.waitForTimeout(500);
    check(name("Hold & publish opens"), await press("Hold & publish ›") && !!await until(() => row("public-name")), await ev(() => window.__nswpTest.controls.view().sections.flatMap((s) => s.items).filter((i) => i.id.startsWith("fg-")).map((i) => i.id)));
    check(name("the button that publishes says what it needs first"), (await row("public-name"))?.label === VR_FIRST && !(await row("public")), await row("public-name"));
    check(name("it takes the press"), await press(VR_FIRST));
    const asks = await until(keys, (k) => k?.open);
    check(name("the same press opens the keyboard, which says what it wants"), asks?.open && asks.value === "" && asks.title.startsWith(VR_FIRST), asks);
    await picture("keyboard");
    for (const key of "hat") await strike(key);
    check(name("typed key by key"), (await keys()).value.toLowerCase() === "hat", await keys());
    const typed = (await keys()).value;
    await strike("done");
    const go = await until(() => row("public"), (r) => r?.label === "Publish " + typed);
    check(name("and it goes on to what is looked over, under that name"), go?.label === "Publish " + typed && (await row("review"))?.label.startsWith("Public · " + typed + " · "), [go, await row("review")]);
    await page.waitForTimeout(700); await picture("named");
    check(name("the name's own row says that it changes it"), (await row("name"))?.label === "Change the name · " + typed && (await row("name")).holds === typed, await row("name"));
    check(name("and opens with it"), await press("Change the name · " + typed) && (await until(keys, (k) => k?.open))?.value === typed, await keys());
    check(name("this browser remembers it"), (await kept())[0] === typed, await kept());
  }
  check(name("no page errors"), !errors.length, errors);
  await ctx.close();
}
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
try { for (const mode of modes) await visit(mode, browser); }
catch (e) { bad++; console.log("STOPPED", String(e.stack ?? e).slice(0, 900)); }
finally { await browser.close(); }
console.log(bad ? "bad " + bad : "all good"); process.exit(bad ? 1 : 0);
