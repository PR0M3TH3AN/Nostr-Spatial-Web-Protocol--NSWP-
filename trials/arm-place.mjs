// Where the arch and the menu on the arm sit (docs/backlog/headset-menu-on-the-arm.md, "Where it sits, from the
// owner's Quest"), in the Gallery, in a made-up Quest 3 (iwer), whose controllers are the Touch Plus of the Quest 3 and
// 3S. The grip is worked out here on its own, from where the controller's ray is and Meta's grip offset for the Touch
// Plus (as iwer carries it), not read from the kit, and the forearm from the grip, so the kit's sums aren't checked
// against themselves. What should hold:
//   A. The left hand held out thumb up, as one holds a controller: nothing of the menu shows.
//   B. Turned palm up: the arch comes onto the forearm, 3 to 8 cm up it from the wrist, on top of it (above its
//      middle, on the side the eyes see), turned to the eyes. Where the kit put it before 2026-12-11 (10 cm along the
//      grip's z) is off the forearm, beside it; and with the hand rolled 50° toward thumb up, which still shows the
//      arch, below the grip, by the knuckles (the owner's Quest 3S): there the arch is still on top of the forearm.
//   C. The other hand's trigger on it: BitPortal's menu, standing on the forearm as the eyes see it (its lower edge
//      over it, the hand and the arch, none of it hidden behind them), half a metre or more from them and further
//      than the wrist, facing them, upright, at half size; level with the forearm held straight out.
//   D. The forearm across the body, the Pip-Boy way: the menu lies along it as it is seen.
// Pictures go to SHOTS (arm-place-*.png). What is real: this checkout's build of the Gallery under its own content
// rules, its kit, a real Chrome. Made up: the headset and its hands (iwer), and the world's tile. Sealed: nothing but
// this machine's own address resolves.
//
//   node scripts/build-sites.mjs gallery && npm run trial -- trials/arm-place.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SEALED, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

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
    );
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
  /** The forearm, from the grip as worked out here: the wrist, the way up it, and its side facing the eyes. */
  const forearmOf = (m) => {
    const { at, x, y, z } = m.grip;
    const wrist = v.add(at, v.by(x, -0.038), v.by(y, 0.056), v.by(z, 0.008));
    const toEyes = v.sub(m.eyes, wrist);
    const top = v.unit(v.sub(toEyes, v.by(m.forearm, v.dot(toEyes, m.forearm))));
    return { wrist, up: m.forearm, top };
  };
  const r3 = (a) => a?.map((n) => Math.round(n * 1000) / 1000);
  /** Where the arch is on the forearm, and where the kit put it before 2026-12-11 (the grip's z, 10 cm; 3.5 cm off the palm). */
  const archFacts = (m) => {
    const f = forearmOf(m);
    const rel = v.sub(m.arch.at, f.wrist);
    const upIt = v.dot(rel, f.up);
    const offIt = v.sub(rel, v.by(f.up, upIt));
    const before = v.add(m.grip.at, v.by(m.grip.z, 0.1), v.by(m.grip.x, 0.035));
    const relBefore = v.sub(before, f.wrist);
    const beforeOff = v.sub(relBefore, v.by(f.up, v.dot(relBefore, f.up)));
    return { arch: r3(m.arch.at), grip: r3(m.grip.at), wrist: r3(f.wrist), upIt, offIt: v.len(offIt), seenSide: v.dot(offIt, f.top), aboveMiddle: offIt[1], beforeOffIt: v.len(beforeOff), beforeAboveGrip: before[1] - m.grip.at[1], toEyes: v.len(v.sub(m.eyes, m.arch.at)) };
  };

  // ---- A. Thumb up, held out: nothing shows.
  const ahead = [-0.06, -0.3, 0.32];
  await pose(ahead, [0, 0, 0, 1]);
  await page.waitForTimeout(1200);
  const a = await described();
  check("A. the left hand held out thumb up: nothing of the menu shows", a.buttons.length === 0 && !a.open, a);

  // ---- B. Palm up: the arch on top of the forearm, up it from the wrist, turned to the eyes.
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
    check("B. the arch is 3 to 8 cm up the forearm from the wrist, within 6 cm of its middle", facts.upIt > 0.03 && facts.upIt < 0.08 && facts.offIt < 0.06, facts);
    check("B. it is on top: above the forearm's middle, on the side the eyes see", facts.aboveMiddle > 0.02 && facts.seenSide > 0.02, facts);
    check("B. where the kit put it before 2026-12-11 is off the forearm, beside it", facts.beforeOffIt > 0.06, facts);
    check("B. the arch is turned to the eyes", v.dot(mb.arch.face, v.unit(v.sub(mb.eyes, mb.arch.at))) > 0.9, { face: mb.arch.face });
  } else check("B. the arch is drawn", false, mb);
  await shot("arch");
  // Rolled 50° toward thumb up (40° from it): the palm still up enough to show the arch.
  await pose(ahead, [0, 0, Math.sin(Math.PI / 9), Math.cos(Math.PI / 9)]);
  await page.waitForTimeout(800);
  const mr = await measure();
  if (mr.arch) {
    const facts = archFacts(mr);
    console.log("arch, rolled toward thumb up:", JSON.stringify(facts));
    check("B. rolled 50° toward thumb up: the arch still shows, on top of the forearm, on the side seen", facts.aboveMiddle > 0.015 && facts.seenSide > 0.02 && facts.upIt > 0.03 && facts.upIt < 0.08, facts);
    check("B. there, where the kit put it before is below the grip, by the knuckles (the owner's screenshots)", facts.beforeAboveGrip < -0.02, facts);
  } else check("B. rolled 50° toward thumb up, the arch still shows", false, await described());
  await shot("arch-rolled");
  await pose(ahead, palmUp);
  await page.waitForTimeout(600);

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
    await page.evaluate(() => window.__xr.controllers.right.updateButtonValue("trigger", 0));
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      const r = window.__xr.controllers.right;
      r.position.set(0.25, 0.9, -0.2);
      r.quaternion.set(0, 0, 0, 1);
    });
  };

  // ---- C. The menu opened there: over the forearm, half a metre or more off, facing the eyes, upright, level.
  if (mb.arch) await pressAt(mb.arch.at);
  const c = await until(async () => {
    const d = await described();
    return d.open && d.mount === "wrist" ? d : null;
  }, 5000);
  check("C. the other hand's trigger on the arch opens BitPortal's menu on the arm", !!c && c.menu === "kit", await described());
  await page.waitForTimeout(1000);
  const mc = await measure();
  const fc = forearmOf(mc);
  {
    const over = v.add(fc.wrist, v.by(fc.up, 0.12), v.by(fc.top, 0.04));
    const toLower = v.unit(v.sub(mc.menu.lower, mc.eyes));
    const far = v.len(v.sub(mc.menu.lower, mc.eyes));
    const wristFar = v.len(v.sub(fc.wrist, mc.eyes));
    /** How high in view, up the menu, a place in the room is seen: the sine of its angle over the eyes' line. */
    const high = (p) => v.dot(v.unit(v.sub(p, mc.eyes)), mc.menu.up);
    // Level: the visitor's right, where the head faces, across the menu's face.
    const right = v.unit([-mc.facing[2], 0, mc.facing[0]]);
    const level = v.sub(right, v.by(mc.menu.face, v.dot(right, mc.menu.face)));
    const facts = { lower: r3(mc.menu.lower), far, wristFar, overForearm: v.deg(toLower, v.sub(over, mc.eyes)), lowerHigh: high(mc.menu.lower), forearmHigh: high(over), archHigh: high(mb.arch?.at ?? over), gripHigh: high(mc.grip.at), facing: v.dot(mc.menu.face, v.unit(v.sub(mc.eyes, mc.menu.at))), up: r3(mc.menu.up), fromLevel: v.deg(mc.menu.right, level), scale: mc.menu.scale };
    console.log("menu, held out:", JSON.stringify(facts));
    check("C. the menu stands on the forearm as the eyes see it: its lower edge over it, within 35°", facts.overForearm < 35 && facts.lowerHigh > facts.forearmHigh, facts);
    check("C. the hand and the arch are under its lower edge in view: none of it hidden behind them", facts.archHigh < facts.lowerHigh && facts.gripHigh < facts.lowerHigh, facts);
    check("C. half a metre or more from the eyes, and further than the wrist: not on the near side", far > 0.49 && far < 0.75 && far > wristFar, facts);
    check("C. it faces the eyes, upright, at half size", facts.facing > 0.97 && mc.menu.up[1] > 0.3 && Math.abs(mc.menu.scale - 0.5) < 0.01, facts);
    check("C. with the forearm held straight out, the menu is level, near enough (within 12°)", facts.fromLevel < 12, facts);
  }
  await shot("menu-held-out");

  // ---- D. The forearm across the body, the Pip-Boy way: the hand to the right, the ray pointing right, palm up.
  // A quarter turn about the ray (palm up), then a quarter turn about the upright (the ray from ahead to the right).
  const across = [-0.5, -0.5, 0.5, 0.5]; // (0, -√½, 0, √½) times (0, 0, √½, √½)
  await pose([0.08, -0.32, 0.36], across);
  await page.waitForTimeout(1200);
  const d = await described();
  check("D. the forearm across the body, palm up: the menu stays open on it", d.open && d.mount === "wrist" && d.arm === "left", d);
  const md = await measure();
  {
    const face = v.unit(md.menu.face);
    const seen = v.sub(md.forearm, v.by(face, v.dot(md.forearm, face)));
    const along = Math.min(v.deg(md.menu.right, seen), v.deg(md.menu.right, v.by(seen, -1)));
    const facts = { forearm: r3(md.forearm), menuRight: r3(md.menu.right), along, far: v.len(v.sub(md.menu.lower, md.eyes)), palmUp: md.grip.x[1] };
    console.log("menu, across the body:", JSON.stringify(facts));
    check("D. the forearm runs from the hand toward the left, across the body", md.forearm[0] < -0.8 && md.grip.x[1] > 0.9, facts);
    check("D. the menu lies along the forearm as it is seen (within 6°)", along < 6, facts);
    check("D. and still half a metre or more from the eyes", facts.far > 0.49, facts);
  }
  await shot("menu-across");
  check("the headset session goes on through all of it", await page.evaluate(() => window.__nswpTest.state.xr === "presenting"), null);
  check("no page errors", errors.length === 0, errors);
  await ctx.close();
} catch (e) {
  check("the trial ran to its end", false, String(e?.stack ?? e).slice(0, 600));
}
await browser.close();
console.log(`\narm-place: ${Object.keys(results).length - fail.length} of ${Object.keys(results).length} passed${elsewhere.size ? `; asked of elsewhere and refused: ${[...elsewhere].join(", ")}` : ""}`);
if (fail.length) console.log(`failed: ${fail.join(" | ")}`);
console.log(`pictures: ${["arch", "arch-rolled", "menu-held-out", "menu-across"].map((n) => join(SHOTS, `arm-place-${n}.png`)).join(" ")}`);
process.exit(fail.length ? 1 : 0);
