// The arch comes to a wrist the other hand reaches for (the owner, 2026-12-30: "if one arm gets close enough to activate the
// pointer for the other arms wrist arch, the arch should appear on the wrist. Regardless of if it was turned correctly";
// docs/backlog/arch-comes-to-a-pointing-hand.md). In the Grove as built, in a made-up Quest 3 (iwer):
//   A. The left forearm turned four ways round: the right hand comes near and points at it, and the arch is there; pressed,
//      the menu opens on that arm; the hand gone for three seconds, it is still there; the arm down, it is put away.
//   B. From farther off, pointing past that wrist: nothing comes.
//   C. A block held in the right hand as a rifle is (`presence.holdOwn`), the left hand under its front, each pointing at the
//      other's wrist: nothing comes. The block let go, with the same two hands: the arch is there.
//   D. The same reach with bare hands.
// Real: this checkout's Grove under its own content rules, the kit, a real Chrome. Made up: the headset, its controllers and
// hands. Sealed: nothing but this machine's own address resolves. Pictures go to SHOTS/arch-to-a-pointing-hand (never committed).
//
//   node scripts/build-sites.mjs grove && npm run trial -- trials/arch-to-a-pointing-hand.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SEALED, SHOTS, SOFTWARE, siteRules, fulfill } from "./lib.mjs";

setTimeout(() => {
  console.error("arch-to-a-pointing-hand: gave up after 8 minutes");
  process.exit(2);
}, 8 * 60_000).unref();
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const WORLD = "https://grove.test";
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the Grove first: node scripts/build-sites.mjs grove");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const shots = join(SHOTS, "arch-to-a-pointing-hand");
mkdirSync(shots, { recursive: true });

