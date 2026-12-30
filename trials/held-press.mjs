// A press means the key it began on (docs/backlog/a-press-means-the-key-it-began-on.md). In the Gallery, with two keys of
// the trial's own on the bar, each case holds a press while something changes, and counts what was carried out:
//   A. the menu's own key held down (a keyboard repeats it): the menu opens once, and stays;
//   B. a number key held down: its key of the bar is pressed once;
//   C. Enter held down on a key of the bar: once;
//   D. mouse, and finger on a phone: down on one key, held 1.6 s, and by then another stands there: neither is pressed;
//   E. the same, and the same key now means the opposite: not pressed;
//   F. the same, and only the count in its words has changed: pressed, once;
//   G. two fingers on a phone, the second elsewhere while the first one's key has changed: not pressed;
//   H. Space held on a row of the open menu that comes to mean the opposite: not pressed. (On the bar, with the menu
//      away, Space is a jump: packages/sdk/src/jump.ts);
//   J. Escape held down: it closes the menu once, and nothing of it reaches the world;
//   K. words with a space written into a box of the menu in one go, as a text expander does it, and Enter with them, before
//      the page had a turn of its own: sent, once;
//   I. a headset's trigger held on a row that comes to mean the opposite: not pressed; and one whose count changed: pressed.
// Each also has its plain press first, which must work, or the case would prove nothing.
//
// What is real: this checkout's build of the Gallery under its own content rules, its kit, a real Chrome with its own
// mouse, touch and keys. Made up: the headset (iwer). Sealed: nothing but this machine's own address resolves.
// Drawn without a graphics card, or with one: GPU=1.
// On kit 0.188, K is red. On the kit up to 0.187, A, B, C, D (a finger), E, the first of I and J are red: SHOWS=1 then ends with 0 all the same.
//
//   node scripts/build-sites.mjs gallery && npm run trial -- trials/held-press.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { GRAPHICS, openArmMenu, releaseRead, ROOT as NSWP, SEALED, SHOTS, siteRules, fulfill, SOFTWARE } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://gallery.test";
const SIGN_IN = "https://bitlogin.network";
const DIST = join(NSWP, "sites", "gallery", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary" };
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the Gallery first: node scripts/build-sites.mjs gallery");
mkdirSync(SHOTS, { recursive: true });
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");

const fail = [];
let total = 0;
const check = (name, ok, got) => {
  total++;
  if (!ok) fail.push(name);
  console.log(`${ok ? "ok" : "FAILED"}: ${name}${ok ? "" : ` ${JSON.stringify(got ?? null).slice(0, 500)}`}`);
};
const signerPage = `<!doctype html><meta charset="utf-8"><script>
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, ${JSON.stringify(WORLD)});
addEventListener("message", (e) => { const d = e.data; if (!d || d.nswp !== "nswp-signer") return; if (d.t === "state") say({ t: "state", ...(d.id ? { id: d.id } : {}), unlocked: false }); });
say({ t: "ready" });
</script>`;
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...(process.env.GPU === "1" ? GRAPHICS : SOFTWARE)] });
const timer = setTimeout(() => {
  console.error("held-press: out of time");
  process.exit(2);
}, 420000);
timer.unref();
const errors = [];

async function visit(form) {
  const phone = form === "phone";
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: phone ? { width: 844, height: 390 } : { width: 1200, height: 760 }, hasTouch: phone, isMobile: phone });
  if (form === "vr") await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem("nswp.console.found-arm", "1");
      localStorage.setItem("nswp:fps", "0");
    } catch {}
  });
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === SIGN_IN && url.pathname === "/signer/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: signerPage });
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`${form}: ${String(e).slice(0, 200)}`));
  const wait = (ms) => page.waitForTimeout(ms);
  const until = async (ask, ms = 15000) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await wait(100);
    }
  };
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  if (!(await until(() => page.evaluate(() => window.__nswpTest?.state?.ready === true), 60000))) throw new Error(`${form}: the Gallery didn't start: ${JSON.stringify(errors)}`);
  await wait(1500);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  /** The trial's own key on the bar, or its row: what it says, and every press on it kept in `window.__did`. */
  const key = (id, label, bar = true) =>
    ev(
      ({ id, label, bar }) => {
        // A tab of its own, so that its row is on the first page of it in a headset too.
        if (!window.__did) window.__nswpTest.controls.addSection({ id: "trial", label: "Trial", icon: "door" });
        window.__did ??= [];
        window.__nswpTest.controls.add({ id, section: "trial", icon: "door", label, ...(bar ? { hotbar: true } : {}), act: () => void window.__did.push(label) });
      },
      { id, label, bar },
    );
  const gone = (id) => ev((id) => window.__nswpTest.controls.remove(id), id);
  const did = () => ev(() => (window.__did ? window.__did.splice(0) : []));
  /** A key of the bar by its words: its middle, and its number. */
  const barKey = (label) =>
    ev((label) => {
      const hud = document.querySelector("nswp-hud");
      const b = [...hud.shadowRoot.querySelectorAll(".hotbar button")].find((n) => (n.getAttribute("aria-label") ?? n.textContent ?? "").includes(label));
      if (!b) return null;
      const r = b.getBoundingClientRect();
      const item = window.__nswpTest.controls.view().hotbar.find((i) => i.label === label);
      return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2, left: r.left, right: r.right, number: item?.key ?? null } : null;
    }, label);
  const shown = (label) => until(() => barKey(label), 8000);
  return { ctx, page, wait, until, ev, key, gone, did, barKey, shown };
}

