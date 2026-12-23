// Where the arch and the menu on the arm sit (docs/backlog/headset-menu-on-the-arm.md, "Where it sits, from the
// owner's Quest"), in the Gallery, in a made-up Quest 3 (iwer), whose controllers are the Touch Plus of the Quest 3 and
// 3S. The grip is worked out here on its own, from where the controller's ray is and Meta's grip offset for the Touch
// Plus (as iwer carries it), not read from the kit, and the forearm from the grip, so the kit's sums aren't checked
// against themselves. Everything is measured from the forearm and the wrist, never from the eyes, except which face
// and which edge of the forearm is the one seen. What should hold (the owner, 2026-12-11: "it should be aligned with
// the arm. Not angled to the face"; and his drawings):
//   A. The left hand held out as one holds a controller, palm in: nothing of the menu shows.
//   B. Turned palm up: the arch comes onto the forearm, a watch face 7 to 9 cm up it from the wrist (as the owner set it by hand, 2026-12-21), flat on the
//      face of it seen (the inside, palm up), its normal within 3° of the forearm's own. Where the kit put it before
//      2026-12-11 (10 cm along the grip's z) is off the forearm, beside it.
//   B2. Held thumb up with the back of the hand seen (his drawing): the arch shows, flat on the back of the wrist.
//   C. The other hand's trigger on it: BitPortal's menu, lying flat beside the forearm in its plane: its normal within
//      3° of the forearm's, its lower edge along the forearm (within 3°), the middle of that edge 9 to 11.5 cm up the
//      forearm from the wrist, beside it (2 to 3 cm off its middle, in its plane) and 2.5 to 4 cm out from its
//      middle on the face seen, about as high as the arch (the owner's hand, 2026-12-22), at 0.26 of its floating size: about the forearm's length. The trigger is pulled 2 cm off the arch's middle,
//      past its drawn edge, on the world's tile's side: what can be pressed is larger than what is drawn, and between
//      the two the nearer has it.
//   D. The forearm turned across the body to read it, the inside of the wrist to the eyes: the menu stays open, flat
//      on that face, beside the edge seen uppermost, its words upright and running toward the hand.
//   E. A watch checked, the back of the wrist up: the menu moves to the back, flat on it, beside its far edge, upright.
// Pictures go to SHOTS (arm-place-*.png). What is real: this checkout's build of the Gallery under its own content
// rules, its kit, a real Chrome. Made up: the headset and its hands (iwer), and the world's tile. Sealed: nothing but
// this machine's own address resolves.
//
//   node scripts/build-sites.mjs gallery && npm run trial -- trials/arm-place.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SEALED, SHOTS, siteRules, fulfill, releaseRead, headsetFrames } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const THREE = await import(`${NSWP}/node_modules/three/build/three.module.js`);
/** A ray's turn in the room from its yaw, pitch and roll, in degrees: as arm-up.test.ts makes them. */
const rayTurn = (yaw, pitch, roll) => new THREE.Quaternion().setFromEuler(new THREE.Euler((pitch * Math.PI) / 180, (yaw * Math.PI) / 180, (roll * Math.PI) / 180, "YXZ")).toArray();

const WORLD = "https://gallery.test";
const SIGN_IN = "https://bitlogin.network";
const DIST = join(NSWP, "sites", "gallery", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".mp3": "audio/mpeg", ".wasm": "application/wasm", ".webp": "image/webp", ".jpg": "image/jpeg", ".ktx2": "image/ktx2", ".hdr": "application/octet-stream", ".woff2": "font/woff2" };
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the Gallery first: node scripts/build-sites.mjs gallery");
mkdirSync(SHOTS, { recursive: true });
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
  console.log(`${ok ? "ok" : "FAILED"}: ${name}${ok ? "" : ` ${JSON.stringify(got)}`}`);
};
const signerPage = `<!doctype html><meta charset="utf-8"><script>
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, ${JSON.stringify(WORLD)});
addEventListener("message", (e) => { const d = e.data; if (!d || d.nswp !== "nswp-signer") return; if (d.t === "state") say({ t: "state", ...(d.id ? { id: d.id } : {}), unlocked: false }); });
say({ t: "ready" });
</script>`;

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist"] });
const timer = setTimeout(() => {
  console.error("arm-place: out of time");
  process.exit(2);
}, 240000);
timer.unref();
const errors = [];
const elsewhere = new Set();

