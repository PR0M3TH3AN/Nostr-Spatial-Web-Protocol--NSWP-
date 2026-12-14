// What a page reads from where the browser keeps it (`blob:` addresses), under a world's own content rules: the
// Grove's, as built here, and as they were live until `blob:` was let in `connect-src` (PR 788). In real Chrome.
//
// Each way the kit reads a `blob:` address, tried in the world's own page:
//   - fetched (three's loader, for a model's own pictures, in Chromium);
//   - a picture drawn from one (a kept still, a file the visitor opened, a world's preview);
//   - a sound or a video played from one (the visitor's own music, a video on a panel);
//   - a worker started from one: an item's logic, in its box (`item-box.html`, which has rules of its own); a world's
//     own page starts none, and its rules let none.
// And a picture read straight from a file's bytes (`createImageBitmap`), as people's pictures and the library's are,
// which needs no address at all.
//
// And a maker's item with a picture in its model (a 2 by 2 picture on one triangle, made here), taken in hand through
// the kit as any item is: are its model's pictures had, or refused ("Couldn't load texture")?
//
// What is real: the Grove as built, and its rules as its host sends them, and the kit's items in it. A stand-in: the
// item's description, signed by a key made for the run and answered by this script as every relay; its model is
// served by this script where the description says. Nothing is fetched from anywhere else, and nothing is sent.
//
//   npm run trial -- trials/blob-under-rules.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as NSWP, HOST, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = `https://${HOST}:4399`;
const DIST = join(NSWP, "sites", "grove", "dist");
if (!existsSync(join(DIST, "app.js"))) throw new Error("The Grove isn't built in this checkout. Run `npm run build` first.");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".webp": "image/webp", ".ogg": "audio/ogg", ".png": "image/png", ".glb": "model/gltf-binary", ".svg": "image/svg+xml", ".css": "text/css" };
const rulesFor = (path, old) => {
  const h = { ...siteRules(DIST)(path) };
  for (const k of Object.keys(h)) if (old && /content-security-policy/i.test(k)) h[k] = h[k].replace(/connect-src 'self' blob: /, "connect-src 'self' ");
  return h;
};
// A model with a picture in it, made here: one triangle a tenth of a metre across, its colour from a 2 by 2 picture
// kept in the file itself, as a maker's model keeps its pictures.
const zlib = await import("node:zlib");
const { createHash } = await import("node:crypto");
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(zlib.crc32(Buffer.concat([Buffer.from(type), data])) >>> 0);
  return Buffer.concat([len, Buffer.from(type), data, crc]);
};
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(2, 0);
ihdr.writeUInt32BE(2, 4);
ihdr.set([8, 2, 0, 0, 0], 8);
const PNG = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(Buffer.from([0, 255, 0, 0, 0, 255, 0, 0, 0, 0, 255, 255, 255, 0]))), chunk("IEND", Buffer.alloc(0))]);
const pad4 = (b, fill = 0) => (b.length % 4 ? Buffer.concat([b, Buffer.alloc(4 - (b.length % 4), fill)]) : b);
const positions = Buffer.from(new Float32Array([0, 0, 0, 0.1, 0, 0, 0, 0.1, 0]).buffer);
const uvs = Buffer.from(new Float32Array([0, 1, 1, 1, 0, 0]).buffer);
const bin = Buffer.concat([positions, uvs, pad4(PNG)]);
const gltf = {
  asset: { version: "2.0", generator: "nswp trial: blob-under-rules" },
  scene: 0,
  scenes: [{ nodes: [0] }],
  nodes: [{ mesh: 0 }],
  meshes: [{ primitives: [{ attributes: { POSITION: 0, TEXCOORD_0: 1 }, material: 0 }] }],
  materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0 } }],
  textures: [{ source: 0 }],
  images: [{ bufferView: 2, mimeType: "image/png" }],
  accessors: [
    { bufferView: 0, componentType: 5126, count: 3, type: "VEC3", min: [0, 0, 0], max: [0.1, 0.1, 0] },
    { bufferView: 1, componentType: 5126, count: 3, type: "VEC2" },
  ],
  bufferViews: [
    { buffer: 0, byteOffset: 0, byteLength: positions.length },
    { buffer: 0, byteOffset: positions.length, byteLength: uvs.length },
    { buffer: 0, byteOffset: positions.length + uvs.length, byteLength: PNG.length },
  ],
  buffers: [{ byteLength: bin.length }],
};
const json = pad4(Buffer.from(JSON.stringify(gltf)), 0x20);
const header = Buffer.alloc(12);
header.writeUInt32LE(0x46546c67, 0);
header.writeUInt32LE(2, 4);
header.writeUInt32LE(12 + 8 + json.length + 8 + bin.length, 8);
const head = (n, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(n, 0); b.writeUInt32LE(type, 4); return b; };
const GLB = Buffer.concat([header, head(json.length, 0x4e4f534a), json, head(bin.length, 0x004e4942), bin]);
const GLB_SHA = createHash("sha256").update(GLB).digest("hex");
const REAL = "https://grove.bitblocks.network";
const core = await import(`${NSWP}/packages/core/dist/index.js`);
const PICTURED = core.finalizeEvent(
  core.buildItem({ d: "pictured-triangle", title: "Pictured triangle", model: { url: `${REAL}/items/${GLB_SHA}.glb`, sha256: GLB_SHA }, size: [0.1, 0.1, 0.01], behaviors: ["holdable"], now: Math.floor(Date.now() / 1000) }),
  new Uint8Array(createHash("sha256").update("blob-under-rules stand-in maker").digest()),
);
const PICTURED_AT = `${PICTURED.kind}:${PICTURED.pubkey}:pictured-triangle`;
// A sound of the Grove's own, to play from a blob.
const SOUND = readFileSync(join(DIST, "sounds", (await import("node:fs")).readdirSync(join(DIST, "sounds")).find((f) => f.endsWith(".ogg"))));

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(HOST), "--autoplay-policy=no-user-gesture-required"] });
const tryAll = async (old) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true });
  await ctx.addInitScript(() => {
    window.__nswpTrial = { gate: true };
  });
  // Every relay: a request for the pictured item's description is answered with it; every request is ended at once.
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) =>
    ws.onMessage((m) => {
      let msg;
      try { msg = JSON.parse(String(m)); } catch { return; }
      if (msg[0] !== "REQ") return;
      if (msg.slice(2).some((f) => f.kinds?.includes(PICTURED.kind) && f.authors?.includes(PICTURED.pubkey))) ws.send(JSON.stringify(["EVENT", msg[1], PICTURED]));
      ws.send(JSON.stringify(["EOSE", msg[1]]));
    }),
  );
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === REAL && url.pathname === `/items/${GLB_SHA}.glb`) return fulfill(route, { status: 200, contentType: "model/gltf-binary", headers: { "access-control-allow-origin": "*" }, body: GLB });
    if (url.origin !== WORLD) return route.abort();
    const path = url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname;
    const on = normalize(join(DIST, path));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: rulesFor(url.pathname, old), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const said = [];
  page.on("console", (m) => said.push(m.text().slice(0, 200)));
  await page.goto(`${WORLD}/`, { waitUntil: "domcontentloaded", timeout: 120000 });
  const got = await page.evaluate(async (sound) => {
    // One dot of picture, made from its bytes here (a `data:` address can't be fetched under these rules either).
    const png = new Blob([Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0))], { type: "image/png" });
    const urlOf = (blob) => URL.createObjectURL(blob);
    const within = (p, ms = 5000) => Promise.race([p, new Promise((ok) => setTimeout(() => ok("no answer"), ms))]);
    const out = {};
    out.fetched = await within(fetch(urlOf(png)).then(() => "let", (e) => `refused (${String(e).slice(0, 40)})`));
    out.pictureDrawn = await within(new Promise((ok) => { const i = new Image(); i.onload = () => ok("let"); i.onerror = () => ok("refused"); i.src = urlOf(png); }));
    out.soundPlayed = await within(new Promise((ok) => { const a = new Audio(); a.oncanplay = () => ok("let"); a.onerror = () => ok("refused"); a.src = urlOf(new Blob([new Uint8Array(sound)], { type: "audio/ogg" })); a.load(); }));
    out.bitmapFromBytes = await within(createImageBitmap(png).then(() => "let", () => "refused"));
    return out;
  }, [...SOUND]);
  // A worker started from one: an item's logic, in its box (`item-box.html`, served with the box's own rules). The
  // world's own page starts none, and its rules let none.
  const box = await ctx.newPage();
  await box.goto(`${WORLD}/item-box.html`, { waitUntil: "domcontentloaded", timeout: 60000 });
  got.workerInTheItemBox = await box.evaluate(() => Promise.race([new Promise((ok) => { try { const w = new Worker(URL.createObjectURL(new Blob(["postMessage(1)"], { type: "text/javascript" }))); w.onmessage = () => ok("let"); w.onerror = () => ok("refused"); } catch (e) { ok(`refused (${String(e).slice(0, 40)})`); } }), new Promise((ok) => setTimeout(() => ok("no answer"), 5000))]));
  // A maker's item with a picture in its model, taken in hand.
  for (let i = 0; i < 300 && !(await page.evaluate(() => window.__nswpTest?.state?.ready === true).catch(() => false)); i++) await page.waitForTimeout(300);
  const held = await page.evaluate((c) => window.__nswpTest.hold(c), PICTURED_AT);
  await page.waitForTimeout(4000);
  got.itemPictureHad = !held.ok ? `not held (${held.said})` : said.some((t) => /Couldn't load texture/.test(t)) ? "refused" : "let";
  got.itemHeld = held.ok;
  await ctx.close();
  return got;
};
const r = {};
const bad = [];
try {
  r.asBuilt = await tryAll(false);
  r.liveBefore788 = await tryAll(true);
} finally {
  await browser.close();
}
const want = (name, got, expected) => {
  r[name] = got;
  if (JSON.stringify(got) !== JSON.stringify(expected)) bad.push(`${name}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(expected)}`);
};
want("the pictured item taken in hand, both times", [r.asBuilt.itemHeld, r.liveBefore788.itemHeld], [true, true]);
for (const k of ["asBuilt", "liveBefore788"]) delete r[k].itemHeld;
want("as built, every way let", Object.values(r.asBuilt).every((v) => v === "let"), true);
// The old rules refused only the fetch: a picture, a sound, a worker and bytes read straight were let all along.
// The old rules refused the fetch, and with it a maker's model's own pictures: a picture, a sound, a worker and bytes
// read straight were let all along.
want("before 788, only the fetch refused, and the item's picture with it", Object.entries(r.liveBefore788).filter(([, v]) => v !== "let").map(([k]) => k), ["fetched", "itemPictureHad"]);
console.log(JSON.stringify(r, null, 1));
if (bad.length) {
  console.error(`\nFAILED:\n- ${bad.join("\n- ")}`);
  process.exit(1);
}
console.log("\nPASSED: under the rules as built, every way the kit reads a blob: address is let, a maker's model's pictures with them; before 788, fetching one was refused, and those pictures with it.");
