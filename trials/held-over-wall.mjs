// A held thing never goes into a wall (docs/backlog/held-thing-never-clips.md; nswp-agents D273): at a desk and on a
// phone, the held blaster is drawn over the world (held-over.ts), so a wall square in front of the visitor, nearer
// than the blaster's muzzle, cuts nothing out of it. In a headset it stays true to depth.
//
// How it is seen: a flat magenta wall, unlit, stood square in front of the eye, 0.3 m off (nearer than the blaster),
// and 1 m off (behind it, and near enough that no floor shows). Each time, how much of the blaster's own box on the view is not wall. Drawn over, the
// two are the same; cut by the wall, the near one would be mostly wall. Pictures of both, at a desk and on a phone,
// and for contrast the near wall again with the squeeze taken off in the page: then it is cut away.
// Then a made-up Quest 3: in a headset the blaster is in the hand, and nothing in the scene is drawn over.
//
// And it never covers a card (held-clear.ts): a panel of the kit's is hung behind the blaster, at a desk and in the
// headset. The blaster turns faint and the panel is read through it; the panel taken away, it is itself again.
//
// Real: this checkout's Grove (sites/grove/dist), the kit, the dart blaster's model and note (sites/items/items.json).
// Stand-ins: the blaster's note signed by a key made for the run, answered by this script as every relay; the wall.
// Sealed: no host resolves, every request answered here. Pictures in SHOTS/held-over-wall/ (never committed).
//
//   node scripts/build-sites.mjs grove && npm run trial -- trials/held-over-wall.mjs
import { ROOT as NSWP, HOST, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { existsSync, mkdirSync, readFileSync } = await import("node:fs");
const { extname, join, normalize } = await import("node:path");

setTimeout(() => {
  console.error("held-over-wall: gave up after 6 minutes");
  process.exit(2);
}, 6 * 60_000).unref();

const WORLD = `https://${HOST}:4399`;
const REAL = "https://grove.bitblocks.network";
const DIST = join(NSWP, "sites", "grove", "dist");
if (!existsSync(join(DIST, "app.js"))) throw new Error("The Grove isn't built in this checkout. Run `npm run build` first.");
const core = await import(`${NSWP}/packages/core/dist/index.js`);
const { createHash } = await import("node:crypto");
const standIn = new Uint8Array(createHash("sha256").update("held-over-wall stand-in maker").digest());
const described = JSON.parse(readFileSync(join(NSWP, "sites", "items", "items.json"), "utf8")).find((i) => i.d === "dart-blaster");
const BLASTER = core.finalizeEvent(core.buildItem({ ...described, now: Math.floor(Date.now() / 1000) }), standIn);
const COORD = `${BLASTER.kind}:${BLASTER.pubkey}:dart-blaster`;
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".webp": "image/webp", ".ogg": "audio/ogg", ".png": "image/png", ".glb": "model/gltf-binary", ".svg": "image/svg+xml", ".css": "text/css" };
const out = join(SHOTS, "held-over-wall");
mkdirSync(out, { recursive: true });

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const errors = [];

