// The Docent in a Godot world (docs/plans/godot-docent.md, slice 2): the kit poses it, the add-on draws it.
//
// Two rooms with the same visitor's look in each, one finish at a time (matte, gloss, sheen):
//   - Godot: Ben and Ada in this checkout's export of the Godot example (The Foundry). Ada comes by name with her look
//     (a teal shell, a bone trim, an orange glow, an antenna, a smile on her eye). Ben's add-on draws her.
//   - Three.js: Dee and Cy in this checkout's Grove, Cy in the same look. Dee's page draws her as every Three.js world
//     does.
// Each viewer stands 2.6 m from the other, facing them. A picture of each view, side by side, Three.js beside Godot,
// goes to SHOTS for each finish (the orchestrator: judge "gloss" without clearcoat on them).
//
// Checks, in Godot:
//   - Ben's add-on draws Ada as the Docent, from the file the kit fetched from the Foundry's own /docent/kit/ and from
//     nowhere else, posed (its skeleton's bones set), painted in her look, her finish, her antenna on its head;
//   - her eye shows her smile (a picture the kit hands over), and her Docent faces Ben;
//   - walking moves its pose; the frame's pose for a person stays under 1.5 KB as text; near, it comes every frame
//     (a Docent breathes as it stands), and far off (past 12 m) a few times a second, a frame handing none between;
//   - no script errors and no page errors.
// And what it costs in Godot (slice 3): 1, 8 and 16 Docents in Ben's view, each handed its whole pose every frame, with
// his page's frame times and what reading and drawing them took in Godot each frame.
//
// What is real: the kit's script and its people code, the add-on, Godot's export of the example, this checkout's
// Grove, a real Chrome. Made up: the relays (this script's, one for both rooms), and where each visitor stands.
// Godot's two audio worklets come from the local sites service at the Foundry's own port, so that service has to be
// up. Nothing else is fetched from anywhere.
//
//   npm run build && npm run build:godot && npm run trial -- trials/godot-docent.mjs
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as NSWP, HOST, SHOTS, siteRules, JOIN_ROOM, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const core = await import(`${NSWP}/packages/core/dist/index.js`);

const GODOT_DIST = join(NSWP, "engines", "godot", "dist");
const GROVE_DIST = join(NSWP, "sites", "grove", "dist");
if (!existsSync(join(GODOT_DIST, "docent", "kit", "docent.glb"))) throw new Error("Export the Godot example with the Docent first: npm run build:godot");
if (!existsSync(join(GROVE_DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const FOUNDRY = `https://${HOST}:${process.env.FOUNDRY_PORT ?? 4309}`;
const GROVE = "https://grove.test";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".png": "image/png", ".ogg": "audio/ogg", ".wasm": "application/wasm", ".pck": "application/octet-stream", ".webp": "image/webp", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".css": "text/css", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
const shots = join(SHOTS, "godot-docent");
mkdirSync(shots, { recursive: true });
const APART = 2.6;

const results = {};
const seen = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`godot-docent: failed: ${name}: ${JSON.stringify(got ?? null).slice(0, 900)}`));
};

