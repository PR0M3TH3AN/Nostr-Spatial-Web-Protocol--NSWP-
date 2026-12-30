// Finds faces that fight for the same place, as a person sees them: two surfaces in one plane take turns while the eye moves.
//
//   node trials/forge-flicker.mjs <dist> <out> [place …]      after building; no server, no login. Run it before every release.
//
// Without places: every room and model of the tour, from its own list. PART=1/3 takes a third of them, ALL=1 the landscapes too.
// Exit code 1 when something flickers or a place didn't open; each spot is told with its place, its box in the picture and
// the pieces behind it, and <out> gets a strip of six pictures of it. summary.json has it all.
//
// How it tells. The eye goes 2 cm in six steps, at the size a Quest 3S draws for each eye, and at each step two pictures are
// taken with the eye a fiftieth of a millimeter apart: twelve in all. Seen from there nothing moves by more than a few hundredths of a pixel,
// so the edges, the pictures on the walls and the glints of two such pictures agree. Only where the depth can't tell which of two
// faces is in front does the winner change. A spot counts when many pixels close together change, some from the first look to the
// second and others back, at two or more of the six steps. And where a whole patch goes to another color and back again from
// step to step: an edge or a picture that moves past doesn't do that twice.
//
// Lamps, dust, rain and leaves can't be mistaken for it: all pictures of a view are drawn in one go, without giving the page a
// turn in between, so its clock stands still. First it draws from one and the same eye until two pictures are equal; a view that
// never stands still counts as not looked at.
//
// Usually two pieces are named. If only one is, look at its shader: a sharp test that falls right in the surface flips by rounding.
//
// It draws flat, on this machine's graphics chip, with the headset's near and far. test/same-plane.test.ts looks at the shapes
// themselves, all of them, also where no view here looks.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, GRAPHICS, SEALED } from "./lib.mjs";
import { origin, serveForge } from "./forge-seat-page.mjs";

const [distArg = join(ROOT, "sites/forge/dist"), outArg = join(ROOT, ".shots/flicker"), ...only] = process.argv.slice(2);
const dist = resolve(distArg), out = resolve(outArg);
mkdirSync(out, { recursive: true });

/** Places that are mostly land. A new stop of the tour is looked at until it is named here. */
const landscapes = ["orchard", "grass", "landforms", "layers", "split-falls", "fern-falls", "oak-grove", "woodland", "ravine", "lantern-tarn", "highlands",
  "bellwater", "bellwater640", "palmbay640-2", "woodland-dive", "crowded-1"];
/** Where a person stands close to something, besides the entrance: name, eye, what is looked at. In meters. */
const closer = {
  guard: [
    ["rifle on the desk", [6.05, 1.35, 6.12], [6.5, .79, 6.14]], ["lab door frame", [.35, 1.6, -8.75], [1.24, 1.45, -7.9]],
    ["outer door frame", [.3, 1.6, 9], [-.75, 1.5, 7.97]], ["tiles in the evening light", [6.2, 1.5, 7.5], [5.82, 1.32, 4.3]],
  ],
  lantern: [["doorway to the snug", [2.9, 1.7, .45], [4.1, 1.3, -.75]], ["stairs", [6.2, 1.7, 1.2], [5.5, .5, 2.6]]],
  cabin: [["stairs down", [.5, 1.7, -3.6], [-.4, .1, -3.1]], ["head of the stairs", [.4, 4.7, -1.95], [-.4, 3.3, -1.4]]],
};

