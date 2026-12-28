// Sitting on a world's seats (docs/plans/seats.md, part 3; seating.ts, sites/shared/world.ts, the Docent's `setSeat`):
// in this checkout's Gallery as built, whose two benches are seats ("Sit on the bench"). A bench a world's code puts in
// the open is the kit's one line, `kit.bench` (part 4), asked for after the world is built.
//   Desk, by real mouse presses and keys:
//     A. a click on a bench from in front of it: walked to its front, faded, seated on it, facing out, the view lower,
//        "Stand up" leading the bar and "Sit on the bench" gone;
//     B. W: stood up just in front of it, the view back up;
//     C. a click on it from behind: walked round its nearer end, never through it, and seated;
//     D. "Stand up", then the bar's own "Sit on the bench" while near it: seated again.
//     D2. the same the intense way, which is how a desk starts: "Sit on the bench" walks them there and seats them; a
//        key on the way puts it aside, and a doorway walked into afterwards takes them, as it did before. The mouse
//        moved on the way turns the view, and it stays exactly where the hand left it while the kit walks.
//     C2. `kit.bench` 2.4 m long: drawn, solid 2.4 m across, its seat 2.4 m, which seats four.
//   E. An upright phone: a tap on a bench seats them, the view lower.
//   F. A made-up headset (iwer), entered by a real press: the trigger on a bench seats them at once, faded, the view
//      not lowered (their own head is where it is); walking off it in their own room stands them.
//   G. Two visitors in the room: Ada sits on a bench; Ben sees her seated on it, at its height, with no small seat of
//      her Docent's own; Ben's press on the same bench takes its other place.
//   H. No page errors.
// What is real: the Gallery as built, its rules, the kit in it, a real Chrome and its WebRTC between the two. Stand-ins:
// the headset, and every relay (closed, or for the two visitors a stand-in answered here). No name resolves but the
// Gallery's.
//
//   npm run build && npm run trial -- trials/seats-sitting.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, JOIN_ROOM, fulfill, releaseRead } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://gallery.localhost";
const DIST = join(NSWP, "sites", "gallery", "dist");
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
setTimeout(() => {
  console.error("seats-sitting: over nine minutes, stopped: something waited with no end");
  process.exit(2);
}, 9 * 60 * 1000).unref();

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--disable-features=WebRtcHideLocalIpsWithMdns"] });
// The stand-in relay for two visitors: what one says, the other hears.
const relay = [];
const subs = new Set();
const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f.since || e.created_at >= f.since) && Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));
const errors = [];
const visit = async (name, { phone = false, headset = false, room = false, intense = false } = {}) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: phone ? { width: 390, height: 844 } : { width: 1100, height: 700 }, ...(phone ? { isMobile: true, hasTouch: true } : {}) });
  // At a desk, the casual way: a press on the floor or a thing walks there. A desk starts the intense way (deskIntense), where a click never does.
  if (!phone && !headset && !intense) await ctx.addInitScript(() => { try { localStorage.setItem("nswp:fps", "0"); } catch { /* a page that keeps nothing */ } });
  if (headset) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => {
    if (!room) return ws.close();
    ws.onMessage((raw) => {
      let m;
      try { m = JSON.parse(String(raw)); } catch { return; }
      if (m[0] === "EVENT") { const e = m[1]; if (!(e.kind >= 20000 && e.kind < 30000)) relay.push(e); ws.send(JSON.stringify(["OK", e.id, true, ""])); for (const s of subs) if (s.filters.some((f) => matches(f, e))) try { s.ws.send(JSON.stringify(["EVENT", s.id, e])); } catch {} }
      else if (m[0] === "REQ") { const filters = m.slice(2); for (const e of relay) if (filters.some((f) => matches(f, e))) ws.send(JSON.stringify(["EVENT", m[1], e])); ws.send(JSON.stringify(["EOSE", m[1]])); subs.add({ ws, id: m[1], filters }); }
      else if (m[0] === "CLOSE") for (const s of subs) if (s.ws === ws && s.id === m[1]) subs.delete(s);
    });
  });
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`${name}: ${String(e).slice(0, 200)}`));
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const until = async (ask, ms) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  await page.goto(`${WORLD}/`, { timeout: 120000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 90000);
  // Drawing steadily before anything is pressed.
  const drawn0 = await ev(() => window.__nswpTest.framesDrawn());
  await until(() => ev((d) => window.__nswpTest.framesDrawn() > d + 20, drawn0), 60000);
  const t = {
    ctx, page, ev, until, name,
    seating: () => ev(() => window.__nswpTest.seating()),
    where: () => ev(() => window.__nswpTest.where()),
    /** The bench at (4.4, 4.4): its seat's number, and its box's place on the screen. */
    bench: () => ev(() => {
      const seats = window.__nswpTest.seats();
      const i = seats.findIndex((s) => Math.abs(s.at[0] - 4.4) < 0.3 && Math.abs(s.at[2] - 4.4) < 0.3);
      return { i, seat: seats[i], screen: window.__nswpTest.screenOf(`seat-${i}`) };
    }),
    /** Which way the view looks over the floor: degrees, 0 toward +z, 90 toward +x (a seat's `facing`). */
    facing: () => ev(() => {
      let top = window.__nswpTest.console.group;
      while (top.parent) top = top.parent;
      let cam = null;
      top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; });
      const e = cam.matrixWorld.elements;
      // A camera looks down its own -Z.
      return Math.round((Math.atan2(-e[8], -e[10]) * 180) / Math.PI);
    }),
    /** From now on, every frame: on the way to a seat or not, where, and the view's heading and tilt in degrees. */
    watchView: () => ev(() => {
      let top = window.__nswpTest.console.group;
      while (top.parent) top = top.parent;
      let cam = null;
      top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; });
      const seen = (window.__view = []);
      const look = () => {
        if (window.__view !== seen) return;
        const e = cam.matrixWorld.elements;
        seen.push({ going: window.__nswpTest.seating().going, at: window.__nswpTest.where(), heading: window.__nswpTest.heading(), tilt: Math.round((Math.asin(Math.max(-1, Math.min(1, -e[9]))) * 1800) / Math.PI) / 10 });
        requestAnimationFrame(look);
      };
      look();
    }),
    /** What `watchView` saw, and no more of it. */
    viewSeen: () => ev(() => { const seen = window.__view ?? []; window.__view = null; return seen; }),
    rows: () => ev(() => window.__nswpTest.controls.view().sections.flatMap((s) => s.items).map((i) => ({ id: i.id, label: i.label }))),
  };
  return t;
};
const angleOff = (a, b) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);

