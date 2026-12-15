// The Cathedral, looked at (sites/cathedral, docs/plans/worlds-cathedral.md): this checkout's own build
// under its built rules, at a desk, on a phone-sized touch screen and in a made-up Quest 3 (iwer), with pictures.
//
// Sealed: the page is served to the browser at a made-up private address from sites/cathedral/dist, every other
// request refused and every socket answered here with nothing. Nothing is sent anywhere. A console line about a
// shader or WebGL is a failure: the hall draws with programs of its own (the snow, the mirror).
// Made up: the headset, and the phone (a desktop Chrome told it is one). The kit's draw budget (100,000 triangles, 50
// calls) is judged at z 12 and at each stand near the stage (z -10, -14, -18, -21), at a desk, on a phone, and in the
// headset for each eye (three.js draws each eye on its own: the frame's count over its views), the kit's own headset
// drawing (its held hands and controllers, rays) included, as a visitor's headset draws it.
//
//   node scripts/build-sites.mjs cathedral --before-pictures && npm run trial -- trials/cathedral-look.mjs
//   WAYS=desk,phone npm run trial -- trials/cathedral-look.mjs     (some of the three ways: each fits a short hold on a slow machine)
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://192.168.77.9";
const DIST = join(NSWP, "sites", "cathedral", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build it first: node scripts/build-sites.mjs cathedral --before-pictures");
mkdirSync(SHOTS, { recursive: true });
// Where the budget is judged as well as z 12, at a desk and on a phone: from the front pews to the stage.
const NEAR_THE_STAGE = [-10, -14, -18, -21];
/** Within the kit's budget for each view drawn: a desk's or phone's one, each of a headset's eyes. */
const within = (d) => d.triangles / (d.views || 1) <= 100000 && d.calls / (d.views || 1) <= 50;
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");

const results = {};
const fail = [];
const asked = new Set();
const shots = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
// Where to stand and which way to look (degrees: 0 north to the stage, 90 west, -90 east, 180 south), and how far up.
const LOOKS = [
  ["1-arrival", null, 0, 0],
  ["2-nave", [0, 12], 0, 4],
  ["3-up", [0, 4], 0, 55],
  ["4-east-window", [9.5, 3.5], -90, 4],
  ["5-west-windows", [9, -8], 90, 8],
  ["6-stage", [0, -10], 0, 6],
  ["7-back-from-stage", [0, -17], 180, 8],
  ["8-floor", [-2.6, 9], 20, -24],
  ["9-door", [0, 21], 180, 12],
  ["10-vault", [0, -3], 0, 78],
];

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

async function open(way) {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...(way === "phone" ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1100, height: 700 } }) });
  if (way === "headset") await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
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
    if (url.origin !== WORLD) {
      asked.add(url.origin);
      return route.abort();
    }
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => (m.type() === "error" || m.type() === "warning") && (m.text().includes("[nswp]") || /shader|WebGL|GLSL|^(TypeError|ReferenceError|RangeError|Error):/i.test(m.text())) && errors.push(m.text().slice(0, 300)));
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 60000);
  const d0 = await ev(() => window.__nswpTest.framesDrawn());
  await until(() => ev((d) => window.__nswpTest.framesDrawn() > d + 20, d0), 90000);
  const look = async ([name, at, yaw, pitch]) => {
    if (at) await ev(([x, z]) => window.__nswpTest.teleport(x, z), at);
    await ev(([yaw, pitch]) => window.__nswpTest.face(yaw, pitch), [yaw, pitch]);
    const d = await ev(() => window.__nswpTest.framesDrawn());
    await until(() => ev((d) => window.__nswpTest.framesDrawn() > d + 8, d), 30000);
    const path = join(SHOTS, `cathedral-${way}-${name}.png`);
    await page.screenshot({ path });
    shots.push(path);
  };
  return { ctx, page, errors, until, ev, look };
}