/** Runs in the page, in one go: no frame, no timer and no message gets a turn before it is done. */
function look({ eye, to, turn }) {
  const W = 1680, H = 1760, STEPS = 6, FAR = .02, HAIR = .00002, CELL = 8, f = window.__forge.theForge(), R = f.renderer, gl = R.getContext(), { cam, scene } = window.__eye;
  const was = [R.domElement.width, R.domElement.height, R.getPixelRatio()], c = cam.clone(false);
  c.fov = 90; c.aspect = W / H; c.zoom = 1; c.clearViewOffset?.(); c.updateProjectionMatrix();
  cam.matrixWorld.decompose(c.position, c.quaternion, c.scale);
  if (eye) { c.position.set(...eye); c.lookAt(...to); } else { c.rotation.order = "YXZ"; c.rotation.set(-.2, c.rotation.y + turn, 0); }
  c.updateMatrixWorld(true);
  const home = c.position.clone(), m = c.matrixWorld.elements, way = [0, 1, 2].map((k) => (m[k] - m[8 + k]) * Math.SQRT1_2);
  const draw = (far) => { c.position.set(home.x + way[0] * far, home.y + way[1] * far, home.z + way[2] * far); c.updateMatrixWorld(true); R.render(scene, c); };
  const read = (into) => { gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, into); };
  const one = new Uint8Array(W * H * 4), two = new Uint8Array(W * H * 4), cw = W / CELL, ch = H / CELL;
  const times = new Uint8Array(cw * ch), up = new Uint32Array(cw * ch), down = new Uint32Array(cw * ch), now = [new Uint16Array(cw * ch), new Uint16Array(cw * ch)];
  const steps = []; let restless = 1, settle = 0;
  const apart = (p, q) => Math.abs((p & 255) - (q & 255)) + Math.abs(((p >> 8) & 255) - ((q >> 8) & 255)) + Math.abs(((p >> 16) & 255) - ((q >> 16) & 255));
  try {
    R.setPixelRatio(1); R.setSize(W, H, false);
    const a = new Uint32Array(one.buffer), b = new Uint32Array(two.buffer);
    for (; restless && settle < 20; settle++) { draw(0); read(one); draw(0); read(two); restless = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) restless++; }
    if (restless) return { restless, spots: [], more: 0, changes: 0 };
    for (let s = 0; s < STEPS; s++) {
      const far = (FAR * s) / (STEPS - 1);
      draw(far); read(one); draw(far + HAIR); read(two); steps.push(a.slice());
      now[0].fill(0); now[1].fill(0);
      for (let i = 0; i < a.length; i++) {
        if (a[i] === b[i]) continue;
        const q = i * 4, r = two[q] - one[q], g = two[q + 1] - one[q + 1], l = two[q + 2] - one[q + 2];
        // Which way it went, told by the channel that changed most: red for blue is a change too.
        const R = Math.abs(r), G = Math.abs(g), L = Math.abs(l);
        if (R + G + L > 36) now[(R >= G && R >= L ? r : G >= L ? g : l) > 0 ? 0 : 1][((i / W / CELL) | 0) * cw + (((i % W) / CELL) | 0)]++;
      }
      for (let k = 0; k < times.length; k++) if (now[0][k] + now[1][k] >= 4) { times[k]++; up[k] += now[0][k]; down[k] += now[1][k]; }
    }
    // To another color and back, twice or more, by three quarters of a cell.
    now[0].fill(0);
    for (let i = 0; i < a.length; i++) {
      if (steps[0][i] === steps[1][i] && steps[1][i] === steps[2][i] && steps[2][i] === steps[3][i]) continue;
      let back = 0;
      for (let s = 0; s + 2 < STEPS; s++) if (apart(steps[s][i], steps[s + 1][i]) > 36 && apart(steps[s][i], steps[s + 2][i]) <= 6) back++;
      if (back >= 2) now[0][((i / W / CELL) | 0) * cw + (((i % W) / CELL) | 0)]++;
    }
    for (let k = 0; k < times.length; k++) if (now[0][k] >= 48) { times[k] = Math.max(2, times[k]); up[k] += now[0][k]; down[k] += now[0][k]; }
    // Cells that touch are one spot.
    const seen = new Uint8Array(times.length), spots = [];
    for (let k = 0; k < times.length; k++) {
      if (seen[k] || times[k] < 2) continue;
      const list = [k], spot = { cells: 0, up: 0, down: 0, x0: cw, x1: 0, y0: ch, y1: 0, best: k }; seen[k] = 1;
      while (list.length) {
        const j = list.pop(), x = j % cw, y = (j / cw) | 0;
        spot.cells++; spot.up += up[j]; spot.down += down[j]; if (up[j] + down[j] > up[spot.best] + down[spot.best]) spot.best = j;
        spot.x0 = Math.min(spot.x0, x); spot.x1 = Math.max(spot.x1, x); spot.y0 = Math.min(spot.y0, y); spot.y1 = Math.max(spot.y1, y);
        for (let v = Math.max(0, y - 2); v <= Math.min(ch - 1, y + 2); v++) for (let u = Math.max(0, x - 2); u <= Math.min(cw - 1, x + 2); u++) { const n = v * cw + u; if (!seen[n] && times[n] >= 2) { seen[n] = 1; list.push(n); } }
      }
      // Taking turns goes both ways. A long slanted edge that passes many pixels at once came to 16 at most.
      if (spot.up + spot.down >= 24 && Math.min(spot.up, spot.down) > .15 * (spot.up + spot.down)) spots.push(spot);
    }
    spots.sort((p, q) => q.up + q.down - p.up - p.down);
    const told = spots.slice(0, 6).map((s) => {
      const box = { x: s.x0 * CELL, y: H - (s.y1 + 1) * CELL, w: (s.x1 - s.x0 + 1) * CELL, h: (s.y1 - s.y0 + 1) * CELL };
      const px = ((s.best % cw) + .5) * CELL, py = (((s.best / cw) | 0) + .5) * CELL;
      draw(0);
      const pieces = behind([(px / W) * 2 - 1, (py / H) * 2 - 1]);
      // Six pictures around the spot, at most 320 wide each, from the eye's first steps.
      const size = Math.min(W, H, Math.max(96, Math.min(480, Math.max(box.w, box.h) + 32))), left = Math.max(0, Math.min(W - size, px - size / 2)), top = Math.max(0, Math.min(H - size, H - py - size / 2));
      const strip = document.createElement("canvas"); strip.width = 6 * 324 - 4; strip.height = 320;
      const g = strip.getContext("2d"); g.imageSmoothingEnabled = false;
      for (let i = 0; i < 6; i++) { draw((FAR * (i >> 1)) / (STEPS - 1) + (i % 2 ? HAIR : 0)); g.drawImage(R.domElement, left, top, size, size, i * 324, 0, 320, 320); }
      return { box, changes: s.up + s.down, pieces, strip: strip.toDataURL("image/png") };
    });
    draw(0);
    const k = document.createElement("canvas"); k.width = W / 2; k.height = H / 2; k.getContext("2d").drawImage(R.domElement, 0, 0, W / 2, H / 2);
    return { restless, settle, spots: told, more: Math.max(0, spots.length - 6), changes: spots.reduce((n, s) => n + s.up + s.down, 0), whole: k.toDataURL("image/jpeg", .85) };
  } finally { R.setPixelRatio(was[2]); R.setSize(was[0] / was[2], was[1] / was[2], false); }

  /** All that a ray meets within 5 mm of the first thing it meets: name and how far. */
  function behind([x, y]) {
    const p = home.clone(), d = home.clone().set(x, y, .5).unproject(c).sub(p).normalize(), hits = [];
    const tri = (g, matrix, name) => {
      const at = g.attributes.position; if (!at) return;
      const inv = matrix.clone().invert(), o = p.clone().applyMatrix4(inv), e = p.clone().add(d).applyMatrix4(inv).sub(o);
      if (!g.boundingSphere) g.computeBoundingSphere();
      const s = g.boundingSphere, w = s.center.clone().sub(o), along = w.dot(e) / e.lengthSq();
      if (w.addScaledVector(e, -along).length() > s.radius * 1.001) return;
      const n = Math.min(g.drawRange.count, g.index?.count ?? at.count), v = [p.clone(), p.clone(), p.clone()];
      for (let i = g.drawRange.start; i + 2 < g.drawRange.start + n; i += 3) {
        for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(at, g.index ? g.index.getX(i + k) : i + k);
        const a = v[1].sub(v[0]), b = v[2].sub(v[0]), h = e.clone().cross(b), det = a.dot(h); if (Math.abs(det) < 1e-14) continue;
        const t = o.clone().sub(v[0]), u = t.dot(h) / det; if (u < -1e-4 || u > 1.0001) continue;
        const q = t.cross(a), r = e.dot(q) / det; if (r < -1e-4 || u + r > 1.0001) continue;
        const far = b.dot(q) / det; if (far > .03) hits.push([far, name]);
      }
    };
    const b = f.blockout, blocks = b.state?.blocks ?? [], boxes = b.boxes, own = new Set([boxes, b.near?.mesh]), one = cam.matrixWorld.clone();
    for (const [i, r] of (b.ranges ?? []).entries()) for (let k = r.start; k < r.end; k++) { boxes.getMatrixAt(b.slots?.[k] ?? k, one); if (Math.abs(one.determinant()) > 1e-12) tri(boxes.geometry, one.premultiply(boxes.matrixWorld), `${blocks[i]?.type ?? "piece"} ${i}, part ${k - r.start}`); }
    for (const batch of f.fx?.models?.groups?.values() ?? []) for (const copy of batch.copies) for (const part of batch.parts.meshes) tri(part.geometry, one.multiplyMatrices(copy.matrix, part.matrix).premultiply(f.group.matrixWorld), `${batch.parts.meshes[0].name}'s model: ${part.name}`);
    scene.traverseVisible((o) => {
      if (!o.isMesh || /^forge-beam/.test(o.name) || own.has(o) || /^forge-object-/.test(o.name) || !o.layers.test(c.layers)) return;
      let name = o.name; for (let q = o.parent; !name && q; q = q.parent) name = q.name && "in " + q.name; name ||= "a mesh without a name";
      if (o.isInstancedMesh) { if (o.count > 4000) return; for (let k = 0; k < o.count; k++) { o.getMatrixAt(k, one); if (Math.abs(one.determinant()) > 1e-12) tri(o.geometry, one.premultiply(o.matrixWorld), name + " " + k); } }
      else if ((o.geometry.index?.count ?? o.geometry.attributes.position?.count ?? 0) < 3e6) tri(o.geometry, o.matrixWorld, name);
    });
    hits.sort((q, r) => q[0] - r[0]);
    return [...new Set(hits.filter((h) => h[0] < hits[0][0] + .005).map((h) => `${h[1]} (${h[0].toFixed(3)} m)`))].slice(0, 6);
  }
}

