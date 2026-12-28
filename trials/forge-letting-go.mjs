// Letting go of a brush must not move the ground: a picture just before, just after, and once the lighter copies for a distance are there.
// node --import tsx trials/forge-letting-go.mjs     (after building Forge; DIST=<folder>, LANDS=tall,low (also wood,river: the crowded map), TOOLS=smooth,add,tunnel, TURNS=-.6 in radians, ZOOM=.03)
// A smoothed line, a raised one, and a tunnel into the side of a high hill, each seen from close by at a slant. Two pictures of the
// ground at rest say how much moves by itself. A wood is planted by rule: a stroke that makes a slope steeper or flatter takes a tree away or
// brings one, softly after letting go: each step gets a picture. The places of those trees are left out of the comparison, with the forest floor beneath them; every other plant has to stay where it stood while the brush was held. The brush is hidden for the pictures. Sealed: nothing leaves the page.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright-core";
import { crowded } from "../sites/forge/src/crowded.ts";
import { newRecipe, normalize as whole } from "../sites/forge/src/voxel/recipe.ts";
import { GRAPHICS, SEALED, SHOTS, siteRules } from "./lib.mjs";
const root = process.cwd(), dist = process.env.DIST ?? join(root, "sites/forge/dist"), site = "https://forge.bitblocks.network", lands = (process.env.LANDS ?? "tall,low").split(",");
const only = (process.env.TOOLS ?? "smooth,add,tunnel").split(","), turns = (process.env.TURNS ?? "-.6").split(",").map(Number), zoom = Number(process.env.ZOOM ?? .03);
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png" };
const app = readFileSync(join(dist, "app.js"), "utf8"), opened = app.replace(/groundHere:\(\)=>([\w$]+)\?\./, "theForge:()=>$1,$&");
if (opened === app) throw Error("This build's page has no way in for the trial.");
/** Some hills to draw on. The high one is only on the tall map: a broad stroke makes a map tall. */
const crowd = { wood: [0, 0], river: [80, -60] };
const map = (land) => {
  if (crowd[land]) return JSON.stringify(crowded());
  let n = 77;
  const between = (a, b) => { n = (n * 16807) % 2147483647; return Math.round(a + (b - a) * (n / 2147483647)); };
  const edits = Array.from({ length: 60 }, (_, i) => {
    const radiusMm = between(8, 24) * 250, x = between(-60000, 60000), z = between(-60000, 60000), y = between(3000, 7000);
    return { id: i + 1, op: i % 3 ? "add" : "dig", radiusMm, pointsMm: [[x, y, z], [x + Math.round(radiusMm / 4), y, z]], profile: { curve: "round", core: 35, height: between(300, 1200), noise: 0, scale: 4000 } };
  });
  if (land === "tall") edits[0] = { id: 1, op: "add", radiusMm: 32000, pointsMm: [[-12000, 6000, 0], [12000, 6000, 4000]], profile: { curve: "round", core: 35, height: 20000, noise: 0, scale: 8000, pitchMm: 1000 } };
  return JSON.stringify(whole({ ...newRecipe(7, 640), edits }));
};
let bad = 0;
const check = (what, ok, got) => { console.log(ok ? "ok  " : "FAIL", what, got ?? ""); if (!ok) bad++; };
setTimeout(() => { console.error("over 9 minutes"); process.exit(2); }, 540000).unref();
mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--enable-features=Vulkan", "--mute-audio"] });
try {
  const plain = await browser.newPage();
  // The first page of a new browser can lose its graphics once (trials/forge-empty-room.mjs): this one takes that, and compares pictures later.
  await plain.evaluate(async () => {
    const gl = document.body.appendChild(document.createElement("canvas")).getContext("webgl2"); if (!gl) return;
    for (const from = performance.now(); performance.now() - from < 2500;) { gl.clearColor(Math.random(), 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); await new Promise(requestAnimationFrame); }
  });
  /** How many of a thousand points differ clearly between two pictures, and by how much at most. */
  /** `but`: boxes [left, top, right, bottom] in the picture that aren't looked at. `out` says how much of the picture that is, in a thousand. */
  const apart = (a, b, but = []) => plain.evaluate(async ([two, but]) => {
    const [p, q] = await Promise.all(two.map(async (s) => {
      const i = new Image(); i.src = "data:image/png;base64," + s; await i.decode();
      const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const g = c.getContext("2d"); g.drawImage(i, 0, 0); return Object.assign(g.getImageData(0, 0, c.width, c.height).data, { wide: c.width });
    }));
    let n = 0, most = 0, out = 0;
    for (let i = 0; i < p.length; i += 4) {
      const x = i / 4 % p.wide, y = Math.floor(i / 4 / p.wide);
      if (but.some(([l, o, r, u]) => x >= l && x <= r && y >= o && y <= u)) { out++; continue; }
      const d = Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2])); most = Math.max(most, d); if (d > 16) n++;
    }
    const of = (v) => +(v / (p.length / 4) * 1000).toFixed(2);
    return { of1000: of(n), most, out: of(out) };
  }, [[a, b].map((x) => x.toString("base64")), but]);
  console.log("build", readFileSync(join(dist, "nswp-build.json"), "utf8").trim());
  for (const land of lands) {
    const made = map(land), ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" }), errors = [];
    await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
    await ctx.route("**/*", (route) => {
      const u = new URL(route.request().url());
      if (["data:", "blob:"].includes(u.protocol)) return route.continue();
      if (u.origin !== site) return route.abort();
      if (u.pathname === "/made.json") return route.fulfill({ status: 200, contentType: types[".json"], body: made });
      const file = normalize(join(dist, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
      if (!file.startsWith(dist) || !existsSync(file)) return route.fulfill({ status: 404, body: "not here" });
      return route.fulfill({ status: 200, contentType: types[extname(file)] ?? "application/octet-stream", headers: siteRules(dist)(u.pathname), body: u.pathname === "/app.js" ? opened : readFileSync(file) });
    });
    const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a);
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
    const until = async (f, ms = 60000) => { for (const end = Date.now() + ms; ; await page.waitForTimeout(50)) { const got = await Promise.resolve().then(f).catch(() => null); if (got || Date.now() > end) return got; } };
    const settle = () => until(() => ev(() => window.__forge.theForge().ready && window.__nswpTest.state.forge.ready && !window.__forge.adaptive().busy));
    await page.goto(site + "/?recipe=/made.json");
    if (!await until(() => ev((n) => window.__nswpTest?.state?.["forge-ready"] === true && window.__forge.theForge().recipe().edits.length === n, JSON.parse(made).edits.length), 90000)) { check(land + ": the map opens", false); await ctx.close(); continue; }
    const card = await ev(() => {
      const f = window.__forge.theForge(), gl = f.renderer.getContext(), x = gl.getExtension("WEBGL_debug_renderer_info"); if (!f.view.active) f.toggleView(true);
      return String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    });
    if (/swiftshader|llvmpipe|software/i.test(card)) throw Error("No graphics card: " + card);
    await page.waitForTimeout(1500); await settle();
    const shot = async (name) => { const path = name && join(SHOTS, `letting-go-${land}-${name}.png`); return page.screenshot({ clip: { x: 170, y: 140, width: 940, height: 500 }, ...(path ? { path } : {}) }); };
    /** Every plant as it is shown now: where, how high its foot is, how tall it is, and the box around it in the picture. */
    const plants = () => ev(() => {
      const f = window.__forge.theForge(), p = f.blockout.planting, V = f.brush.position.constructor, tall = new Map(), out = {}, r = f.renderer.domElement.getBoundingClientRect();
      for (const i of p.instances) { const m = i.matrix.elements; tall.set(Math.round(m[12] * 1000) + "," + Math.round(m[14] * 1000), i.top - m[13]); }
      f.camera.updateMatrixWorld(true); f.view.model.updateMatrixWorld(true);
      for (const mesh of p.batches.values()) for (let i = 0, m = mesh.instanceMatrix.array; i < mesh.count; i++) {
        const x = m[i * 16 + 12], y = m[i * 16 + 13], z = m[i * 16 + 14], at = Math.round(x * 1000) + "," + Math.round(z * 1000); if (y < -999 || out[at]) continue;
        const h = tall.get(at) ?? 1, w = h * .5 + 1.5, box = [1e9, 1e9, -1e9, -1e9];
        for (const a of [-w, w]) for (const b of [-w, w]) for (const c of [-1, h + .5]) {
          const v = f.view.model.localToWorld(new V(x + a, y + c, z + b)).project(f.camera), px = r.left + (v.x + 1) / 2 * r.width - 170, py = r.top + (1 - v.y) / 2 * r.height - 140;
          box[0] = Math.min(box[0], px); box[1] = Math.min(box[1], py); box[2] = Math.max(box[2], px); box[3] = Math.max(box[3], py);
        }
        out[at] = { y, box };
      }
      return out;
    });
    const lines = (crowd[land] ? [["smooth", land === "wood" ? 10.25 : 5, ...crowd[land]], ["add", 5, crowd[land][0], crowd[land][1] + 24]]
      : [["smooth", 10.25, 0, 0], ["add", 5, 0, 24], ["tunnel", 3, land === "tall" ? -34 : -8, 0]]).filter(([tool]) => only.includes(tool));
    // A tunnel into a hill is hidden from behind, so it can be looked at from several sides.
    for (const [turn, tool, radius, x, z] of turns.flatMap((t) => lines.map((l) => [t, ...l]))) {
      const seen = turns.length > 1 ? `${tool}-turn${turn}` : tool, what = `${land} · ${tool} ${radius} m` + (turns.length > 1 ? ` from ${turn}` : ""), before = await ev(() => window.__forge.theForge().recipe().edits.length);
      await ev(([x, z, radius, turn, zoom]) => {
        const f = window.__forge.theForge(), y = f.reader(f.recipe()).top(x * 1000, z * 1000) / 1000;
        f.probeFocus = undefined; f.view.fit(f.camera, false); f.view.zoom(x, y, z, zoom, [0, 5, 0]);
        f.view.model.updateMatrixWorld(true); f.view.orbit(f.view.model.localToWorld(new f.brush.position.constructor(x, y, z)), turn, .95); f.view.model.updateMatrixWorld(true);
        f.brush.position.set(x, y, z); f.brush.scale.setScalar(radius); f.brush.visible = true; f.probeFocus = f.detailFocus(f.localEye, undefined);
      }, [x, z, radius, turn, zoom]);
      await until(() => ev(() => { const f = window.__forge.theForge(); return f.focus === f.probeFocus && !f.refining && f.ready; }), 30000);
      await settle(); await page.waitForTimeout(1500);
      await ev(() => { const b = window.__forge.theForge().brush; if (!Object.getOwnPropertyDescriptor(b, "visible")?.get) Object.defineProperty(b, "visible", { configurable: true, get: () => false, set() {} }); });
      await page.waitForTimeout(200);
      const old = await shot(seen + "-0-before"), still = await apart(old, await shot());
      const drew = await ev(([tool, radius, x, z]) => new Promise((done) => {
        const f = window.__forge.theForge(), V = f.brush.position.constructor, top = f.reader(f.recipe()).top, y0 = top(x * 1000, z * 1000) / 1000, n = 30;
        f.setMode(tool === "tunnel" ? "dig" : tool); f.volume = tool === "tunnel"; f.radiusM = radius;
        // The tunnel goes level into the hill, the others stay on the ground.
        const way = Array.from({ length: n }, (_, i) => { const a = x + (tool === "tunnel" ? i * .7 : (i / (n - 1) - .5) * 24), b = z + Math.sin(i / 6) * 2; return new V(a, tool === "tunnel" ? y0 : top(a * 1000, b * 1000) / 1000, b); });
        window.__forge.strokes(true);
        if (!f.begin(way[0].clone(), "mouse")) return done(false);
        let i = 1; const go = () => { if (i < n) { f.extend(way[i++].clone()); return setTimeout(go, 40); } done(true); }; setTimeout(go, 40);
      }), [tool, radius, x, z]);
      if (!drew) { check(what + ": the line begins", false); continue; }
      // Held still, until the last of it is on the table.
      await until(() => ev(() => { const s = window.__forge.strokes(); return s.batches.length && s.batches.every((b) => b.shown !== undefined); }), 15000);
      await page.waitForTimeout(600);
      const held = await shot(seen + "-1-held"), stood = await plants();
      // Trees that the new ground turned come and go softly afterwards. Their clock is held here, so that each step can be looked at.
      await ev(() => {
        const p = window.__forge.theForge().blockout.planting; window.__step = 0;
        if (!Object.hasOwn(p, "viewer")) { const own = p.viewer; p.viewer = (...a) => { a[5] = window.__step ?? a[5]; if (window.__step) window.__step = 0; return own.apply(p, a); }; }
      });
      await ev(() => { window.__done = window.__forge.theForge().end(); });
      const got = await until(() => ev((n) => { const f = window.__forge.theForge(), end = window.__forge.strokes().ends.at(-1); return end?.shown !== undefined && f.recipe().edits.length > n ? { ms: Math.round(end.shown - end.released), kept: end.kept ?? 0 } : null; }, before), 60000);
      // Plants and water may come a picture after the ground.
      await until(() => ev(() => !window.__forge.theForge().unfinished), 15000); await ev(() => new Promise((go) => requestAnimationFrame(() => requestAnimationFrame(go))));
      const after = await shot(seen + "-2-let-go");
      for (let i = 1; i < 4; i++) { await ev(() => { window.__step = .08; return new Promise((go) => requestAnimationFrame(() => requestAnimationFrame(go))); }); await shot(`${seen}-2-let-go-${i * 80}ms`); }
      await ev(() => { window.__step = undefined; }); await page.waitForTimeout(600);
      const through = await shot(seen + "-2-let-go-400ms"), stand = await plants();
      if (!got) { check(what + ": the line is finished", false); continue; }
      await page.waitForTimeout(1500); await settle();
      const light = await until(() => ev(() => { const f = window.__forge.theForge(); return !f.heavy?.size && !f.lightening; }), 60000);
      await page.waitForTimeout(300);
      const last = await shot(seen + "-3-lighter"), shown = await apart(old, held), changed = [...Object.keys(stood).filter((k) => !stand[k]).map((k) => stood[k]), ...Object.keys(stand).filter((k) => !stood[k]).map((k) => stand[k])], gone = Object.keys(stood).filter((k) => !stand[k]).length, off = Object.keys(stand).filter((k) => stood[k] && Math.abs(stand[k].y - stood[k].y) > .02).map((k) => +(stand[k].y - stood[k].y).toFixed(2)), all = await apart(held, after), go = await apart(held, after, changed.map((c) => c.box)), aside = await apart(after, through, changed.map((c) => c.box)), later = await apart(through, last), least = Math.max(1, still.of1000 * 2);
      console.log(`     ${what}: finished after ${got.ms} ms, ${got.kept} pieces kept as drawn | of 1000 points moved: at rest ${still.of1000}, while drawn ${shown.of1000}, letting go ${go.of1000} (most ${go.most}; ${all.of1000} with the floor beneath the trees that will come or go), while trees come and go, beside them ${aside.of1000} (most ${aside.most}), lighter copies ${later.of1000} (most ${later.most})`);
      if (Object.keys(stand).length) console.log(`     ${what}: ${Object.keys(stand).length} plants, ${gone} went, ${changed.length - gone} came, ${off.length} at another height; ${go.out} of 1000 points left out for them`);
      check(what + ": it is seen while it is drawn", shown.of1000 > least * 2, shown.of1000);
      check(what + ": letting go moves nothing", go.of1000 <= least, go.of1000);
      check(what + ": nor does anything beside the trees that come or go", aside.of1000 <= least, aside.of1000);
      check(what + ": every plant that stays keeps its height", !off.length, off.slice(0, 5).join(" m, "));
      check(what + ": most of the picture was looked at", go.out < 300, go.out);
      check(what + ": nor do the lighter copies", light && later.of1000 <= least, light ? later.of1000 : "never made");
      await ev(() => { delete window.__forge.theForge().brush.visible; window.__forge.theForge().brush.visible = true; window.__nswpTest.controls.run("forge-undo"); });
      check(what + ": Undo", await until(() => ev((n) => window.__forge.theForge().ready && window.__forge.theForge().recipe().edits.length === n, before), 30000)); await settle();
    }
    // Once the last tree has gone, the sun's shadow is drawn once more. What that costs a picture: every other one draws it, 40 pictures in all,
    // each timed until the graphics card has finished it. SLOW=<n> slows the processor n times.
    if (crowd[land]) {
      const slow = Number(process.env.SLOW ?? 1), cdp = slow > 1 ? await ctx.newCDPSession(page) : null; await cdp?.send("Emulation.setCPUThrottlingRate", { rate: slow });
      // At the table the sun casts no shadow. It does for somebody who builds at full size, on a map with shadows.
      await ev(([x, z]) => { const f = window.__forge.theForge(), a = f.blockout.atmosphere; f.toggleView(false); a.requested = true; f.groundOffset = f.groundBelow(f.recipe(), x, z, 24); window.__nswpTest.teleport(x, z); window.__nswpTest.face(0, -10); }, crowd[land]);
      await page.waitForTimeout(2500); await settle(); await page.screenshot({ path: join(SHOTS, `letting-go-${land}-9-shadow.png`) });
      const cost = await ev(() => new Promise((done) => {
        const f = window.__forge.theForge(), r = f.renderer, gl = r.getContext(), own = r.render, one = new Uint8Array(4), took = [[], []]; let n = 0, sum = 0;
        r.render = function (...a) { const from = performance.now(); own.apply(this, a); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); sum += performance.now() - from; };
        const middle = (l) => l.sort((a, b) => a - b)[l.length >> 1];
        const next = () => {
          if (n > 3) took[(n - 1) % 2].push(sum); sum = 0;
          if (n === 44) { r.render = own; return done({ without: +middle(took[0]).toFixed(1), with: +middle(took[1]).toFixed(1), most: +Math.max(...took[1]).toFixed(1), casts: f.blockout.atmosphere.sun.castShadow }); }
          if (n++ % 2) f.blockout.atmosphere.invalidate();
          requestAnimationFrame(next);
        };
        requestAnimationFrame(next);
      }));
      await cdp?.send("Emulation.setCPUThrottlingRate", { rate: 1 });
      console.log(`     ${land}: a picture takes ${cost.without} ms, and ${cost.with} ms with the sun's shadow drawn anew (most ${cost.most}): ${(cost.with - cost.without).toFixed(1)} ms more${slow > 1 ? `, processor ${slow} times slower` : ""}${cost.casts ? "" : " — NO SHADOW IS ON, this says nothing"}`);
    }
    check(land + ": no page errors", !errors.length, errors.join(" ; ")); await ctx.close();
  }
} finally { await browser.close(); }
writeFileSync(join(SHOTS, "letting-go.txt"), bad ? bad + " failed\n" : "all ok\n");
process.exitCode = bad ? 1 : 0;
