// The arch comes to a wrist the other hand reaches for (the owner, 2026-12-30: "if one arm gets close enough to activate the
// pointer for the other arms wrist arch, the arch should appear on the wrist. Regardless of if it was turned correctly";
// docs/backlog/arch-comes-to-a-pointing-hand.md). In the Grove as built, in a made-up Quest 3 (iwer):
//   A. The left forearm, held across the body, turned four ways round: the right hand comes near and points at it, and the arch is there; pressed,
//      the menu opens on that arm; the hand gone for three seconds, it is still there; the arm down, it is put away.
//      The arch and the menu are on a side of the arm the eyes can see each time, and the press moves nobody.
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

  /** Where the eyes were last seen: a press that goes past the menu steps the visitor somewhere else. */
  let eyes = [0, 0, 0];
  /**
   * A hand or controller from the eyes (right, up, ahead, in metres): pointing ahead, or `yaw` degrees to the right of it, rolled
   * so many degrees about its own ray; or toward a place in the room.
   */
  const place = async (side, from, { roll = 0, yaw = 0, toward = null } = {}) => {
    eyes = await ev(
      ({ side, from, roll, yaw, toward }) => {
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
        } else {
          const [ys, yc] = [Math.sin((-yaw * Math.PI) / 360), Math.cos((yaw * Math.PI) / 360)];
          const [rs, rc] = [Math.sin((roll * Math.PI) / 360), Math.cos((roll * Math.PI) / 360)];
          x.quaternion.set(ys * rs, ys * rc, yc * rs, yc * rc);
        }
        return [eyes.x, eyes.y, eyes.z];
      },
      { side, from, roll, yaw, toward },
    );
  };
  const seen = () =>
    ev(() => {
      const c = window.__nswpTest.console;
      const d = c.describe();
      const pad = c.boards().find((b) => b.boxes[0]?.id === "open")?.surface;
      const p = pad?.getWorldPosition(pad.position.clone());
      // How squarely the eyes see what lies on the arm (1 to 0): the open menu, or the arch.
      let top = c.group;
      while (top.parent) top = top.parent;
      let cam = null;
      top.traverse((o) => void (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top && (cam = o)));
      const on = d.open ? c.group : pad;
      const eye = cam.getWorldPosition(cam.position.clone());
      const squarely = on ? on.getWorldDirection(eye.clone()).dot(eye.clone().sub(on.getWorldPosition(eye.clone())).normalize()) : 0;
      return { open: d.open, mount: d.mount, arch: !!pad, at: p ? [p.x, p.y, p.z] : null, squarely: +squarely.toFixed(2), eyes: [eye.x, eye.y, eye.z] };
    });
  const shot = async (name) => {
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(shots, `${name}.png`) });
  };
  /** The same from the same eyes, turned to the arch and with a third of the view: how large and how clear it is, to be judged. */
  const close = async (name) => {
    const { at, eyes: from } = await seen();
    if (!at) return;
    const was = await ev(
      ([x, y, z]) => {
        const d = window.__xr;
        const was = { fovy: d.fovy, q: [d.quaternion.x, d.quaternion.y, d.quaternion.z, d.quaternion.w] };
        const [turn, tip] = [Math.atan2(-x, -z) / 2, Math.atan2(y, Math.hypot(x, z)) / 2];
        d.fovy = 0.5;
        d.quaternion.set(Math.cos(turn) * Math.sin(tip), Math.sin(turn) * Math.cos(tip), -Math.sin(turn) * Math.sin(tip), Math.cos(turn) * Math.cos(tip));
        return was;
      },
      at.map((n, i) => n - from[i]),
    );
    await shot(name);
    await ev(({ fovy, q }) => ((window.__xr.fovy = fovy), window.__xr.quaternion.set(...q)), was);
    await page.waitForTimeout(300);
  };
  // The left forearm across the body, as one holds it to be pointed at; the right hand beside the eyes.
  const LEFT = [0.1, -0.34, 0.4];
  const YAW = 70;
  const RIGHT = [0.22, -0.18, 0.12];
  await place("left", [-0.3, -0.8, 0.05]);
  /** About where the arch of an arm held at `from` is: the forearm runs back along the controller's own ray. */
  const wristOf = (from, yaw = YAW, back = 0.13) => [eyes[0] + from[0] - Math.sin((yaw * Math.PI) / 180) * back, eyes[1] + from[1], eyes[2] - from[2] + Math.cos((yaw * Math.PI) / 180) * back];
  const rest = () => place("right", [0.35, -0.75, 0.05]);
  const reach = (from = RIGHT, at = wristOf(LEFT)) => place("right", from, { toward: at });
  /** How far a press moved the visitor: nothing, or it went past the menu to the floor. */
  const moved = (a, b) => Math.hypot(a.eyes[0] - b.eyes[0], a.eyes[2] - b.eyes[2]);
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
  let count = 0;
  // Four that a turned wrist brings nothing in by itself, and one that it does.
  for (const roll of [0, 150, 300, 330, 90]) {
    await place("left", LEFT, { roll, yaw: YAW });
    await page.waitForTimeout(1500);
    const before = (await seen()).arch;
    if (!before) (unturned ??= roll), count++;
    console.log(`turned ${roll}: ${before ? "the wrist alone brings the arch" : "the wrist alone brings nothing"}`);
    await reach();
    check(`turned ${roll}: the arch is there for the hand`, !!(await until(async () => (await seen()).arch, 5000)), await seen());
    const there = await seen();
    // One that a turned wrist brought by itself lies as it always has: on one of the two broad sides.
    check(`turned ${roll}: and the eyes can see it`, before || there.squarely > 0.45, there);
    await shot(`turned-${roll}-1-reached-for`);
    if (!roll || roll === 150) await close(`turned-${roll}-1-close`);
    const opened = await pressArch();
    const s = await seen();
    check(`turned ${roll}: pressed, the menu is on that arm`, opened && s.mount === "wrist", s);
    check(`turned ${roll}: the menu can be seen too, and nobody was moved`, (before || s.squarely > 0.4) && moved(there, s) < 0.05, { there, s });
    await shot(`turned-${roll}-2-pressed`);
    await rest();
    await page.waitForTimeout(3000);
    check(`turned ${roll}: the hand gone for three seconds, it is still there`, (await seen()).open, await seen());
    await shot(`turned-${roll}-3-hand-gone`);
    if (!roll) await close("turned-0-3-close");
    check(`turned ${roll}: the arm down, it is put away`, await armDown(), await seen());
  }
  check("four of them brought nothing by themselves, or this proves less than it says", count === 4, count);
  const roll = unturned ?? 0;

  // ---- B. Past the wrist, from farther off.
  await place("left", LEFT, { roll, yaw: YAW });
  await reach([0.42, -0.1, 0.02], [eyes[0] - 0.6, eyes[1] - 0.2, eyes[2] - 2]);
  await page.waitForTimeout(1500);
  check("pointing past the wrist from farther off, nothing comes", !(await seen()).arch, await seen());
  await shot("past-the-wrist");
  await armDown();

  // ---- C. Two hands on a held thing.
  await ev(() => window.__nswpTest.holdOwn(true));
  // As on a rifle: the right hand behind, the left one under the front, its palm to the side, both pointing ahead.
  const REAR = [0.1, -0.22, 0.2];
  const FRONT = [0.06, -0.24, 0.5];
  const onIt = async () => {
    await place("left", FRONT);
    await place("right", REAR, { toward: wristOf(FRONT, 0) });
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
  /** The left wrist as its own joints say, and on up the forearm to where the arch goes: a bare hand's lies elsewhere on its ray. */
  const bareWrist = () =>
    ev((near) => {
      let top = window.__nswpTest.console.group;
      while (top.parent) top = top.parent;
      let best = null;
      top.traverse((o) => {
        const w = o.joints?.wrist;
        if (!w) return;
        const at = w.getWorldPosition(w.position.clone());
        const up = w.position.clone().set(0, 0, 1).applyQuaternion(w.getWorldQuaternion(w.quaternion.clone()));
        const far = at.distanceTo(at.clone().set(...near));
        if (!best || far < best.far) best = { far, at: at.addScaledVector(up, 0.08).toArray() };
      });
      return best?.at ?? null;
    }, [eyes[0] + LEFT[0], eyes[1] + LEFT[1], eyes[2] - LEFT[2]]);
  let bareRoll = null;
  for (const r of [0, 60, 150, 210, 300, 330]) {
    await rest();
    await place("left", LEFT, { roll: r, yaw: YAW });
    await page.waitForTimeout(1500);
    if ((await seen()).arch) {
      await armDown();
      continue;
    }
    bareRoll = r;
    break;
  }
  check("bare hands: a way round that brings nothing by itself", bareRoll !== null, bareRoll);
  await reach(RIGHT, (await bareWrist()) ?? wristOf(LEFT));
  check("bare hands: the arch is there for the hand", !!(await until(async () => (await seen()).arch, 5000)), await seen());
  await shot("bare-1-reached-for");
  await close("bare-1-close");
  const bareThere = await seen();
  check("bare hands: and the eyes can see it", bareThere.squarely > 0.45, bareThere);
  check("bare hands: a pinch on it opens the menu on that arm", (await pressArch()) && (await seen()).mount === "wrist", await seen());
  await rest();
  await page.waitForTimeout(3000);
  check("bare hands: the hand gone, it is still there", (await seen()).open, await seen());
  check("bare hands: nobody was moved", moved(bareThere, await seen()) < 0.05, { bareThere, now: await seen() });
  await shot("bare-2-hand-gone");
  await close("bare-2-close");
  check("no page errors", errors.length === 0, errors);
} finally {
  await browser.close();
}
console.log(fail.length ? `arch-to-a-pointing-hand: ${fail.length} failed: ${fail.join("; ")}` : "arch-to-a-pointing-hand: all ok");
process.exit(fail.length ? 1 : 0);
