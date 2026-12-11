// The menu on the arm in a Godot world's headset (docs/backlog/headset-menu-on-the-arm.md, "Not yet: the arm in a
// Godot world's headset"): the add-on hands the kit each controller's grip and the head (`Nswp.hands`), the kit
// answers which forearm is turned palm up (arm-up.ts, the same test as its own worlds), and the add-on draws the arch
// and the world's tile there from the kit's own pixels (`armTiles`), opens the menu above the forearm from them, and
// no button opens it. What should hold:
//   A. Hands with grips, the palms down: the kit answers with the arm, and nothing is on it.
//   B. The left palm turned up, near and in view: the arch and the world's tile come onto that forearm, where the kit's
//      own worlds put them (arm-up.ts `armPlace`: 5 cm up the forearm from the wrist, on the side the eyes see), from
//      a grip turned as a Quest's is (its forearm 45° between the grip's y and z, as Meta's ray runs).
//   C. B held on the other hand: nothing opens.
//   D. The right hand pointed at the arch lights it; its trigger opens BitPortal's menu standing on the forearm (its
//      middle above it in view, half a metre or more from the eyes), at half size, and the arch pressed again puts it
//      away.
//   E. The world's tile pressed: the world's own tab, in the same menu on the arm.
//   F. The palm turned back down: after a moment the tiles go, and the menu with them.
//   G. Hands with no grip (an engine that gives none): the arm isn't used, and B still opens the menu, as before.
// What is real: this checkout's export of the Godot example (`npm run build:godot`), its add-on and its engine script,
// served here over https under its own content rules, and a real Chrome drawing with this machine's graphics card.
// Made up: the hands (`window.nswpPretendHands`), since no scripted browser can be in a headset in a Godot world; and
// the world's tile, given through the page (`NSWP.worldMenu`). What it can't show: how it looks and feels in a
// headset. Sealed: nothing but this machine's own address resolves, and every socket is closed.
//
//   GODOT=/path/to/godot npm run build:godot && npm run trial -- trials/godot-arm.mjs
import { createServer } from "node:https";
import { existsSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, HOST, NO_ICE, SEALED, siteRules } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const DIST = join(NSWP, "engines", "godot", "dist");
if (!existsSync(join(DIST, "nswp-engine.js"))) throw new Error("The Godot example isn't exported in this checkout. Run `npm run build:godot` first.");
const PORT = Number(process.env.PORT ?? 4381);
const ORIGIN = `https://${HOST}:${PORT}`;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".png": "image/png", ".ogg": "audio/ogg", ".wasm": "application/wasm", ".pck": "application/octet-stream", ".glb": "model/gltf-binary", ".webp": "image/webp" };
setTimeout(() => {
  console.error("godot-arm: out of time (5 minutes)");
  process.exit(2);
}, 5 * 60 * 1000).unref();

