// node trials/forge-same-picture.mjs <joined dist> <out> headset
// Same XR animation frame, same pose, production settings. Only pixelWork.fades changes.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";
import { watch, LIMITS } from "./program-limits.mjs";

function install() {
  const f = window.__forge.theForge(), { scene, drawnWith } = f.kit, r = f.renderer, gl = r.getContext();
  const { work } = f.blockout.coatings, keyed = new WeakSet(), sources = new WeakMap();
  if (work.fades !== true) throw Error("Missing default fade branches");
  const source = gl.shaderSource;
  gl.shaderSource = function (shader, text) {
    if (text.includes("fineEdge=edgeAxis") && text.includes("if(finishLight.w>.5)")) {
      const joint = text.includes("if(fineClose!=0.){"), shine = text.includes("if(finishLight.y!=0.)");
      if (joint !== shine || joint !== text.includes(".75*pow(clamp(1.-abs(dot(v,normal)")) throw Error("Partial fade variant");
      sources.set(shader, { joint, length: text.length });
    }
    return source.call(this, shader, text);
  };
  // Force distinct Three program keys, including on the first comparison against already warmed walls.
  function use(on) {
    work.fades = on;
    scene.traverse(o => {
      for (const m of [o.material].flat()) if (m?.isMaterial) {
        if (!keyed.has(m)) {
          keyed.add(m);
          const key = m.customProgramCacheKey;
          m.customProgramCacheKey = function () { return key.call(this) + "@fades=" + work.fades; };
        }
        m.needsUpdate = true;
      }
    });
  }
  window.compare = () => new Promise((done, fail) => {
    const render = r.render, direct = r.renderBufferDirect;
    r.render = function (s, c) {
      if (s !== scene || c !== drawnWith.camera || !r.xr.enabled) return render.call(this, s, c);
      r.render = render;
      let walls;
      r.renderBufferDirect = function (eye, world, g, m, o, ...rest) {
        const calls = r.info.render.calls;
        const result = direct.call(this, eye, world, g, m, o, ...rest);
        const i = r.xr.getCamera().cameras.indexOf(eye);
        if (world === scene && i >= 0 && r.info.render.calls > calls) {
          const variant = sources.get(r.properties.get(m).currentProgram?.fragmentShader);
          if (variant !== undefined) {
            if (variant.joint !== work.fades) throw Error("Stale wall program");
            walls[i].push([o.id, variant.length]);
          }
        }
        return result;
      };
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
      const draw = (on, capture) => {
        use(on);
        walls = [[], []];
        render.call(r, s, c);
        if (!capture) return;
        if (walls.some(a => !a.length)) throw Error("No verified wall draws in one or both eyes");
        const bytes = new Uint8ClampedArray(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
        if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) throw Error("GL error or lost context");
        return { bytes, ids: JSON.stringify(walls.map(a => a.map(([id]) => id))), lengths: walls.flat().map(([, n]) => n) };
      };
      try {
        draw(false); draw(true);
        const before = draw(false, true), after = draw(true, true), repeat = draw(false, true);
        if (before.ids !== after.ids || before.ids !== repeat.ids) throw Error("Different wall draws");
        const saved = before.lengths.map((n, i) => n - after.lengths[i]);
        if (saved.some(n => n < 0)) throw Error("Longer fragment source");
        const views = r.xr.getCamera().cameras.map(c => c.viewport.toArray());
        const results = views.map(([x, y, width, height]) => {
          if (x < 0 || y < 0 || width <= 0 || height <= 0 || x + width > w || y + height > h) throw Error("Invalid viewport");
          let changed = 0, unstable = 0, min = 255, max = 0;
          for (let row = y; row < y + height; row++) for (let col = x; col < x + width; col++) {
            const p = 4 * (row * w + col);
            min = Math.min(min, before.bytes[p]); max = Math.max(max, before.bytes[p]);
            for (let k = p; k < p + 4; k++) {
              if (before.bytes[k] !== after.bytes[k]) changed++;
              if (before.bytes[k] !== repeat.bytes[k]) unstable++;
            }
          }
          if (min === max) throw Error("Blank eye");
          return { changed, unstable };
        });
        window.pair = { before: before.bytes, after: after.bytes, w, h };
        done({ views, results, shorterBy: [...new Set(saved)] });
      } catch (e) { fail(e); }
      finally { r.renderBufferDirect = direct; use(true); render.call(r, s, c); }
    };
  });
  window.png = async name => {
    const { w, h, [name]: bytes } = window.pair, up = new Uint8ClampedArray(bytes.length);
    for (let y = 0; y < h; y++) up.set(bytes.subarray(4*w*y, 4*w*(y+1)), 4*w*(h-y-1));
    // Keep the raw comparison above RGBA. Display RGB even for transparent canvas backgrounds.
    for (let i = 3; i < up.length; i += 4) up[i] = 255;
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    canvas.getContext("2d").putImageData(new ImageData(up, w, h), 0, 0);
    return canvas.toDataURL().split(",")[1];
  };
}