// ---- One stand-in relay for both rooms: what is published is kept and passed on; a room's own talk is passed on only.
const relay = [];
const subs = new Set();
const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f.since || e.created_at >= f.since) && Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));
const relayed = (ws) =>
  ws.onMessage((raw) => {
    let m;
    try {
      m = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (m[0] === "EVENT") {
      const e = m[1];
      if (!(e.kind >= 20000 && e.kind < 30000)) relay.push(e);
      ws.send(JSON.stringify(["OK", e.id, true, ""]));
      for (const s of subs) if (s.filters.some((f) => matches(f, e))) try { s.ws.send(JSON.stringify(["EVENT", s.id, e])); } catch {}
    } else if (m[0] === "REQ") {
      const filters = m.slice(2);
      for (const e of relay) if (filters.some((f) => matches(f, e))) ws.send(JSON.stringify(["EVENT", m[1], e]));
      ws.send(JSON.stringify(["EOSE", m[1]]));
      subs.add({ ws, id: m[1], filters });
    } else if (m[0] === "CLOSE") for (const s of subs) if (s.ws === ws && s.id === m[1]) subs.delete(s);
  });

const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
/** A pass for a named visitor in a world: a throwaway key, made here and gone with the trial. */
const passFor = (origin, name) => {
  const key = crypto.getRandomValues(new Uint8Array(32));
  const session = crypto.getRandomValues(new Uint8Array(32));
  const pass = core.finalizeEvent(core.buildRoomPass({ session: core.getPublicKey(session), origin: `${origin}/`, createdAt: Math.floor(Date.now() / 1000), name }), key);
  return { airlock: "https://client.example/airlock/", pass, sessionKey: hex(session) };
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(HOST), "--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist"] });
const fetchedDocent = [];
const elsewhere = new Set();
/** A visitor's page in a world served from a folder, its relays this script's. */
const open = async (name, origin, dist, arrival = null) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 800, height: 600 } });
  await ctx.routeWebSocket(/^wss?:\/\//, relayed);
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== origin) {
      // Refused, every one: the sign-in page and the voice servers the kit would reach for are not here.
      elsewhere.add(`${url.origin}${url.pathname}`);
      return route.abort();
    }
    if (url.pathname.startsWith("/docent/")) fetchedDocent.push(`${name}:${url.pathname}`);
    const p = url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname;
    const on = normalize(join(dist, p));
    if (!on.startsWith(dist) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(dist)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`${name}: ${String(e).slice(0, 200)}`));
  page.on("console", (m) => { if (/SCRIPT ERROR|Parse Error|shader|THREE\.WebGLProgram/i.test(m.text()) && (m.type() === "error" || /SCRIPT ERROR/.test(m.text()))) errors.push(`${name}: ${m.text().slice(0, 300)}`); });
  await page.goto(arrival ? core.buildArrivalUrl(`${origin}/`, { entry: "main-entrance", ...arrival }) : `${origin}/`, { timeout: 180000, waitUntil: "domcontentloaded" });
  const ev = (fn, a) => page.evaluate(fn, a);
  const until = async (ask, ms = 30000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(250); } };
  return { name, ctx, page, errors, ev, until };
};
const godot = async (name, arrival) => {
  const v = await open(name, FOUNDRY, GODOT_DIST, arrival);
  if (!(await v.until(() => v.ev(() => JSON.parse(window.nswpExample ?? "{}").ready === true), 240000))) throw new Error(`${name}: the Godot example never came up. Is the local sites service up? Godot's audio worklets come from it.`);
  v.report = () => v.ev(() => JSON.parse(window.nswpExample ?? "{}"));
  // In the room as it arrives (protocol/06-rooms.md, "Arriving in the room"): Join pressed only where it didn't join.
  v.join = async () => {
    for (let i = 0; i < 40; i++) {
      const joined = await v.ev(() => { try { return JSON.parse(window.NSWP.view()).sections.some((s) => s.items.some((i) => i.id === "room-join" && /Leave/.test(i.label))); } catch { return false; } }).catch(() => false);
      if (joined) return;
      await v.page.waitForTimeout(250);
    }
    await v.ev(() => window.NSWP.run("room-join"));
  };
  v.standAt = (x, z, yaw) => v.ev((at) => (window.nswpStandAt = JSON.stringify(at)), { x, z, yaw });
  return v;
};
const grove = async (name, arrival) => {
  const v = await open(name, GROVE, GROVE_DIST, arrival);
  for (let i = 0; i < 200; i++) {
    if (await v.ev(() => window.__nswpTest?.crossing?.() === "none").catch(() => false)) break;
    await v.page.waitForTimeout(300);
  }
  v.join = () => v.ev(JOIN_ROOM);
  v.info = () => v.ev(() => window.__nswpTest.roomInfo());
  return v;
};

/** Two pictures side by side, with their names over them, as one picture. */
const sideBySide = async (left, right, title, file) => {
  const page = await browser.newPage({ viewport: { width: 1620, height: 680 } });
  const img = (b) => `data:image/png;base64,${b.toString("base64")}`;
  await page.setContent(`<body style="margin:0;background:#111;color:#eee;font:16px system-ui"><div style="display:flex;gap:20px;padding:10px">${[left, right].map(([words, b]) => `<figure style="margin:0"><figcaption style="padding:4px 0 8px">${words}</figcaption><img src="${img(b)}" width="800"></figure>`).join("")}</div><div style="padding:0 10px">${title}</div></body>`);
  await page.screenshot({ path: file });
  await page.close();
};

