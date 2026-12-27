// Talking with a world's character (`kit.talk`, SDK talk.ts; docs/backlog/dialogue-into-the-kit.md, PR 2): in this
// checkout's Grove under its built rules, a plain figure that talks a short conversation, put there by a world's
// line run in the page (`__nswpTest.addTalk`, as `kit.talk` is called).
//
//   - Casual desk, by real mouse and keys: a click on them opens the panel; a number key chooses nothing; the wheel
//     moves the mark and F says it; a click on a line says it; Escape leaves; walking away ends it.
//   - Intense desk, by real keys: F facing them opens it; ↓ then F says the second line; ↑ held doesn't walk, W does.
//   - Intense desk, by real clicks: with the mouse still free its pointer shows, a press on a reply says that one, and the
//     mouse stays free; with the mouse the view's, a click says the lit reply, not before they have stood 0.6 s, one
//     click one reply, never the click that opened it; and what stands behind them is used by none of these.
//   - A phone, by real taps: a tap on them opens it, a tap on a line says it.
//   - A made-up headset (iwer), into it by a real press: the trigger pointed at them opens it; a line pointed at is lit, and the trigger says
//     it; the wrist menu still opens by its arch while it is up; walking away ends it.
//
// What is real: the Grove as built, its rules, the kit in it, the presses. Made up: the figure and its conversation
// (a trial's), the headset, and every relay (nothing is sent anywhere).
//
//   npm run trial -- trials/talk.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as NSWP, SHOTS, siteRules, fulfill, releaseRead } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://grove.test";
const DIST = join(NSWP, "sites", "grove", "dist");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");

/** The conversation: three answers and the kit's Goodbye; the second leads on, the third ends it. */
const CONVERSATION = {
  id: "guide",
  speaker: "Guide",
  start: "hello",
  nodes: {
    hello: {
      says: "Welcome to the Grove. Ask me anything.",
      options: [
        { say: "What is this place?", to: "place" },
        { say: "Who are you?", to: "who" },
        { say: "Where does the path go?", to: "path" },
      ],
    },
    place: { says: "Somewhere to sit and talk.", options: [{ say: "Something else...", to: "hello" }] },
    who: { says: "Your guide, for now.", options: [{ say: "Something else...", to: "hello" }] },
    path: { says: "To the Gallery and the Observatory." },
  },
};
const HELLO = "Welcome to the Grove. Ask me anything.";

mkdirSync(SHOTS, { recursive: true });
const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

setTimeout(() => {
  console.error("talk: over ten minutes, stopped: something waited with no end");
  process.exit(2);
}, 10 * 60 * 1000).unref();

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