const fail = [];
const check = (name, ok, got) => {
  if (!ok) fail.push(name);
  console.log(`${ok ? "ok" : "FAILED"}: ${name}${ok ? "" : ` ${JSON.stringify(got ?? null)}`}`);
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...SOFTWARE] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 800 } });
  await ctx.addInitScript(
    `${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true }); window.__nswpTrial = { gate: true }; try { localStorage.setItem("nswp.console.found-arm", "1"); } catch {}`,
  );
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => m.type() === "error" && (m.text().includes("[nswp]") || /^(TypeError|ReferenceError|RangeError|Error):/.test(m.text())) && errors.push(m.text().slice(0, 300)));
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const until = async (ask, ms = 15000) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await page.waitForTimeout(100);
    }
  };
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 60000);
  const enter = page.locator("nswp-hud").getByRole("button", { name: /^(Enter )?VR\b/ }).first();
  await until(() => enter.isVisible(), 10000);
  const box = await enter.boundingBox();
  if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  if (!(await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000))) throw new Error(`no session: ${JSON.stringify(errors)}`);
  // Look a little down, as at one's own hands.
  await ev(() => window.__xr.quaternion.set(-Math.sin(0.22), 0, 0, Math.cos(0.22)));

  /** A hand or controller from the eyes (right, up, ahead, in metres): rolled so many degrees about its own ray, or toward a place in the room. */
  const place = (side, from, { roll = 0, toward = null } = {}) =>
    ev(
      ({ side, from, roll, toward }) => {
        let top = window.__nswpTest.console.group;
        while (top.parent) top = top.parent;
        let cam = null;
        top.traverse((o) => void (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top && (cam = o)));
        const rig = cam.parent;
        rig.updateMatrixWorld(true);
        const eyes = cam.getWorldPosition(cam.position.clone());
        const p = rig.worldToLocal(eyes.clone().set(eyes.x + from[0], eyes.y + from[1], eyes.z - from[2]));
        const x = window.__xr.primaryInputMode === "hand" ? window.__xr.hands[side] : window.__xr.controllers[side];
        x.position.set(p.x, p.y, p.z);
        if (toward) {
          const d = rig.worldToLocal(eyes.clone().set(...toward)).sub(p).normalize();
          const w = 1 - d.z;
          const n = Math.hypot(d.y, -d.x, w) || 1;
          x.quaternion.set(d.y / n, -d.x / n, 0, w / n);
        } else x.quaternion.set(0, 0, Math.sin((roll * Math.PI) / 360), Math.cos((roll * Math.PI) / 360));
        return [eyes.x, eyes.y, eyes.z];
      },
      { side, from, roll, toward },
    );
  const seen = () =>
    ev(() => {
      const c = window.__nswpTest.console;
      const d = c.describe();
      const pad = c.boards().find((b) => b.boxes[0]?.id === "open")?.surface;
      const p = pad?.getWorldPosition(pad.position.clone());
      return { open: d.open, mount: d.mount, arch: !!pad, at: p ? [p.x, p.y, p.z] : null };
    });
  const shot = async (name) => {
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(shots, `${name}.png`) });
  };
  const LEFT = [-0.07, -0.24, 0.42];
  const RIGHT = [0.13, -0.16, 0.24];
  const eyes = await place("left", [-0.3, -0.8, 0.05]);
  /** About where the arch of an arm held at `from` is: the forearm runs back along the controller's own ray. */
  const wristOf = (from, back = 0.13) => [eyes[0] + from[0], eyes[1] + from[1], eyes[2] - from[2] + back];
  const rest = () => place("right", [0.35, -0.75, 0.05]);
  const reach = (from = RIGHT, at = wristOf(LEFT)) => place("right", from, { toward: at });
  const pull = (on) => ev((v) => (window.__xr.primaryInputMode === "hand" ? window.__xr.hands.right.updatePinchValue(v) : window.__xr.controllers.right.updateButtonValue("trigger", v)), on ? 1 : 0);
  /** Point right at the arch and press it. */
  const pressArch = async () => {
    const { at } = await seen();
    if (!at) return false;
    await reach(RIGHT, at);
    await page.waitForTimeout(400);
    await pull(true);
    await page.waitForTimeout(400);
    await pull(false);
    return !!(await until(async () => (await seen()).open, 5000));
  };
  const armDown = async () => {
    await place("left", [-0.3, -0.8, 0.05]);
    await rest();
    return !!(await until(async () => { const s = await seen(); return !s.open && !s.arch; }, 6000));
  };
  await rest();
  check("both hands down: no arch and no menu", await armDown(), await seen());

  // ---- A. Four ways round.
  let unturned = null;
  for (const roll of [0, 90, 180, 270]) {
    await place("left", LEFT, { roll });
    await page.waitForTimeout(1500);
    const before = (await seen()).arch;
    if (!before) unturned ??= roll;
    console.log(`turned ${roll}: ${before ? "the wrist alone brings the arch" : "the wrist alone brings nothing"}`);
    await reach();
    check(`turned ${roll}: the arch is there for the hand`, !!(await until(async () => (await seen()).arch, 5000)), await seen());
    await shot(`turned-${roll}-1-reached-for`);
    const opened = await pressArch();
    const s = await seen();
    check(`turned ${roll}: pressed, the menu is on that arm`, opened && s.mount === "wrist", s);
    await shot(`turned-${roll}-2-pressed`);
    await rest();
    await page.waitForTimeout(3000);
    check(`turned ${roll}: the hand gone for three seconds, it is still there`, (await seen()).open, await seen());
    await shot(`turned-${roll}-3-hand-gone`);
    check(`turned ${roll}: the arm down, it is put away`, await armDown(), await seen());
  }
  check("at least one of the four brought nothing by itself, or this proves nothing", unturned !== null, unturned);
  const roll = unturned ?? 0;

  // ---- B. Past the wrist, from farther off.
  await place("left", LEFT, { roll });
  await reach([0.42, -0.1, 0.02]);
  await page.waitForTimeout(1500);
  check("pointing past the wrist from farther off, nothing comes", !(await seen()).arch, await seen());
  await shot("past-the-wrist");
  await armDown();

  // ---- C. Two hands on a held thing.
  await ev(() => window.__nswpTest.holdOwn(true));
  const REAR = [0.08, -0.22, 0.24];
  const FRONT = [0.02, -0.24, 0.46];
  const onIt = async () => {
    await place("right", REAR, { toward: wristOf(FRONT) });
    await place("left", FRONT, { roll });
  };
  await onIt();
  check("the block is in the right hand", !!(await until(() => ev(() => window.__nswpTest.ownThing()?.inPalm && window.__nswpTest.ownThing().side === "right"), 10000)));
  let came = false;
  for (let i = 0; i < 20; i++) {
    came ||= (await seen()).arch;
    await page.waitForTimeout(100);
  }
  check("two hands on it, one pointing along the other's wrist: no arch in two seconds", !came, await seen());
  await shot("two-hands-on-it");
  await ev(() => window.__nswpTest.holdOwn(false));
  check("the same two hands with nothing in them: the arch is there", !!(await until(async () => (await seen()).arch, 5000)), await seen());
  await shot("the-same-hands-empty");
  await armDown();

  // ---- D. Bare hands.
  await ev(() => void (window.__xr.primaryInputMode = "hand"));
  const bare = await until(() => ev(() => { const s = [...(window.__xr.activeInputs ?? [])]; return s.length === 2 || window.__xr.primaryInputMode === "hand"; }), 5000);
  check("over to bare hands", !!bare);
  await page.waitForTimeout(1500);
  await armDown();
  let bareRoll = null;
  for (const r of [0, 90, 180, 270]) {
    await rest();
    await place("left", LEFT, { roll: r });
    await page.waitForTimeout(1500);
    if ((await seen()).arch) {
      await armDown();
      continue;
    }
    bareRoll = r;
    break;
  }
  check("bare hands: a way round that brings nothing by itself", bareRoll !== null, bareRoll);
  await reach();
  check("bare hands: the arch is there for the hand", !!(await until(async () => (await seen()).arch, 5000)), await seen());
  await shot("bare-1-reached-for");
  check("bare hands: a pinch on it opens the menu on that arm", (await pressArch()) && (await seen()).mount === "wrist", await seen());
  await rest();
  await page.waitForTimeout(3000);
  check("bare hands: the hand gone, it is still there", (await seen()).open, await seen());
  await shot("bare-2-hand-gone");
  check("no page errors", errors.length === 0, errors);
} finally {
  await browser.close();
}
console.log(fail.length ? `arch-to-a-pointing-hand: ${fail.length} failed: ${fail.join("; ")}` : "arch-to-a-pointing-hand: all ok");
process.exit(fail.length ? 1 : 0);