// ---- A desk.
{
  const v = await visit("desk");
  const b = await v.bench();
  results.bench = b;
  check("the Gallery's bench is a seat, its words its own", b.i >= 0 && (await v.rows()).some((r) => r.id === "seat-sit") === false, b);
  // A. From in front of it (-x of it: it faces -x), a click on it.
  await v.ev(() => (window.__nswpTest.teleport(1.6, 4.4), window.__nswpTest.face(-90)));
  await v.page.waitForTimeout(600);
  const s0 = (await v.bench()).screen;
  if (s0) await v.page.mouse.click(s0[0], s0[1]);
  const seatedA = await v.until(async () => ((await v.seating()).place ? v.seating() : null), 25000);
  await v.page.waitForTimeout(700);
  const atA = await v.where();
  const sA = await v.seating();
  const faceA = await v.facing();
  const rowsA = await v.rows();
  results["desk A"] = { screen: s0, seating: sA, where: atA, facing: faceA, rows: rowsA.filter((r) => r.id.startsWith("seat-")) };
  check("desk A: a click from in front walks them there, and they are seated on the bench, facing out, the view lower", !!seatedA && Math.abs(atA[0] - 4.4) < 0.15 && Math.abs(atA[1] - 4.4) < 0.45 && angleOff(faceA, b.seat.facing) < 10 && Math.abs(sA.drop - 0.45) < 0.02, results["desk A"]);
  check("desk A: \"Stand up\" on the bar, \"Sit on the bench\" not", rowsA.some((r) => r.id === "seat-stand" && r.label === "Stand up") && !rowsA.some((r) => r.id === "seat-sit"), rowsA.filter((r) => r.id.startsWith("seat-")));
  // B. W: up, just in front of it. Held long enough for a frame or two on a busy machine: walking reads the keys each frame.
  await v.page.keyboard.down("KeyW");
  await v.page.waitForTimeout(600);
  await v.page.keyboard.up("KeyW");
  const upB = await v.until(async () => (!(await v.seating()).place ? true : null), 5000);
  await v.page.waitForTimeout(600);
  const atB = await v.where();
  const sB = await v.seating();
  results["desk B"] = { where: atB, seating: sB };
  // Stood in front of it (and then, the key still held, walking on: the walk is theirs again).
  check("desk B: W stands them in front of it, the view back up", !!upB && atB[0] < 4.4 - 0.4 && atB[0] > 4.4 - 1.5 && sB.drop === 0, results["desk B"]);
  // C. From behind a seat, a click on it: round its nearer end, never through it. The Gallery's benches stand with
  // their backs to its walls, so this one is a bench a world's code puts in the open (`kit.bench`), at (0, 1.5) facing
  // +z; the visitor behind it, at z 0.2, a little to one side.
  const meshes = () => v.ev(() => {
    let top = window.__nswpTest.console.group;
    while (top.parent) top = top.parent;
    let n = 0;
    top.traverse((o) => { if (o.isMesh && o.visible && o.material?.visible !== false) n++; });
    return n;
  });
  const meshes0 = await meshes();
  const open = await v.ev(() => window.__nswpTest.addSeat(0, 1.5, 0, "Sit on the open bench"));
  const meshes1 = await meshes();
  await v.ev(() => (window.__nswpTest.teleport(0.3, 0.2), window.__nswpTest.face(180, -25)));
  await v.page.waitForTimeout(600);
  const s1 = await v.ev((n) => window.__nswpTest.screenOf(`seat-${n}`), open);
  if (s1) await v.page.mouse.click(s1[0], s1[1]);
  const path = [];
  const seatedC = await v.until(async () => {
    path.push(await v.where());
    return (await v.seating()).place ? true : null;
  }, 40000);
  await v.page.waitForTimeout(500);
  // Through it: within its footprint (1.4 m along x, 0.48 m across z, about (0, 1.5)). Round its end: past x ±0.9.
  // The last place read is them seated, which is on it, as a seat is: the walk is every one before it.
  const through = path.slice(0, -1).filter(([x, z]) => Math.abs(x) < 0.7 && Math.abs(z - 1.5) < 0.24);
  const round = path.some(([x]) => Math.abs(x) > 0.9);
  const sC = await v.seating();
  results["desk C"] = { screen: s1, steps: path.length, through: through.length, roundTheEnd: round, last: await v.where(), facing: await v.facing(), seat: sC.place };
  check("desk C: from behind, walked round its end and never through it, then seated on it facing out", !!seatedC && sC.place?.seat === open && through.length === 0 && round && angleOff(await v.facing(), 0) < 10, results["desk C"]);
  // C2. A longer one: the kit's one line with a length.
  const long = await v.ev(() => window.__nswpTest.addSeat(0, -3, 0, undefined, 2.4));
  const longGot = await v.ev((n) => ({ seat: window.__nswpTest.seats()[n], solid: window.__nswpTest.solids().at(-1) }), long);
  results["desk C2"] = { drawn: [meshes0, meshes1], ...longGot };
  check("desk C2: kit.bench is drawn, asked for after the world is built", meshes1 === meshes0 + 1, results["desk C2"]);
  check("desk C2: kit.bench 2.4 m long is solid across 2.4 m and its seat is 2.4 m, which seats four", longGot.seat?.w === 2.4 && longGot.solid?.w === 2.4 && Math.floor(longGot.seat.w / 0.6 + 1e-9) === 4 && longGot.seat.facing === 0, results["desk C2"]);
  // D. "Stand up", then, back near the Gallery's bench, the bar's "Sit on the bench".
  await v.ev(() => window.__nswpTest.controls.run("seat-stand"));
  await v.until(async () => (!(await v.seating()).place ? true : null), 5000);
  await v.ev(() => (window.__nswpTest.teleport(3.2, 4.4), window.__nswpTest.face(-90)));
  await v.until(async () => (!(await v.seating()).place ? true : null), 5000);
  await v.page.waitForTimeout(500);
  const rowsD = await v.rows();
  const sitRow = rowsD.find((r) => r.id === "seat-sit");
  await v.ev(() => window.__nswpTest.controls.run("seat-sit"));
  const seatedD = await v.until(async () => ((await v.seating()).place ? true : null), 20000);
  results["desk D"] = { row: sitRow ?? null, seated: !!seatedD };
  check("desk D: near it, the bar's own \"Sit on the bench\" seats them", sitRow?.label === "Sit on the bench" && !!seatedD, results["desk D"]);
  await v.ctx.close();
}