async function open(phone, headset = false) {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1100, height: 700 } }) });
  await ctx.addInitScript(`window.__nswpTrial = { gate: true };`);
  // Somebody who chose casual here: the kit starts a new visitor at a desk the intense way since 2026-12-18, where a
  // figure is faced and F talks to it, and pointing at it says nothing. This desk is tried casual first, then intense.
  if (!phone && !headset) await ctx.addInitScript(() => { try { localStorage.setItem("nswp:fps", "0"); } catch { /* a page that keeps nothing */ } });
  if (headset) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) =>
    ws.onMessage((m) => {
      let msg;
      try { msg = JSON.parse(String(m)); } catch { return; }
      if (msg[0] === "REQ") ws.send(JSON.stringify(["EOSE", msg[1]]));
    }),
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
  page.on("console", (m) => m.type() === "error" && (m.text().includes("[nswp]") || /^(TypeError|ReferenceError|RangeError|Error):/.test(m.text()) || /shader|WebGL/i.test(m.text())) && errors.push(m.text().slice(0, 300)));
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 60000);
  const drawn0 = await ev(() => window.__nswpTest.framesDrawn());
  await until(() => ev((d) => window.__nswpTest.framesDrawn() > d + 30, drawn0), 90000);
  // The scene, the view's camera, and the figure, 1.7 m ahead of where the visitor stands.
  await ev((conversation) => {
    let top = window.__nswpTest.console.group;
    while (top.parent) top = top.parent;
    window.__scene = top;
    window.__cam = () => {
      let cam = null;
      top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; });
      cam.updateMatrixWorld(true);
      return cam;
    };
    const cam = window.__cam();
    const eyes = cam.getWorldPosition(cam.position.clone());
    const ahead = cam.getWorldDirection(cam.position.clone()).setY(0).normalize();
    window.__talk = window.__nswpTest.addTalk(eyes.x + ahead.x * 1.7, eyes.z + ahead.z * 1.7, conversation);
    window.__who = window.__scene.getObjectByName("nswp-trial-talker");
  }, CONVERSATION);
  const put = await ev(() => ({ talk: !!window.__talk, who: !!window.__who, hook: typeof window.__nswpTest.addTalk, at: location.href }));
  check(`${phone ? "phone" : headset ? "headset" : "desk"}: the figure is put there`, put.talk && put.who, put);
  page.on("framenavigated", (f) => f === page.mainFrame() && errors.push(`navigated to ${f.url()}`));
  /** A point in the room on the screen, in the page's pixels. */
  const onScreen = (p) => ev((p) => {
    const cam = window.__cam();
    const s = cam.position.clone().set(p[0], p[1], p[2]).project(cam);
    return { x: ((s.x + 1) / 2) * innerWidth, y: ((1 - s.y) / 2) * innerHeight, ahead: s.z < 1 };
  }, p);
  const figure = () => ev(() => { const p = window.__who.getWorldPosition(window.__who.position.clone()); return [p.x, p.y + 1.1, p.z]; });
  const talk = () => ev(() => window.__talk?.describe() ?? { open: false, gone: true, at: location.href, test: !!window.__nswpTest });
  const line = (i) => ev((i) => window.__talk.whereIs(i), i);
  return { ctx, page, errors, until, ev, onScreen, figure, talk, line };
}