try {
  for (const way of (process.env.WAYS ?? "desk,phone,headset").split(",").filter((w) => ["desk", "phone", "headset"].includes(w))) {
    const { ctx, page, errors, until, ev, look } = await open(way);
    if (way === "headset") {
      await ev(() => window.__nswpTest.hud.setOpen(true, "look"));
      const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
      await until(() => enter.isVisible(), 10000);
      const box = await enter.boundingBox();
      if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      check("headset: a session starts in the made-up headset", !!(await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000)), await ev(() => window.__nswpTest.state.xr));
      await page.waitForTimeout(800);
    }
    const built = await ev(() => window.__nswpTest.state.cathedral);
    check(`${way}: the hall is built (twelve trees, twelve windows, snow)`, built?.trees === 12 && built?.windows === 12 && built?.flakes > 0 && built?.seats === 132, built);
    for (const l of LOOKS) await look(l);
    // A pew is the kit's seat (docs/plans/seats.md): a press on it (a click, a tap) walks the visitor to a free place
    // in it and sits them, facing the stage, the view lower; "Stand up" on the bar stands them. In a headset the trigger does the
    // same, and the kit's own trials/seats-sitting.mjs tries that: here, the press at a desk and on a phone.
    const f0 = await ev(() => window.__nswpTest.framesDrawn());
    await page.waitForTimeout(2000);
    // How fast this page draws, for what it is worth: printed, never judged (a scripted Chrome draws without a graphics card).
    results[`${way}: frames a second here (not judged)`] = ((await ev(() => window.__nswpTest.framesDrawn())) - f0) / 2;
    const pews = await ev(() => window.__nswpTest.seats?.() ?? []);
    check(`${way}: the 22 pews are the kit's seats, six places each`, pews.length === 22 && pews.every((s) => s.w === 4 && s.facing === 180), pews.length);
    if (way !== "headset") {
      // The front pew on the left of the aisle, from the aisle behind it.
      const i = pews.findIndex((s) => s.at[0] < 0 && Math.abs(s.at[2] - 15.98) < 0.1);
      await ev(() => (window.__nswpTest.teleport(-0.6, 18.5), window.__nswpTest.face(30, -10)));
      await page.waitForTimeout(1500);
      const at = await ev((i) => window.__nswpTest.screenOf(`seat-${i}`), i);
      if (at) await (way === "phone" ? page.touchscreen.tap(at[0], at[1]) : page.mouse.click(at[0], at[1]));
      const sat = await until(() => ev(() => { const g = window.__nswpTest.seating(); return g.place && g.drop >= 0.25 ? g : null; }), 40000) ?? (await ev(() => window.__nswpTest.seating()));
      results[`${way}: a press on a pew`] = { i, at, sat, where: await ev(() => window.__nswpTest.where()) };
      check(`${way}: a press on a pew sits the visitor in it, the view lower`, sat?.place?.seat === i && sat.drop >= 0.25, results[`${way}: a press on a pew`]);
      await look(["11-seated", null, 0, 2]);
      // "Stand up" leads the bar while they sit: pressed as a visitor presses it (a click, a tap on the key), never run by
      // script. (Putting them elsewhere with the test's teleport is no walk, and stands nobody.)
      const key = await page.locator("nswp-hud").getByRole("button", { name: "Stand up" }).first().boundingBox({ timeout: 10000 }).catch(() => null);
      if (key) await (way === "phone" ? page.touchscreen.tap(key.x + key.width / 2, key.y + key.height / 2) : page.mouse.click(key.x + key.width / 2, key.y + key.height / 2));
      const up = await until(() => ev(() => !window.__nswpTest.seating().place), 8000);
      check(`${way}: "Stand up" on the bar stands them`, !!key && !!up, { key, seating: await ev(() => window.__nswpTest.seating()) });
      await ev(() => window.__nswpTest.teleport(0, 12));
    }
    // The hall's echo: the nave's as its world.json declares it, and the front's once the pews are passed.
    const echo = () => ev(() => { const v = window.__nswpTest.sounds?.room?.reverb; return v ? { decay: v.decay, wet: v.wet, way: v.way } : null; });
    const nave = await echo();
    await ev(() => window.__nswpTest.teleport(0, -10));
    const front = await until(async () => { const e = await echo(); return e?.decay === 4 ? e : null; }, 8000);
    await ev(() => window.__nswpTest.teleport(0, 12));
    const back = await until(async () => { const e = await echo(); return e?.decay === 5 ? e : null; }, 8000);
    results[`${way}: the hall's echo`] = { nave, front, back };
    check(`${way}: the nave rings for five seconds, the front for four, and the nave again on walking back`, nave?.decay === 5 && !!front && !!back, { nave, front: await echo() });
    const drawn = await ev(() => window.__nswpTest.drawn?.());
    results[`${way}: drawn`] = drawn ?? null;
    // Judged for each view: in a headset each eye is drawn on its own, with what the kit draws there (its held hands and
    // controllers, its rays) as a visitor's headset draws it.
    const eye = way === "headset" ? " for each eye" : "";
    check(`${way}: within the kit's budget${eye} (100,000 triangles, 50 draw calls)`, !drawn || within(drawn), drawn);
    // And near the stage, in the aisle facing it, where the hall was over the budget unseen while only z 12 was judged
    // (docs/backlog/cathedral-over-budget-near-the-stage.md): z -10 is the "6-stage" view's stand; the stage's front
    // edge is at about z -24.35. Counted as trials/cathedral-stands.mjs counts, once a dozen frames have been drawn there.
    // Each stand is pictured.
    {
      for (const z of NEAR_THE_STAGE) {
        await ev((z) => (window.__nswpTest.teleport(0, z), window.__nswpTest.face(0, 4)), z);
        const d = await ev(() => window.__nswpTest.framesDrawn());
        await until(() => ev((d) => window.__nswpTest.framesDrawn() > d + 12, d), 30000);
        const near = await ev(() => window.__nswpTest.drawn?.());
        results[`${way}: drawn at z ${z}`] = near ?? null;
        const path = join(SHOTS, `cathedral-${way}-near-z${-z}.png`);
        await page.screenshot({ path });
        shots.push(path);
        check(`${way}: within the kit's budget${eye} at z ${z}, facing the stage (100,000 triangles, 50 draw calls)`, !!near && within(near), near);
      }
      await ev(() => window.__nswpTest.teleport(0, 12));
    }
    check(`${way}: no page errors, and no shader or WebGL line in the console`, errors.length === 0, errors);
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify({ results, askedElsewhere: [...asked], shots }, null, 2));
if (fail.length) {
  console.error(`FAILED: ${fail.join("; ")}`);
  process.exit(1);
}