// ---- D2. A desk as it starts: the intense way.
{
  const v = await visit("desk, intense", { intense: true });
  const moving = await v.ev(() => window.__nswpTest.controls.moving());
  await v.ev(() => (window.__nswpTest.teleport(2.4, 4.4), window.__nswpTest.face(-90)));
  await v.page.waitForTimeout(600);
  // Put aside: a key pressed on the way, held long enough for a frame or two.
  await v.ev(() => window.__nswpTest.controls.run("seat-sit"));
  await v.until(async () => ((await v.seating()).going ? true : null), 5000);
  await v.page.keyboard.down("KeyS");
  const aside = await v.until(async () => (!(await v.seating()).going ? true : null), 5000);
  await v.page.keyboard.up("KeyS");
  await v.page.waitForTimeout(2500);
  const after = await v.seating();
  results["desk D2, put aside"] = { moving, aside: !!aside, seating: after, where: await v.where() };
  check("desk D2: the intense way, their own key puts the walk to the seat aside, and it stays so", moving === "intense" && !!aside && !after.going && !after.place, results["desk D2, put aside"]);
  // Not put aside: there, and seated. From further off, with the mouse moved on the way.
  await v.page.mouse.move(550, 350);
  await v.ev(() => (window.__nswpTest.teleport(1.7, 4.4), window.__nswpTest.face(-90)));
  await v.page.waitForTimeout(600);
  await v.watchView();
  await v.ev(() => window.__nswpTest.controls.run("seat-sit"));
  await v.until(async () => ((await v.seating()).going ? true : null), 5000);
  await v.page.mouse.move(700, 420, { steps: 3 });
  const seated = await v.until(async () => ((await v.seating()).place ? true : null), 20000);
  await v.page.waitForTimeout(700);
  const s = await v.seating();
  const at = await v.where();
  results["desk D2"] = { moving: await v.ev(() => window.__nswpTest.controls.moving()), seating: s, where: at };
  check("desk D2: the intense way, the bar's \"Sit on the bench\" walks them there and seats them, the view lower", !!seated && !s.going && Math.abs(at[0] - 4.4) < 0.15 && Math.abs(s.drop - 0.45) < 0.02, results["desk D2"]);
  // The mouse on the way: the last frames of the walk, all after the view last changed. In them they go on walking.
  const way = (await v.viewSeen()).filter((f) => f.going);
  const [first, last] = [way[0], way.at(-1)];
  let from = way.length - 1;
  while (from > 0 && way[from - 1].heading === last.heading && way[from - 1].tilt === last.tilt) from--;
  const walkedOn = last ? Math.hypot(last.at[0] - way[from].at[0], last.at[1] - way[from].at[1]) : 0;
  results["desk D2, the mouse"] = { frames: way.length, still: way.length - from, first, last, walkedOn };
  check("desk D2: the mouse moved on the way turns the view and tilts it", !!last && angleOff(last.heading, first.heading) > 5 && Math.abs(last.tilt - first.tilt) > 2, results["desk D2, the mouse"]);
  check("desk D2: the view stays where the hand left it while the kit walks them on", way.length - from >= 3 && walkedOn > 0.3, { ...results["desk D2, the mouse"], way });
  // W stands them, as the casual way.
  await v.page.keyboard.down("KeyW");
  await v.page.waitForTimeout(600);
  await v.page.keyboard.up("KeyW");
  const up = await v.until(async () => (!(await v.seating()).place ? true : null), 5000);
  check("desk D2: W stands them", !!up, await v.seating());
  // Put aside once more, and then straight into a doorway: it takes them. This page is on its way out after it.
  await v.ev(() => (window.__nswpTest.teleport(2.4, 4.4), window.__nswpTest.face(-90)));
  await v.page.waitForTimeout(600);
  await v.ev(() => window.__nswpTest.controls.run("seat-sit"));
  const goingAgain = await v.until(async () => ((await v.seating()).going ? true : null), 5000);
  await v.page.keyboard.down("KeyS");
  await v.until(async () => (!(await v.seating()).going ? true : null), 5000);
  await v.page.keyboard.up("KeyS");
  const door = await v.ev(() => {
    const d = window.__nswpTest.doors()[0];
    if (!d) return null;
    // Before its front, looking at it.
    window.__nswpTest.teleport(d.at[0] + Math.sin(d.turn) * 1.6, d.at[2] + Math.cos(d.turn) * 1.6);
    window.__nswpTest.face((d.turn * 180) / Math.PI);
    return { label: d.label, at: d.at, left: window.__nswpTest.state.left ?? null };
  });
  await v.page.waitForTimeout(300);
  const before = { where: await v.where(), left: await v.ev(() => window.__nswpTest.state.left ?? null) };
  // Through it, the page is gone within a moment and can't be asked any more: the browser says where it was off to.
  const leaves = v.page.waitForRequest((r) => r.isNavigationRequest() && r.frame() === v.page.mainFrame(), { timeout: 15000 }).then((r) => new URL(r.url()).origin, () => null);
  await v.page.keyboard.down("KeyW");
  const through = await leaves;
  await v.page.keyboard.up("KeyW").catch(() => {});
  results["desk D2, a doorway"] = { goingAgain: !!goingAgain, door, before, through };
  check("desk D2: after a walk to a seat put aside, a doorway walked into takes them", !!goingAgain && !!door && !before.left && !!through && through !== WORLD, results["desk D2, a doorway"]);
  await v.ctx.close();
}