try {
  // ---- A casual desk, then an intense one.
  {
    const { ctx, page, errors, until, ev, onScreen, figure, talk, line } = await open(false);
    check("desk: they move the casual way, as they chose", await ev(() => window.__nswpTest.moving()) === "casual", await ev(() => window.__nswpTest.moving()));
    const f = await onScreen(await figure());
    check("desk: the figure is in view", f.ahead && f.x > 0 && f.x < 1100 && f.y > 0 && f.y < 700, f);
    await page.mouse.move(f.x, f.y);
    const over = await until(() => page.locator("nswp-hud").getByText("Talk to Guide").first().isVisible(), 10000);
    check("desk: over them, the kit says Talk to Guide", !!over, over);
    await page.mouse.click(f.x, f.y);
    const opened = await until(async () => ((await talk()).open ? await talk() : null), 10000);
    check("desk: a click on them opens it: their line, the three answers and Goodbye", !!opened && opened.says === HELLO && opened.lines.length === 4 && opened.lines[3] === "Goodbye." && opened.way === "casual", opened);
    await page.waitForTimeout(500);
    // The wheel, over the world, moves the mark; F says it.
    await page.mouse.move(550, 200);
    await page.mouse.wheel(0, 120);
    await page.waitForTimeout(300);
    const wheeled = await talk();
    check("desk: the wheel moves the mark to the second line", wheeled.marked === 1, wheeled);
    await page.keyboard.press("KeyF");
    const said = await until(async () => ((await talk()).says === "Your guide, for now." ? await talk() : null), 4000);
    check("desk: F says the marked line", !!said && said.lines[0] === "Something else...", said ?? (await talk()));
    // A click on a line says it.
    const l0 = await onScreen(await line(0));
    await page.mouse.click(l0.x, l0.y);
    const back = await until(async () => ((await talk()).says === HELLO ? await talk() : null), 4000);
    check("desk: a click on a line says it", !!back, { at: l0, now: await talk() });
    // ↓ twice and F: the third, which ends it; its line stays a moment, then it goes.
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    const ended = await until(async () => ((await talk()).says === "To the Gallery and the Observatory." ? await talk() : null), 4000);
    const gone = await until(async () => !(await talk()).open, 8000);
    check("desk: ↓ ↓ and Enter say the third line; the conversation ends, its last line up a moment, then gone", !!ended && ended.lines.join() === "Goodbye." && !!gone, { ended, gone });
    // Escape leaves, on a casual desk.
    await page.mouse.click(f.x, f.y);
    await until(async () => (await talk()).open, 5000);
    await page.keyboard.press("Escape");
    const esc = await until(async () => !(await talk()).open, 4000);
    check("desk: Escape leaves", !!esc, await talk());
    // Walking away ends it.
    await page.mouse.click(f.x, f.y);
    await until(async () => (await talk()).open, 5000);
    await page.keyboard.down("KeyS");
    const walked = await until(async () => !(await talk()).open, 20000);
    await page.keyboard.up("KeyS");
    check("desk: walking away ends it", !!walked, await talk());
    // A number key, last, as it leaves this page: the bar's (in our worlds 1 is "Go to" the main place), never the
    // conversation's. Back near them, open it, press 1: the conversation is as it was, and the bar's travel starts.
    await ev(() => {
      const who = window.__who.getWorldPosition(window.__who.position.clone());
      window.__nswpTest.teleport(who.x, who.z + 1.6);
    });
    await page.waitForTimeout(800);
    const f2 = await onScreen(await figure());
    await page.mouse.click(f2.x, f2.y);
    await until(async () => (await talk()).open, 8000);
    await page.waitForTimeout(500);
    const before1 = await talk();
    const left = new Promise((done) => page.on("framenavigated", (fr) => fr === page.mainFrame() && done(fr.url())));
    // The trip may take the page away before a timer or a frame of it runs (seen 2026-12-22), so nothing here waits: the
    // page says how the panel stands in the same turn as the key, after the kit has heard it, and again as it is asked to
    // leave. To the console, which needs no answer.
    const after = [];
    page.on("console", (m) => m.text().startsWith("panel-now ") && after.push(JSON.parse(m.text().slice(10))));
    await ev(() => {
      const tell = (at) => console.info(`panel-now ${JSON.stringify({ at, ...window.__talk.describe() })}`);
      addEventListener("keydown", (e) => { if (e.code === "Digit1") tell("key"); });
      addEventListener("beforeunload", () => tell("leaving"));
    });
    await page.keyboard.press("Digit1");
    const went = await Promise.race([left, page.waitForTimeout(15000).then(() => null)]);
    const crossing = went ? "navigated" : await ev(() => window.__nswpTest.crossing?.()).catch(() => null);
    // The trip may end the talk by taking them away from it. What the key must not do is say a line or move the mark.
    const asBefore = (a) => a.says === before1.says && a.marked === before1.marked;
    check("desk: a number key chooses nothing in the conversation; the bar has it (its 1 starts the trip)", before1.open && after[0]?.open === true && after.every((a) => !a.open || asBefore(a)) && (!!went || (crossing && crossing !== "none")), { before1, told: after.map((a) => a.at), first: after[0] ?? null, changed: after.find((a) => a.open && !asBefore(a)) ?? null, went, crossing });
    check("desk: no page errors", errors.filter((e) => !e.startsWith("navigated to")).length === 0, errors);
    await ctx.close();
  }
  {
    const { ctx, page, errors, until, ev, talk } = await open(false);
    // ---- The intense way: the view is the mouse's, F uses what is ahead.
    // As the visitor's own switch does; then a real click on the view, facing away from them, gives the view the pointer.
    await ev(() => window.__nswpTest.fps.setEnabled(true));
    const intense = await until(() => ev(() => window.__nswpTest.moving() === "intense"), 5000);
    await ev(() => window.__nswpTest.face(180, 0));
    await page.waitForTimeout(300);
    await page.mouse.click(550, 350);
    await page.waitForTimeout(300);
    check("intense: taken, as the visitor's switch does, and nothing opened by the click", !!intense && !(await talk()).open, { intense, talk: await talk() });
    // Back near them, facing them.
    await ev(() => {
      const who = window.__who.getWorldPosition(window.__who.position.clone());
      window.__nswpTest.teleport(who.x, who.z + 1.6);
    });
    await page.waitForTimeout(800);
    // Facing them, looking a little down at them, as a visitor does: level eyes pass over the top of a short figure.
    await ev(() => {
      const cam = window.__cam();
      const who = window.__who.getWorldPosition(window.__who.position.clone());
      const eyes = cam.getWorldPosition(cam.position.clone());
      window.__nswpTest.face((Math.atan2(-(who.x - eyes.x), -(who.z - eyes.z)) * 180) / Math.PI, -12);
    });
    await page.waitForTimeout(500);
    await page.keyboard.press("KeyF");
    const fOpen = await until(async () => ((await talk()).open ? await talk() : null), 5000);
    check("intense: F facing them opens it, with the intense hint", !!fOpen && fOpen.way === "intense" && /click or F to say it/.test(fOpen.hint) && !/\d/.test(fOpen.hint), fOpen ?? (await talk()));
    const where0 = await ev(() => window.__nswpTest.where());
    await page.keyboard.down("ArrowUp");
    await page.waitForTimeout(500);
    await page.keyboard.up("ArrowUp");
    const where1 = await ev(() => window.__nswpTest.where());
    const marked = (await talk()).marked;
    check("intense: ↑ moves the mark (round to Goodbye), and doesn't walk", marked === 3 && Math.hypot(where1[0] - where0[0], where1[1] - where0[1]) < 0.05, { marked, where0, where1 });
    // From Goodbye, ↓ goes round to the first line.
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("KeyF");
    const fSaid = await until(async () => ((await talk()).says === "Somewhere to sit and talk." ? await talk() : null), 4000);
    check("intense: ↓ (round from Goodbye to the first line) and F say it", !!fSaid, await talk());
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(400);
    await page.keyboard.up("KeyW");
    const where2 = await ev(() => window.__nswpTest.where());
    check("intense: W still walks while it is open", Math.hypot(where2[0] - where1[0], where2[1] - where1[1]) > 0.05, { where1, where2 });
    check("intense: no page errors", errors.length === 0, errors);
    await ctx.close();
  }
  {
    const { ctx, page, errors, until, ev, onScreen, talk, line } = await open(false);
    // ---- The intense way, by the mouse.
    await ev(() => window.__nswpTest.fps.setEnabled(true));
    await until(() => ev(() => window.__nswpTest.moving() === "intense"), 5000);
    const locked = () => ev(() => !!document.pointerLockElement);
    const says = async () => (await talk()).says;
    // What a press reaches behind the replies: the view's own canvas, where what they hold hears its fire and a world
    // hears its own presses. Each press heard there, with whether the mouse was the view's as it came.
    await ev(() => {
      window.__heard = [];
      for (const by of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) document.querySelector("canvas").addEventListener(by, () => window.__heard.push(by));
    });
    const heard = () => ev(() => window.__heard.splice(0));
    const look = (yaw, pitch) => ev(([yaw, pitch]) => window.__nswpTest.face(yaw, pitch), [yaw, pitch]);
    const press = async () => { await page.mouse.down(); await page.mouse.up(); };
    /** Turned so that the replies are in view, as somebody reading them stands. */
    const toReplies = async () => {
      await ev(() => {
        const cam = window.__cam();
        const p = window.__talk.whereIs(0);
        const eyes = cam.getWorldPosition(cam.position.clone());
        const dx = p[0] - eyes.x, dz = p[2] - eyes.z;
        // A little to their left of it, so that no reply is under the dot.
        window.__nswpTest.face((Math.atan2(-dx, -dz) * 180) / Math.PI + 22, -8);
      });
      await page.waitForTimeout(400);
    };
    // As the menu's row opens it: no press on the view, so the mouse is still free.
    await ev(() => window.__talk.open());
    await page.waitForTimeout(700);
    const l1 = await onScreen(await line(1));
    await page.mouse.move(l1.x + 6, l1.y);
    await page.mouse.move(l1.x, l1.y);
    await page.waitForTimeout(300);
    const l1b = await onScreen(await line(1));
    const free = { marked: (await talk()).marked, cursor: await ev(() => document.querySelector("canvas").style.cursor), moved: Math.hypot(l1b.x - l1.x, l1b.y - l1.y), locked: await locked() };
    check("intense, mouse free: its pointer shows, the view holds still, and the reply under it is lit", free.marked === 1 && free.cursor !== "none" && free.moved < 3 && !free.locked, free);
    await page.screenshot({ path: join(SHOTS, "talk-intense-mouse-free.png") });
    await page.mouse.click(l1.x, l1.y);
    const said1 = await until(async () => (await says()) === "Your guide, for now.", 4000);
    await page.waitForTimeout(300);
    const h1 = await heard();
    check("intense, mouse free: a press on a reply says that one, and the mouse stays free", !!said1 && !(await locked()) && !h1.length, { talk: await talk(), locked: await locked(), h1 });
    // A press beside the panel takes the mouse, and says nothing.
    await page.mouse.click(60, 640);
    const took = await until(locked, 5000);
    check("intense: a press beside the replies takes the mouse and says nothing", !!took && (await says()) === "Your guide, for now.", { took, talk: await talk() });
    await toReplies();
    await page.waitForTimeout(700);
    await heard();
    await press();
    const said2 = await until(async () => (await says()) === HELLO, 4000);
    const h2 = await heard();
    check("intense, mouse the view's: a click says the lit reply, and nothing behind it hears", !!said2 && !h2.length, { talk: await talk(), h2 });
    await page.waitForTimeout(700);
    await page.keyboard.press("ArrowDown");
    const lit = (await talk()).marked;
    await page.screenshot({ path: join(SHOTS, "talk-intense-mouse-taken.png") });
    await press();
    await press();
    await page.waitForTimeout(400);
    const twice = await talk();
    const h3 = await heard();
    check("intense: a double click says one reply, the lit one", lit === 1 && twice.open && twice.says === "Your guide, for now." && !h3.length, { lit, twice, h3 });
    // Turned right round, the replies behind them: a click says nothing they can't see, and is still nobody else's.
    await page.waitForTimeout(500);
    const yaw = await ev(() => (window.__cam().parent.rotation.y * 180) / Math.PI);
    await look(yaw + 180, 0);
    await page.waitForTimeout(300);
    await press();
    await page.waitForTimeout(300);
    const unseen = await talk();
    const h4 = await heard();
    check("intense: with the replies behind them a click says nothing, and nothing else hears it", unseen.open && unseen.says === "Your guide, for now." && !h4.length, { unseen, h4 });
    // Leaving by a click on Goodbye; the next click is the world's again.
    await toReplies();
    for (let i = 0; i < 4 && (await talk()).lines[(await talk()).marked] !== "Goodbye."; i++) await page.keyboard.press("ArrowDown");
    await page.waitForTimeout(300);
    await press();
    const bye = await until(async () => !(await talk()).open, 4000);
    await page.waitForTimeout(300);
    const h5 = await heard();
    check("intense: a click on Goodbye leaves, and nothing behind it hears any of it", !!bye && !h5.length, { bye, h5, talk: await talk() });
    await press();
    await page.waitForTimeout(200);
    const h6 = await heard();
    check("intense: with no replies up a click is the world's, as ever", h6.join() === "pointerdown,mousedown,pointerup,mouseup,click", h6);
    // A world whose own press opens the talk, held past the 0.6 s: it says nothing, and nor does one straight after.
    await ev(() => document.querySelector("canvas").addEventListener("pointerdown", () => window.__talk.open(), { once: true }));
    await page.mouse.down();
    await page.waitForTimeout(800);
    await page.mouse.up();
    await page.waitForTimeout(300);
    const held = await talk();
    check("intense: the press that opens it says nothing, however long it is held", held.open && held.says === HELLO, held);
    await ev(() => window.__talk.close());
    await ev(() => {
      window.__talk.open();
      const at = performance.now();
      addEventListener("mouseup", () => { window.__gap = performance.now() - at; }, { once: true, capture: true });
    });
    await press();
    await page.waitForTimeout(200);
    const early = { ...(await talk()), gap: await ev(() => window.__gap) };
    check("intense: a click before the replies have stood 0.6 s says nothing", early.open && early.says === HELLO && early.gap < 600, early);
    check("intense, by the mouse: no page errors", errors.length === 0, errors);
    await ctx.close();
  }
  // ---- A phone.
  {
    const { ctx, page, errors, until, onScreen, figure, talk, line } = await open(true);
    const f = await onScreen(await figure());
    check("phone: the figure is in view", f.ahead && f.x > 0 && f.x < 390 && f.y > 0 && f.y < 844, f);
    await page.touchscreen.tap(f.x, f.y);
    const opened = await until(async () => ((await talk()).open ? await talk() : null), 15000);
    check("phone: a tap on them opens it, with the tap hint", !!opened && opened.way === "touch" && opened.hint === "Tap a line", opened);
    await page.waitForTimeout(600);
    const l1 = await onScreen(await line(1));
    check("phone: the lines are on the screen", l1.ahead && l1.x > 0 && l1.x < 390 && l1.y > 0 && l1.y < 844, l1);
    await page.touchscreen.tap(l1.x, l1.y);
    const said = await until(async () => ((await talk()).says === "Your guide, for now." ? await talk() : null), 6000);
    check("phone: a tap on a line says it", !!said, { at: l1, now: await talk() });
    check("phone: no page errors", errors.length === 0, errors);
    await ctx.close();
  }
  // ---- A made-up headset.
  {
    const { ctx, page, errors, until, ev, figure, talk, line } = await open(false, true);
    await ev(() => window.__nswpTest.hud.setOpen(true, "look"));
    const box = await page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first().boundingBox({ timeout: 15000 }).catch(() => null);
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    const presenting = await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000);
    check("headset: in, by a real press", !!presenting, await ev(() => window.__nswpTest.state.xr));
    await ev(() => window.__xr.position.set(0, 1.6, 0));
    await page.waitForTimeout(800);
    const frames = (k) => ev((k) => new Promise((done) => { const next = (j) => (j ? requestAnimationFrame(() => next(j - 1)) : done(true)); next(k); }), k);
    /** The right hand held low ahead of the head, pointed straight at `target` in the room, its trigger pulled and let go. */
    const pointAt = async (target) => {
      await ev((t) => {
        const rig = window.__cam().parent;
        rig.updateMatrixWorld(true);
        const p = { x: 0.08, y: 1.35, z: -0.2 };
        const at = rig.worldToLocal(rig.position.clone().set(t[0], t[1], t[2]));
        let b = { x: at.x - p.x, y: at.y - p.y, z: at.z - p.z };
        const n = Math.hypot(b.x, b.y, b.z);
        b = { x: b.x / n, y: b.y / n, z: b.z / n };
        const q = [b.y, -b.x, 0, 1 - b.z];
        const m = Math.hypot(...q);
        const c = window.__xr.controllers.right;
        c.position.set(p.x, p.y, p.z);
        c.quaternion.set(q[0] / m, q[1] / m, q[2] / m, q[3] / m);
      }, target);
      await page.waitForTimeout(400);
      await frames(2);
    };
    const triggerAt = async (target) => {
      await pointAt(target);
      await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
      await page.waitForTimeout(150);
      await frames(2);
      await releaseRead(page);
      await frames(2);
      await page.waitForTimeout(400);
    };
    // The figure where the head now is: 1.7 m ahead.
    await ev(() => {
      const cam = window.__cam();
      const eyes = cam.getWorldPosition(cam.position.clone());
      const ahead = cam.getWorldDirection(cam.position.clone()).setY(0).normalize();
      window.__who.position.set(eyes.x + ahead.x * 1.7, window.__who.position.y, eyes.z + ahead.z * 1.7);
      window.__who.updateMatrixWorld(true);
    });
    await triggerAt(await figure());
    const opened = await until(async () => ((await talk()).open ? await talk() : null), 8000);
    check("headset: the trigger pointed at them opens it, with the trigger's hint", !!opened && opened.way === "headset" && /trigger/.test(opened.hint), opened ?? (await talk()));
    await page.waitForTimeout(500);
    // Each line pointed at is lit, with the pointer's dot on it; pointed away, none is.
    const pointing = async () => ({ lit: (await talk()).lit, says: await ev(() => window.__nswpTest.state.aimLit?.says ?? null) });
    const l1 = await line(1);
    if (l1) await pointAt(l1);
    const onSecond = await until(async () => { const p = await pointing(); return p.lit === 1 && p.says === "button" ? p : null; }, 6000);
    check("headset: the line a hand points at is lit, and the dot says it is a button", !!onSecond, { at: l1, now: await pointing() });
    await page.screenshot({ path: join(SHOTS, "talk-headset-answer-lit.png") });
    if (l1) await pointAt([l1[0], l1[1] + 6, l1[2]]);
    const away = await until(async () => { const p = await pointing(); return p.lit === null ? p : null; }, 6000);
    check("headset: pointed well away, none is lit", !!away, await pointing());
    const l0 = await line(0);
    if (l0) await triggerAt(l0);
    const said = await until(async () => ((await talk()).says === "Somewhere to sit and talk." ? await talk() : null), 6000);
    check("headset: the trigger pointed at a line says it", !!said, { at: l0, now: await talk() });
    // The wrist menu, as ever: looking down at the forearm, the left palm up ahead; its arch pressed with the right trigger.
    if (await ev(() => typeof window.__nswpTest.console?.describe === "function")) {
      await ev(() => window.__xr.quaternion.set(-Math.sin(Math.PI / 12), 0, 0, Math.cos(Math.PI / 12)));
      await ev(() => {
        const cam = window.__cam();
        const rig = cam.parent;
        const eyes = cam.getWorldPosition(cam.position.clone());
        const at = rig.worldToLocal(eyes.clone().set(eyes.x - 0.06, eyes.y - 0.3, eyes.z - 0.32));
        const c = window.__xr.controllers.left;
        c.position.set(at.x, at.y, at.z);
        c.quaternion.set(0, 0, Math.SQRT1_2, Math.SQRT1_2);
      });
      const arch = await until(() => ev(() => { let o = null; window.__nswpTest.console.group.traverse((n) => { if (n.name === "nswp-arch" && n.visible) o = n; }); return o ? o.getWorldPosition(o.position.clone()).toArray() : null; }), 5000);
      if (arch) {
        // From 30 cm in front of the arch's face, straight at it (as trials/arrive-immersive.mjs).
        await ev((a) => {
          const cam = window.__cam();
          const rig = cam.parent;
          rig.updateMatrixWorld(true);
          let top = rig;
          while (top.parent) top = top.parent;
          let o = null;
          window.__nswpTest.console.group.traverse((n) => { if (n.name === "nswp-arch" && n.visible) o = n; });
          const at = cam.position.clone().set(...a);
          const eyes = cam.getWorldPosition(cam.position.clone());
          const face = eyes.clone().set(0, 0, 1).applyQuaternion(o.getWorldQuaternion(top.quaternion.clone())).normalize();
          if (face.dot(eyes.clone().sub(at)) < 0) face.negate();
          const p = rig.worldToLocal(at.clone().addScaledVector(face, 0.3));
          const d = rig.worldToLocal(at.clone()).sub(p).normalize();
          const w = 1 - d.z;
          const n = Math.hypot(d.y, -d.x, 0, w) || 1;
          const c = window.__xr.controllers.right;
          c.position.set(p.x, p.y, p.z);
          c.quaternion.set(d.y / n, -d.x / n, 0, w / n);
        }, arch);
        await page.waitForTimeout(400);
        await frames(2);
        await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
        await page.waitForTimeout(150);
        await frames(2);
        await releaseRead(page);
        await frames(2);
      }
      const menu = await until(() => ev(() => { const d = window.__nswpTest.console.describe(); return d.open && d.mount === "wrist" ? d : null; }), 4000);
      check("headset: while it is up, the wrist menu still opens by its arch", !!menu && (await talk()).open, { arch, menu: await ev(() => window.__nswpTest.console.describe().open), talk: (await talk()).open });
      await ev(() => window.__xr.quaternion.set(0, 0, 0, 1));
    }
    // Walking away ends it.
    await ev(() => {
      const who = window.__who.getWorldPosition(window.__who.position.clone());
      window.__nswpTest.teleport(who.x, who.z + 6);
    });
    const gone = await until(async () => !(await talk()).open, 8000);
    check("headset: walking away ends it", !!gone, await talk());
    check("headset: no page errors", errors.length === 0, errors);
    await ctx.close();
  }
} catch (e) {
  check("ran to the end", false, String(e?.message ?? e).slice(0, 400));
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`talk: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`talk: ${Object.keys(results).length} checks, all as expected`);
