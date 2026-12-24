// A comment on its way to an agent, by real presses alone: a mouse, a finger, and a made-up headset's ray and trigger. In a
// browser whose small storage is full to the last character. It must wait in BitAgents as its strict reader reads it, a comment
// saved before a reload too. And no two of the Forge's rows may have one id: only the last would be shown. (The kit puts a
// few of its own rows in the place of its earlier ones on purpose.)
// A made-up account; no outside network. After building Forge:
// node --import tsx trials/forge-comment-to-agent.mjs [desk] [phone] [headset]     (DIST=<folder>, SHOTS=<folder>)
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { join, extname, normalize, resolve } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, SEALED, GRAPHICS, siteRules, fulfill } from "./lib.mjs";
import { simulateAccount, kept } from "./forge-private.mjs";

const dist = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist")), origin = "https://forge.bitblocks.network", shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const asked = process.argv.slice(2), modes = asked.length ? asked : ["desk", "phone", "headset"];
setTimeout(() => { console.error("forge-comment-to-agent: over 6 minutes"); process.exit(2); }, 360000).unref();
const IWER = readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8");
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm", ".webp": "image/webp", ".ogg": "audio/ogg", ".svg": "image/svg+xml" };
let bad = 0;
const check = (name, ok, got = "") => { console.log(ok ? "ok  " : "FAIL", name, ok ? "" : typeof got === "string" ? got : JSON.stringify(got)); if (!ok) bad++; };
const until = async (what, ok = Boolean, ms = 20000) => { const end = performance.now() + ms; for (;;) { const got = await Promise.resolve().then(what).catch(() => undefined); if (ok(got) || performance.now() > end) return got; await new Promise((r) => setTimeout(r, 150)); } };

/** Speech that says what it is told to, and every row that is put in the place of another one. */
const inPage = () => {
  window.__says = "";
  window.SpeechRecognition = class {
    static async available() { return "available"; }
    start() { setTimeout(() => this.onstart?.(), 0); }
    stop() { const r = [{ transcript: window.__says }]; r.isFinal = true; this.onresult?.({ resultIndex: 0, results: [r] }); this.onend?.(); }
    abort() { setTimeout(() => this.onend?.(), 0); }
  };
  window.__twice = [];
  window.__rows = 0;
  let hooks;
  Object.defineProperty(window, "__nswpTest", { configurable: true, get: () => hooks, set(h) {
    hooks = h;
    let c;
    Object.defineProperty(h, "controls", { configurable: true, enumerable: true, get: () => c, set(made) {
      const add = made.add, rows = new Map();
      made.add = (...more) => {
        for (const a of more) {
          if (rows.has(a.id) ? rows.get(a.id) !== a : made.has(a.id)) window.__twice.push(a.id);
          rows.set(a.id, a);
        }
        window.__rows = rows.size;
        return add.apply(made, more);
      };
      c = made;
    } });
  } });
};

