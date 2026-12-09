// While the crossing's card is up, the visitor stays in the chamber and the card stays in front of them
// (docs/backlog/crossing-keeps-them-in.md; the owner's Quest, 2026-12-09: he walked out of the chamber with the stick,
// and the card was left a small thing on the wall behind him). In a made-up Quest 3, the trial stands in for a
// client (the page's `crossingCard` hook calls `crossing.ask`):
//   - the left stick pushed forward for 3 s: still inside, the card in view;
//   - a mover that never asks `allows` (the rig shifted from outside the kit for 3 s): still inside, the card in view;
//   - the head turned right round: the card comes round in front of them, in reach;
//   - the right stick snap-turns them, and the card follows;
//   - the headset itself carries the head 1 m (a step in the room): the rig is never moved against their body, the card
//     follows, and past the line it says to step back in;
//   - the card put away (as Back does): the stick walks them out.
// Pictures in SHOTS/crossing-keeps-them-in/ (never committed).
//
// Sealed: no host resolves, every request answered here, no relay answered. Real: the Grove as built, the kit.
// Made up: the headset, its sticks and buttons (iwer). The visitor's saved choice here is walking smoothly
// (`nswp:comfort`), so a held stick walks; their hands point at the floor, so no ray rests on the card.
//
//   node scripts/build-sites.mjs grove && npm run trial -- trials/crossing-keeps-them-in.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";

setTimeout(() => {
  console.error("crossing-keeps-them-in: gave up after 5 minutes");
  process.exit(2);
}, 5 * 60_000).unref();
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

