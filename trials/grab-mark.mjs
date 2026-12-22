// The ring that shows where a hand can take a thing (sdk/grab-mark.ts), in the Gallery, in a made-up Quest 3 (iwer):
// nothing at half a metre, a faint ring at 30 cm, closed where a squeeze takes it, gone while it is held; a shelf of
// twenty jars shows one; and never the ring and the pointer's dot for one hand. Then the same in the Workshop, on the
// three pieces it has always had to pick up, under their sign.
//
// What is real: this checkout's build of the Gallery and the Workshop, their kit, a real Chrome, the worlds' own frame
// loop and squeeze, and in the Workshop the table and everything on it. Made up: the headset (iwer), and in the Gallery
// the table, the torch and the jars, put there by this trial.
//
//   node scripts/build-sites.mjs gallery workshop && npm run trial -- trials/grab-mark.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SEALED, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLDS = { gallery: "https://gallery.test", workshop: "https://workshop.test" };
const SIGN_IN = "https://bitlogin.network";
const dist = (site) => join(NSWP, "sites", site, "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".wasm": "application/wasm" };
for (const site of Object.keys(WORLDS)) if (!existsSync(join(dist(site), "index.html"))) throw new Error(`Build it first: node scripts/build-sites.mjs ${site}`);
mkdirSync(SHOTS, { recursive: true });
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
const signerPage = (WORLD) => `<!doctype html><meta charset="utf-8"><script>
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, ${JSON.stringify(WORLD)});
addEventListener("message", (e) => { const d = e.data; if (!d || d.nswp !== "nswp-signer") return; if (d.t === "state") say({ t: "state", ...(d.id ? { id: d.id } : {}), unlocked: false }); });
say({ t: "ready" });
</script>`;

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist", ...SEALED()] });
setTimeout(() => {
  console.error("grab-mark: out of time");
  process.exit(2);
}, 160000).unref();
/** A world in the made-up headset, entered by a real press; and the trial's own hands in it. */
const visit = async (site) => {
  const [WORLD, DIST] = [WORLDS[site], dist(site)];
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 800 } });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  // The hint for the wrist menu, said once to somebody new, is left out of the pictures.
  await ctx.addInitScript(() => localStorage.setItem("nswp.console.found-arm", "1"));
  await ctx.routeWebSocket(/^wss?:\/\//, () => {});
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === SIGN_IN && url.pathname === "/signer/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: signerPage(WORLD) });
    if (url.origin === "https://bitblocks-ice.bitunlock.workers.dev") return fulfill(route, { status: 403, contentType: "text/plain", body: "" });
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const until = async (ask, ms = 15000) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await page.waitForTimeout(100);
    }
  };
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await until(() => page.evaluate(() => window.__nswpTest?.state?.ready === true), 60000);
  await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "look"));
  const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
  await until(() => enter.isVisible(), 10000);
  const at = await enter.boundingBox();
  if (at) await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
  check(`${site}: a real press starts a session in the made-up headset`, await until(() => page.evaluate(() => window.__nswpTest.state.xr === "presenting"), 30000));
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    const t = window.__nswpTest;
    let top = t.console.group;
    while (top.parent) top = top.parent;
    let cam = null;
    top.traverse((o) => {
      if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o;
    });
    const rig = cam.parent;
    rig.updateMatrixWorld(true);
    window.__trial = {
      top, cam, rig,
      /** A hand at a place in the room, in metres to their right, up from the floor, and ahead; its fingers ahead and a little down. */
      hand(side, x, y, z) {
        const c = window.__xr.controllers[side];
        c.position.set(x, y, -z);
        c.quaternion.set(-0.26, side === "right" ? 0.12 : -0.12, 0, 0.96);
      },
      rings() {
        const out = [];
        top.traverse((o) => void (o.name === "nswp-grab-mark" && o.visible && o.material.opacity > 0 && out.push({ at: o.position.toArray().map((n) => Math.round(n * 1000) / 1000), solid: Math.round(o.material.opacity * 100) / 100 })));
        return out;
      },
    };
    // Looking a little down, as at a table.
    window.__xr.position.set(0, 1.5, 0);
    window.__xr.quaternion.set(-0.34, 0, 0, 0.94);
    window.__trial.hand("left", -0.5, 0.6, 0.1);
  });
  const seen = () =>
    page.evaluate(() => {
      const t = window.__nswpTest;
      const i = t.input();
      const right = i.slots.findIndex((s) => s.hand === "right");
      return { mark: i.marks[right], other: i.marks[1 - right], holding: i.holding[right], rings: window.__trial.rings(), points: t.state.aimLit?.points ?? null };
    });
  const put = async (x, y, z, side = "right") => {
    await page.evaluate(([side, x, y, z]) => window.__trial.hand(side, x, y, z), [side, x, y, z]);
    await page.waitForTimeout(450);
    return seen();
  };
  const shot = (name) => page.screenshot({ path: join(SHOTS, `grab-mark-${name}.png`) });
  const squeeze = async (v) => {
    await page.evaluate((v) => window.__xr.controllers.right.updateButtonValue("squeeze", v), v);
    await page.waitForTimeout(350);
  };
  return { ctx, page, errors, seen, put, shot, squeeze };
};
try {
  const { ctx, page, errors, seen, put, shot, squeeze } = await visit("gallery");

  // A table in front of them with a torch on it, a little to their right. The torch is the page's own box to take
  // (`throwBox`), given a handle's shape and a head; nothing else is known of it but that it can be taken.
  await page.evaluate(() => {
    const t = window.__nswpTest;
    const { top, cam, rig } = window.__trial;
    // A place in the room, from metres to their right, up from the floor, and ahead.
    const V = cam.position.constructor;
    const spot = (x, y, z) => rig.localToWorld(new V(x, y, -z));
    const take = (name, w, h, d, colour, p) => {
      t.throwBox(p.x, p.y, p.z);
      const m = top.getObjectByName("trial-throw-box");
      m.name = name;
      m.geometry = new m.geometry.constructor(w, h, d);
      m.material.color.set(colour);
      m.quaternion.copy(rig.quaternion);
      return m;
    };
    const plain = (like, w, h, d, colour) => {
      return new like.constructor(new like.geometry.constructor(w, h, d), new like.material.constructor({ color: colour }));
    };
    const torch = take("torch", 0.036, 0.036, 0.15, 0x3b4048, spot(0.12, 0.938, 0.6));
    const head = plain(torch, 0.07, 0.06, 0.09, 0xc9a23f);
    head.position.z = -0.11;
    torch.add(head);
    torch.rotateY(0.5);
    const table = plain(torch, 1.4, 0.05, 0.6, 0x6b4a33);
    table.position.copy(spot(0, 0.885, 0.75));
    table.quaternion.copy(rig.quaternion);
    top.add(table);
    Object.assign(window.__trial, { spot, take, torch });
  });
  // The torch lies at (0.12, 0.938, 0.6): the hand comes to it from above and nearer, by so many metres.
  const by = (far) => put(0.12 + far * 0.35, 0.94 + far * 0.62, 0.6 - far * 0.7);

  const far = await by(0.55);
  check("half a metre from its surface: nothing", far.mark === null && far.rings.length === 0, far);
  await shot("1-at-50-cm");
  const near = await by(0.32);
  check("at 30 cm: the ring, open, on the torch", near.mark?.thing === "torch" && near.mark.closed === false && near.rings.length === 1, near);
  await shot("2-at-30-cm");
  const takes = await by(0.1);
  check("close enough: the ring, closed", takes.mark?.closed === true && takes.rings.length === 1, takes);
  check("and no line or dot from that hand", takes.points === null, takes.points);
  await shot("3-close-enough");
  await squeeze(1);
  const held = await seen();
  check("squeezed: it is in the hand, and the ring is gone", held.holding === "torch" && held.mark === null && held.rings.length === 0, held);
  await put(0.14, 1.12, 0.45);
  await shot("4-holding");
  await by(0.1);
  await squeeze(0);

  // Twenty jars side by side where the torch was, in two rows.
  await page.evaluate(() => {
    const { take, spot, torch } = window.__trial;
    torch.position.set(0, -50, 0);
    torch.updateMatrixWorld(true);
    for (let i = 0; i < 20; i++) take(`jar ${i}`, 0.06, 0.09, 0.06, [0x8ecae6, 0xffb703, 0x90be6d, 0xf28482, 0xcdb4db][i % 5], spot(-0.4 + (i % 10) * 0.09, 0.957, 0.62 + Math.floor(i / 10) * 0.12));
  });
  const shelfNear = await put(0.15, 1.16, 0.42);
  check("twenty jars, a hand near: one ring", shelfNear.rings.length === 1 && shelfNear.mark?.closed === false, shelfNear);
  await shot("5-shelf-near");
  const shelf = await put(0.1, 1.02, 0.56);
  check("twenty jars, a hand among them: one ring, closed", shelf.rings.length === 1 && shelf.mark?.closed === true, shelf);
  await shot("6-shelf-close");
  await squeeze(1);
  const took = await seen();
  check("the jar taken is the one the ring was on", took.holding === shelf.mark?.thing, { shown: shelf.mark, took: took.holding });
  await squeeze(0);
  const two = await put(-0.3, 1.02, 0.56, "left");
  check("both hands among them: one ring each, on two jars", two.rings.length === 2 && two.mark?.thing !== two.other?.thing, two);
  await shot("7-shelf-both-hands");
  check("no page errors", errors.length === 0, errors);
  await ctx.close();

  // ---- The Workshop's own table by the way in: a block, a spindle and a ring, under "Pick these up".
  const w = await visit("workshop");
  // Facing the table: first from two metres off, as somebody comes to it, then at arm's length, the pieces 80 cm ahead.
  const stand = async (x, down) => {
    await w.page.evaluate(([x, down]) => {
      const { rig } = window.__trial;
      rig.position.set(x, rig.position.y, 3.4);
      rig.rotation.set(0, -Math.PI / 2, 0);
      window.__xr.quaternion.set(-Math.sin(down / 2), 0, 0, Math.cos(down / 2));
    }, [x, down]);
    await w.page.waitForTimeout(700);
  };
  await stand(0.3, 0.1);
  await w.put(0.3, 1.1, 0.35);
  await w.shot("8-workshop-from-afar");
  await stand(1.5, 0.6);
  const over = await w.put(0.3, 1.25, 0.3);
  check("workshop: a hand well short of the table: nothing", over.rings.length === 0 && over.mark === null, over);
  await w.shot("9-workshop-far");
  const wNear = await w.put(0.13, 1.02, 0.6);
  check("workshop: a hand near the spindle: one ring, open", wNear.rings.length === 1 && wNear.mark?.thing === "a spindle" && !wNear.mark.closed, wNear);
  await w.shot("10-workshop-near");
  const wTakes = await w.put(0.05, 0.92, 0.73);
  check("workshop: close enough: closed", wTakes.rings.length === 1 && wTakes.mark?.closed === true && wTakes.mark.thing === "a spindle", wTakes);
  await w.shot("11-workshop-close-enough");
  await w.squeeze(1);
  const wHeld = await w.put(0.1, 1.15, 0.55);
  check("workshop: squeezed, the spindle is in the hand and the ring is gone", wHeld.holding === "a spindle" && wHeld.rings.length === 0, wHeld);
  await w.shot("12-workshop-holding");
  await w.squeeze(0);
  check("workshop: no page errors", w.errors.length === 0, w.errors);
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
console.log(fail.length ? `grab-mark: ${fail.length} failed` : "grab-mark: as expected");
process.exit(fail.length ? 1 : 0);