/** Down with the mouse or a finger at a place; `up` lets go there. */
const pointer = async (v, form) => {
  if (form === "desk")
    return { down: async (at) => (await v.page.mouse.move(at.x, at.y), await v.page.mouse.down()), up: async () => v.page.mouse.up() };
  const cdp = await v.ctx.newCDPSession(v.page);
  const on = [];
  const say = (type) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: on.map((p) => ({ x: p.x, y: p.y, id: p.id })) });
  return {
    down: async (at, id = 1) => (on.push({ ...at, id }), await say("touchStart")),
    up: async (id = 1) => {
      on.splice(on.findIndex((p) => p.id === id), 1);
      await say(on.length ? "touchMove" : "touchEnd");
    },
  };
};
const HELD_MS = 1600;

try {
  for (const form of ["desk", "phone"]) {
    const v = await visit(form);
    const p = await pointer(v, form);
    const hand = form === "desk" ? "the mouse" : "a finger";
    await v.key("try-one", "Go inside");
    let at = await v.shown("Go inside");
    check(`${form}: the trial's own key is on the bar`, !!at, at);
    if (!at) continue;
    await p.down(at);
    await v.wait(80);
    await p.up();
    await v.wait(400);
    let done = await v.did();
    check(`${form}: a plain press with ${hand} works`, done.join() === "Go inside", done);

    // ---- D
    at = await v.barKey("Go inside");
    await p.down(at);
    await v.wait(200);
    await v.gone("try-one");
    await v.key("try-two", "Go beside");
    await v.wait(HELD_MS);
    const there = await v.barKey("Go beside");
    check(`${form}: D. another key has come under ${hand}`, !!there && there.left < at.x && at.x < there.right, { at, there });
    await v.page.screenshot({ path: join(SHOTS, `held-press-${form}-another.png`) });
    await p.up();
    await v.wait(500);
    done = await v.did();
    check(`${form}: D. held until another key stood there: neither is pressed`, done.length === 0, done);
    await v.gone("try-two");

    // ---- E, F
    for (const [which, from, to, wants] of [
      ["E. the same key now means the opposite: not pressed", "Join them", "Leave now", ""],
      ["F. only its count has changed: pressed, once", "Notes: 2 new", "Notes: 3 new", "Notes: 3 new"],
    ]) {
      await v.key("try-three", from);
      const on = await v.shown(from);
      await p.down(on);
      await v.wait(200);
      await v.key("try-three", to);
      await v.wait(HELD_MS);
      const now = await v.barKey(to);
      await p.up();
      await v.wait(500);
      done = await v.did();
      check(`${form}: ${which}`, !!now && now.left < on.x && on.x < now.right && done.join() === wants, { done, on, now });
      await v.gone("try-three");
      await v.wait(300);
    }

    if (form === "phone") {
      // ---- G
      await v.key("try-four", "Join them");
      const on = await v.shown("Join them");
      await p.down(on, 1);
      await v.wait(200);
      await v.key("try-four", "Leave now");
      await v.wait(HELD_MS);
      await p.down({ x: 420, y: 120 }, 2);
      await v.wait(100);
      await p.up(1);
      await v.wait(200);
      await p.up(2);
      await v.wait(500);
      done = await v.did();
      check("phone: G. with a second finger elsewhere, the first one's changed key isn't pressed", done.length === 0, done);
    } else {
      // ---- A
      const menuKey = await v.ev(() => window.__nswpTest.controls.view().keys.menu);
      await v.ev(() => {
        window.__menu = [];
        window.__nswpTest.controls.onSignal((name) => (name === "menuOpen" || name === "menuClose") && window.__menu.push(name));
      });
      await v.page.keyboard.down(menuKey);
      await v.page.keyboard.up(menuKey);
      await v.wait(400);
      const once = await v.ev(() => window.__menu.splice(0));
      await v.page.keyboard.down(menuKey);
      await v.page.keyboard.up(menuKey);
      await v.wait(400);
      const twice = await v.ev(() => window.__menu.splice(0));
      check("desk: A. the menu's key opens it, and closes it", once.join() === "menuOpen" && twice.join() === "menuClose", { menuKey, once, twice });
      for (let i = 0; i < 9; i++) await v.page.keyboard.down(menuKey), await v.wait(40);
      await v.page.keyboard.up(menuKey);
      await v.wait(400);
      const heldKey = await v.ev(() => window.__menu.splice(0));
      check("desk: A. held down, it opens the menu once", heldKey.join() === "menuOpen", heldKey);
      await v.ev(() => window.__nswpTest.hud.setOpen(false));
      await v.wait(400);

      // ---- B, C, H
      await v.key("try-five", "Go inside");
      const on = await v.shown("Go inside");
      check("desk: B. the key has a number", /^[1-9]$/.test(on?.number ?? ""), on);
      if (on?.number) {
        await v.page.keyboard.press(on.number);
        await v.wait(200);
        done = await v.did();
        check("desk: B. its number presses it", done.length === 1, done);
        for (let i = 0; i < 9; i++) await v.page.keyboard.down(on.number), await v.wait(40);
        await v.page.keyboard.up(on.number);
        await v.wait(300);
        done = await v.did();
        check("desk: B. held down, its number presses it once", done.length === 1, done);
      }
      const focus = () =>
        v.ev(() => {
          const b = [...document.querySelector("nswp-hud").shadowRoot.querySelectorAll(".hotbar button")].find((n) => /Go inside|Join them/.test(n.getAttribute("aria-label") ?? n.textContent ?? ""));
          b?.focus();
          return !!b && document.querySelector("nswp-hud").shadowRoot.activeElement === b;
        });
      const has = await focus();
      for (let i = 0; i < 9; i++) await v.page.keyboard.down("Enter"), await v.wait(40);
      await v.page.keyboard.up("Enter");
      await v.wait(300);
      done = await v.did();
      check("desk: C. Enter held down on the key presses it once", has && done.length === 1, { has, done });
      await v.gone("try-five");
      const row = () =>
        v.ev(() => {
          const root = document.querySelector("nswp-hud").shadowRoot;
          const b = root.querySelector('.sheet [data-row="try-six"]');
          b?.focus();
          return !!b && root.activeElement === b;
        });
      await v.key("try-six", "Join them", false);
      await v.ev(() => window.__nswpTest.hud.setOpen(true, "trial"));
      const hasToo = !!(await v.until(row, 8000));
      await v.page.keyboard.press(" ");
      await v.wait(300);
      const plain = await v.did();
      const again = await row();
      await v.page.keyboard.down(" ");
      await v.wait(200);
      await v.key("try-six", "Leave now", false);
      await v.wait(HELD_MS);
      await v.page.keyboard.up(" ");
      await v.wait(400);
      done = await v.did();
      check("desk: H. Space presses the row it is on", hasToo && plain.join() === "Join them", { hasToo, plain });
      check("desk: H. Space held while the row came to mean the opposite: not pressed", again && done.length === 0, { again, done });

      // ---- K
      await v.ev(() =>
        window.__nswpTest.controls.add({ id: "try-words", section: "trial", kind: "field", about: "search", does: "Search", label: "Search the songs", act: (typed) => void window.__did.push(typed) }),
      );
      const intoBox = () =>
        v.ev(() => {
          const root = document.querySelector("nswp-hud").shadowRoot;
          const box = [...root.querySelectorAll(".sheet form.field input")].find((n) => n.getAttribute("aria-label") === "Search the songs");
          box?.focus();
          return !!box && root.activeElement === box;
        });
      const inBox = !!(await v.until(intoBox, 8000));
      await v.page.keyboard.type("ab");
      await v.page.keyboard.press("Enter");
      await v.wait(400);
      done = await v.did();
      check("desk: K. a word and Enter are sent", inBox && done.join() === "ab", { inBox, done });
      const inAgain = await intoBox();
      // The page is kept busy while the keys are struck, so that they wait together, and what the page has put off until
      // its next turn comes after all of them. Which of the two came first is written down, and looked at.
      await v.ev(() => {
        window.__order = [];
        addEventListener("keyup", (e) => e.key === " " && setTimeout(() => window.__order.push("turn"), 0), true);
        addEventListener("keydown", (e) => e.key === "Enter" && window.__order.push("Enter"), true);
        setTimeout(() => {
          for (const end = performance.now() + 1200; performance.now() < end; );
        }, 0);
      });
      const keys = await v.ctx.newCDPSession(v.page);
      const strike = (key, code, vk, text) => [
        keys.send("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: vk, text }),
        keys.send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk }),
      ];
      await Promise.all([...strike("a", "KeyA", 65, "a"), ...strike(" ", "Space", 32, " "), ...strike("b", "KeyB", 66, "b"), ...strike("Enter", "Enter", 13, "\r")]);
      await v.wait(600);
      done = await v.did();
      const order = await v.ev(() => window.__order);
      check("desk: K. the page had no turn between the space and Enter", order.join() === "Enter,turn", order);
      check("desk: K. words with a space and Enter in one go are sent, once", inAgain && done.join() === "a b", { inAgain, done });
      await v.gone("try-words");

      // ---- J
      await v.ev(() => {
        window.__menu.splice(0);
        window.__escapes = 0;
        addEventListener("keydown", (e) => e.key === "Escape" && window.__escapes++);
      });
      for (let i = 0; i < 9; i++) await v.page.keyboard.down("Escape"), await v.wait(40);
      await v.page.keyboard.up("Escape");
      await v.wait(300);
      const closed = await v.ev(() => ({ menu: window.__menu.splice(0), world: window.__escapes }));
      check("desk: J. Escape held down closes the menu once, and the world hears none of it", closed.menu.join() === "menuClose" && closed.world === 0, closed);
    }
    await v.ctx.close();
  }

  // ---- I
  const v = await visit("vr");
  await v.ev(() => window.__nswpTest.hud.setOpen(true, "look"));
  const enter = v.page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
  await v.until(() => enter.isVisible(), 10000);
  const vr = await enter.boundingBox({ timeout: 5000 }).catch(() => null);
  if (vr) await v.page.mouse.click(vr.x + vr.width / 2, vr.y + vr.height / 2);
  check("vr: a real press starts a session", !!(await v.until(() => v.ev(() => window.__nswpTest.state.xr === "presenting"), 30000)), null);
  await v.wait(1500);
  await v.ev(() => window.__nswpTest.console.setOpen(false));
  await v.key("try-vr", "Join them");
  const onArm = await openArmMenu(v.page);
  await v.ev(() => window.__nswpTest.controls.signal("show:trial"));
  const tab = await v.until(() => v.ev(() => { const d = window.__nswpTest.console.describe(); return d.open && d.section === "trial" ? d.mount : null; }), 4000);
  check("vr: the menu is on the arm, on the trial's own tab", tab === "wrist", { tab, onArm });
  /** The right hand 30 cm before a place on the menu, its ray on it. */
  const pointAt = (label) =>
    v.ev((label) => {
      const c = window.__nswpTest.console;
      const to = c.sheet.whereIs(label);
      if (!to) return null;
      let top = c.group;
      while (top.parent) top = top.parent;
      let cam = null;
      top.traverse((o) => {
        if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o;
      });
      const rig = cam.parent;
      rig.updateMatrixWorld(true);
      const eyes = cam.getWorldPosition(cam.position.clone());
      const target = eyes.clone().set(...to);
      const p = rig.worldToLocal(target.clone().lerp(eyes, 0.6).add(eyes.clone().set(0.08, -0.03, 0)));
      const d = rig.worldToLocal(target.clone()).sub(p).normalize();
      const w = 1 - d.z;
      const n = Math.hypot(d.y, -d.x, w) || 1;
      const r = window.__xr.controllers.right;
      r.position.set(p.x, p.y, p.z);
      r.quaternion.set(d.y / n, -d.x / n, 0, w / n);
      return to;
    }, label);
  const pull = () => v.ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
  const down = async (label) => {
    const at = await v.until(() => pointAt(label), 6000);
    // Longer than a hand counts as moving, and than a fresh row waits before it can be pressed.
    await v.wait(1200);
    await pull();
    await v.wait(250);
    return at;
  };
  await v.did();
  const plainAt = await down("Join them");
  await releaseRead(v.page);
  await v.wait(600);
  let done = await v.did();
  check("vr: I. a plain press with the trigger works", done.join() === "Join them", { plainAt, done });
  for (const [which, from, to, wants] of [
    ["the row now means the opposite: not pressed", "Join them", "Leave now", ""],
    ["only its count has changed: pressed, once", "Notes: 2 new", "Notes: 3 new", "Notes: 3 new"],
  ]) {
    await v.key("try-vr", from);
    await v.wait(400);
    await down(from);
    await v.key("try-vr", to);
    await v.wait(500);
    const now = await pointAt(to);
    await v.wait(200);
    await v.page.screenshot({ path: join(SHOTS, `held-press-vr-${wants ? "count" : "opposite"}.png`) });
    await releaseRead(v.page);
    await v.wait(600);
    done = await v.did();
    check(`vr: I. ${which}`, !!now && done.join() === wants, { now, done });
  }
  check("no page errors", errors.length === 0, errors);
  await v.ctx.close();
} catch (e) {
  check("the trial ran to its end", false, String(e?.stack ?? e).slice(0, 600));
}
await browser.close();
console.log(`\nheld-press: ${total - fail.length} of ${total} passed`);
if (fail.length) console.log(`failed: ${fail.join(" | ")}`);
process.exit(fail.length && process.env.SHOWS !== "1" ? 1 : 0);
