// P01, V01/V04, A01–03. Real shaders and an IWER stereo session. This tests app submission,
// not device presentation or headset performance. Run with npm run trial -- trials/wormhole.mjs
import { readFileSync, writeFileSync } from "node:fs";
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
      let exposed = 0, gold = 0, particles = 0;
      for (let i = 0; i < px.length; i += 4) {
        if (px[i] > 245 && px[i + 1] < 8 && px[i + 2] > 245) exposed++;
        if (px[i + 2] > 175 && px[i + 1] > 120 && px[i + 2] > px[i]) particles++;
        if (px[i] > px[i + 2] && px[i] > 70) gold++;
      }
      return { exposed, gold, particles };
    };
    let draws = 0;
    const draw = () => { draws++; r.render(scene, camera); };
    const failure = [];
    const crossing = window.createCrossing({ camera, scene, style: "wormhole", onFailure: e => failure.push(String(e)) });
    crossing.warm(r);
    const frame = () => crossing.renderFrame(r, draw);
    frame();
    const initial = sample();
    const gate = new T.Group();
    gate.position.set(0, -1.05, -1.1);
    scene.add(gate);
    const surface = { frame: gate, profile: { width: 1.5, height: 2.1, spring: 1.35 } };
    const approach = (mix) => {
      crossing.preview({ cover: false, mix, contact: { side:1 } }, surface);
      crossing.renderFrame(r, () => r.render(scene, camera));
      return sample();
    };
    const near = approach(1);
    const retreat = approach(0);
    gate.position.z = 0;
    crossing.preview({ cover:true, contact:{side:1} }, surface);
    frame();
    const covered = sample();
    const shots = { forward: r.domElement.toDataURL() };
    // With animation frozen a lateral movement must shift nearby particles. Retracing the
    // same path restores them exactly. Looking in every direction must remain inside.
    camera.position.x = .30;
    frame();
    shots.lean = r.domElement.toDataURL();
    camera.position.x = 0;
    frame();
    const returns = shots.forward === r.domElement.toDataURL();
    const side = [];
    for (const [name,x,y] of [["left",0,1],["right",0,-1],["up",1,0],["down",-1,0]]) {
      camera.rotation.set(x * Math.PI/2, y * Math.PI/2, 0);
      frame();
      side.push(sample());
      shots[name] = r.domElement.toDataURL();
    }
    camera.rotation.x = 0;
    camera.rotation.y = Math.PI;
    frame();
    const rear = sample();
    shots.rear = r.domElement.toDataURL();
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
    return { shots, near, retreat, side, returns, initial, covered, rear, probe, reveal, done, failure, draws, stereo };
  });
  assert.deepEqual(errors, []);
  assert.deepEqual(result.failure, []);
  assert.deepEqual(result.stereo, [2, "reveal"]);
  const { shots } = result;
  delete result.shots;
  if (process.env.SHOTS) for (const [name, url] of Object.entries(shots))
    writeFileSync(join(process.env.SHOTS, "particles-" + name + ".png"), Buffer.from(url.split(",")[1], "base64"));
  assert.ok(result.near.exposed > 0 && result.near.exposed < result.initial.exposed && result.near.particles > 1000);
  assert.deepEqual(result.retreat, result.initial);
  assert.ok(result.initial.exposed > 0 && result.returns && shots.forward !== shots.lean);
  for (const view of [result.covered, result.rear, ...result.side]) {
    assert.equal(view.gold, 0);
    assert.equal(view.exposed, 0);
    assert.ok(view.particles > 300, JSON.stringify(view));
  }
  for (const frame of [result.covered, result.rear, result.probe]) assert.equal(frame.exposed, 0);
  assert.ok(result.reveal.exposed > 0 && result.reveal.exposed < result.initial.exposed);
  assert.equal(result.done.exposed, result.initial.exposed);
  assert.equal(result.draws, 6);
  console.log(JSON.stringify(result));
} finally {
  await browser.close();
}