const open = async (name, o) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: o.viewport, ...(o.touch ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) });
  await ctx.addInitScript(o.headset ? `${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true }); window.__nswpTrial = { gate: true };` : "window.__nswpTrial = { gate: true };");
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === REAL && url.pathname.startsWith("/items/")) {
      const file = join(NSWP, "sites", "items", "models", url.pathname.slice("/items/".length));
      return existsSync(file) ? fulfill(route, { status: 200, contentType: TYPES[extname(file)] ?? "application/octet-stream", headers: { "access-control-allow-origin": "*" }, body: readFileSync(file) }) : fulfill(route, { status: 404, body: "" });
    }
    if (url.origin !== WORLD) return route.abort();
    const path = url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname;
    const on = normalize(join(DIST, path));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) =>
    ws.onMessage((m) => {
      let msg;
      try { msg = JSON.parse(String(m)); } catch { return; }
      if (msg[0] !== "REQ") return;
      if (msg.slice(2).some((f) => f.kinds?.includes(BLASTER.kind) && f.authors?.includes(BLASTER.pubkey))) ws.send(JSON.stringify(["EVENT", msg[1], BLASTER]));
      ws.send(JSON.stringify(["EOSE", msg[1]]));
    }),
  );
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`${name}: ${String(e).slice(0, 200)}`));
  page.on("console", (m) => /Shader Error|THREE\.WebGLProgram/.test(m.text()) && errors.push(`${name}: ${m.text().slice(0, 200)}`));
  const until = async (fn, ms = 60000) => { const end = Date.now() + ms; while (Date.now() < end) { try { const g = await fn(); if (g) return g; } catch { /* not yet */ } await page.waitForTimeout(250); } return null; };
  await page.goto(`${WORLD}/`, { timeout: 180000 });
  await until(() => page.evaluate(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 180000);
  const first = await page.evaluate((c) => window.__nswpTest.hold(c), COORD);
  const held = first.ok ? first : await page.evaluate((c) => window.__nswpTest.hold(c), COORD);
  await until(() => page.evaluate(() => window.__nswpTest.play()?.script === "running"), 20000);
  await page.evaluate(() => window.__nswpTest.face(0, 0));
  await page.waitForTimeout(2000);
  return { ctx, page, until, held: held.ok };
};

/** Stand a flat magenta wall square in front of the eye, `metres` off (0: take it away). */
const wall = (page, metres) =>
  page.evaluate((m) => {
    let top = window.__nswpTest.console.group;
    while (top.parent) top = top.parent;
    let cam = null;
    let basic = null;
    let mesh = null;
    top.traverse((o) => {
      if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o;
      if (!basic && o.isMesh && o.material?.type === "MeshBasicMaterial") basic = o.material;
      if (!mesh && o.isMesh) mesh = o;
    });
    top.getObjectByName("trial-wall")?.removeFromParent();
    if (!m) return true;
    const geometry = new mesh.geometry.constructor();
    const Attr = mesh.geometry.attributes.position.constructor;
    geometry.setAttribute("position", new Attr(new Float32Array([-10, -10, 0, 10, -10, 0, 10, 10, 0, -10, 10, 0]), 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    const material = basic.clone();
    Object.assign(material, { map: null, alphaMap: null, transparent: false, opacity: 1, depthTest: true, depthWrite: true, side: 2, fog: false, toneMapped: false, vertexColors: false });
    material.color.setRGB(1, 0, 1);
    material.needsUpdate = true;
    const w = new mesh.constructor(geometry, material);
    w.name = "trial-wall";
    const at = cam.getWorldPosition(cam.position.clone());
    const ahead = cam.getWorldDirection(cam.position.clone());
    w.position.copy(at).addScaledVector(ahead, m);
    cam.getWorldQuaternion(w.quaternion);
    top.add(w);
    return true;
  }, metres);

/** How many parts are drawn faint (held-clear.ts), and how much of them is still seen. */
const faint = (page) =>
  page.evaluate(() => {
    let top = window.__nswpTest.console.group;
    while (top.parent) top = top.parent;
    let parts = 0;
    let share = 1;
    top.traverse((o) => {
      for (const m of o.isMesh ? [o.material].flat() : []) if (m?.blendAlpha > 0) parts++, (share = Math.min(share, m.blendAlpha));
    });
    return { parts, share };
  });
/** Hang a panel 0.8 m from the eyes, straight behind the blaster, and look; take it away, and look again. */
const card = async (page, name, until) => {
  await page.evaluate(() => {
    const t = window.__nswpTest;
    let top = t.console.group;
    while (top.parent) top = top.parent;
    let cam = null;
    top.traverse((o) => {
      if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o;
    });
    const at = cam.getWorldPosition(cam.position.clone());
    const panel = t.panels.open({ kind: "note", title: "Little trefoil", text: "Made by Ada\n\n# 900 sats\nYours to keep. Its colours move as you turn it.\nDon't pay twice: look again first.\nOne more line to read through it." }, { keep: false, place: { width: 0.6 } });
    const way = window.__trialWay ? cam.position.clone().fromArray(window.__trialWay) : cam.getWorldDirection(cam.position.clone());
    panel.group.position.copy(at).addScaledVector(way.normalize(), 0.8);
    panel.group.lookAt(at);
    window.__trialPanel = panel;
  });
  const on = await until(async () => ((await faint(page)).share === 0.18 ? faint(page) : null), 5000);
  check(`${name}: before a card it is faint`, !!on?.parts, await faint(page));
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(out, `${name}-card.png`) });
  await page.evaluate(() => window.__trialPanel.close());
  const off = await until(async () => ((await faint(page)).parts === 0 ? "solid" : null), 5000);
  check(`${name}: the card away, it is itself again`, off === "solid", await faint(page));
  await page.screenshot({ path: join(out, `${name}-card-away.png`) });
};