try {
  const ben = await godot("Ben");
  const dee = await grove("Dee");
  await ben.join();
  await dee.join();
  // Ben and Dee stand where they arrived, facing ahead; each other visitor is put 2.6 m in front of them, facing them.
  const b = await ben.report();
  const [bx, bz, byaw] = [b.at[0], b.at[1], b.yaw];
  const [dx, dz] = await dee.ev(() => window.__nswpTest.where());
  await dee.ev(([x, z]) => (window.__nswpTest.face(0), window.__nswpTest.teleport(x, z)), [dx, dz]);

  for (const finish of ["matte", "gloss", "sheen"]) {
    const seed = `godotdocent${finish}`;
    const look = { ...core.generatedLook(seed), color: "#1e6b6b", accent: "#d9d2c3", light: "#ff9a3c", finish, accessory: "antenna", eye: "🙂", chest: "mark" };
    const lookText = core.encodeLook(look, seed);
    const ada = await godot(`Ada (${finish})`, { ...passFor(FOUNDRY, "Ada"), look: lookText });
    const cy = await grove(`Cy (${finish})`, { ...passFor(GROVE, "Cy"), look: lookText });
    await ada.join();
    await cy.join();
    // Face to face, APART metres.
    const ax = bx - Math.sin(byaw) * APART;
    const az = bz - Math.cos(byaw) * APART;
    await ada.standAt(ax, az, byaw + Math.PI);
    await cy.ev(([x, z]) => (window.__nswpTest.teleport(x, z), window.__nswpTest.face(180)), [dx, dz - APART]);
    const n = (s) => `${finish}: ${s}`;
    const drawn = await ben.until(async () => {
      const r = await ben.report();
      const p = (r.people?.people ?? []).find((x) => x.docent);
      return p && p.docent.paint?.finish === finish && p.docent.eye ? { file: r.people.docent_file, ...p } : null;
    }, 120000);
    seen[n("what Ben's add-on draws")] = drawn ?? (await ben.report()).people;
    check(n("Ben's add-on draws Ada as the Docent, posed, in her look and her finish, her antenna on its head"), !!drawn && drawn.figure === "docent" && drawn.docent.bones >= 57 && typeof drawn.docent.hips_y === "number" && drawn.docent.paint.shell === "#1e6b6b" && drawn.docent.paint.trim === "#d9d2c3" && drawn.docent.paint.glow === "#ff9a3c" && drawn.docent.accessory === "antenna" && drawn.file === "ready", drawn);
    check(n("her eye shows her smile and her chest her mark, and her Docent faces Ben"), !!drawn && drawn.docent.eye === true && drawn.docent.chest === true && Math.abs(Math.cos(drawn.docent.facing - (byaw + Math.PI))) > 0.95, drawn?.docent);
    const cyShown = await dee.until(async () => ((await dee.info()).find((p) => p.figure === "docent") ? true : null), 60000);
    check(n("Dee's Three.js page draws Cy as the Docent"), !!cyShown, await dee.info());
    await ben.page.waitForTimeout(1500);
    await dee.page.waitForTimeout(1500);
    const godotShot = await ben.page.screenshot();
    const threeShot = await dee.page.screenshot();
    writeFileSync(join(shots, `godot-${finish}.png`), godotShot);
    writeFileSync(join(shots, `three-${finish}.png`), threeShot);
    await sideBySide([`Three.js (the Grove): ${finish}`, threeShot], [`Godot (the Foundry): ${finish}`, godotShot], `The same look, ${finish}: shell #1e6b6b, trim #d9d2c3, glow #ff9a3c, an antenna, a smile on the eye.`, join(shots, `side-by-side-${finish}.png`));
    if (finish === "matte") {
      // Walking: Ada walks a metre and a half across in front of Ben; her pose moves, and comes only when it changed.
      const dOf = async () => (await ben.report()).people.people.find((x) => x.docent)?.docent;
      const was = await dOf();
      const sums = new Set([was?.pose_sum]);
      const cross = [Math.cos(byaw), -Math.sin(byaw)];
      for (let k = 1; k <= 15; k++) {
        await ada.standAt(ax + cross[0] * 0.1 * k, az + cross[1] * 0.1 * k, byaw + Math.PI);
        await ada.page.waitForTimeout(120);
        sums.add((await ben.report()).people.people.find((x) => x.docent)?.docent.pose_sum);
      }
      const walked = await dOf();
      // Far off (past the kit's lod2, 12 m): posed a few times a second, so a frame hands no pose between.
      const far = 14;
      await ada.standAt(bx - Math.sin(byaw) * far, bz - Math.cos(byaw) * far, byaw + Math.PI);
      await ben.until(async () => ((await dOf())?.level === 2 ? true : null), 15000);
      await ben.page.waitForTimeout(1000);
      const farFrom = await dOf();
      await ben.page.waitForTimeout(3000);
      const farTo = await dOf();
      const stats = { near: { frames: walked.frames - was.frames, poses: walked.poses - was.poses }, far: { level: farTo.level, frames: farTo.frames - farFrom.frames, poses: farTo.poses - farFrom.poses }, longest: farTo.pose_longest, turnSums: sums.size };
      seen[n("the poses handed near (every frame: she breathes and walks) and far")] = stats;
      check(n("walking moves her Docent's pose in Godot"), sums.size >= 4, [...sums]);
      check(n("a person's pose is under 1.5 KB as text; far off it comes a few times a second, not every frame"), stats.longest > 0 && stats.longest < 1536 && stats.near.poses > 0 && stats.far.level === 2 && stats.far.frames > 10 && stats.far.poses < stats.far.frames / 2, stats);
      await ada.standAt(ax, az, byaw + Math.PI);
      await ada.page.waitForTimeout(1500);
      // What the Docent costs in Godot (slice 3): Ada and 0, 7 and 15 more (`crowd`, copies posed every frame through
      // the same reading of a frame and the same drawing), so 1, 8 and 16 Docents in Ben's view. Ben's page's frames
      // from one to the next, and what the crowd's own work took in Godot each frame.
      await ben.ev(() => {
        window.__frames = [];
        let last = 0;
        const loop = (t) => {
          if (last) window.__frames.push(t - last);
          last = t;
          requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
      });
      const pct = (xs, q) => (xs.length ? Math.round([...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * q))] * 10) / 10 : null);
      const cost = [];
      for (const more of [0, 7, 15]) {
        await ben.ev((k) => (window.nswpDocentCrowd = String(k)), more);
        await ben.page.waitForTimeout(2500);
        await ben.ev(() => (window.__frames = []));
        await ben.page.waitForTimeout(5000);
        const frames = await ben.ev(() => window.__frames);
        const r = (await ben.report()).people;
        cost.push({ docents: 1 + more, drawnMore: r.crowd, frameMs: { median: pct(frames, 0.5), p95: pct(frames, 0.95) }, crowdWorkUs: r.crowd_cost });
        if (more === 15) await ben.page.screenshot({ path: join(shots, "godot-crowd-16.png") });
      }
      await ben.ev(() => (window.nswpDocentCrowd = "0"));
      await ben.page.waitForTimeout(500);
      seen["what the Docent costs in Godot: 1, 8 and 16 in view"] = cost;
      check("1, 8 and 16 Docents drawn and posed in Godot, each frame's work for 16 under 8 ms on this machine", cost.length === 3 && cost[1].drawnMore === 7 && cost[2].drawnMore === 15 && (cost[2].crowdWorkUs?.mean_us ?? Infinity) < 8000, cost);
    }
    check(n("no page or script errors (Ada, Cy)"), ada.errors.length === 0 && cy.errors.length === 0, [...ada.errors, ...cy.errors]);
    await ada.ctx.close();
    await cy.ctx.close();
    // Gone from the room before the next comes.
    await ben.until(async () => ((await ben.report()).people?.people ?? []).length === 0, 30000);
    await dee.until(async () => (await dee.info()).length === 0, 30000);
  }
  seen["the Docent's files, as fetched"] = [...new Set(fetchedDocent)];
  seen["asked of anywhere else, and refused"] = [...elsewhere];
  check("the Docent's files came from each world's own /docent/kit/, and were never asked of anywhere else", fetchedDocent.some((f) => f.startsWith("Ben:/docent/kit/docent.glb")) && fetchedDocent.every((f) => /:\/docent\/kit\//.test(f)) && [...elsewhere].every((u) => !/docent/i.test(u)), { fetched: seen["the Docent's files, as fetched"], elsewhere: [...elsewhere] });
  check("no page or script errors (Ben, Dee)", ben.errors.length === 0 && dee.errors.length === 0, [...ben.errors, ...dee.errors]);
} finally {
  await browser.close();
}
console.log(JSON.stringify({ results, seen }, null, 1));
if (fail.length) {
  console.error(`godot-docent: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`godot-docent: ${Object.keys(results).length} checks, all as expected`);
