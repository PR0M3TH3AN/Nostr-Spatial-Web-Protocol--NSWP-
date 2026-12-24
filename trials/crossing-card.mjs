// The client's Airlock card in the crossing chamber (docs/backlog/crossing-chamber-card.md; the shape agreed with
// BitPortal through the orchestrator, 2026-12-09). In a made-up Quest 3, the trial stands in for a client (the page's
// `crossingCard` hook calls `crossing.ask`), and every press is the right controller's trigger, aimed at the card:
// the room comes up round the visitor with the card in front, its address whole; nothing is pressed within the guard;
// a switch and a choice are pressed, and Go answers with them, the card staying up; an update that disables Go is
// drawn and Go then does nothing; a page opens and Back closes it; a press with no ask waiting does nothing; Stop
// alone answers its press; the countdown answers "timeout" at 0 and moves nothing; dismiss opens the room again.
// Pictures in SHOTS/crossing-card/ (never committed).
//
// Sealed: no host resolves, every request answered here, no relay answered. Real: the Grove as built, the kit.
// Made up: the headset and its buttons (iwer).
//
//   node scripts/build-sites.mjs grove && npm run trial -- trials/crossing-card.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SHOTS, siteRules, fulfill, releaseRead } from "./lib.mjs";

// Its own time limit: a trial that hangs never holds the machine's lock for long.
setTimeout(() => {
  console.error("crossing-card: gave up after 5 minutes");
  process.exit(2);
}, 5 * 60_000).unref();
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