async function visit(mode, browser) {
  const errors = [], name = (words) => mode + ": " + words;
  const ctx = await browser.newContext({ serviceWorkers: "block", ...(mode === "phone" ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 900 } }) });
  await ctx.addInitScript(inPage);
  if (mode === "headset") await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.protocol === "blob:" || u.protocol === "data:") return route.continue();
    if (u.origin !== origin) return route.abort();
    if (u.pathname === "/seed") return fulfill(route, { status: 200, contentType: "text/html", body: "<!doctype html>" });
    const file = normalize(join(dist, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
    if (!file.startsWith(dist + "/") || !existsSync(file)) return route.abort();
    return fulfill(route, { status: 200, headers: siteRules(dist)(u.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
  });
  await simulateAccount(ctx);
  // Full with drawings an older Forge kept there.
  const side = await ctx.newPage();
  await side.goto(origin + "/seed");
  check(name("the small storage is full"), await side.evaluate((old) => {
    for (const [k, v] of old) localStorage.setItem(k, v);
    let n = 4096, i = 0;
    while (n) try { localStorage.setItem("other:" + i, "x".repeat(n)); i++; } catch { n = Math.floor(n / 2); }
    try { localStorage.setItem("more", "x"); return false; } catch { return true; }
  }, Array.from({ length: 340 }, () => ["forge:" + randomBytes(32).toString("hex"), randomBytes(7100).toString("hex")])));
  await side.close();

  const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => void d.accept().catch(() => {}));
  const picture = (n) => shots && page.screenshot({ path: join(shots, "agent-" + mode + "-" + n + ".png") });
  const rows = () => ev(() => { const is = (v) => (typeof v === "function" ? v() : v); return window.__nswpTest.controls.view().sections.flatMap((s) => s.items).filter((i) => !is(i.hidden)).map((i) => [i.id, String(is(i.label))]); });
  const label = async (id) => (await rows()).find(([i]) => i === id)?.[1] ?? "";
  const inspector = page.getByLabel("Forge inspector"), row = (id) => inspector.locator('[data-id="fg-comment-' + id + '"]');
  const press = async (at) => (mode === "phone" ? at.tap() : at.click());
  const hand = {
    spot: (words) => ev((w) => { const s = window.__nswpTest.console.sheet?.whereIs(w); return s ? [...s] : null; }, words),
    aim: (words) => ev((words) => {
      const con = window.__nswpTest.console, at = con.sheet?.whereIs(words);
      if (!at) return false;
      let top = con.group; while (top.parent) top = top.parent;
      let c = null; top.traverse((o) => { if (!c && o.isPerspectiveCamera && o.parent && o.parent !== top) c = o; });
      const rig = c.parent; rig.updateMatrixWorld(true);
      const eyes = c.getWorldPosition(c.position.clone()), p = rig.worldToLocal(eyes.clone().set(eyes.x + .2, eyes.y - .2, eyes.z - .1));
      const d = rig.worldToLocal(eyes.clone().set(...at)).sub(p).normalize(), w = 1 - d.z, n = Math.hypot(d.y, -d.x, 0, w) || 1, r = window.__xr.controllers.right;
      r.position.set(p.x, p.y, p.z); r.quaternion.set(d.y / n, -d.x / n, 0, w / n);
      return true;
    }, words),
    button: (id, v) => ev(([id, v]) => window.__xr.controllers.right.updateButtonValue(id, v), [id, v]),
    async press(words) {
      for (let i = 0; i < 12 && !(await this.spot(words)); i++) {
        await ev(() => window.__xr.controllers.right.updateAxes("thumbstick", 0, .6));
        await page.waitForTimeout(350);
        await ev(() => window.__xr.controllers.right.updateAxes("thumbstick", 0, 0));
        await page.waitForTimeout(250);
      }
      await page.waitForTimeout(700);
      if (!(await this.aim(words))) return false;
      await page.waitForTimeout(500);
      await this.button("trigger", 1); await page.waitForTimeout(200);
      await this.button("trigger", 0); await page.waitForTimeout(700);
      return true;
    },
  };
  async function open() {
    await page.goto(origin + "/");
    await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 90000 });
    await until(() => rows().then((all) => !all.some(([i]) => i === "fg-login")));
    if (mode !== "headset") {
      const begin = page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ });
      if (await begin.isVisible().catch(() => false)) await press(begin);
      await press(page.getByLabel("Forge workspace").getByRole("button", { name: "Comments", exact: true }));
      return;
    }
    await ev(() => window.__xr.position.set(0, 1.6, 0));
    await ev(() => window.__nswpTest.controls.run("vr"));
    await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting", null, { timeout: 30000 });
    await page.waitForTimeout(2000);
    // The left wrist held up, and the menu at Comments.
    await ev(() => { const l = window.__xr.controllers.left; l.position.set(.17, 1.24, -.43); l.quaternion.set(-.270598, -.653281, .270598, .653281); });
    await ev(() => window.__nswpTest.controls.run("fg-tab-comments"));
    await page.waitForFunction(() => window.__nswpTest.state.forge.panel === "comments");
  }
  async function comment(words) {
    if (mode === "headset") {
      await ev((w) => { window.__says = w; }, words);
      // Point ahead, hold A, speak, let go.
      await ev(() => { window.__nswpTest.console.setOpen(false); const r = window.__xr.controllers.right; r.position.set(.2, 1.35, -.3); r.quaternion.set(-.2, 0, 0, .98); });
      await page.waitForTimeout(700);
      await hand.button("a-button", 1); await page.waitForTimeout(1200);
      await hand.button("a-button", 0); await page.waitForTimeout(900);
      return;
    }
    const { width, height } = page.viewportSize(), x = Math.round(width * .4), y = Math.round(height * (.505));
    if (mode === "phone") {
      // The panel covers the land on a phone: the pen is on, the panel closes, a tap marks the place, and the panel opens again.
      if (await inspector.isVisible()) await press(inspector.getByRole("button", { name: "Close", exact: true }));
      await page.touchscreen.tap(x, y);
      await page.waitForTimeout(400);
      if (!(await inspector.isVisible())) await press(page.getByLabel("Forge workspace").getByRole("button", { name: "Comments", exact: true }));
    } else await page.mouse.click(x, y);
    await row("save").waitFor({ timeout: 8000 });
    await row("save").fill(words);
    await row("save").press("Enter");
  }
  /** The row itself is pressed, and the comment waits in BitAgents. */
  async function send(words, when) {
    const before = await kept.comments();
    if (mode === "headset") {
      await ev(() => { if (!window.__nswpTest.console.section) window.__nswpTest.controls.signal("show:forge"); });
      await page.waitForTimeout(800);
      check(name(when + ', "Send to an agent" is on the wrist and pressed'), await hand.press("Send to an agent"), { rows: (await rows()).filter(([i]) => i.startsWith("fg-comment")), menu: await ev(() => window.__nswpTest.console.describe()) });
    } else {
      check(name(when + ', "Send to an agent" is in sight'), !!(await until(() => row("to-agent").isVisible(), Boolean, 6000)), (await rows()).filter(([i]) => i.startsWith("fg-comment")));
      await press(row("to-agent")).catch(() => {});
    }
    const said = await until(() => label("fg-comment-sent"), (s) => s?.startsWith("Waiting in BitAgents"), 25000);
    check(name(when + ", it says that it waits in BitAgents"), said?.startsWith("Waiting in BitAgents"), said);
    const got = (await kept.comments()).filter((c) => !before.some((b) => b.id === c.id));
    check(name(when + ", BitAgents reads it: words, place and site"), got.length === 1 && got[0].text === words && got[0].site === origin && JSON.stringify(got[0]).length > 200, got);
    await picture(when.replace(/\W+/g, "-"));
  }
  try {
    await open();
    await comment("The path is too steep here");
    check(name("the comment is saved"), (await until(rows, (all) => all?.some(([, l]) => l.includes("too steep")), 6000))?.some(([, l]) => l.includes("too steep")), (await rows()).filter(([i]) => i.startsWith("fg-comment")));
    await send("The path is too steep here", "at once");
    await comment("A bridge over there");
    await until(rows, (all) => all?.some(([, l]) => l.includes("A bridge over there")), 6000);
    await page.waitForTimeout(800);
    await open();
    await until(rows, (all) => all?.some(([, l]) => l.includes("A bridge over there")), 6000);
    await send("A bridge over there", "after a reload");
    const { twice, count } = await ev(() => ({ twice: [...new Set(window.__twice)].filter((id) => /^(fg|forge)-/.test(id)), count: window.__rows }));
    check(name("none of the Forge's rows takes the place of another, of " + count + " in all"), count > 300 && !twice.length, twice);
    check(name("no page errors"), !errors.length, errors);
  } catch (e) {
    check(name("got to the end"), false, String(e.message ?? e).slice(0, 600));
    await picture("stopped");
  } finally {
    await ctx.close();
  }
}
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
try {
  for (const mode of modes) await visit(mode, browser);
} finally {
  await browser.close();
}
console.log(bad ? `forge-comment-to-agent: ${bad} FAILED` : "forge-comment-to-agent: all checks passed");
process.exit(bad ? 1 : 0);
