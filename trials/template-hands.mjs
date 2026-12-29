// A world made from the template, in a made-up Quest 3 (iwer): its page shows what a hand can do as our own worlds do.
// The short line and the dot on the menu, on a thing with a meaning and on a door in reach, and nothing on the floor or
// on what is too far; beside the open menu the way to it, and just beside a tab that tab's press; the ring on a thing to pick up, never with the line and dot for that hand; a thing let go of and
// taken back by the world's own code, also one given before the headset's input was there; no ring behind a keyboard;
// and nothing left of the pointer once the headset is off.
//
// What is real: the template as checked out, its own build and page rules, its home, its vendored kit, a real Chrome.
// Made up: the headset, and three things put into the home by this trial the way a builder would: in a copy of the
// folder, through `ctx`. Nothing is written in the template itself, and nothing is fetched from anywhere else.
//
//   TEMPLATE=<the template's folder, with its node_modules> npm run trial -- trials/template-hands.mjs
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, normalize, resolve, sep } from "node:path";
import { ROOT as NSWP, SEALED, SHOTS, fulfill, releaseRead } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const TEMPLATE = resolve(process.env.TEMPLATE || join(NSWP, "..", "nswp-world-template"));
if (!existsSync(join(TEMPLATE, "node_modules", "three"))) throw new Error(`No template with its node_modules at ${TEMPLATE}: name one in TEMPLATE, after npm ci in it`);
mkdirSync(SHOTS, { recursive: true });

const made = mkdtempSync(join(tmpdir(), "template-hands-"));
const world = join(made, "world");
const LEFT_OUT = new Set(["node_modules", "dist", ".git"].map((n) => join(TEMPLATE, n)));
cpSync(TEMPLATE, world, { recursive: true, filter: (from) => !LEFT_OUT.has(from) });
symlinkSync(join(TEMPLATE, "node_modules"), join(world, "node_modules"));
writeFileSync(
  join(world, "src", "scene.ts"),
  `import * as THREE from "three";
import { buildScene as home } from "./scenes/home.js";
import type { SceneContext } from "./plumbing/types.js";
export async function buildScene(ctx: SceneContext) {
  const handle = await home(ctx);
  const thing = (name: string, size: [number, number, number], colour: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial({ color: colour }));
    mesh.name = name;
    mesh.position.set(0, -50, 0);
    ctx.scene.add(mesh);
    return mesh;
  };
  const sign = thing("a sign", [0.9, 0.56, 0.02], 0x1f6f78);
  const torch = thing("a torch", [0.036, 0.036, 0.15], 0xffb703);
  const never = thing("given and taken back", [0.05, 0.05, 0.05], 0xf28482);
  const trial = { ctx, THREE, sign, torch, never, used: 0, back: ctx.grabbable(torch, { release: "stay" }), givenEarly: !(window as any).__nswpTest.input };
  // Taken back before the headset's input is there: never given at all.
  ctx.grabbable(never)();
  ctx.controls.means([{ meaning: "use", says: "Start the show", things: [sign] }]).on("use", () => void trial.used++);
  (window as any).__trial = trial;
  return handle;
}
`,
);
execFileSync(process.execPath, ["scripts/build.mjs"], { cwd: world, stdio: ["ignore", "ignore", "inherit"] });
const DIST = join(world, "dist");
/** The rules its host serves it with: the template's own _headers, under "/*". */
const headers = {};
let everywhere = false;
for (const line of readFileSync(join(DIST, "_headers"), "utf8").split("\n")) {
  if (/^\S/.test(line)) everywhere = line.trim() === "/*";
  else if (everywhere && line.includes(":")) headers[line.slice(0, line.indexOf(":")).trim()] = line.slice(line.indexOf(":") + 1).trim();
}