// ---- E. An upright phone.
{
  const v = await visit("phone", { phone: true });
  // Looking a little down at it, so the bench is above the bar at the foot of an upright phone's screen.
  await v.ev(() => (window.__nswpTest.teleport(2.2, 4.4), window.__nswpTest.face(-90, -25)));
  await v.page.waitForTimeout(600);
  const s = (await v.bench()).screen;
  if (s) await v.page.touchscreen.tap(s[0], s[1]);
  const seated = await v.until(async () => ((await v.seating()).place ? true : null), 25000);
  await v.page.waitForTimeout(700);
  const sE = await v.seating();
  results["phone E"] = { screen: s, seating: sE, where: await v.where() };
  check("phone E: a tap on a bench seats them, the view lower", !!seated && Math.abs(sE.drop - 0.45) < 0.02, results["phone E"]);
  await v.ctx.close();
}

// ---- F. A made-up headset.
{
  const v = await visit("headset", { headset: true });
  await v.ev(() => window.__nswpTest.hud.setOpen(true, "look"));
  const box = await v.page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first().boundingBox({ timeout: 15000 }).catch(() => null);
  if (box) await v.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  const presenting = await v.until(() => v.ev(() => window.__nswpTest.state.xr === "presenting"), 30000);
  // The menu put away, so the console isn't in front of the hand; and a few metres off, so the trigger jumps them there
  // first (beyond `MEAN_REACH`).
  await v.ev(() => window.__nswpTest.hud.setOpen(false));
  await v.ev(() => window.__xr.position.set(0, 1.6, 0));
  await v.page.waitForTimeout(600);
  await v.ev(() => (window.__nswpTest.teleport(1.2, 4.4), window.__nswpTest.face(-90)));
  await v.page.waitForTimeout(600);
  // The right hand held ahead, pointing at the bench's box, its trigger pulled and let go.
  const { i } = await v.bench();
  await v.ev((n) => {
    let top = window.__nswpTest.console.group;
    while (top.parent) top = top.parent;
    let cam = null;
    top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; });
    const rig = cam.parent;
    rig.updateMatrixWorld(true);
    const target = top.getObjectByName(`seat-${n}`);
    const p = { x: 0.05, y: 1.4, z: -0.2 };
    const at = rig.worldToLocal(target.getWorldPosition(target.position.clone()));
    let d = { x: at.x - p.x, y: at.y - p.y, z: at.z - p.z };
    const len = Math.hypot(d.x, d.y, d.z);
    d = { x: d.x / len, y: d.y / len, z: d.z / len };
    const q = [d.y, -d.x, 0, 1 - d.z];
    const m = Math.hypot(...q);
    const c = window.__xr.controllers.right;
    c.position.set(p.x, p.y, p.z);
    c.quaternion.set(q[0] / m, q[1] / m, q[2] / m, q[3] / m);
  }, i);
  await v.page.waitForTimeout(500);
  await v.ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
  await v.page.waitForTimeout(250);
  await releaseRead(v.page);
  const seated = await v.until(async () => ((await v.seating()).place ? true : null), 20000);
  await v.page.waitForTimeout(600);
  const sF = await v.seating();
  const atF = await v.where();
  results["headset F"] = { presenting: !!presenting, seating: sF, where: atF };
  check("headset F: in by a real press; the trigger on a bench seats them on it, the view not lowered", !!presenting && !!seated && sF.drop === 0 && Math.abs(atF[0] - 4.4) < 0.2, results["headset F"]);
  // Walking off it in their own room: a metre to the side.
  await v.ev(() => window.__xr.position.set(0, 1.6, 1));
  const off = await v.until(async () => (!(await v.seating()).place ? true : null), 5000);
  check("headset F: walking off it in their own room stands them", !!off, await v.seating());
  await v.ctx.close();
}