/** Of the blaster's own box on the view, the share that isn't wall. Decoded by the page itself from a picture. */
const notWall = async (page, path) => {
  const box = await page.evaluate(() => window.__nswpTest.heldOnView());
  await page.screenshot({ path });
  // Counted from the world's canvas alone: the bar and the counter over the box are the page's, not the wall's.
  await page.evaluate(() => {
    const canvas = document.querySelector("canvas");
    for (const e of document.querySelectorAll("body *")) if (e !== canvas && !e.contains(canvas)) e.dataset.trialHidden = e.style.visibility || "-", (e.style.visibility = "hidden");
  });
  await page.waitForTimeout(150);
  const png = await page.screenshot({ path: path.replace(/\.png$/, "-canvas-only.png") });
  await page.evaluate(() => {
    for (const e of document.querySelectorAll("[data-trial-hidden]")) (e.style.visibility = e.dataset.trialHidden === "-" ? "" : e.dataset.trialHidden), delete e.dataset.trialHidden;
  });
  const share = await page.evaluate(
    async ({ b64, box }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.width;
      c.height = img.height;
      const g = c.getContext("2d");
      g.drawImage(img, 0, 0);
      const k = img.width / innerWidth;
      // Only what is on the view: its grip runs off the foot, and what is past the edge would read as not wall.
      const x0 = Math.max(0, Math.round(box.x * k));
      const y0 = Math.max(0, Math.round(box.y * k));
      const x1 = Math.min(img.width, Math.round((box.x + box.w) * k));
      const y1 = Math.min(img.height, Math.round((box.y + box.h) * k));
      const d = g.getImageData(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)).data;
      let wall = 0;
      // Magenta by its hue, however dark the view's edge draws it (the world's vignette darkens the corner).
      for (let i = 0; i < d.length; i += 4) {
        const [r, gr, b] = [d[i], d[i + 1], d[i + 2]];
        if (r > 40 && b > 40 && gr < 0.3 * Math.min(r, b) && Math.abs(r - b) < 0.2 * Math.max(r, b)) wall++;
      }
      return 1 - wall / (d.length / 4);
    },
    { b64: png.toString("base64"), box },
  );
  return { box, share: Math.round(share * 1000) / 1000 };
};

/** How many materials in the scene are drawn over the world (held-over.ts), and how many meshes the held thing has. */
const overCount = (page) =>
  page.evaluate(() => {
    let top = window.__nswpTest.console.group;
    while (top.parent) top = top.parent;
    let over = 0;
    top.traverse((o) => {
      const ms = o.isMesh ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of ms) if (m?.customProgramCacheKey?.().includes("nswp-held-over")) over++;
    });
    return over;
  });