const WORLD = "https://starter.test";
const SIGN_IN = "https://bitlogin.network";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".mp3": "audio/mpeg", ".wasm": "application/wasm", ".woff2": "font/woff2" };
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
// BitLogin's frame, standing in: nobody signed in.
const signerPage = `<!doctype html><meta charset="utf-8"><script>
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, ${JSON.stringify(WORLD)});
addEventListener("message", (e) => { const d = e.data; if (!d || d.nswp !== "nswp-signer") return; if (d.t === "state") say({ t: "state", ...(d.id ? { id: d.id } : {}), unlocked: false }); });
say({ t: "ready" });
</script>`;

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist", ...SEALED()] });
setTimeout(() => {
  console.error("template-hands: out of time");
  console.log(JSON.stringify(results, null, 1));
  process.exit(2);
}, 180000).unref();
try {
  const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 750 } });
  await context.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  await context.addInitScript(() => localStorage.setItem("nswp.console.found-arm", "1"));
  await context.routeWebSocket(/^wss?:\/\//, () => {});
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === SIGN_IN && url.pathname === "/signer/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: signerPage });
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, decodeURIComponent(url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname)));
    if (!on.startsWith(DIST + sep) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers, body: readFileSync(on) });
  });
  const page = await context.newPage();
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
  const shot = (name) => page.screenshot({ path: join(SHOTS, `template-hands-${name}.png`) });

  await page.goto(`${WORLD}/`, { timeout: 60000 });
  check("the world opens", await until(() => page.evaluate(() => window.__nswpTest?.state?.ready === true && !!window.__trial), 60000));
  await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "look"));
  const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
  await until(() => enter.isVisible(), 10000);
  const box = await enter.boundingBox();
  if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  check("a real press starts a session in the made-up headset", await until(() => page.evaluate(() => window.__trial.ctx.renderer.xr.isPresenting), 30000));
  await page.waitForTimeout(1000);

  /** Point a hand at a place in the room, from below and beside the eyes, as a hand held out does. */
  const aimAt = (side, target) =>
    page.evaluate(
      ([side, target]) => {
        const { ctx, THREE } = window.__trial;
        ctx.rig.updateMatrixWorld(true);
        const eyes = ctx.camera.getWorldPosition(new THREE.Vector3());
        const a = ctx.rig.worldToLocal(eyes.clone().add(new THREE.Vector3(side === "right" ? 0.16 : -0.25, -0.2, -0.32)));
        const b = ctx.rig.worldToLocal(new THREE.Vector3(...target));
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), b.sub(a).normalize());
        const c = window.__xr.controllers[side];
        c.position.set(a.x, a.y, a.z);
        c.quaternion.set(q.x, q.y, q.z, q.w);
      },
      [side, target],
    );
  /** What is drawn for the hands now, and what the page says they are on. */
  const seen = () =>
    page.evaluate(() => {
      const { ctx } = window.__trial;
      const t = window.__nswpTest;
      const g = ctx.scene.getObjectByName("nswp-press-pointer");
      const [line, dot] = [g?.getObjectByName("nswp-press-line"), g?.getObjectByName("nswp-press-dot")];
      const rings = [];
      ctx.scene.traverse((o) => void (o.name === "nswp-grab-mark" && o.visible && o.material.opacity > 0 && rings.push(1)));
      const input = t.input();
      const right = input.slots.findIndex((s) => s.hand === "right");
      return { on: t.state.aimLit?.points ?? null, says: t.state.aimLit?.says ?? null, dot: g?.visible ? dot.material.opacity : 0, line: g?.visible && line.visible ? line.material.opacity : 0, at: dot?.position.toArray().map((n) => Math.round(n * 100) / 100), rings: rings.length, mark: input.marks[right], holding: input.holding[right] };
    });
  const pointed = async (at) => {
    await aimAt("right", at);
    await page.waitForTimeout(900);
    return seen();
  };
  const near = (a, b, by) => !!a && Math.hypot(...a.map((n, i) => n - b[i])) < by;
  const nothing = (s) => s.on === null && s.dot === 0 && s.line === 0;
  const trigger = async () => {
    await page.evaluate(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
    await page.waitForTimeout(120);
    await releaseRead(page, "right");
    await page.waitForTimeout(300);
  };
  await aimAt("left", [0, -40, -1]);

  // ---- The line and the dot.
  await page.evaluate(() => window.__nswpTest.console.setOpen(true, "here"));
  await page.waitForTimeout(900);
  const tab = await page.evaluate(() => {
    const c = window.__nswpTest.console;
    return c.describe().sections.map((label) => ({ label, at: c.sheet.whereIs(label) })).filter((x) => x.at)[1] ?? null;
  });
  const menu = tab && (await pointed(tab.at));
  check("on the menu: the dot is where the hand points, and the line with it", menu?.on === "panel" && menu.dot > 0.9 && menu.line > 0.5 && near(menu.at, tab.at, 0.04), { menu, tab });
  await shot("1-menu");
  // As our own worlds' menus (`createMenuAim`; trials/press-pointer.mjs has the rest of it): beside the menu, a faint line
  // and the dot on its nearest edge; 3 mm over its top edge, above a tab, that tab is lit and is what a press takes.
  const left = await page.evaluate(() => {
    const sheet = window.__nswpTest.console.group.getObjectByName("sheet");
    return [0.5, 0].map((y) => sheet.localToWorld(sheet.position.clone().set(-0.5, y, 0)).toArray());
  });
  const beside = await pointed([left[1][0] - 0.12, left[1][1], left[1][2]]);
  check("beside the menu: a faint line, and the dot on the menu's nearest edge", beside.says === "near" && beside.on === null && beside.line > 0.1 && beside.line < menu.line * 0.6 && Math.abs(beside.at[0] - left[1][0]) < 0.03, { beside, left });
  await shot("1-menu-near");
  const other = await page.evaluate(() => {
    const c = window.__nswpTest.console;
    const label = c.describe().sections[2];
    return { now: c.section, at: c.sheet.whereIs(label) };
  });
  const over = other.at && (await pointed([other.at[0], left[0][1] + 0.003, other.at[2]]));
  await trigger();
  const nowOn = await page.evaluate(() => window.__nswpTest.console.section);
  check("a press just beside a tab is that tab's, and it was lit", over?.says === "button" && nowOn !== other.now, { over, other, nowOn });
  await page.evaluate(() => window.__nswpTest.console.setOpen(false));
  await page.waitForTimeout(500);

  const stand = async (ahead) => {
    const at = await page.evaluate((ahead) => {
      const { ctx, THREE, sign } = window.__trial;
      const eyes = ctx.camera.getWorldPosition(new THREE.Vector3());
      sign.position.set(eyes.x + 0.15, 1.35, eyes.z - ahead);
      return sign.position.toArray();
    }, ahead);
    return [at[0] + 0.15, at[1] - 0.1, at[2] + 0.01];
  };
  const spot = await stand(1.6);
  const sign = await pointed(spot);
  check("on a thing with a meaning, in reach: the dot is on it", sign.on === "mean" && sign.dot > 0.9 && near(sign.at, spot, 0.04), { sign, spot });
  await shot("2-sign");
  // The other hand hangs, and was moved last: at the floor ahead, swaying 3 degrees to either side, as hands do. (By a
  // movement the lead goes over at most once a second.)
  await page.waitForTimeout(700);
  await aimAt("left", [spot[0] - 0.9, 0, spot[2] + 0.3]);
  await page.waitForTimeout(700);
  const hung = [];
  for (let i = 0; i < 40; i++) {
    await aimAt("left", [spot[0] - 0.9 + 0.08 * Math.sin(i / 2), 0, spot[2] + 0.3 + 0.08 * Math.cos(i / 3)]);
    await page.waitForTimeout(60);
    hung.push(await seen());
  }
  const stays = hung.filter((s) => s.on === "mean" && s.dot > 0.9).length;
  check("the dot stays there while the other hand hangs and sways", stays === hung.length, { stays, of: hung.length, first: hung.find((s) => s.on !== "mean") });
  await aimAt("left", [0, -40, -1]);
  await trigger();
  check("and a press there does what it means", (await page.evaluate(() => window.__trial.used)) === 1, await page.evaluate(() => window.__trial.used));
  const farSign = await pointed(await stand(4.2));
  check("on the same thing out of reach: nothing", nothing(farSign), farSign);
  await page.evaluate(() => window.__trial.sign.position.set(0, -50, 0));

  const doors = await page.evaluate(() => window.__nswpTest.portals().map((d) => d.position));
  await page.evaluate(([x, , z]) => window.__nswpTest.teleport(x + 0.3, z + 2.2), doors[0]);
  await page.waitForTimeout(900);
  const door = await pointed([doors[0][0], 1.4, doors[0][2]]);
  check("on a door in reach: the dot is on it", door.on === "door" && door.dot > 0.9, { door, doors });
  await shot("3-door");
  await page.evaluate(([x, , z]) => window.__nswpTest.teleport(x + 0.3, z + 5.5), doors[0]);
  await page.waitForTimeout(900);
  const farDoor = await pointed([doors[0][0], 1.4, doors[0][2]]);
  check("on a door out of reach: nothing", nothing(farDoor), farDoor);
  const floor = await page.evaluate(() => window.__nswpTest.where()).then(([x, z]) => pointed([x + 0.3, 0, z - 1.5]));
  check("on the floor: nothing", nothing(floor), floor);

  // ---- The ring. The torch lies in front of them, a little to the right, and the hand comes to it from above.
  await page.evaluate(() => {
    const { ctx, THREE, torch } = window.__trial;
    window.__xr.quaternion.set(-0.34, 0, 0, 0.94);
    ctx.rig.updateMatrixWorld(true);
    window.__trial.lay = () => (torch.position.copy(ctx.rig.localToWorld(new THREE.Vector3(0.12, 0.938, -0.6))), torch.quaternion.copy(ctx.rig.quaternion), torch.updateMatrixWorld(true));
    window.__trial.lay();
  });
  const by = async (far) => {
    await page.evaluate((p) => {
      const c = window.__xr.controllers.right;
      c.position.set(...p);
      c.quaternion.set(-0.26, 0.12, 0, 0.96);
    }, [0.12 + far * 0.35, 0.94 + far * 0.62, -0.6 + far * 0.7]);
    await page.waitForTimeout(500);
    return seen();
  };
  const squeeze = async (v) => {
    await page.evaluate((v) => window.__xr.controllers.right.updateButtonValue("squeeze", v), v);
    await page.waitForTimeout(400);
  };
  check("the things were given before the headset's input was there", await page.evaluate(() => window.__trial.givenEarly));
  const away = await by(0.55);
  check("half a metre from a thing to take: no ring", away.rings === 0 && !away.mark, away);
  const open = await by(0.32);
  check("at 30 cm: the ring, open", open.rings === 1 && open.mark?.thing === "a torch" && open.mark.closed === false, open);
  await shot("4-ring-open");
  // The sign stands where that hand points, so that its trigger has something to act on all the while.
  await page.evaluate(() => {
    const { ctx, THREE, sign, torch } = window.__trial;
    const c = window.__xr.controllers.right;
    const q = new THREE.Quaternion(-0.26, 0.12, 0, 0.96).normalize();
    const from = new THREE.Vector3(0.155, 1.002, -0.53);
    void c;
    sign.position.copy(ctx.rig.localToWorld(from.clone().add(new THREE.Vector3(0, 0, -1).applyQuaternion(q).multiplyScalar(1.1))));
    sign.lookAt(ctx.rig.localToWorld(from));
    torch.position.y -= 50;
    torch.updateMatrixWorld(true);
  });
  const bare = await by(0.1);
  check("the hand points at the sign, with nothing to take: the line and dot, no ring", bare.on === "mean" && bare.dot > 0.9 && bare.rings === 0, bare);
  await page.evaluate(() => window.__trial.lay());
  const takes = await by(0.1);
  check("with the torch under it again: the ring, closed, and no line or dot", takes.rings === 1 && takes.mark?.closed === true && nothing(takes), takes);
  await shot("5-ring-closed");
  await squeeze(1);
  const held = await seen();
  check("squeezed: it is in the hand, and the ring is gone", held.holding === "a torch" && held.rings === 0, held);
  const letGo = await page.evaluate(() => window.__trial.ctx.letGo(window.__trial.torch));
  await page.waitForTimeout(400);
  const dropped = await seen();
  check("ctx.letGo: the hand has let go, still squeezing", letGo === true && !dropped.holding, { letGo, dropped });
  check("ctx.letGo on a thing nobody holds says so", (await page.evaluate(() => window.__trial.ctx.letGo(window.__trial.torch))) === false);
  await squeeze(0);
  await page.evaluate(() => window.__trial.lay());
  const again = await by(0.1);
  check("the hand opened: the ring is there again", again.rings === 1, again);
  await page.evaluate(() => window.__trial.back());
  const taken = await by(0.1);
  await squeeze(1);
  const empty = await seen();
  await squeeze(0);
  check("taken back: no ring, and a squeeze takes nothing", taken.rings === 0 && !empty.holding, { taken, empty });
  await page.evaluate(() => {
    const { ctx, never, torch, lay } = window.__trial;
    lay();
    never.position.copy(torch.position);
    torch.position.y -= 50;
    never.updateMatrixWorld(true);
    torch.updateMatrixWorld(true);
    void ctx;
  });
  const neverGiven = await by(0.1);
  check("a thing taken back before the input was there was never given", neverGiven.rings === 0 && !neverGiven.mark, neverGiven);
  await page.evaluate(() => {
    const { ctx, never, torch, lay } = window.__trial;
    never.position.set(0, -50, 0);
    lay();
    ctx.grabbable(torch, { release: "stay" });
  });
  const given = await by(0.1);
  check("given again: the ring", given.rings === 1, given);
  await page.evaluate(() => void window.__trial.ctx.ask({ title: "A name for it" }));
  const keyboard = await until(() => page.evaluate(() => window.__nswpTest.panels.keyboard.open), 5000);
  await page.waitForTimeout(500);
  const behind = await seen();
  check("with the keyboard up: no ring behind it", keyboard === true && behind.rings === 0, { keyboard, behind });
  await shot("6-keyboard");

  // ---- The headset off.
  await page.evaluate(() => window.__trial.ctx.renderer.xr.getSession()?.end());
  await until(() => page.evaluate(() => !window.__trial.ctx.renderer.xr.isPresenting), 10000);
  await page.waitForTimeout(500);
  const flat = await seen();
  check("the headset off: nothing of the pointer is left", flat.dot === 0 && flat.line === 0, flat);
  check("nothing went wrong on the page", errors.length === 0, errors);
} finally {
  await browser.close();
  rmSync(made, { recursive: true, force: true });
}
console.log(JSON.stringify(results, null, 1));
const total = Object.keys(results).length;
console.log(fail.length ? `template-hands: ${fail.length} of ${total} failed: ${fail.join("; ")}` : `template-hands: all ${total} as expected`);
process.exit(fail.length ? 1 : 0);