// A local host: the page gives the card's hook (`crossingCard`) only there, as it gives a trial's clients.
const WORLD = "https://grove.localhost";
const REAL = "https://grove.bitblocks.network";
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true }); window.__nswpTrial = { gate: true };`);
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
  // A part of a frame that threw is said in the console, not as a page error (frame-guard.ts): counted as one here.
  // And anything thrown out of a frame, which the made-up headset says raw ("TypeError: ...").
  page.on("console", (m) => m.type() === "error" && (m.text().includes("[nswp]") || /^(TypeError|ReferenceError|RangeError|Error):/.test(m.text())) && errors.push(m.text().slice(0, 300)));
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 60000);
  // Entered by a real click on the bar's VR key (the menu's "look" tab is Display now, with no Enter VR in it).
  const enter = page.locator("nswp-hud").getByRole("button", { name: /^(Enter )?VR\b/ }).first();
  // On a busy machine the key comes late, and a press before it is wired starts nothing: pressed again until a session
  // starts, three times at most.
  const presenting = () => ev(() => window.__nswpTest.state.xr === "presenting");
  for (let tries = 0; tries < 3 && !(await presenting()); tries++) {
    await until(() => enter.isVisible(), 30000);
    const box = await enter.boundingBox();
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await until(presenting, 20000);
  }
  check("a session starts in the made-up headset", await presenting(), await ev(() => window.__nswpTest.state.xr));
  /** Press and let go one of a controller's buttons, a frame or two each way. */
  const press = async (side, id) => {
    await ev(([s, b]) => window.__xr.controllers[s].updateButtonValue(b, 1), [side, id]);
    await page.waitForTimeout(350);
    await ev(([s, b]) => window.__xr.controllers[s].updateButtonValue(b, 0), [side, id]);
    await page.waitForTimeout(350);
  };
  const consoleOpen = () => ev(() => !!window.__nswpTest.console?.open);
  const play = () => ev(() => window.__nswpTest.play());

  const shots = join(SHOTS, "crossing-card");
  mkdirSync(shots, { recursive: true });
  const shot = (name, on = page) => on.screenshot({ path: join(shots, `${name}.png`) });
  const tag = () => ev(() => window.__nswpTest.heldTag());
  const own = () => ev(() => window.__nswpTest.ownHeld());
  const side = () => ev(() => window.__nswpTest.heldSide());
  /** Put a controller somewhere, as iwer places it (by its target ray), pointing ahead. */
  const place = (s, at) => ev(([c, p]) => { const x = window.__xr.controllers[c]; x.position.set(p[0], p[1], p[2]); x.quaternion.set(0, 0, 0, 1); }, [s, at]);
  const squeeze = async (s) => {
    await ev((c) => window.__xr.controllers[c].updateButtonValue("squeeze", 1), s);
    await page.waitForTimeout(400);
    await ev((c) => window.__xr.controllers[c].updateButtonValue("squeeze", 0), s);
    await page.waitForTimeout(400);
  };

  const ownThing = () => ev(() => window.__nswpTest.ownThing());
  const holdOwn = (on) => ev((o) => window.__nswpTest.holdOwn(o), on);

  const card = (fn, arg) => ev(([f, a]) => window.__nswpTest.crossingCard[f](a), [fn, arg]);
  const read = () => ev(() => window.__nswpTest.crossingCard.read());
  /** What the card answered since last asked, each with how long after the card came up or last changed. */
  const heard = () => ev(() => window.__nswpTest.crossingCard.answers());
  const answers = async () => (await heard()).map((a) => a.answer);
  const floor = (await ev(() => window.__nswpTest.xrHands())).floor;
  /** Point the right controller at something on the card from in front of it, a little below the eyes. */
  const aimAt = async (target) => {
    const at = await card("whereIs", target);
    if (!at) return false;
    await aimAtPoint(at, [at[0] + 0.12, at[1] - 0.18, at[2] + 0.55]);
    return true;
  };
  /** Point the right controller, held at `from`, at a point in the world. */
  const aimAtPoint = async (at, from) => {
    // Toward it in the room's frame, from the room's floor (iwer's space is the rig's).
    const d = [at[0] - from[0], at[1] - from[1], at[2] - from[2]];
    const n = Math.hypot(...d);
    const u = d.map((x) => x / n);
    // The turn from looking along -Z to looking along u.
    const a = [0, 0, -1];
    const c = [a[1] * u[2] - a[2] * u[1], a[2] * u[0] - a[0] * u[2], a[0] * u[1] - a[1] * u[0]];
    const w = 1 + (a[0] * u[0] + a[1] * u[1] + a[2] * u[2]);
    const qn = Math.hypot(c[0], c[1], c[2], w);
    const q = [c[0] / qn, c[1] / qn, c[2] / qn, w / qn];
    await ev(([p, q]) => { const x = window.__xr.controllers.right; x.position.set(p[0], p[1], p[2]); x.quaternion.set(q[0], q[1], q[2], q[3]); }, [[from[0] - floor[0], from[1] - floor[1], from[2] - floor[2]], q]);
    await page.waitForTimeout(250);
  };
  const pressOn = async (target) => {
    if (!(await aimAt(target))) return false;
    await press("right", "trigger");
    return true;
  };
  const door = {
    title: "The Gallery",
    address: "https://gallery.bitblocks.network/rooms/east-wing/the-long-hall-of-pictures?from=grove",
    lines: [{ text: "You haven't been through this door before." }, { text: "Its publisher changed since you were last here.", warn: true }],
    switches: [{ id: "mic", label: "Bring your microphone", on: false }, { id: "room", label: "Stay in this room (the Gallery has no rooms)", on: false, enabled: false }],
    choices: [{ id: "as", label: "Go as", options: [{ id: "name", label: "By name" }, { id: "guest", label: "A guest" }], chosen: "name" }],
    pages: [{ id: "more", label: "More about this place", lines: [{ text: "A gallery of pictures, hung by its makers." }, { text: "You arrive at its front door." }] }],
    buttons: [{ id: "back", label: "Back" }, { id: "go", label: "Go" }],
    lead: "go",
  };

  // ---- The card comes up in the room, the address whole.
  await card("ask", door);
  const up = await until(async () => { const r = await read(); return r?.title === "The Gallery" ? r : null; }, 5000);
  check("the card is up, the room round the visitor", !!up && (await ev(() => window.__nswpTest.crossing())) !== "none", { up, state: await ev(() => window.__nswpTest.crossing()) });
  check("the address is the card's whole address", up?.address === door.address, up?.address);
  const placed = await card("cardPlace");
  check("the card stands an arm and a half off, 0.8 m wide", !!placed && placed.away > 0.9 && placed.away < 1.25 && Math.abs(placed.size[0] - 0.8) < 0.01, placed);
  await page.waitForTimeout(1000);
  await shot("1-card");
  // ---- The dot that points at the card is on the picture, over the card (in the wormhole; the older chamber is menu-aim.test.ts's):
  // read from the picture's own pixels, since the scene says it is there even where the card is painted over it.
  await aimAt("switch:mic");
  await page.waitForTimeout(900);
  /**
   * What differs between two pictures of the same view, one thing in it put out of sight and nothing else changed: so what
   * that thing draws. How many pixels, how many of them within 14 of `at`, and the box round them (a row or a column of
   * it with fewer than three is a stray).
   */
  const differ = async (a, b, at = null) => {
    // Read in an empty page: this world's own content rules are its own.
    const blank = await ctx.newPage();
    const got = await blank.evaluate(async ([a, b, at]) => {
      const read = async (png) => {
        const img = new Image();
        img.src = `data:image/png;base64,${png}`;
        await img.decode();
        const c = document.createElement("canvas");
        [c.width, c.height] = [img.width, img.height];
        const g = c.getContext("2d", { willReadFrequently: true });
        g.drawImage(img, 0, 0);
        return g.getImageData(0, 0, c.width, c.height);
      };
      const [p, q] = [await read(a), await read(b)];
      const [across, down] = [new Array(p.width).fill(0), new Array(p.height).fill(0)];
      let [all, there] = [0, 0];
      for (let i = 0; i < p.data.length; i += 4) {
        const by = Math.abs(p.data[i] - q.data[i]) + Math.abs(p.data[i + 1] - q.data[i + 1]) + Math.abs(p.data[i + 2] - q.data[i + 2]);
        const [x, y] = [(i / 4) % p.width, Math.floor(i / 4 / p.width)];
        if (by > 24) (across[x]++, down[y]++);
        if (by <= 60) continue;
        all++;
        if (at && Math.hypot(x - at[0], y - at[1]) < 14) there++;
      }
      const from = (n) => n.findIndex((k) => k >= 3);
      const to = (n) => n.length - [...n].reverse().findIndex((k) => k >= 3);
      return { all, there, box: from(across) < 0 || from(down) < 0 ? null : [from(across), from(down), to(across), to(down)] };
    }, [a.toString("base64"), b.toString("base64"), at]);
    await blank.close();
    await page.bringToFront();
    return got;
  };
  const dotAt = await ev(() => {
    let top = window.__nswpTest.console.group;
    while (top.parent) top = top.parent;
    const g = top.getObjectByName("nswp-press-pointer");
    const dot = g?.getObjectByName("nswp-press-dot");
    return g?.visible && dot.material.opacity > 0.9 ? window.__nswpTest.crossingCard.onScreen(dot.position.toArray()) : null;
  });
  /** Draw this thing of the scene or don't; what a ray meets of it stays as it is. */
  const drawn = (name, on) => ev(([name, on]) => {
    let top = window.__nswpTest.console.group;
    while (top.parent) top = top.parent;
    top.getObjectByName(name).traverse((o) => o.material && (o.material.visible = on));
  }, [name, on]);
  const withAll = await shot("1-dot-on-the-card");
  await drawn("nswp-press-pointer", false);
  await page.waitForTimeout(400);
  const withoutDot = await shot("1-dot-on-the-card-without");
  const dot = await differ(withAll, withoutDot, dotAt);
  check("the dot that points at the card is seen on it", !!dotAt && dot.there >= 12, { at: dotAt, ...dot });
  // ---- The card's picture is as large as the card a ray meets, and in its place: once it was drawn at half size in a
  // corner, and every press still went by the whole card, so nothing but a picture showed it.
  await drawn("nswp-crossing-card", false);
  await page.waitForTimeout(400);
  const withoutCard = await shot("1-dot-on-the-card-no-card");
  await drawn("nswp-crossing-card", true);
  await page.waitForTimeout(400);
  const cardAgain = await shot("1-dot-on-the-card-again");
  await drawn("nswp-press-pointer", true);
  // Looked at twice, going and coming back: a line said over the card may end between two pictures, never in both pairs.
  const seenCards = [(await differ(withoutDot, withoutCard)).box, (await differ(cardAgain, withoutCard)).box];
  const pressedCard = await ev(() => {
    let top = window.__nswpTest.console.group;
    while (top.parent) top = top.parent;
    const mesh = top.getObjectByName("nswp-crossing-card");
    const at = [[-0.5, 0.5], [0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]].map(([x, y]) => window.__nswpTest.crossingCard.onScreen(mesh.localToWorld(mesh.position.clone().set(x, y, 0)).toArray()));
    const [xs, ys] = [at.map((p) => p[0]), at.map((p) => p[1])];
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  });
  check("the card is drawn as large as the card that is pressed, and where it is", seenCards.some((seen) => seen?.every((n, i) => Math.abs(n - pressedCard[i]) <= 8)), { seenCards, pressedCard });
  // ---- Within the guard, Go does nothing: the trigger held on Go, the buttons changed (the guard starts again), and
  // the trigger let go at once (a select is made as it is let go). A busy machine may draw the release late: whatever
  // answer comes, it came no sooner than the guard after the change.
  await aimAt("button:go");
  await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
  await page.waitForTimeout(200);
  await card("update", { buttons: [{ id: "back", label: "Back" }, { id: "go", label: "Go on" }] });
  await releaseRead(page);
  await page.waitForTimeout(400);
  const early = await heard();
  check("Go pressed within the guard does nothing: no answer sooner than 0.9 s after the buttons changed", early.every((a) => a.after >= 900), early);
  if (early.length) console.error(`the release was drawn late: answered ${early[0].after} ms after the change`);
  // Asked again, as a client would after an answer: the card stays as it is, waiting.
  await card("ask", door);
  await page.waitForTimeout(1000);
  // ---- A switch and a choice, then Go answers with them; the card stays up.
  await pressOn("switch:mic");
  await pressOn("option:as:guest");
  const now1 = await read();
  check("the switch and the choice are pressed by the ray", now1?.switches[0]?.on === true && now1?.choices[0]?.chosen === "guest", now1);
  await pressOn("switch:room");
  check("a disabled switch isn't pressed", (await read())?.switches[1]?.on === false, (await read())?.switches);
  await pressOn("button:go");
  const a1 = await until(async () => { const a = await answers(); return a.length ? a : null; }, 3000);
  // (Its buttons are Back and Go again: asked with the door card.)
  check("Go answers with the switches and choices, and the card stays up", JSON.stringify(a1) === JSON.stringify([{ button: "go", switches: { mic: true, room: false }, choices: { as: "guest" } }]) && !!(await read()), a1);
  // ---- No ask waiting: a press does nothing, and isn't kept.
  await pressOn("button:back");
  check("a press with no ask waiting does nothing", (await answers()).length === 0 && (await read())?.asking === false, await read());
  // ---- Redrawn in place: Go disabled while the pass is signed.
  await card("ask", { ...door, lines: [{ text: "Signing your pass…" }], buttons: [{ id: "back", label: "Back" }, { id: "go", label: "Go (signing…)", enabled: false }], lead: "go" });
  await page.waitForTimeout(1000);
  await pressOn("button:go");
  const signing = await read();
  check("redrawn in place: the lines and a disabled Go, which does nothing", signing?.lines[0]?.text === "Signing your pass…" && signing?.buttons.find((b) => b.id === "go")?.enabled === false && (await answers()).length === 0, signing);
  await shot("2-signing");
  // ---- A page, and Back.
  await pressOn("page:more");
  const paged = await until(async () => { const r = await read(); return r?.page === "more" ? r : null; }, 3000);
  check("More about this place opens as a page", !!paged, await read());
  await shot("3-page");
  await pressOn("back");
  check("Back closes it", (await read())?.page === null, await read());
  // ---- Back answers.
  await pressOn("button:back");
  const a2 = await until(async () => { const a = await answers(); return a.length ? a : null; }, 3000);
  check("Back answers back", a2?.[0]?.button === "back", a2);
  // ---- Dismissed: the room opens again.
  await card("dismiss");
  // The room opens on frame time, slow on a busy machine: opening (or open already) is what dismiss does.
  const open = await until(async () => (["opening", "none"].includes(await ev(() => window.__nswpTest.crossing())) ? true : null), 8000);
  check("dismissed, the card goes and the room opens", (await read()) === null && !!open, { read: await read(), state: await ev(() => window.__nswpTest.crossing()) });

  // ---- Straight through: the room shuts for the door (its sign saying where, the address whole on further lines), then
  // Stop alone, under the guard. The card has no address then: read() gives the sign's.
  await card("leave", { title: door.title, address: door.address });
  await card("stop");
  const st = await until(async () => { const r = await read(); return r?.stop ? r : null; }, 3000);
  check("Stop alone while a known world goes straight through", st?.stop === "Stop", st);
  check("during Stop, read() gives the sign's address, whole", st?.sign?.address === door.address && st?.sign?.title === `To ${door.title}`, st?.sign);
  await shot("4-stop");
  await aimAt("stop");
  await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
  await page.waitForTimeout(200);
  await card("stop");
  await releaseRead(page);
  await page.waitForTimeout(400);
  const earlyStop = await heard();
  check("Stop within the guard does nothing: no answer sooner than 0.9 s after it came up", earlyStop.every((a) => a.after >= 900), earlyStop);
  if (earlyStop.length) await card("stop");
  await page.waitForTimeout(1000);
  await pressOn("stop");
  const a3 = await until(async () => { const a = await answers(); return a.length ? a : null; }, 3000);
  check("Stop pressed answers", a3?.[0] === "stopped", a3);
  // ---- The countdown on the card: timeout at 0, and nothing moves.
  const href = await ev(() => location.href);
  // ---- A long countdown, for its picture, and Cancel pressed by the ray answers "cancel".
  await card("ask", { ...door, countdown: 30 });
  await until(async () => (await card("whereIs", "cancel")) ? true : null, 5000);
  await page.waitForTimeout(1000);
  await shot("5-countdown");
  await pressOn("cancel");
  const cancelled = await until(async () => { const a = await answers(); return a.length ? a : null; }, 5000);
  check("Cancel, pressed by the ray, answers cancel, and the countdown stops", cancelled?.[0]?.button === "cancel" && (await read())?.countdown === null, { cancelled, now: (await read())?.countdown });
  // Watched on the page, each look with how long after the ask: a round trip may take longer than a second here.
  await ev((d) => {
    const t0 = performance.now();
    window.__counted = [];
    window.__nswpTest.crossingCard.ask({ ...d, countdown: 4 });
    window.__countTimer = setInterval(() => window.__counted.push({ after: Math.round(performance.now() - t0), countdown: window.__nswpTest.crossingCard.read()?.countdown ?? null, drawn: !!window.__nswpTest.crossingCard.whereIs("count") && !!window.__nswpTest.crossingCard.whereIs("cancel") }), 50);
  }, door);
  const a4 = await until(async () => { const a = await heard(); return a.length ? a : null; }, 9000);
  const counted = await ev(() => (clearInterval(window.__countTimer), window.__counted));
  check("the countdown counts down on the card: 4, 3, 2, 1", counted.some((c) => c.countdown !== null) && counted.filter((c) => c.countdown !== null).every((c) => c.countdown === Math.max(1, Math.ceil((4000 - c.after) / 1000)) || Math.abs(4000 - c.after) % 1000 < 120), counted.filter((c, i) => i % 10 === 0));
  check("and is drawn there, with Cancel, while it counts", counted.some((c) => c.countdown !== null && c.drawn), { drawnLooks: counted.filter((c) => c.drawn).length, looks: counted.length });
  check("at 0 it answers timeout, no sooner, the card stays up and the page doesn't move", a4?.[0]?.answer?.button === "timeout" && a4[0].after >= 3950 && !!(await read()) && (await ev(() => location.href)) === href, { a4, href: await ev(() => location.href) });
  // ---- A long card scrolls by a ray's drag: the trigger held on the microphone switch, the ray moved up the card, and
  // let go. What scrolls follows the ray, and the release is no press (the switch stays off).
  const long = { ...door, countdown: undefined, lines: [door.lines[0]], pages: Array.from({ length: 14 }, (_, i) => ({ id: `p${i}`, label: `More about this place, part ${i + 1}`, lines: [{ text: "..." }] })) };
  await card("ask", long);
  await until(async () => ((await card("cardPlace"))?.scrollsTo > 0 ? true : null), 5000);
  await page.waitForTimeout(1000);
  const before = await card("cardPlace");
  const mic = await card("whereIs", "switch:mic");
  const hand = mic && [mic[0] + 0.12, mic[1] - 0.18, mic[2] + 0.55];
  if (mic) {
    await aimAtPoint(mic, hand);
    await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
    await page.waitForTimeout(300);
    // Up the card in small steps, a frame or more each, as a hand moves.
    for (let k = 1; k <= 6; k++) {
      await aimAtPoint([mic[0], mic[1] + 0.02 * k, mic[2]], hand);
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(300);
    await releaseRead(page);
    await page.waitForTimeout(500);
  }
  const dragged = await card("cardPlace");
  const micNow = await card("whereIs", "switch:mic");
  check("a long card scrolls by a ray's drag, what scrolls following the ray", !!before && before.scroll === 0 && dragged?.scroll > 40 && !!micNow && micNow[1] > mic[1] + 0.03, { before, dragged, mic, micNow });
  check("and the release after a drag is no press: the switch stays off", (await read())?.switches[0]?.on === false && (await answers()).length === 0, (await read())?.switches);
  await shot("6-scrolled");
  await card("dismiss");

  // ---- On a flat screen, a wheel turned over the card scrolls it (a page of its own, no headset session).
  const flat = await ctx.newPage();
  flat.on("pageerror", (e) => errors.push(`flat: ${String(e).slice(0, 200)}`));
  await flat.goto(`${WORLD}/`, { timeout: 60000 });
  const fev = (fn, arg) => flat.evaluate(fn, arg);
  await until(() => fev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 60000);
  await fev((d) => window.__nswpTest.crossingCard.ask(d), long);
  const flatUp = await until(async () => { const p = await fev(() => window.__nswpTest.crossingCard.cardPlace()); return p?.scrollsTo > 0 ? p : null; }, 8000);
  // Where the card's middle is on the screen, and the wheel turned there by a real mouse.
  const middle = flatUp && (await fev((at) => window.__nswpTest.crossingCard.onScreen(at), flatUp.at));
  await flat.mouse.move(middle ? middle[0] : 550, middle ? middle[1] : 330);
  await flat.mouse.wheel(0, 240);
  const wheeled = await until(async () => { const p = await fev(() => window.__nswpTest.crossingCard.cardPlace()); return p?.scroll > 0 ? p : null; }, 3000);
  check("on a flat screen, a wheel over the card scrolls it", !!wheeled && wheeled.scroll >= 100, { flatUp, middle, wheeled: wheeled ?? (await fev(() => window.__nswpTest.crossingCard.cardPlace())) });
  await flat.close();
  check("no page errors", errors.length === 0, errors);
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`crossing-card: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`crossing-card: ${Object.keys(results).length} checks, all as expected`);
