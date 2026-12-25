// The stars between two worlds as a drawing of their own (nswp-sdk/stars; docs/wormhole-crossing.md, "The same stars all
// the way"), in real WebGL on a page of its own:
//   - the picture is the crossing's own (three.js, createCrossing), at the same moment and from the same place;
//   - the far end opens from its middle on what is behind the canvas, and at 1 nothing of the stars is left;
//   - in a worker, on an OffscreenCanvas, they go on while the page itself is held up for a second and a half;
//   - a lost context is said, plainly, and nothing is thrown.
// Sealed: no host resolves. Real: the kit, bundled from this checkout. In software drawing.
//
//   npm run trial -- trials/stars.mjs
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { ROOT, SEALED, SHOTS, fulfill } from "./lib.mjs";

setTimeout(() => {
  console.error("stars: gave up after 2 minutes");
  process.exit(2);
}, 120_000).unref();
const shots = join(SHOTS, "stars");
mkdirSync(shots, { recursive: true });
const bundle = async (contents) => (await build({ stdin: { resolveDir: ROOT, contents }, bundle: true, write: false, format: "iife" })).outputFiles[0].text;
const page_ = await bundle(`
  import * as THREE from "three";
  import { createCrossing } from "./packages/sdk/src/three.ts";
  import { createStars, flatView, starsTime } from "./packages/sdk/src/stars.ts";
  Object.assign(window, { THREE, createCrossing, createStars, flatView, starsTime });`);
const worker = await bundle(`
  import { createStars, flatView, starsClock } from "./packages/sdk/src/stars.ts";
  onmessage = ({ data }) => {
    const stars = createStars(data.getContext("webgl2", { alpha: true, antialias: false, depth: false }));
    const clock = starsClock();
    let last = performance.now(), frames = 0, longest = 0;
    const said = new Set();
    const frame = () => {
      const now = performance.now();
      if (frames) longest = Math.max(longest, now - last);
      said.add(stars.draw([flatView(data.width, data.height)], { time: clock((now - last) / 1000, true) }));
      last = now;
      frames++;
      if (frames % 5 === 0) new BroadcastChannel("stars").postMessage({ frames, longest: Math.round(longest), said: [...said] });
      requestAnimationFrame(frame);
    };
    frame();
  };`);

const fail = [];
const check = (name, ok, got) => {
  if (!ok) fail.push(name);
  console.log(`${ok ? "ok" : "FAILED"}: ${name}${ok ? "" : ` ${JSON.stringify(got)}`}`);
};
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
try {
  const page = await browser.newPage({ viewport: { width: 480, height: 320 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 300)));
  await page.route("**/*", (route) => (new URL(route.request().url()).pathname === "/worker.js" ? fulfill(route, { status: 200, contentType: "text/javascript", body: worker }) : fulfill(route, { status: 200, contentType: "text/html", body: "<!doctype html><title>Stars</title><body style='margin:0;background:#c00'>" })));
  await page.goto("https://stars.test/");
  await page.addScriptTag({ content: page_ });

  const got = await page.evaluate(async () => {
    const W = 480, H = 320;
    const read = (canvas) => {
      const c = new OffscreenCanvas(W, H).getContext("2d");
      c.drawImage(canvas, 0, 0);
      return c.getImageData(0, 0, W, H).data;
    };
    // The crossing's own, held at one moment of the day.
    const at = Date.UTC(2026, 11, 24, 12, 0, 1);
    const real = Date.now;
    Date.now = () => at;
    const r = new THREE.WebGLRenderer({ preserveDrawingBuffer: true });
    r.setSize(W, H);
    const camera = new THREE.PerspectiveCamera(70, W / H, 0.05, 100);
    camera.position.set(0, 1.6, 0);
    const crossing = createCrossing({ scene: new THREE.Scene(), camera, accent: "#fff", style: "wormhole" });
    crossing.warm(r);
    crossing.coverNow();
    crossing.renderFrame(r, () => {});
    const theirs = read(r.domElement);
    Date.now = real;
    crossing.dispose();
    r.dispose();

    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [W, H];
    canvas.style.display = "block";
    document.body.append(canvas);
    const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, depth: false, preserveDrawingBuffer: true });
    const stars = createStars(gl, { layers: 3 });
    const shows = async (frame) => {
      let said = "";
      for (let i = 0; i < 200 && (said = stars.draw([flatView(W, H)], frame)) === "ground"; i++) await new Promise((go) => setTimeout(go, 20));
      return said;
    };
    const first = stars.draw([flatView(W, H)], { time: 0 });
    const said = await shows({ time: starsTime(at) });
    const ours = read(canvas);
    let off = 0, most = 0, lit = 0;
    for (let i = 0; i < ours.length; i += 4) {
      const d = Math.max(Math.abs(ours[i] - theirs[i]), Math.abs(ours[i + 1] - theirs[i + 1]), Math.abs(ours[i + 2] - theirs[i + 2]));
      most = Math.max(most, d);
      if (d > 6) off++;
      if (ours[i + 2] > 170) lit++;
    }
    const alphaAt = async (open) => {
      await shows({ time: starsTime(at), open });
      const px = new Uint8Array(4), a = (x, y) => (gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), px[3]);
      return { middle: a(W / 2, H / 2), corner: a(2, 2) };
    };
    const open = { shut: await alphaAt(0), some: await alphaAt(0.25), all: await alphaAt(1) };
    await alphaAt(0.25);
    window.end = () => {
      gl.getExtension("WEBGL_lose_context").loseContext();
      return new Promise((go) => setTimeout(() => go([stars.draw([flatView(W, H)], { time: 1 }), createStars(gl), createStars(null)]), 50));
    };
    return { first, said, off, most, lit, open };
  });
  await page.screenshot({ path: join(shots, "opening.png") });
  check("until its program is ready it shows its ground, then the stars", ["ground", "stars"].includes(got.first) && got.said === "stars", got);
  check("the same picture as the crossing's own at the same moment", got.lit > 800 && got.off < 100, got);
  check("the far end opens from its middle, and at 1 nothing is left", got.open.shut.middle === 255 && got.open.shut.corner === 255 && got.open.some.middle === 0 && got.open.some.corner === 255 && got.open.all.middle === 0 && got.open.all.corner === 0, got.open);
  const end = await page.evaluate(() => window.end());
  check("a lost context, or none, is said and nothing thrown", end[0] === "lost" && end[1] === null && end[2] === null, end);

  const busy = await page.evaluate(async () => {
    document.body.replaceChildren();
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [480, 320];
    document.body.append(canvas);
    let now = null;
    new BroadcastChannel("stars").onmessage = (e) => (now = e.data);
    const w = new Worker("/worker.js");
    const off = canvas.transferControlToOffscreen();
    w.postMessage(off, [off]);
    for (let i = 0; i < 200 && !now?.said.includes("stars"); i++) await new Promise((go) => setTimeout(go, 25));
    const before = now;
    const until = performance.now() + 1500;
    while (performance.now() < until);
    await new Promise((go) => setTimeout(go, 150));
    return { before, after: now };
  });
  check("in a worker they go on while the page is held up for 1.5 s", busy.after.frames - busy.before.frames > 20 && busy.after.said.includes("stars"), busy);
  console.log(`  in the worker: ${busy.after.frames - busy.before.frames} frames while the page was held, the longest gap since it began ${busy.after.longest} ms`);
  check("nothing thrown", errors.length === 0, errors);
} finally {
  await browser.close();
}
console.log(fail.length ? `stars: ${fail.length} failed` : "stars: all passed");
process.exit(fail.length ? 1 : 0);