const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
const told = [];
let failed = 0, spots = 0;
async function context() {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 900, height: 700 } });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await serveForge(ctx, dist);
  // With trees and shore on the water, whatever a device opens with.
  await ctx.addInitScript(() => { if (window === top) localStorage.setItem("forge.waterReflections", "1"); });
  return ctx;
}
/** The tour's stops, from its own list. */
async function tour() {
  const ctx = await context();
  try {
    const page = await ctx.newPage();
    await page.goto(origin + "/?tour=worlds");
    await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 60000 });
    // Doors that lead to another site or to a test's page are no scenes, and the empty room has nothing in it.
    const elsewhere = new Set(JSON.parse(readFileSync(join(ROOT, "sites/forge/dev-doors.json"), "utf8")).doors.map((d) => d.id));
    const ids = (await page.evaluate(() => window.__nswpTest.controls.view().sections.flatMap((s) => s.items).flatMap((i) => /^dev-door-(.+)$/.exec(i.id)?.[1] ?? []))).filter((id) => !elsewhere.has(id));
    // A page of its own, with one cube and none of the Forge.
    if (ids.includes("empty-room")) ids.splice(ids.indexOf("empty-room"), 1);
    if (ids.length < 20) throw Error("The tour's list has only " + ids.length + " stops");
    return process.env.ALL ? ids : ids.filter((id) => !landscapes.includes(id));
  } finally { await ctx.close(); }
}
async function visit(place) {
  const began = performance.now(), ctx = await context(), row = { place, views: [] };
  told.push(row);
  try {
    const page = await ctx.newPage();
    await page.goto(origin + "/?tour=" + place);
    await page.waitForFunction((id) => window.__nswpTest?.state["forge-tour"] === id && window.__nswpTest.state["forge-ready"], place, { timeout: 60000 });
    // Until the room's light is there and nothing more has come for 40 frames.
    await page.evaluate(async () => {
      const f = window.__forge.theForge(), R = f.renderer, frame = () => new Promise((r) => requestAnimationFrame(r)), render = R.render, from = performance.now();
      R.render = function (s, c) { if (!R.getRenderTarget() && c.isPerspectiveCamera) window.__eye = { cam: c, scene: s }; return render.call(this, s, c); };
      const rooms = f.blockout.coatings.shade.rooms, count = () => R.info.programs.length + ":" + R.info.memory.geometries + ":" + R.info.memory.textures + ":" + (rooms.place?.ready ?? rooms.ready);
      for (let same = 0, last = ""; same < 40 && performance.now() - from < 20000;) { await frame(); const n = count(); same = n === last ? same + 1 : 0; last = n; }
      delete R.render; if (R.render !== render) R.render = render;
      if (!window.__eye) throw Error("no picture was drawn");
    });
    row.opened = Math.round((performance.now() - began) / 100) / 10;
    const views = [...[0, 90, 180, 270].map((d) => ["entrance, turned " + d, , , (d * Math.PI) / 180]), ...(closer[place] ?? [])];
    for (const [name, eye, to, turn] of views) {
      if (eye) await page.evaluate(async ({ eye, to }) => {
        const kit = window.__nswpTest; kit.teleport(eye[0], eye[2]); kit.face((Math.atan2(eye[0] - to[0], eye[2] - to[2]) * 180) / Math.PI, -10);
        // The fine detail near the eye grows in after a jump: 20 frames were too few in two of three runs.
        for (let i = 0; i < 300; i++) await new Promise((r) => requestAnimationFrame(r));
      }, { eye, to });
      const seen = await page.evaluate(look, { eye, to, turn }), file = (what, type) => join(out, `${place}-${name.replace(/\W+/g, "-")}${what}.${type}`), save = (path, url) => writeFileSync(path, Buffer.from(url.split(",")[1], "base64"));
      if (seen.restless) throw Error(`${name}: ${seen.restless} pixels still differ between two pictures from one eye`);
      save(file("", "jpg"), seen.whole);
      const list = seen.spots.map(({ strip, ...s }, i) => { save(file("-spot-" + (i + 1), "png"), strip); return { ...s, strip: file("-spot-" + (i + 1), "png") }; });
      row.views.push({ name, changes: seen.changes, spots: list, more: seen.more, settle: seen.settle });
      spots += list.length + seen.more;
      for (const s of list) console.log(`  ${place}, ${name}: ${s.changes} changes in ${s.box.w} x ${s.box.h} pixels at ${s.box.x}, ${s.box.y}. ${s.pieces.join(" | ")}`);
      if (seen.more) console.log(`  ${place}, ${name}: and ${seen.more} smaller spots`);
    }
  } catch (e) { failed++; row.failed = String(e.message).split("\n")[0]; console.log("FAIL " + place + ": " + row.failed); } finally { await ctx.close(); }
  row.seconds = Math.round((performance.now() - began) / 100) / 10;
  const n = row.views.reduce((s, v) => s + v.spots.length + v.more, 0);
  console.log(`${row.failed ? "FAIL" : n ? "FLICKERS" : "ok  "} ${place}: ${n} spots, ${row.views.reduce((s, v) => s + v.changes, 0)} changes, ${row.views.length} views, ${row.seconds} s, ${row.opened} of them to open`);
}
try {
  const [part, parts] = (process.env.PART ?? "1/1").split("/").map(Number), all = only.length ? only : await tour();
  for (const place of all.filter((_, i) => i % parts === part - 1)) await visit(place);
} finally { await browser.close(); }
writeFileSync(join(out, "summary.json"), JSON.stringify(told, null, 1));
console.log(spots || failed ? `${spots} spots flicker, ${failed} places not looked at` : "Nothing flickers");
process.exitCode = spots || failed ? 1 : 0;