// A local host: the page gives the card's hook (`crossingCard`) only there.
const WORLD = "https://grove.localhost";
const REAL = "https://grove.bitblocks.network";
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
// The chamber's own figures (chamber.ts, CROSSING_HOLD): the head this far from its middle at the most.
const INSIDE = 1.8 - 0.35;
const CARD = {
  title: "The Gallery",
  address: "gallery.bitblocks.network",
  lines: [{ text: "A world of pictures. Verified for this site." }],
  buttons: [
    { id: "go", label: "Go" },
    { id: "back", label: "Back" },
  ],
  lead: "go",
};

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true }); window.__nswpTrial = { gate: true }; try { if (location.origin === "${WORLD}") localStorage.setItem("nswp:comfort", JSON.stringify({ move: "smooth", turn: "steps", turnStep: 45, narrow: false, fade: false, moveHand: "left" })); } catch {}`);
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === REAL && url.pathname.startsWith("/items/")) {
      const file = join(NSWP, "sites", "items", "models", url.pathname.slice("/items/".length));
      return existsSync(file) ? fulfill(route, { status: 200, contentType: TYPES[extname(file)] ?? "application/octet-stream", headers: { "access-control-allow-origin": "*" }, body: readFileSync(file) }) : fulfill(route, { status: 404, body: "" });
    }
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => m.type() === "error" && (m.text().includes("[nswp]") || /^(TypeError|ReferenceError|RangeError|Error):/.test(m.text()) || /Shader Error/.test(m.text())) && errors.push(m.text().slice(0, 300)));
  const until = async (ask, ms = 15000) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await page.waitForTimeout(100);
    }
  };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 60000);
  // Entered by a real click on the bar's VR key.
  const enter = page.locator("nswp-hud").getByRole("button", { name: /^(Enter )?VR\b/ }).first();
  const presenting = () => ev(() => window.__nswpTest.state.xr === "presenting");
  for (let tries = 0; tries < 3 && !(await presenting()); tries++) {
    await until(() => enter.isVisible(), 30000);
    const box = await enter.boundingBox();
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await until(presenting, 20000);
  }
  check("a session starts in the made-up headset", await presenting(), await ev(() => window.__nswpTest.state.xr));
  await page.waitForTimeout(1500);

  const shots = join(SHOTS, "crossing-keeps-them-in");
  mkdirSync(shots, { recursive: true });
  const measured = (results.measured = {});
  /** Each picture with what it shows: the card's distance from the eyes, its size and its angle off the gaze, as the page has them. */
  const shot = async (name) => {
    measured[name] = await ev(() => {
      const t = window.__nswpTest;
      const card = t.crossingCard.cardPlace();
      return card ? { away: Math.round(card.away * 1000) / 1000, size: card.size.map((n) => Math.round(n * 1000) / 1000), at: card.at.map((n) => Math.round(n * 100) / 100), head: t.where().map((n) => Math.round(n * 100) / 100), yaw: Math.round(t.headLook?.().yaw ?? NaN) } : null;
    });
    await page.screenshot({ path: join(shots, `${name}.png`) });
  };
  /** Where the head is on the floor, which way it looks (degrees), and where the card is: as the page draws them. */
  const seen = () =>
    ev(() => {
      const t = window.__nswpTest;
      const [x, z] = t.where();
      const card = t.crossingCard.cardPlace();
      return { head: [x, z], yaw: t.headLook?.().yaw ?? null, heading: t.heading(), card: card?.at ?? null, crossing: t.crossing() };
    });
  /** The card is in front of the head (within 35° of where it looks) and within reach (0.6 to 1.6 m). */
  const inView = (s) => {
    if (!s.card || s.yaw === null) return { ok: false, why: "no card or no head" };
    const dx = s.card[0] - s.head[0];
    const dz = s.card[2] - s.head[1];
    const bearing = (Math.atan2(-dx, -dz) * 180) / Math.PI;
    const off = Math.abs(((bearing - s.yaw + 540) % 360) - 180);
    const away = Math.hypot(dx, dz);
    return { ok: off <= 35 && away >= 0.6 && away <= 1.6, off: Math.round(off), away: Math.round(away * 100) / 100 };
  };
  const from = (a, b) => Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]) * 100) / 100;

  // Both hands low at their sides, pointing at the floor: a ray resting on the card keeps it still and takes the
  // sticks (for scrolling it), as it should; here nothing points at it.
  await ev(() => {
    const down = [Math.sin((-70 * Math.PI) / 360), 0, 0, Math.cos((-70 * Math.PI) / 360)];
    for (const side of ["left", "right"]) window.__xr.controllers[side].quaternion.set(...down);
  });
  await page.waitForTimeout(300);
  // The card up, as a client's Airlock puts it.
  await ev((c) => window.__nswpTest.crossingCard.ask(c), CARD);
  await page.waitForTimeout(1200);
  const start = await seen();
  const middle = start.head;
  check("the card is up in front of them, the room round them", start.crossing !== "none" && inView(start).ok, { start, view: inView(start) });

  // 1. The left stick pushed forward for 3 seconds.
  await ev(() => window.__xr.controllers.left.updateAxes("thumbstick", 0, -0.95));
  await page.waitForTimeout(3000);
  await ev(() => window.__xr.controllers.left.updateAxes("thumbstick", 0, 0));
  await page.waitForTimeout(400);
  const pushed = await seen();
  // Walking smoothly (their saved choice here), 3 s is far more than the room: they walked to its edge and stopped.
  check("the stick pushed for 3 s: they walked, to the edge of the room and no further", from(pushed.head, middle) >= INSIDE - 0.15 && from(pushed.head, middle) <= INSIDE + 0.02, { from: from(pushed.head, middle), inside: INSIDE });
  check("the stick pushed for 3 s: the card in view", inView(pushed).ok, inView(pushed));
  await shot("1-after-the-stick");

  // 2. A mover that never asks: the rig shifted from outside the kit, 1.4 m/s for 3 seconds.
  await ev(async () => {
    let top = window.__nswpTest.console.group;
    while (top.parent) top = top.parent;
    let cam = null;
    top.traverse((o) => {
      if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o;
    });
    const rig = cam.parent;
    const end = performance.now() + 3000;
    while (performance.now() < end) {
      rig.position.z -= 1.4 / 20;
      rig.position.x += 0.5 / 20;
      await new Promise((r) => setTimeout(r, 50));
    }
  });
  await page.waitForTimeout(400);
  const shoved = await seen();
  check("a mover that never asks, for 3 s: still inside the room", from(shoved.head, middle) <= INSIDE + 0.05, { from: from(shoved.head, middle), inside: INSIDE });
  check("a mover that never asks: the card in view", inView(shoved).ok, inView(shoved));

  // 3. The head turned right round (the headset's own turn, as a body turns in a room).
  await ev(() => window.__xr.quaternion.set(0, Math.sin((150 * Math.PI) / 360), 0, Math.cos((150 * Math.PI) / 360)));
  await page.waitForTimeout(2000);
  const turned = await seen();
  check("the head turned 150°: the card came round in front of them, in reach", inView(turned).ok, { view: inView(turned), yaw: turned.yaw });
  await shot("3-after-turning-round");

  // 4. The right stick snap-turns them: turning stays theirs, and the card follows.
  const headingBefore = turned.heading;
  await ev(() => window.__xr.controllers.right.updateAxes("thumbstick", 0.95, 0));
  await page.waitForTimeout(400);
  await ev(() => window.__xr.controllers.right.updateAxes("thumbstick", 0, 0));
  await page.waitForTimeout(2000);
  const snapped = await seen();
  check("the right stick still turns them", Math.abs(snapped.heading - headingBefore) >= 10, { before: headingBefore, after: snapped.heading });
  check("snap-turned: the card in view", inView(snapped).ok, inView(snapped));
  check("still inside after all of it", from(snapped.head, middle) <= INSIDE + 0.05, from(snapped.head, middle));

  // 5. Their own body: the made-up headset itself carries the head 1 m (a step in the room). The rig is never moved
  // against their body; the card follows them, and says to step back in once they are past the line.
  const rigAt = () =>
    ev(() => {
      let top = window.__nswpTest.console.group;
      while (top.parent) top = top.parent;
      let cam = null;
      top.traverse((o) => {
        if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o;
      });
      return cam.parent.position.toArray().map((n) => Math.round(n * 1000) / 1000);
    });
  const rigBefore = await rigAt();
  const headBefore = (await seen()).head;
  await ev(async () => {
    const p = window.__xr.position;
    const [x0, z0] = [p.x, p.z];
    for (let i = 1; i <= 20; i++) {
      p.set(x0, p.y, z0 - i * 0.05);
      await new Promise((r) => setTimeout(r, 50));
    }
  });
  await page.waitForTimeout(1500);
  const stepped = await seen();
  const rigAfter = await rigAt();
  check("the headset itself moves the head 1 m: the head went", from(stepped.head, headBefore) >= 0.9, { from: from(stepped.head, headBefore) });
  check("the headset itself moves the head 1 m: the rig stays where it was", rigAfter.every((n, i) => Math.abs(n - rigBefore[i]) < 0.002), { before: rigBefore, after: rigAfter });
  check("the headset itself moves the head 1 m: the card in view", inView(stepped).ok, inView(stepped));
  const stepBack = await ev(() => {
    let top = window.__nswpTest.console.group;
    while (top.parent) top = top.parent;
    return top.getObjectByName("nswp-crossing-step-back")?.visible === true;
  });
  results["stepped out by their own feet: past the line, and the step-back line shown"] = { past: from(stepped.head, middle) > INSIDE + 0.05, shown: stepBack };
  if (from(stepped.head, middle) > INSIDE + 0.05) check("past the line by their own feet: \"Step back into the chamber\" shows", stepBack, stepBack);
  await shot("5-stepped-out-by-their-own-feet");
  // And back where they stood.
  await ev(async () => {
    const p = window.__xr.position;
    const [x0, z0] = [p.x, p.z];
    for (let i = 1; i <= 20; i++) {
      p.set(x0, p.y, z0 + i * 0.05);
      await new Promise((r) => setTimeout(r, 50));
    }
  });
  await page.waitForTimeout(600);

  // 6. The card put away, as Back does: the room opens and the stick walks them out.
  await ev(() => window.__nswpTest.crossingCard.dismiss());
  await page.waitForTimeout(600);
  await ev(() => window.__xr.controllers.left.updateAxes("thumbstick", 0, -0.95));
  await page.waitForTimeout(3000);
  await ev(() => window.__xr.controllers.left.updateAxes("thumbstick", 0, 0));
  await page.waitForTimeout(400);
  const free = await seen();
  check("the card put away: the stick walks them out of the room", from(free.head, middle) > INSIDE + 0.3, { from: from(free.head, middle), crossing: free.crossing });
  check("nothing went wrong on the page", errors.length === 0, errors);
} finally {
  await browser.close();
}

console.log(JSON.stringify(results, null, 2));
if (fail.length) {
  console.error(`crossing-keeps-them-in: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log("crossing-keeps-them-in: all passed");