try {
  for (const screen of [
    { name: "desk", viewport: { width: 1100, height: 700 } },
    { name: "phone", viewport: { width: 390, height: 844 }, touch: true },
  ]) {
    const { ctx, page, held, until } = await open(screen.name, screen);
    check(`${screen.name}: the blaster in hand`, held, held);
    check(`${screen.name}: drawn over the world (its materials its own copies)`, (await overCount(page)) > 0, await overCount(page));
    // The way from the eyes to the middle of it on the view.
    await page.evaluate(() => {
      const b = window.__nswpTest.heldOnView();
      let top = window.__nswpTest.console.group;
      while (top.parent) top = top.parent;
      let cam = null;
      top.traverse((o) => {
        if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o;
      });
      const to = cam.position.clone().set(((b.x + b.w / 2) / innerWidth) * 2 - 1, Math.max(-0.7, 1 - ((b.y + b.h / 2) / innerHeight) * 2), 0.5).unproject(cam);
      window.__trialWay = to.sub(cam.getWorldPosition(cam.position.clone())).toArray();
    });
    await card(page, screen.name, until);
    // 1 m: behind it (it is held 0.38 m off at the least), and near enough that no floor shows under it.
    await wall(page, 1);
    await page.waitForTimeout(600);
    const far = await notWall(page, join(out, `${screen.name}-wall-1m.png`));
    await wall(page, 0.3);
    await page.waitForTimeout(600);
    const near = await notWall(page, join(out, `${screen.name}-wall-0.3m.png`));
    check(`${screen.name}: the wall 1 m off is behind it, and the box isn't empty`, far.share > 0.15, far);
    check(`${screen.name}: the wall 0.3 m off cuts nothing out of it`, Math.abs(near.share - far.share) < 0.03, { near, far });
    // For contrast: the squeeze taken off its copies in the page (they are left as they are by the kit after), and
    // the same near wall cuts most of it away. Without this, a wall that missed it would pass as well.
    await page.evaluate(() => {
      let top = window.__nswpTest.console.group;
      while (top.parent) top = top.parent;
      top.traverse((o) => {
        for (const m of o.isMesh ? (Array.isArray(o.material) ? o.material : [o.material]) : []) {
          if (!m?.customProgramCacheKey?.().includes("nswp-held-over")) continue;
          m.onBeforeCompile = () => {};
          m.customProgramCacheKey = () => "trial-contrast";
          m.needsUpdate = true;
        }
      });
    });
    await page.waitForTimeout(800);
    const cut = await notWall(page, join(out, `${screen.name}-wall-0.3m-contrast-not-drawn-over.png`));
    check(`${screen.name}, for contrast: not drawn over, the same wall cuts most of it away`, cut.share < far.share / 3, { cut, far });
    results[`${screen.name}: shares not wall`] = { far: far.share, near: near.share, contrast: cut.share };
    await wall(page, 0);
    await ctx.close();
  }

  // In a headset: in the hand, true to depth, nothing drawn over.
  {
    const { ctx, page, until, held } = await open("headset", { viewport: { width: 1100, height: 700 }, headset: true });
    check("headset page: the blaster in hand at the desk first, drawn over", held && (await overCount(page)) > 0, await overCount(page));
    await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "look"));
    const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
    await until(() => enter.isVisible(), 20000);
    const box = await enter.boundingBox();
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    const presenting = await until(() => page.evaluate(() => window.__nswpTest.state.xr === "presenting"), 30000);
    check("headset: the session starts", !!presenting, await page.evaluate(() => window.__nswpTest.state.xr));
    const back = await until(async () => ((await overCount(page)) === 0 ? "none" : null), 10000);
    check("headset: nothing drawn over: the held thing is true to depth", back === "none", await overCount(page));
    await page.screenshot({ path: join(out, "headset.png") });
    // The hand held up before the eyes, as somebody pointing at a card does.
    await page.evaluate(() => {
      const x = window.__xr;
      x.controllers.right.position.set(x.position.x + 0.08, x.position.y - 0.12, x.position.z - 0.35);
    });
    await page.waitForTimeout(500);
    await card(page, "headset", until);
    await ctx.close();
  }
  check("nothing went wrong on the pages, and every shader compiled", errors.length === 0, errors);
} finally {
  await browser.close();
}

console.log(JSON.stringify({ results, pictures: out }, null, 2));
if (fail.length) {
  console.error(`held-over-wall: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log("held-over-wall: all passed");
