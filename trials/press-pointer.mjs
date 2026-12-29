// The short line and the dot that show what a press would act on (sdk/press-pointer.ts), in the Gallery, in a made-up
// Quest 3 (iwer): the dot is there on the menu, on a sign with a meaning and on a door in reach, and pressing there does
// something; it is not there on the floor, on a door or a sign out of reach, on the world behind an open menu, or once
// the hand points away; on an empty place of the menu it is small, and beside an open menu it shows the way to it; and beside the arch on a forearm it stays on the arch. Never more than the two small shapes.
//
// What is real: this checkout's build of the Gallery, its kit, a real Chrome, the world's own rays and frame loop.
// Made up: the headset (iwer), and the sign, put up by this trial. Nothing is fetched from anywhere else.
//
//   node scripts/build-sites.mjs gallery && npm run trial -- trials/press-pointer.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SHOTS, siteRules, fulfill, releaseRead } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://gallery.test";
const SIGN_IN = "https://bitlogin.network";
const DIST = join(NSWP, "sites", "gallery", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".wasm": "application/wasm", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".woff2": "font/woff2" };
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the Gallery first: node scripts/build-sites.mjs gallery");
mkdirSync(SHOTS, { recursive: true });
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

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist", "--host-resolver-rules=MAP * ~NOTFOUND"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  const timer = setTimeout(() => {
    console.error("press-pointer: out of time");
    process.exit(2);
  }, 240000);
  timer.unref();
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  const elsewhere = new Set();
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === SIGN_IN && url.pathname === "/signer/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: signerPage });
    // The kit's TURN service is answered as it answers a page not of bitblocks.network: no TURN. Nothing goes to it.
    if (url.origin === "https://bitblocks-ice.bitunlock.workers.dev") return fulfill(route, { status: 403, contentType: "text/plain", body: "" });
    if (url.origin !== WORLD) {
      elsewhere.add(url.origin);
      return route.abort();
    }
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
      await page.waitForTimeout(150);
    }
  };
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await until(() => page.evaluate(() => window.__nswpTest?.state?.ready === true), 60000);
  await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "look"));
  const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
  await until(() => enter.isVisible(), 10000);
  const box = await enter.boundingBox();
  if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  check("a real press starts a session in the made-up headset", await until(() => page.evaluate(() => window.__nswpTest.state.xr === "presenting"), 30000), null);
  await page.waitForTimeout(800);

  /** Point a controller at a place in the room, from below and beside the eyes, as a hand held out does: hands apart. */
  const aimAt = (side, target) =>
    page.evaluate(
      ([side, target]) => {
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
        const from = eyes.clone().set(eyes.x + (side === "right" ? 0.16 : -0.25), eyes.y - 0.2, eyes.z - 0.32);
        const a = rig.worldToLocal(from.clone());
        const b = rig.worldToLocal(eyes.clone().set(...target));
        const d = b.clone().sub(a).normalize();
        const v = { x: d.y, y: -d.x, z: 0 };
        const w = 1 - d.z;
        const n = Math.hypot(v.x, v.y, v.z, w) || 1;
        const ctl = window.__xr.controllers[side];
        ctl.position.x = a.x;
        ctl.position.y = a.y;
        ctl.position.z = a.z;
        ctl.quaternion.x = v.x / n;
        ctl.quaternion.y = v.y / n;
        ctl.quaternion.z = v.z / n;
        ctl.quaternion.w = w / n;
      },
      [side, target],
    );
  const trigger = async (side) => {
    await page.evaluate((side) => window.__xr.controllers[side].updateButtonValue("trigger", 1), side);
    await page.waitForTimeout(120);
  };
  const release = async (side) => {
    await releaseRead(page, side);
    await page.waitForTimeout(300);
  };
  /** What is drawn of the pointer now, and what the frame loop says it is on. */
  const seen = () =>
    page.evaluate(() => {
      let top = window.__nswpTest.console.group;
      while (top.parent) top = top.parent;
      let cam = null;
      top.traverse((o) => {
        if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o;
      });
      const eyes = cam.getWorldPosition(cam.position.clone());
      const g = top.getObjectByName("nswp-press-pointer");
      const [line, dot] = [g.getObjectByName("nswp-press-line"), g.getObjectByName("nswp-press-dot")];
      return { on: window.__nswpTest.state.aimLit?.points ?? null, says: window.__nswpTest.state.aimLit?.says ?? null, dot: g.visible ? Math.round(dot.material.opacity * 100) / 100 : 0, line: g.visible && line.visible ? Math.round(line.material.opacity * 100) / 100 : 0, at: dot.position.toArray().map((n) => Math.round(n * 100) / 100), across: Math.round(dot.scale.x * 10000) / 10000, degrees: Math.round((dot.scale.x / dot.position.distanceTo(eyes)) * 57.3 * 100) / 100 };
    });
  const pointed = async (at, side = "right") => {
    await aimAt(side, at);
    await page.waitForTimeout(900);
    return seen();
  };
  const near = (a, b, by) => Math.hypot(...a.map((n, i) => n - b[i])) < by;
  const shot = (name) => page.screenshot({ path: join(SHOTS, `press-pointer-${name}.png`) });
  /** The menu alone, as large as a headset shows it: the head tipped down to it, through a narrower view. The hands stay. */
  const close = async (name) => {
    const view = (tip, fovy) => page.evaluate(([tip, fovy]) => { const d = window.__xr; d.quaternion.set(Math.sin(tip / 2), 0, 0, Math.cos(tip / 2)); d.fovy = fovy; }, [tip, fovy]);
    await view(-0.3, 0.42);
    await page.waitForTimeout(400);
    await shot(`${name}-close`);
    await view(0, Math.PI / 2);
    await page.waitForTimeout(400);
  };
  await aimAt("left", [0, -40, -1]);

  // ---- The menu.
  await page.evaluate(() => window.__nswpTest.console.setOpen(true, "here"));
  await page.waitForTimeout(900);
  const tab = await page.evaluate(() => {
    const c = window.__nswpTest.console;
    return c.describe().sections.map((label) => ({ label, at: c.sheet.whereIs(label) })).filter((x) => x.at)[2] ?? null;
  });
  const menu = await pointed(tab.at);
  check("on the menu: the dot is where the hand points, and the line with it", menu.on === "panel" && menu.dot === 1 && menu.line > 0.5 && near(menu.at, tab.at, 0.03), { menu, tab });
  await shot("menu");
  await close("menu");
  await trigger("right");
  await page.waitForTimeout(250);
  const down = await seen();
  check("the dot is smaller while the trigger is down", down.across < menu.across * 0.8, { up: menu.across, down: down.across });
  await release("right");
  // An empty place of the menu, looked for along the sheet's left side, down from its tabs: the dot is small and quiet.
  const [left, below] = await page.evaluate(() => {
    const sheet = window.__nswpTest.console.group.getObjectByName("sheet");
    const at = (x, y) => sheet.localToWorld(sheet.position.clone().set(x, y, 0)).toArray();
    return [at(-0.5, 0.5), at(-0.5, -0.5)];
  });
  const along = (k, out = 0) => left.map((n, i) => n + (below[i] - n) * k + (i === 0 ? out : 0));
  let empty = null;
  for (let k = 0.3; k < 1 && empty?.says !== "empty"; k += 0.12) empty = await pointed(along(k, 0.006));
  check("on an empty place of the menu: a small quiet dot", empty.says === "empty" && empty.dot < 0.8 && Math.abs(empty.degrees - 0.6) < 0.04 && Math.abs(menu.degrees - 0.9) < 0.06, { empty, menu });
  await shot("menu-empty-place");
  await close("menu-empty-place");
  // Beside it, a hand's breadth out: the way to it, faint, with the dot on its edge.
  const near10 = await pointed(along(0.5, -0.12));
  check("beside the menu: a faint line, and the dot on the menu's nearest edge", near10.says === "near" && near10.on === null && near10.line > 0.1 && near10.line < menu.line * 0.6 && Math.abs(near10.at[0] - left[0]) < 0.03, { near10, left });
  await shot("menu-near");
  await close("menu-near");
  // Two seconds and more beside it, the hand held across the body: the menu isn't taken to that hand's arm.
  const kept = await page.evaluate(() => { const c = window.__nswpTest.console; const sheet = c.group.getObjectByName("sheet"); return { mount: c.describe().mount, open: c.open, at: sheet.localToWorld(sheet.position.clone().set(-0.5, 0.5, 0)).toArray() }; });
  check("the menu stays where it is while a hand points beside it", kept.open && kept.mount === "floating" && near(kept.at, left, 0.01), { kept, left });
  // Just above a tab, 3 mm over the menu's top edge: about half a degree off it, the hand being 35 cm away. What is lit is
  // what is pressed, and it is the tab. (36 mm over it is 2.5 degrees: only the way to the menu, and a press takes nothing.)
  const other = await page.evaluate(() => {
    const c = window.__nswpTest.console;
    const now = c.section;
    const label = c.describe().sections.find((l) => c.sheet.whereIs(l) && l !== c.describe().sections[2]);
    return { label, now, at: c.sheet.whereIs(label) };
  });
  const wide = await pointed([other.at[0], other.at[1] + 0.036, other.at[2]]);
  await trigger("right");
  await release("right");
  const still = await page.evaluate(() => window.__nswpTest.console.section);
  check("2.5 degrees over a tab: only the way to the menu, and a press takes nothing", wide.says === "near" && wide.on === null && still === other.now, { wide, other, still });
  const over = await pointed([other.at[0], left[1] + 0.003, other.at[2]]);
  // Before the press: the tab is lit, and not yet the one shown.
  await shot("menu-beside");
  await close("menu-beside");
  await trigger("right");
  await release("right");
  const nowOn = await page.evaluate(() => window.__nswpTest.console.section);
  check("a press just beside a tab is that tab's, and it was lit", over.says === "button" && nowOn !== other.now, { over, other, nowOn });
  // What is pointed at, lit (`LOOK.aimed`), for the pictures: the tab that is open, a row, the same on the Room tab, a
  // row there that is on, and Close. Nothing is pressed but the Room tab.
  const point = async (label) => {
    const at = await page.evaluate((label) => window.__nswpTest.console.sheet.whereIs(label), label);
    return at ? pointed(at) : null;
  };
  const rowOf = (words) => page.evaluate((words) => window.__nswpTest.console.describe().buttons.find((b) => (words ? b.includes(words) : true)) ?? "", words);
  const lit = {};
  lit.open = await point(other.label);
  await close("lit-open-tab");
  lit.row = await point(await rowOf(""));
  await close("lit-row");
  await point(tab.label);
  await trigger("right");
  await release("right");
  await page.waitForTimeout(400);
  lit.off = await point(await rowOf("microphone"));
  await close("lit-row-that-is-off");
  lit.on = await point(await rowOf("Written chat"));
  await close("lit-row-that-is-on");
  // The arrow beside the tabs, where there are more of them than fit.
  const arrow = (await point("tabs-right")) ?? (await point("tabs-left"));
  if (arrow) {
    lit.arrow = arrow;
    await close("lit-arrow-beside-the-tabs");
  }
  lit.close = await point("Close");
  await close("lit-close");
  check("each thing pointed at for its picture is a button", Object.values(lit).every((s) => s?.says === "button"), lit);
  // Up and to the right, 69 degrees off it. Straight up and ahead is only 8 degrees off so near a menu.
  const off = await pointed([9, 9, 4.55]);
  check("with the menu open, pointing well away from it shows nothing", off.on === null && off.dot === 0, off);
  await page.evaluate(() => window.__nswpTest.console.setOpen(false));
  await page.waitForTimeout(500);

  // ---- A sign with a meaning.
  const signAt = await page.evaluate(() => {
    const t = window.__nswpTest;
    let top = t.console.group;
    while (top.parent) top = top.parent;
    let flat = null;
    top.traverse((o) => {
      if (!flat && o.isMesh && !o.isInstancedMesh && o.geometry.type === "PlaneGeometry" && o.material.isMeshBasicMaterial && o.material.map?.isCanvasTexture) flat = o;
    });
    const canvas = Object.assign(document.createElement("canvas"), { width: 512, height: 320 });
    const g = canvas.getContext("2d");
    g.fillStyle = "#10303c";
    g.fillRect(0, 0, 512, 320);
    g.strokeStyle = "#7ff0d8";
    g.lineWidth = 10;
    g.strokeRect(8, 8, 496, 304);
    g.fillStyle = "#eafffa";
    g.font = "bold 58px sans-serif";
    g.textAlign = "center";
    g.fillText("Start the show", 256, 180);
    const sign = new flat.constructor(flat.geometry.clone(), flat.material.clone());
    sign.material.map = new flat.material.map.constructor(canvas);
    sign.material.color.set(0xffffff);
    Object.assign(sign.material, { transparent: false, opacity: 1, depthTest: true, depthWrite: true });
    sign.geometry.computeBoundingBox();
    const b = sign.geometry.boundingBox;
    sign.scale.set(0.9 / (b.max.x - b.min.x), 0.56 / (b.max.y - b.min.y), 1);
    let cam = null;
    top.traverse((o) => {
      if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o;
    });
    const eyes = cam.getWorldPosition(cam.position.clone());
    sign.position.set(eyes.x + 0.15, 1.35, eyes.z - 1.6);
    top.add(sign);
    window.__pressed = 0;
    window.__sign = sign;
    t.controls.means([{ meaning: "use", says: "Start the show", things: [sign] }]).on("use", () => window.__pressed++);
    return sign.position.toArray();
  });
  const spot = [signAt[0] + 0.2, signAt[1] - 0.12, signAt[2]];
  const sign = await pointed(spot);
  check("on a sign in reach: the dot is on it", sign.on === "mean" && sign.dot === 1 && near(sign.at, spot, 0.03), { sign, spot });
  check("it looks the same size as on the menu", Math.abs(sign.degrees - menu.degrees) < 0.08 && sign.degrees > 0.4, { sign: sign.degrees, menu: menu.degrees });
  await shot("sign");
  await trigger("right");
  await release("right");
  check("and a press there does what the sign means", (await page.evaluate(() => window.__pressed)) === 1, null);
  await page.evaluate(() => void (window.__sign.position.z -= 2.5));
  const farSign = await pointed([signAt[0], signAt[1], signAt[2] - 2.5]);
  check("on the same sign out of reach: nothing", farSign.on === null && farSign.dot === 0, farSign);
  await page.evaluate(() => window.__sign.removeFromParent());

  // ---- A panel the page draws itself, which names its buttons: the one pointed at is lit.
  const drawn = await page.evaluate(() => {
    const t = window.__nswpTest;
    const [W, H] = [960, 600];
    const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
    const g = canvas.getContext("2d");
    g.fillStyle = "#0b1822";
    g.fillRect(0, 0, W, H);
    g.fillStyle = "#eafffa";
    g.font = "bold 54px sans-serif";
    g.fillText("Visits this week", 50, 100);
    const names = ["Day", "Week", "Month"];
    const boxes = names.map((id, i) => ({ id, x: (50 + i * 295) / W, y: 440 / H, w: 265 / W, h: 110 / H }));
    names.forEach((n, i) => {
      g.fillStyle = "#1c2f3d";
      g.fillRect(50 + i * 295, 440, 265, 110);
      g.fillStyle = "#eafffa";
      g.fillText(n, 85 + i * 295, 513);
    });
    const Texture = window.__sign.material.map.constructor;
    window.__heard = [];
    const at = window.__sign.position;
    const panel = t.panels.open({ kind: "custom", title: "Counts", texture: new Texture(canvas), aspect: W / H, onPress: (x, y) => window.__heard.push([x, y]), buttons: () => boxes }, { keep: false, place: { position: [at.x, 1.4, at.z + 2.5], yaw: 0, pitch: 0, width: 0.9 } });
    panel.group.updateMatrixWorld(true);
    window.__drawn = panel;
    const place = (x, y) => panel.group.localToWorld(at.clone().set(x - 0.5, (0.5 - y) * (H / W), 0)).toArray();
    return { week: place(boxes[1].x + boxes[1].w / 2, boxes[1].y + boxes[1].h / 2), empty: place(0.5, 0.4) };
  });
  const litHere = () => page.evaluate(() => { const m = window.__drawn.group.getObjectByName("nswp-panel-lit"); return m ? Math.round((m.position.x + 0.5) * 100) / 100 : null; });
  const named = await pointed(drawn.week);
  const drawnLit = await litHere();
  check("on a drawn panel's own button: it is lit, with the dot on it", named.says === "button" && named.dot === 1 && Math.abs((drawnLit ?? 0) - 0.5) < 0.03, { named, lit: drawnLit });
  await shot("drawn-panel");
  await trigger("right");
  await release("right");
  const heard = await page.evaluate(() => window.__heard);
  check("and the page hears the press there", heard.length === 1 && Math.abs(heard[0][0] - 0.5) < 0.05 && heard[0][1] > 0.73, heard);
  const blank = await pointed(drawn.empty);
  check("on an empty place of it: a quiet dot, and nothing lit", blank.says === "empty" && (await litHere()) === null, { blank, lit: await litHere() });
  await page.evaluate(() => window.__drawn.close());

  // ---- A door.
  await page.evaluate(() => window.__nswpTest.teleport(0, -6));
  await page.waitForTimeout(900);
  const doors = await page.evaluate(() => window.__nswpTest.doors().map((d) => [d.at[0], 1.4, d.at[2]]));
  const door = await pointed(doors[0]);
  check("on a door in reach: the dot is on it", door.on === "door" && door.dot === 1, { door, doors });
  await shot("door");
  // Just arrived: the line the kit says hangs in front of a near door, its word More on the way to the door's middle.
  const behindMore = async (x, z) => {
    await page.evaluate(([x, z]) => window.__nswpTest.teleport(x, z), [x, z]);
    await page.waitForTimeout(900);
    await page.evaluate(() => window.__nswpTest.controls.say("You are in the room.", "Others here can see you, and your microphone is off."));
    await page.waitForTimeout(400);
    const more = await page.evaluate(() => {
      const b = window.__nswpTest.console.boards().find((k) => k.boxes[0]?.id === "said-more");
      if (!b) return null;
      const { min, max } = b.surface.geometry.boundingBox ?? (b.surface.geometry.computeBoundingBox(), b.surface.geometry.boundingBox);
      const k = b.boxes[0];
      return b.surface.localToWorld(b.surface.position.clone().set(min.x + (k.x + k.w / 2) * (max.x - min.x), max.y - (k.y + k.h / 2) * (max.y - min.y), 0)).toArray();
    });
    return { more, seen: more && (await pointed(more)) };
  };
  const nearDoor = await behindMore(doors[0][0], doors[0][2] + 1.5);
  check("through the word More at a near door: the hand is on the door", nearDoor.seen?.on === "door" && nearDoor.seen.dot === 1, nearDoor);
  await shot("door-behind-more");
  const open = await behindMore(0, -2);
  check("with only the floor behind it: the hand is on More", open.seen?.on === "panel" && open.seen.says === "button", open);
  await shot("more");
  await trigger("right");
  await release("right");
  const rest = await page.evaluate(() => window.__nswpTest.console.saying ?? null);
  check("and a press there shows the rest of the words", /your microphone is off/.test(rest ?? ""), rest);
  await page.evaluate(() => window.__nswpTest.teleport(0, -2));
  await page.waitForTimeout(900);
  const farDoor = await pointed(doors[0]);
  check("on a door out of reach: nothing", farDoor.on === null && farDoor.dot === 0, farDoor);
  const floor = await pointed([0.4, 0, -4]);
  check("on the floor: nothing", floor.on === null && floor.dot === 0, floor);
  await shot("floor");

  // ---- The arch on a forearm turned palm up: pressed over more than is drawn, with the dot kept on what is drawn.
  await page.evaluate(() => {
    let top = window.__nswpTest.console.group;
    while (top.parent) top = top.parent;
    let cam = null;
    top.traverse((o) => {
      if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o;
    });
    cam.parent.updateMatrixWorld(true);
    const eyes = cam.getWorldPosition(cam.position.clone());
    const a = cam.parent.worldToLocal(eyes.clone().set(eyes.x - 0.06, eyes.y - 0.3, eyes.z - 0.32));
    const ctl = window.__xr.controllers.left;
    [ctl.position.x, ctl.position.y, ctl.position.z] = a.toArray();
    [ctl.quaternion.x, ctl.quaternion.y, ctl.quaternion.z, ctl.quaternion.w] = [0, 0, Math.SQRT1_2, Math.SQRT1_2];
  });
  await page.waitForTimeout(1500);
  /** A place on the arch's face, `out` halves of its width from its middle; and how far out the dot is, the same way. */
  const onArch = (out) =>
    page.evaluate((out) => {
      const m = window.__nswpTest.console.group.getObjectByName("nswp-arch");
      m.updateWorldMatrix(true, false);
      m.geometry.computeBoundingBox();
      const half = m.geometry.boundingBox.max.x;
      if (out !== null) return m.localToWorld(m.position.clone().set(half * out, 0, 0)).toArray();
      let top = m;
      while (top.parent) top = top.parent;
      return m.worldToLocal(top.getObjectByName("nswp-press-dot").getWorldPosition(m.position.clone())).x / half;
    }, out);
  const beside = await pointed(await onArch(1.25));
  const out = await onArch(null);
  check("just beside the arch, where it still takes a press: the dot is on the arch's edge", beside.on === "panel" && beside.dot === 1 && Math.abs(Math.abs(out) - 1) < 0.06, { beside, out });
  console.log("the dot beside the arch, in halves of its width from its middle:", out);
  await shot("arch");

  check("nothing went wrong on the page", errors.length === 0, errors);
  check("nothing was asked of anywhere else", elsewhere.size === 0, [...elsewhere]);
} finally {
  await browser.close();
}

console.log(JSON.stringify(results, null, 2));
const total = Object.keys(results).length;
console.log(fail.length ? `\n${fail.length} of ${total} checks failed: ${fail.join("; ")}` : `\nall ${total} checks passed`);
process.exit(fail.length ? 1 : 0);