try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === SIGN_IN && url.pathname === "/signer/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: signerPage });
    if (url.origin !== WORLD) {
      elsewhere.add(url.origin);
      return route.abort();
    }
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const until = async (ask, ms = 15000) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await page.waitForTimeout(100);
    }
  };
  const shot = (name) => page.screenshot({ path: join(SHOTS, `arm-place-${name}.png`) });
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  if (!(await until(() => page.evaluate(() => window.__nswpTest?.state?.ready === true), 60000))) throw new Error(`the Gallery didn't start: ${JSON.stringify(errors)}`);
  await page.evaluate(() => {
    const c = window.__nswpTest.controls;
    c.addSection({ id: "loadout", label: "Loadout", icon: "bag" });
    c.add({ id: "rifle", section: "loadout", icon: "check", label: "Rifle", act: () => {} });
    c.worldMenu({ name: "The Range", icon: "trophy", tabs: ["loadout"] });
  });

  // Into the headset by a real press.
  await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "look"));
  const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
  await until(() => enter.isVisible(), 10000);
  const vr = await enter.boundingBox({ timeout: 5000 }).catch(() => null);
  if (vr) await page.mouse.click(vr.x + vr.width / 2, vr.y + vr.height / 2);
  check("a real press starts a session in the made-up headset", !!(await until(() => page.evaluate(() => window.__nswpTest.state.xr === "presenting"), 30000)), null);
  await page.waitForTimeout(800);
  const described = () => page.evaluate(() => window.__nswpTest.console.describe());

  // Looking down at the forearm, as one does: the head tipped 30 degrees; the right hand down at the side.
  await page.evaluate(() => {
    window.__xr.quaternion.set(-Math.sin(Math.PI / 12), 0, 0, Math.cos(Math.PI / 12));
    const r = window.__xr.controllers.right;
    r.position.set(0.25, 0.9, -0.2);
    r.quaternion.set(0, 0, 0, 1);
  });

  /**
   * The left controller's ray placed from the eyes (`from`, metres: right, up, ahead) and turned by `turn` (a
   * quaternion in the room); then, in the room: the eyes, the grip worked out from the ray (Meta's Touch Plus grip
   * offset), the forearm from the grip, and what the kit drew: the arch, the world's tile and the menu.
   */
  // Then headset frames, so what is measured next was placed for this pose: measured at once, B2 compared the new
  // wrist with the arch where the palm-up pose had put it, in about half the runs (2026-12-16; the trial's, not the kit's).
  const pose = (from, turn) =>
    page.evaluate(
      ({ from, turn }) => {
        const c = window.__nswpTest.console;
        let top = c.group;
        while (top.parent) top = top.parent;
        let cam = null;
        top.traverse((o) => {
          if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o;
        });
        const rig = cam.parent;
        rig.updateMatrixWorld(true);
        const eyes = cam.getWorldPosition(cam.position.clone());
        const at = rig.worldToLocal(eyes.clone().set(eyes.x + from[0], eyes.y + from[1], eyes.z - from[2]));
        const ctl = window.__xr.controllers.left;
        ctl.position.set(at.x, at.y, at.z);
        ctl.quaternion.set(...turn);
      },
      { from, turn },
    ).then(() => headsetFrames(page));
  const measure = () =>
    page.evaluate(() => {
      const c = window.__nswpTest.console;
      let top = c.group;
      while (top.parent) top = top.parent;
      let cam = null;
      top.traverse((o) => {
        if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o;
      });
      const rig = cam.parent;
      top.updateMatrixWorld(true);
      const eyes = cam.getWorldPosition(cam.position.clone());
      const ctl = window.__xr.controllers.left;
      const M = rig.matrixWorld.constructor;
      // The ray in the room, and the grip from it: Meta's offset for the Touch Plus, left (iwer, meta-quest-touch-plus).
      // iwer's own vector and quaternion, as three's.
      const p = eyes.clone().set(ctl.position.x, ctl.position.y, ctl.position.z);
      const q = top.quaternion.clone().set(ctl.quaternion.x, ctl.quaternion.y, ctl.quaternion.z, ctl.quaternion.w);
      const ray = new M().compose(p, q, eyes.clone().set(1, 1, 1)).premultiply(rig.matrixWorld);
      const grip = ray.clone().multiply(new M().fromArray([0.9925461411476135, 1.0736208366779465e-8, -0.12186933308839798, 0, 0.08617459982633591, 0.70710688829422, 0.7018360495567322, 0, 0.08617466688156128, -0.7071067094802856, 0.7018362283706665, 0, -0.003979803062975407, -0.015857873484492302, 0.04964183, 1]));
      const x = eyes.clone();
      const y = eyes.clone();
      const z = eyes.clone();
      grip.extractBasis(x, y, z);
      const back = eyes.clone();
      ray.extractBasis(eyes.clone(), eyes.clone(), back);
      const gripAt = eyes.clone().setFromMatrixPosition(grip);
      const found = (name) => {
        let o = null;
        c.group.traverse((n) => {
          if (n.name === name && n.visible) o = n;
        });
        if (!o) return null;
        const q = o.getWorldQuaternion(top.quaternion.clone());
        return { at: o.getWorldPosition(eyes.clone()).toArray(), face: eyes.clone().set(0, 0, 1).applyQuaternion(q).toArray() };
      };
      const g = c.group;
      const gq = g.getWorldQuaternion(top.quaternion.clone());
      // The menu's lower edge, middle: the lowest of its sheet's parts (the sheet, the bar, the chat), in the room.
      const sheet = g.getObjectByName("nswp-menu-sheet");
      let low = 0;
      for (const part of sheet?.children ?? []) {
        if (!part.visible || !part.geometry) continue;
        part.geometry.computeBoundingBox();
        const b = part.geometry.boundingBox.clone().applyMatrix4(part.matrix).applyMatrix4(sheet.matrix);
        low = Math.min(low, b.min.y);
      }
      const lower = g.localToWorld(eyes.clone().set(0, low, 0)).toArray();
      return {
        eyes: eyes.toArray(),
        facing: cam.getWorldDirection(eyes.clone()).toArray(),
        grip: { at: gripAt.toArray(), x: x.normalize().toArray(), y: y.normalize().toArray(), z: z.normalize().toArray() },
        forearm: back.normalize().toArray(),
        arch: found("nswp-arch"),
        world: found("nswp-world-tile"),
        menu: { lower, at: g.getWorldPosition(eyes.clone()).toArray(), right: eyes.clone().set(1, 0, 0).applyQuaternion(gq).toArray(), up: eyes.clone().set(0, 1, 0).applyQuaternion(gq).toArray(), face: eyes.clone().set(0, 0, 1).applyQuaternion(gq).toArray(), scale: g.scale.x },
      };
    });
  const v = {
    add: (...vs) => vs.reduce((p, q) => p.map((n, i) => n + q[i]), [0, 0, 0]),
    by: (a, k) => a.map((n) => n * k),
    sub: (a, b) => a.map((n, i) => n - b[i]),
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    len: (a) => Math.hypot(...a),
  };
  v.unit = (a) => v.by(a, 1 / (v.len(a) || 1));
  v.deg = (a, b) => (Math.acos(Math.max(-1, Math.min(1, v.dot(v.unit(a), v.unit(b))))) * 180) / Math.PI;
  /**
   * The forearm, from the grip as worked out here: the wrist, the way up it (the ray's +z, which Meta lines up with
   * it), and its face seen, square to it: the palm's way or the back's, whichever is toward the eyes.
   */
  const forearmOf = (m) => {
    const { at, x, y, z } = m.grip;
    const wrist = v.add(at, v.by(x, -0.021), v.by(y, 0.0335), v.by(z, 0.0335));
    const up = m.forearm;
    const palm = v.unit(v.sub(x, v.by(up, v.dot(x, up))));
    const toEyes = v.unit(v.sub(m.eyes, wrist));
    const inside = v.dot(palm, toEyes) >= 0;
    return { wrist, up, palm, face: inside ? palm : v.by(palm, -1), inside };
  };
  const r3 = (a) => a?.map((n) => Math.round(n * 1000) / 1000);
  /** How far a drawn thing's normal is from the forearm's own (either face), and whether it is on the inside. */
  const flatOn = (f, normal) => ({ fromPlane: Math.min(v.deg(normal, f.palm), v.deg(normal, v.by(f.palm, -1))), onInside: v.dot(normal, f.palm) > 0 });
  /** Where the arch is on the forearm, and where the kit put it before 2026-12-11 (the grip's z, 10 cm; 3.5 cm off the palm). */
  const archFacts = (m) => {
    const f = forearmOf(m);
    const rel = v.sub(m.arch.at, f.wrist);
    const upIt = v.dot(rel, f.up);
    const offIt = v.sub(rel, v.by(f.up, upIt));
    const before = v.add(m.grip.at, v.by(m.grip.z, 0.1), v.by(m.grip.x, 0.035));
    const relBefore = v.sub(before, f.wrist);
    const beforeOff = v.sub(relBefore, v.by(f.up, v.dot(relBefore, f.up)));
    return { arch: r3(m.arch.at), wrist: r3(f.wrist), upIt, offIt: v.len(offIt), onFaceSeen: v.dot(offIt, f.face), beforeOffIt: v.len(beforeOff), faceSeen: f.inside ? "inside" : "back", ...flatOn(f, m.arch.face) };
  };
  /** Where the open menu lies against the forearm. */
  const menuFacts = (m) => {
    const f = forearmOf(m);
    const rel = v.sub(m.menu.lower, f.wrist);
    const upIt = v.dot(rel, f.up);
    const across = v.sub(rel, v.by(f.up, upIt));
    const offFace = v.dot(across, f.face);
    const beside = v.len(v.sub(across, v.by(f.face, offFace)));
    const sight = v.unit(v.sub(m.menu.lower, m.eyes));
    const seenUp = v.unit(v.sub([0, 1, 0], v.by(sight, sight[1])));
    return {
      ...flatOn(f, m.menu.face),
      faceSeen: f.inside ? "inside" : "back",
      onFaceSeen: v.dot(m.menu.face, f.face) > 0,
      alongForearm: Math.min(v.deg(m.menu.right, f.up), v.deg(m.menu.right, v.by(f.up, -1))),
      upIt,
      beside,
      offFace,
      upSeen: v.dot(m.menu.up, seenUp),
      towardHand: -v.dot(m.menu.right, f.up),
      scale: m.menu.scale,
    };
  };

  // ---- A. Held out as a controller is held, palm in: nothing shows.
  const ahead = [-0.06, -0.3, 0.32];
  await pose(ahead, [0, 0, 0, 1]);
  await page.waitForTimeout(1200);
  const a = await described();
  check("A. the left hand held out as a controller is held, palm in: nothing of the menu shows", a.buttons.length === 0 && !a.open, a);

  // ---- B. Palm up: the arch a watch face on the forearm, flat on the face seen.
  const palmUp = [0, 0, Math.SQRT1_2, Math.SQRT1_2];
  await pose(ahead, palmUp);
  const b = await until(async () => {
    const d = await described();
    return d.arm === "left" && d.buttons.includes("Menu") ? d : null;
  }, 5000);
  check("B. turned palm up: the arch and the world's tile show on the left forearm", !!b, await described());
  await page.waitForTimeout(400);
  const mb = await measure();
  if (mb.arch) {
    const facts = archFacts(mb);
    console.log("arch, palm up:", JSON.stringify(facts));
    check("B. the arch is 7 to 9 cm up the forearm from the wrist, within 6 cm of its middle", facts.upIt > 0.07 && facts.upIt < 0.09 && facts.offIt < 0.06, facts);
    check("B. it lies flat on the face seen (the inside, palm up): its normal within 3° of the forearm's", facts.fromPlane < 3 && facts.onInside && facts.faceSeen === "inside" && facts.onFaceSeen > 0.02, facts);
    check("B. where the kit put it before 2026-12-11 is off the forearm, beside it", facts.beforeOffIt > 0.06, facts);
  } else check("B. the arch is drawn", false, mb);
  await shot("arch");

  // ---- B2. Thumb up, the back of the hand seen (his drawing): the hand right of the eyes, the forearm down to the
  // left, the ray turned 30° left, 15° up and rolled 45°.
  await pose([0.15, -0.3, 0.3], rayTurn(-30, 15, -45));
  const b2 = await until(async () => {
    const d = await described();
    const m = d.arm === "left" ? await measure() : null;
    return m?.arch && archFacts(m).faceSeen === "back" && !archFacts(m).onInside ? m : null;
  }, 5000);
  if (b2) {
    const facts = archFacts(b2);
    console.log("arch, thumb up:", JSON.stringify(facts));
    check("B2. thumb up, the back of the hand seen: the arch shows, flat on the back of the wrist (within 3°)", facts.fromPlane < 3 && !facts.onInside && facts.upIt > 0.07 && facts.upIt < 0.09 && facts.onFaceSeen > 0.02, facts);
  } else check("B2. thumb up, the back of the hand seen: the arch shows on the back of the wrist", false, { described: await described(), measured: await measure().then((m) => (m.arch ? archFacts(m) : m)) });
  await shot("arch-thumb-up");
  await pose(ahead, palmUp);
  await page.waitForTimeout(800);
  const mb2 = await measure();

  /** Point the right controller at a place in the room, from beside the eyes, and pull its trigger. */
  const pressAt = async (target) => {
    await page.evaluate((target) => {
      const c = window.__nswpTest.console;
      let top = c.group;
      while (top.parent) top = top.parent;
      let cam = null;
      top.traverse((o) => {
        if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o;
      });
      const rig = cam.parent;
      rig.updateMatrixWorld(true);
      const eyes = cam.getWorldPosition(cam.position.clone());
      const from = eyes.clone().set(eyes.x + 0.2, eyes.y - 0.2, eyes.z - 0.1);
      const p = rig.worldToLocal(from.clone());
      const q = rig.worldToLocal(eyes.clone().set(...target));
      const d = q.clone().sub(p).normalize();
      const w = 1 - d.z;
      const n = Math.hypot(d.y, -d.x, 0, w) || 1;
      const ctl = window.__xr.controllers.right;
      ctl.position.set(p.x, p.y, p.z);
      ctl.quaternion.set(d.y / n, -d.x / n, 0, w / n);
    }, target);
    await page.waitForTimeout(300);
    await page.evaluate(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
    await page.waitForTimeout(150);
    await releaseRead(page);
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      const r = window.__xr.controllers.right;
      r.position.set(0.25, 0.9, -0.2);
      r.quaternion.set(0, 0, 0, 1);
    });
  };

  // ---- C. The menu opened there: flat beside the forearm, in its plane.
  // 2 cm toward the elbow: off the drawn arch (1.55 cm), where the world's tile's own pressed area begins too.
  if (mb2.arch) await pressAt(v.add(mb2.arch.at, v.by(mb2.forearm, 0.02)));
  const c = await until(async () => {
    const d = await described();
    return d.open && d.mount === "wrist" ? d : null;
  }, 5000);
  check("C. the other hand's trigger just past the arch's edge opens BitPortal's menu on the arm", !!c && c.menu === "kit", await described());
  await page.waitForTimeout(1000);
  const menuChecks = (tag, m, face) => {
    const facts = menuFacts(m);
    console.log(`menu, ${tag}:`, JSON.stringify(facts));
    check(`${tag}: the menu lies flat on the ${face} of the forearm, its normal within 3° of the forearm's`, facts.fromPlane < 3 && facts.faceSeen === face && facts.onFaceSeen && facts.onInside === (face === "inside"), facts);
    check(`${tag}: its lower edge along the forearm (within 3°), 9 to 11.5 cm up it from the wrist`, facts.alongForearm < 3 && facts.upIt > 0.09 && facts.upIt < 0.115, facts);
    check(`${tag}: beside the forearm, in its plane: 2 to 3 cm off its middle across it, 2.5 to 4 cm out on the face seen`, facts.beside > 0.02 && facts.beside < 0.03 && facts.offFace > 0.025 && facts.offFace < 0.04, facts);
    check(`${tag}: at 0.26 of its floating size, about the forearm's length`, Math.abs(facts.scale - 0.26) < 0.01, facts);
    return facts;
  };
  menuChecks("C, palm up", await measure(), "inside");
  await shot("menu-palm-up");
  // What the kit says while the menu is open lies below the arch and the world's tile, not over them.
  await page.evaluate(() => window.__nswpTest.controls.say("Something the kit says while the menu is open on the arm."));
  const saidOff = await until(() => page.evaluate(() => {
    const g = window.__nswpTest.console.group;
    g.updateMatrixWorld(true);
    const box = (name) => {
      const o = g.getObjectByName(name);
      if (!o?.visible) return null;
      const m = o.isMesh ? o : o.getObjectByProperty("isMesh", true);
      m.geometry.computeBoundingBox();
      const b = m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld.clone().premultiply(g.matrixWorld.clone().invert()));
      return [b.min.y, b.max.y];
    };
    const [said, arch, world] = ["nswp-said", "nswp-arch", "nswp-world-tile"].map(box);
    return said && arch && world ? { said, arch, world } : null;
  }), 5000);
  check("C. a line said with the menu open lies below the arch and the world's tile", !!saidOff && saidOff.said[1] < Math.min(saidOff.arch[0], saidOff.world[0]), saidOff);
  await shot("menu-said");

  // ---- D. Turned across the body to read it: the inside of the wrist to the eyes, thumb up.
  await pose([-0.05, -0.3, 0.35], rayTurn(-70, 0, 30));
  await page.waitForTimeout(1500);
  const d = await described();
  check("D. turned across the body to read it: the menu stays open on the arm", d.open && d.mount === "wrist" && d.arm === "left", d);
  const fd = menuChecks("D, read", await measure(), "inside");
  check("D. its words upright as seen, running toward the hand", fd.upSeen > 0.5 && fd.towardHand > 0.9, fd);
  await shot("menu-read");

  // ---- E. A watch checked: the back of the wrist up and tilted to the eyes.
  await pose([0.05, -0.3, 0.35], rayTurn(-90, 30, -120));
  await page.waitForTimeout(1500);
  const e = await described();
  check("E. a watch checked: the menu stays open on the arm", e.open && e.mount === "wrist" && e.arm === "left", e);
  const fe = menuChecks("E, watch", await measure(), "back");
  check("E. beside the far edge, its words upright as seen, running toward the hand", fe.upSeen > 0.5 && fe.towardHand > 0.9, fe);
  await shot("menu-watch");
  // F. The arch, in front of the menu's bar on the forearm, still puts the menu away.
  await pose(ahead, palmUp);
  await page.waitForTimeout(1500);
  const mf = await measure();
  if (mf.arch) await pressAt(mf.arch.at);
  await page.waitForTimeout(800);
  const f = await described();
  check("F. palm up again, the arch pressed: the menu is put away", !!mf.arch && !f.open, f);
  check("the headset session goes on through all of it", await page.evaluate(() => window.__nswpTest.state.xr === "presenting"), null);
  check("no page errors", errors.length === 0, errors);
  await ctx.close();
} catch (e) {
  check("the trial ran to its end", false, String(e?.stack ?? e).slice(0, 600));
}
await browser.close();
console.log(`\narm-place: ${Object.keys(results).length - fail.length} of ${Object.keys(results).length} passed${elsewhere.size ? `; asked of elsewhere and refused: ${[...elsewhere].join(", ")}` : ""}`);
if (fail.length) console.log(`failed: ${fail.join(" | ")}`);
console.log(`pictures: ${["arch", "arch-thumb-up", "menu-palm-up", "menu-read", "menu-watch"].map((n) => join(SHOTS, `arm-place-${n}.png`)).join(" ")}`);
process.exit(fail.length ? 1 : 0);
