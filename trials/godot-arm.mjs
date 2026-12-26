// The menu on the arm in a Godot world's headset (docs/backlog/headset-menu-on-the-arm.md, "Not yet: the arm in a
// Godot world's headset"): the add-on hands the kit each controller's grip and the head (`Nswp.hands`), the kit
// answers which forearm is turned palm up (arm-up.ts, the same test as its own worlds), and the add-on draws the arch
// and the world's tile there from the kit's own pixels (`armTiles`), opens the menu beside the forearm from them, and
// no button opens it. What should hold:
//   A. Hands with grips, the palms in, as controllers are held: the kit answers with the arm, and nothing is on it.
//   B. The left palm turned up, near and in view: the arch and the world's tile come onto that forearm, where the kit's
//      own worlds put them (arm-up.ts `armPlace`: 8 cm up the forearm from the wrist, on the face of it seen), flat
//      on that face (within 3° of the forearm's own normal), from a grip turned as a Quest's is (its forearm 45°
//      between the grip's y and z, as Meta's ray runs).
//   C. B held on the other hand: nothing opens.
//   D. The right hand pointed at the arch lights it; its trigger opens BitPortal's menu lying flat beside the forearm
//      in its plane (its normal within 3° of the forearm's, its lower edge along it, 9 to 11.5 cm up it from the
//      wrist, 2 to 3 cm off its middle across it and 2.5 to 4 cm out on the face seen), at 0.26 of its size, and the arch pressed again puts it away.
//   E. The world's tile pressed: the world's own tab, in the same menu on the arm.
//   H. The arm before the chest, the side toward the hand that presses (docs/backlog/arch-covered-by-the-menu.md): the
//      world's own tab open from E, the arch pressed goes to BitPortal's menu and pressed again puts it away, as in the
//      kit's own worlds; pressed once more it opens slid toward the hand, the middle of its lower edge past the wrist;
//      and the arch and the world's tile light from that hand with the menu open.
//   F. The palm turned back in: after a moment the tiles go, and the menu with them.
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
const ORIGIN = `https://${HOST}:${server.address().port}`;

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
  let leftAt = add(head, by(ahead, 0.35), [0, -0.3, 0], by(right, -0.05));
  let rightAt = add(head, by(ahead, 0.25), [0, -0.35, 0], by(right, 0.2));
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
    const wrist = add(at, by(x, -0.021), by(g.y, 0.0335), by(g.z, 0.0335));
    const elbow = norm(add(by(x, -0.122), by(g.y, 0.702), by(g.z, 0.702)));
    // The face of the forearm seen: the palm's way square to it, or the back's, whichever is toward the eyes.
    const palmWay = norm(add(x, by(elbow, -dot(x, elbow))));
    const top = dot(palmWay, add(head, by(wrist, -1))) >= 0 ? palmWay : by(palmWay, -1);
    return { wrist, elbow, top, arch: add(wrist, by(elbow, 0.0805), by(top, 0.035)) };
  };
  const deg = (a, b) => (Math.acos(Math.max(-1, Math.min(1, dot(norm(a), norm(b))))) * 180) / Math.PI;
  // Palm in, as a controller is held: the left palm faces right.
  const palmIn = right;
  let palm = palmIn;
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

  // ---- A. Palms in: the kit answers with the arm, nothing is on it.
  await send();
  const a = await until(async () => { const x = await arm(); return x.way ? x : null; }, 10000);
  check("A. hands with grips: the kit puts the menu on the arm, and with the palms in nothing is on it", !!a && a.side === "" && !a.arch && !a.world, a);

  // ---- B. The left palm up: the arch and the world's tile on that forearm.
  palm = [0, 1, 0];
  await send();
  const b = await until(async () => { const x = await arm(); return x.side === "left" && x.arch && x.world ? x : null; }, 10000);
  const want = archWanted(leftAt, palm, questZ(palm, by(ahead, -1)));
  const archOff = b ? Math.hypot(...b.arch_at.map((v, i) => v - want.arch[i])) : null;
  const apart = b ? Math.hypot(...b.world_at.map((v, i) => v - b.arch_at[i])) : null;
  check("B. the left palm turned up: the arch and the world's tile come onto that forearm, 8 cm up it from the wrist, on the face seen", !!b && archOff < 0.01 && Math.abs(apart - 0.041) < 0.005, { got: b, want: want.arch, archOff, apart });
  const archFlat = b?.arch_face ? deg(b.arch_face, want.top) : null;
  check("B. the arch lies flat on that face: its normal within 3° of the forearm's", archFlat !== null && archFlat < 3, { archFace: b?.arch_face, want: want.top, archFlat });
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
  // 2 cm toward the elbow: past the arch's drawn edge, where what can be pressed is its still (the nearer of the two).
  aimAt = add(b.arch_at, by(want.elbow, 0.02));
  await send();
  const lit = await until(async () => { const x = await arm(); return x.aimed === "open" ? x : null; }, 8000);
  check("D. the right hand pointed just past the arch's edge lights it", !!lit, await arm());
  rightExtra = { trigger: 1 };
  await send();
  const d = await until(async () => { const x = await con(); return x.open && x.shown ? x : null; }, 10000);
  rightExtra = {};
  await send();
  await page.waitForTimeout(600);
  const dArm = await arm();
  // Lying flat beside the forearm in its plane, measured from the forearm and the wrist: the console's normal against
  // the forearm's, its lower edge (its middle, less half its height along its up) against the wrist and the forearm.
  const dCon = await con();
  const menuUp = dCon?.up ?? [0, 1, 0];
  const menuRight = dCon?.right ?? [1, 0, 0];
  const normal = norm(cross(menuRight, menuUp));
  const lower = add(dArm.console_at, by(menuUp, -(dCon?.size?.[1] ?? 0) / 2));
  const rel = add(lower, by(want.wrist, -1));
  const upIt = dot(rel, want.elbow);
  const across = add(rel, by(want.elbow, -upIt));
  const offFace = dot(across, want.top);
  const beside = Math.hypot(...add(across, by(want.top, -offFace)));
  const facts = { normalFromForearm: deg(normal, want.top), alongForearm: Math.min(deg(menuRight, want.elbow), deg(menuRight, by(want.elbow, -1))), upIt, beside, offFace, scale: dArm.scale };
  check("D. its trigger opens the menu on the arm, lying flat beside the forearm in its plane: its normal within 3° of the forearm's, its lower edge along it 9 to 11.5 cm up from the wrist, 2 to 3 cm off its middle across it and 2.5 to 4 cm out on the face seen, at 0.26 of its size", !!d && dArm.mount === "wrist" && facts.normalFromForearm < 3 && facts.alongForearm < 3 && upIt > 0.09 && upIt < 0.115 && beside > 0.02 && beside < 0.03 && offFace > 0.025 && offFace < 0.04 && Math.abs(dArm.scale - 0.26) < 0.01, { console: d, arm: dArm, facts });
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
  const rowsNow = () => page.evaluate(() => JSON.parse(window.NSWP.console("{}")).rows?.map((r) => r.id) ?? []);
  const rows = await rowsNow();
  check("E. the world's tile pressed opens the world's own tab on the arm, with its row", !!e && (await arm()).mount === "wrist" && rows.includes("act:world-loadout-rifle"), { console: e, rows });

  // ---- H. The arm before the chest, the pressing hand to its right: the menu's side is that hand's.
  leftAt = add(head, by(ahead, 0.32), [0, -0.3, 0], by(right, 0.1));
  rightAt = add(head, by(ahead, 0.1), [0, -0.2, 0], by(right, 0.36));
  aimAt = null;
  await send();
  await page.waitForTimeout(1200);
  const onWorldTab = async () => (await rowsNow()).includes("act:world-loadout-rifle");
  /** One press of the arch, and whether `then` came true by it: `was` says that it wasn't true before. */
  const pressArch = async (then) => {
    const was = !!(await then());
    aimAt = (await arm()).arch_at;
    await send();
    const on = await until(async () => { const x = await arm(); return x.aimed === "open" ? x : null; }, 5000);
    rightExtra = { trigger: 1 };
    await send();
    const got = await until(then, 6000);
    rightExtra = {};
    await send();
    await page.waitForTimeout(700);
    return { on: !!on, was, got: !!got, ok: !!on && !was && !!got };
  };
  const isOpen = async () => { const x = await con(); return x.open === true && x.shown === true; };
  const isShut = async () => (await con()).open === false;
  const h0 = await pressArch(async () => (await isOpen()) && !(await onWorldTab()));
  check("H. the arm before the chest, the world's own tab open: the arch lights and its press goes to BitPortal's menu", h0.ok, { h0, arm: await arm(), console: await con(), rows: await rowsNow() });
  const h1 = await pressArch(isShut);
  check("H. the arch lights with BitPortal's menu open, and its press puts the menu away", h1.ok, { h1, arm: await arm(), console: await con() });
  const h2 = await pressArch(isOpen);
  const hArm = await arm();
  const hCon = await con();
  const hWant = archWanted(leftAt, palm, questZ(palm, by(ahead, -1)));
  const hLower = hCon?.up && hArm.console_at ? add(hArm.console_at, by(hCon.up, -(hCon.size?.[1] ?? 0) / 2), by(hWant.wrist, -1)) : null;
  const hUp = hLower ? dot(hLower, hWant.elbow) : null;
  check("H. pressed again it opens there slid toward the hand: the middle of its lower edge 1 to 9 cm past the wrist", h2.ok && hUp !== null && hUp < -0.01 && hUp > -0.09, { h2, hUp });
  aimAt = hArm.world_at;
  await send();
  const hWorld = await until(async () => { const x = await arm(); return x.aimed === "world" ? x : null; }, 5000);
  aimAt = hArm.arch_at;
  await send();
  const hArch = await until(async () => { const x = await arm(); return x.aimed === "open" ? x : null; }, 5000);
  check("H. with it open, the world's tile and the arch both light from that hand", !!hWorld && !!hArch, await arm());

  // ---- F. The palm turned back in: the tiles go, and the menu with them.
  aimAt = null;
  palm = palmIn;
  await send();
  const f = await until(async () => { const x = await arm(); const y = await con(); return x.side === "" && !x.arch && !x.world && y.open === false ? { arm: x, console: y } : null; }, 10000);
  check("F. the palm turned back in: after a moment the tiles go, and the menu with them", !!f, { arm: await arm(), console: await con() });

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
