// P01, V01/V04, A01–03. Real shaders and an IWER stereo session. This tests app submission,
// not device presentation or headset performance. Run with npm run trial -- trials/wormhole.mjs
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, SEALED, fulfill } from "./lib.mjs";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const bundle = await build({
  stdin: { resolveDir: ROOT, contents: `
    import * as THREE from "three";
    import { createCrossing, createPortalWindow, glassPassage } from "./packages/sdk/src/three.ts";
    Object.assign(window, { THREE, createCrossing, createPortalWindow, glassPassage });` },
  bundle: true, write: false,
});
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
try {
  const page = await browser.newPage({ viewport: { width: 512, height: 320 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.route("**/*", (route) => fulfill(route, { status: 200, contentType: "text/html", body: "<!doctype html><title>Cover test</title>" }));
  await page.addInitScript(readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8") +
    ";new IWER.XRDevice(IWER.metaQuest3, {stereoEnabled:true}).installRuntime({forceInstall:true})");
  await page.goto("https://wormhole.test/");
  await page.addScriptTag({content: bundle.outputFiles[0].text});
  const result = await page.evaluate(async () => {
    const T = window.THREE;
    const r = new T.WebGLRenderer({ preserveDrawingBuffer: true });
    r.setSize(512, 320);
    document.body.append(r.domElement);
    const scene = new T.Scene();
    scene.background = new T.Color(0xff00ff);
    const camera = new T.PerspectiveCamera(75, 1.6, 0.05, 50);
    const gl = r.getContext();
    const sample = () => {
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
      const px = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      let exposed = 0, gold = 0;
      for (let i = 0; i < px.length; i += 4) {
        if (px[i] > 245 && px[i + 1] < 8 && px[i + 2] > 245) exposed++;
        if (px[i] > px[i + 2] && px[i] > 70) gold++;
      }
      return { exposed, gold };
    };
    let draws = 0;
    const draw = () => { draws++; r.render(scene, camera); };
    const failure = [];
    const crossing = window.createCrossing({ camera, scene, style: "wormhole", onFailure: e => failure.push(String(e)) });
    crossing.warm(r);
    const frame = () => crossing.renderFrame(r, draw);
    frame();
    const initial = sample();
    crossing.preview({cover:true});
    frame();
    const covered = sample();
    camera.rotation.y = Math.PI;
    frame();
    const rear = sample();
    camera.rotation.y = 0;
    crossing.arrive({title:"arrival"});
    frame();
    const probe = sample();
    crossing.update(1, .2);
    frame();
    const reveal = sample();
    crossing.update(2, 1);
    frame();
    const done = sample();
    const pane = window.createPortalWindow(new T.PlaneGeometry(1.5,2.1), null);
    pane.position.z = -2;
    scene.add(pane);
    window.glassPassage(pane, pane.position);
    frame();
    r.xr.enabled = true;
    await r.xr.setSession(await navigator.xr.requestSession("immersive-vr", { optionalFeatures: ["local-floor"] }));
    const stereo = await new Promise((resolve, reject) => {
      const late = setTimeout(() => reject(new Error("missing stereo frame")), 8000);
      r.setAnimationLoop(() => {
        clearTimeout(late);
        crossing.arrive({ title: "stereo" });
        frame();
        resolve([r.xr.getCamera().cameras.length, crossing.frameMode()]);
      });
    });
    r.setAnimationLoop(null);
    await r.xr.getSession().end();
    crossing.dispose();
    r.dispose();
    return { initial, covered, rear, probe, reveal, done, failure, draws, stereo };
  });
  assert.deepEqual(errors, []);
  assert.deepEqual(result.failure, []);
  assert.deepEqual(result.stereo, [2, "reveal"]);
  assert.ok(result.initial.exposed > 0 && result.covered.gold > 0);
  for (const frame of [result.covered, result.rear, result.probe]) assert.equal(frame.exposed, 0);
  assert.ok(result.reveal.exposed > 0 && result.reveal.exposed < result.initial.exposed);
  assert.equal(result.done.exposed, result.initial.exposed);
  assert.equal(result.draws, 6);
  console.log(JSON.stringify(result));
} finally {
  await browser.close();
}