const tls = join(homedir(), ".config/nswp/dev-https");
const server = await new Promise((ok) => {
  const s = createServer({ key: readFileSync(join(tls, "key.pem")), cert: readFileSync(join(tls, "cert.pem")) }, (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, "https://x").pathname));
    let f = join(DIST, path);
    if (!f.startsWith(DIST)) return res.writeHead(404).end();
    if (existsSync(f) && statSync(f).isDirectory()) f = join(f, "index.html");
    if (!existsSync(f)) return res.writeHead(404).end();
    res.writeHead(200, { ...siteRules(DIST)(path), "content-type": TYPES[extname(f)] ?? "application/octet-stream" }).end(readFileSync(f));
  }).listen(PORT, HOST, () => ok(s));
});

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
const asked = [];
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(HOST), "--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:" || url.origin === ORIGIN) return route.continue();
    asked.push(url.origin);
    return route.abort();
  });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  // Its rooms ask nowhere for TURN servers: then the one thing asked of anywhere else is the hidden sign-in frame.
  await ctx.addInitScript(NO_ICE);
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
  const said = () => page.evaluate(() => JSON.parse(window.nswpExample ?? "{}"));
  const arm = async () => (await said()).hands?.arm ?? null;
  const con = async () => (await said()).hands?.console ?? null;
  await page.goto(`${ORIGIN}/?menu=sheet`, { timeout: 180000, waitUntil: "domcontentloaded" });
  const up = await until(async () => { const s = await said(); return s.ready === true && s.hands?.arm ? s : null; }, 180000);
  check("the Godot example comes up, with the arm to report on", !!up, up?.hands);
  // The world's own tile, as a world gives it: one tab of its own with one row.
  const tile = await page.evaluate(() => window.NSWP.worldMenu(JSON.stringify({ name: "The Range", icon: "trophy", tabs: [{ id: "loadout", label: "Loadout", rows: [{ id: "rifle", label: "Rifle" }] }] })));
  check("the world's tile is taken", tile === true, tile);

  // Made-up hands, placed from where the page says the head is and which way it faces.
  const rest = { stick: [0, 0], trigger: 0, squeeze: 0, primary: false, secondary: false, press: false };
  const a0 = await arm();
  const head = a0.head;
  const flat = Math.hypot(a0.facing[0], a0.facing[2]) || 1;
  const ahead = [a0.facing[0] / flat, 0, a0.facing[2] / flat];
  const right = [-ahead[2], 0, ahead[0]];
  const add = (...vs) => vs.reduce((p, v) => p.map((x, i) => x + v[i]), [0, 0, 0]);
  const by = (v, k) => v.map((x) => x * k);
  const norm = (v) => by(v, 1 / Math.hypot(...v));
  // The left forearm held out in front, a little low: its grip 35 cm ahead, 30 cm down, the forearm running back.
  const leftAt = add(head, by(ahead, 0.35), [0, -0.3, 0], by(right, -0.05));
  const rightAt = add(head, by(ahead, 0.25), [0, -0.35, 0], by(right, 0.2));
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  /**
   * A grip's own z, turned as a Quest's grip is to its forearm (arm-up.ts FOREARM: the forearm 0.70 of y and 0.70 of
   * z, the grip's x across the palm). For the left hand, x is the palm's way; `back` is the way the forearm runs.
   */
  const questZ = (x, back) => {
    const e = norm(add(back, by(x, -dot(back, x))));
    const n = cross(x, e);
    for (const s of [1, -1]) {
      const y = by(add(e, by(n, s)), Math.SQRT1_2);
      const z = by(add(e, by(n, -s)), Math.SQRT1_2);
      if (dot(cross(x, y), z) > 0.99) return { y, z };
    }
    throw new Error("no grip");
  };
  /** Where the kit's own worlds put the arch on that forearm (arm-up.ts `armPlace`), worked out here on its own. */
  const archWanted = (at, x, g) => {
    const wrist = add(at, by(x, -0.038), by(g.y, 0.056), by(g.z, 0.008));
    const elbow = norm(add(by(x, -0.122), by(g.y, 0.702), by(g.z, 0.702)));
    const toEyes = add(head, by(wrist, -1));
    const top = norm(add(toEyes, by(elbow, -dot(toEyes, elbow))));
    return { wrist, elbow, top, arch: add(wrist, by(elbow, 0.05), by(top, 0.035)) };
  };
  let palm = [0, -1, 0];
  let aimAt = null;
  let rightExtra = {};
  let withGrips = true;
  const send = async () => {
    const towards = aimAt ? norm(aimAt.map((v, i) => v - rightAt[i])) : ahead;
    const left = { index: 0, hand: "left", ...rest, from: leftAt, towards: [0, 1, 0], ...(withGrips ? { grip: { at: leftAt, palm, along: questZ(palm, by(ahead, -1)).z } } : {}) };
    // The right grip's x is into its palm, against the way it faces.
    const r = { index: 1, hand: "right", ...rest, from: rightAt, towards, ...(withGrips ? { grip: { at: rightAt, palm: [-1, 0, 0], along: questZ([1, 0, 0], by(ahead, -1)).z } } : {}), ...rightExtra };
    await page.evaluate((pads) => { window.nswpPretendHands = JSON.stringify(pads); }, [left, r]);
  };

  // ---- A. Palms down: the kit answers with the arm, nothing is on it.
  await send();
  const a = await until(async () => { const x = await arm(); return x.way ? x : null; }, 10000);
  check("A. hands with grips: the kit puts the menu on the arm, and with the palms down nothing is on it", !!a && a.side === "" && !a.arch && !a.world, a);

  // ---- B. The left palm up: the arch and the world's tile on that forearm.
  palm = [0, 1, 0];
  await send();
  const b = await until(async () => { const x = await arm(); return x.side === "left" && x.arch && x.world ? x : null; }, 10000);
  const want = archWanted(leftAt, palm, questZ(palm, by(ahead, -1)));
  const archOff = b ? Math.hypot(...b.arch_at.map((v, i) => v - want.arch[i])) : null;
  const apart = b ? Math.hypot(...b.world_at.map((v, i) => v - b.arch_at[i])) : null;
  check("B. the left palm turned up: the arch and the world's tile come onto that forearm, 5 cm up it from the wrist, on the side the eyes see", !!b && archOff < 0.01 && Math.abs(apart - 0.055) < 0.005, { got: b, want: want.arch, archOff, apart });
  const k = await page.evaluate(() => JSON.parse(window.NSWP.armTiles("{}")));
  check("the tiles' picture is the kit's: both tiles side by side, 512 by 280", k.w === 512 && k.h === 280 && k.world === true, k);

  // ---- C. B on the other hand: nothing opens.
  rightExtra = { secondary: true };
  await send();
  await page.waitForTimeout(1500);
  const c = await con();
  rightExtra = {};
  await send();
  check("C. B held on the other hand opens nothing", c.open === false && c.shown === false, c);

  // ---- D. The arch, pointed at and pressed: BitPortal's menu above the forearm, at half size.
  aimAt = b.arch_at;
  await send();
  const lit = await until(async () => { const x = await arm(); return x.aimed === "open" ? x : null; }, 8000);
  check("D. the right hand pointed at the arch lights it", !!lit, await arm());
  rightExtra = { trigger: 1 };
  await send();
  const d = await until(async () => { const x = await con(); return x.open && x.shown ? x : null; }, 10000);
  rightExtra = {};
  await send();
  await page.waitForTimeout(600);
  const dArm = await arm();
  const over = add(want.wrist, by(want.elbow, 0.12), by(want.top, 0.04));
  // Standing on the forearm as the eyes see it: its lower edge (the console's middle, less half its height along its
  // up) seen above the arch and the hand, so none of it is behind them; half a metre or more from the eyes.
  const dCon = await con();
  const menuUp = dCon?.up ?? [0, 1, 0];
  const lower = add(dArm.console_at, by(menuUp, -(dCon?.size?.[1] ?? 0) / 2));
  const upWay = norm(menuUp);
  const seen = (p) => dot(norm(add(p, by(head, -1))), upWay);
  const facts = { lower, lowerSeen: seen(lower), archSeen: seen(b.arch_at), handSeen: seen(leftAt), overSeen: seen(over) };
  const far = Math.hypot(...lower.map((v, i) => v - head[i]));
  check("D. its trigger opens the menu on the arm: standing on the forearm, over the arch and the hand as seen, half a metre or more from the eyes, at half size", !!d && dArm.mount === "wrist" && Math.abs(dArm.scale - 0.5) < 0.01 && facts.lowerSeen > facts.archSeen && facts.lowerSeen > facts.handSeen && facts.lowerSeen > facts.overSeen && far > 0.49, { console: dCon, arm: dArm, ...facts, far });
  await page.waitForTimeout(400);
  rightExtra = { trigger: 1 };
  await send();
  const dClosed = await until(async () => { const x = await con(); return x.open === false ? x : null; }, 10000);
  rightExtra = {};
  await send();
  check("D. the arch pressed again puts it away", !!dClosed, await con());

  // ---- E. The world's tile pressed: the world's own tab, in the same menu on the arm.
  aimAt = (await arm()).world_at;
  await send();
  await until(async () => { const x = await arm(); return x.aimed === "world" ? x : null; }, 8000);
  rightExtra = { trigger: 1 };
  await send();
  const e = await until(async () => { const x = await con(); return x.open && x.shown ? x : null; }, 10000);
  rightExtra = {};
  await send();
  const rows = await page.evaluate(() => JSON.parse(window.NSWP.console("{}")).rows?.map((r) => r.id) ?? []);
  check("E. the world's tile pressed opens the world's own tab on the arm, with its row", !!e && (await arm()).mount === "wrist" && rows.includes("act:world-loadout-rifle"), { console: e, rows });

  // ---- F. The palm turned back down: the tiles go, and the menu with them.
  aimAt = null;
  palm = [0, -1, 0];
  await send();
  const f = await until(async () => { const x = await arm(); const y = await con(); return x.side === "" && !x.arch && !x.world && y.open === false ? { arm: x, console: y } : null; }, 10000);
  check("F. the palm turned back down: after a moment the tiles go, and the menu with them", !!f, { arm: await arm(), console: await con() });

  // ---- G. Hands with no grip: the arm isn't used, and B opens the menu as before.
  withGrips = false;
  await send();
  const g0 = await until(async () => { const x = await arm(); return x.way === false ? x : null; }, 8000);
  rightExtra = { secondary: true };
  await send();
  const g = await until(async () => { const x = await con(); return x.open && x.shown ? x : null; }, 10000);
  rightExtra = {};
  await send();
  check("G. hands with no grip: the arm isn't used, and B opens the menu as before, in front of them", !!g0 && !!g && (await arm()).mount === "floating", { arm: await arm(), console: await con() });

  await page.evaluate(() => { window.nswpPretendHands = "[]"; });
  check("nothing went wrong on the page", errors.length === 0, errors);
  check("nothing was asked of anywhere but the page and its sign-in frame (refused here): no TURN lookup", asked.every((o) => o === "https://bitlogin.network"), [...new Set(asked)]);
  await ctx.close();
} finally {
  await browser.close();
  server.close();
}

console.log(JSON.stringify(results, null, 2));
if (fail.length) {
  console.error(`\ngodot-arm: ${fail.length} failed\n- ${fail.join("\n- ")}`);
  process.exit(1);
}
console.log(`\ngodot-arm: all ${Object.values(results).filter((r) => r === "ok").length} checks passed`);