const [dist, out, mode] = process.argv.slice(2);
assert.ok(dist && out && mode === "headset", "Expected <joined dist> <out> headset");
mkdirSync(resolve(out), { recursive: true });
const timeout = setTimeout(() => { console.error("190 s deadline"); process.exit(2); }, 190000);
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
try {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 3360, height: 1760 }, deviceScaleFactor: 1,
    userAgent: "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.0 Chrome/146.0.0.0 VR Safari/537.36" });
  await ctx.routeWebSocket(/^wss?:/, socket => socket.close());
  await headset(ctx);
  await ctx.addInitScript(watch, { limits: LIMITS, refuse: false });
  await serveForge(ctx, resolve(dist));
  await ctx.route("https://collect.relay.bitblocks.network/v1/automatic", route => route.fulfill({
    status: 204, headers: { "access-control-allow-origin": origin, "access-control-allow-methods": "POST", "access-control-allow-headers": "content-type" },
  }));
  const page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(80000);
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error" || /GL_INVALID|CONTEXT_LOST|shader error/i.test(m.text())) errors.push((m.text()+" "+m.location().url).slice(0,500)); });
  await page.goto(origin + "/x10/");
  await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"] && window.__forge.theForge().group.userData.x10Tour);
  await page.evaluate(() => { window.__xr.position.set(0, 1.6, 0); window.__nswpTest.controls.run("vr"); });
  await page.waitForFunction(() => {
    const f = window.__forge.theForge();
    return window.__nswpTest.state.xr === "presenting" && f.blockout.coatings.shade.rooms.place.ready && !f.settling && !f.group.userData.x10Tour.host.busy();
  });
  await page.evaluate(install);
  await page.evaluate(() => window.__forge.theForge().group.userData.x10Tour.host.begin());
  for (const [name, pose] of Object.entries({ control: {}, near: { x: 6.8, yaw: -90 }, fade: { x: 5.7, yaw: -90 }, floor: { pitch: -65 } })) {
    const target = await page.evaluate(async ({ pitch = 0, ...pose }) => {
      const tour = window.__forge.theForge().group.userData.x10Tour, b = pitch * Math.PI / 360;
      window.__xr.quaternion.set(Math.sin(b), 0, 0, Math.cos(b));
      const spot = { ...tour.spots.find(s => s.id === "control"), ...pose };
      await tour.host.move(spot);
      return spot;
    }, pose);
    await page.waitForFunction(({ x, z }) => {
      const f = window.__forge.theForge();
      return !f.settling && Math.hypot(f.localEye.x - x, f.localEye.z - z) < .15;
    }, target);
    let pair;
    for (let attempt = 0; attempt < 3; attempt++) {
      await page.waitForTimeout(2000);
      pair = await page.evaluate(() => window.compare());
      if (pair.results.every(r => !r.unstable)) break;
    }
    console.log(name, pair);
    for (const k of ["before", "after"]) writeFileSync(resolve(out, name + "-" + k + ".png"), Buffer.from(await page.evaluate(k => window.png(k), k), "base64"));
    assert.equal(pair.results.length, 2);
    assert.ok(pair.results.every(r => !r.unstable && !r.changed), "Unstable or different picture");
  }
  await page.evaluate(() => window.__forge.theForge().group.userData.x10Tour.host.restore());
  const limits = await page.evaluate(() => {
    const rows = window.__limits();
    const peak = Object.fromEntries(["f", "v", "t"].map(k => [k, Math.max(...rows.map(r => r[k]))]));
    return { count: rows.length, peak, errors: [...rows.filter(r => r.over.length), ...window.__limits.unlinked()] };
  });
  console.log("Linked programs", limits.count, "peak", limits.peak);
  assert.ok(limits.count);
  assert.deepEqual([...errors, ...limits.errors], []);
} finally { await browser.close(); clearTimeout(timeout); }