// ---- G. Two visitors in the room.
{
  const ada = await visit("Ada", { room: true });
  const ben = await visit("Ben", { room: true });
  await ada.ev(JOIN_ROOM);
  await ben.ev(JOIN_ROOM);
  const met = await ben.until(async () => ((await ben.ev(() => window.__nswpTest.roomInfo())).length > 0 ? true : null), 60000);
  // Ada sits: from in front of it, by the bar's row.
  await ada.ev(() => (window.__nswpTest.teleport(3.2, 4.4), window.__nswpTest.face(-90)));
  await ada.page.waitForTimeout(500);
  await ada.ev(() => window.__nswpTest.controls.run("seat-sit"));
  const adaSat = await ada.until(async () => ((await ada.seating()).place ? ada.seating() : null), 20000);
  // Ben sees her seated on the bench, at its height, with no small seat of her Docent's own.
  const seen = await ben.until(async () => {
    const people = await ben.ev(() => window.__nswpTest.roomInfo());
    const her = people[0];
    return her && her.size?.sitting && her.onSeat !== null && her.ownSeat === false ? her : null;
  }, 20000);
  results["two G"] = { met: !!met, adaPlace: adaSat?.place ?? null, benSees: seen ? { size: seen.size, onSeat: seen.onSeat, ownSeat: seen.ownSeat } : await ben.ev(() => window.__nswpTest.roomInfo().map((p) => ({ size: p.size, onSeat: p.onSeat, ownSeat: p.ownSeat }))) };
  check("two G: Ben sees Ada seated on the bench, at its height, with no small seat of her own", !!met && !!adaSat && !!seen && Math.abs(seen.onSeat - 0.485) < 0.05, results["two G"]);
  // Ben's press on the same bench: its other place.
  await ben.ev(() => (window.__nswpTest.teleport(3.2, 4.0), window.__nswpTest.face(-90)));
  await ben.page.waitForTimeout(800);
  await ben.ev(() => window.__nswpTest.controls.run("seat-sit"));
  const benSat = await ben.until(async () => ((await ben.seating()).place ? ben.seating() : null), 20000);
  results["two G, Ben"] = { benPlace: benSat?.place ?? null };
  check("two G: Ben's press takes the bench's other place", !!benSat && benSat.place.seat === adaSat?.place?.seat && benSat.place.place !== adaSat?.place?.place, { ada: adaSat?.place, ben: benSat?.place });
  await ada.ctx.close();
  await ben.ctx.close();
}

check("H: no page errors", errors.length === 0, errors);
await browser.close();
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`seats-sitting: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`seats-sitting: ${Object.values(results).filter((r) => r === "ok").length} checks, every one as expected`);
