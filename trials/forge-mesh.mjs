// node sites/forge/build.mjs --fittings
// node --import tsx trials/forge-mesh.mjs .shots/forge-cuts <out> desk|headset
// Same-origin route only. Menu actions choose tools. All edits come from
// mouse events or the simulated controller's pose and squeeze.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { SEALED, GRAPHICS } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";

const [dist, out, device] = process.argv.slice(2);
assert.ok(dist && out && ["desk", "headset"].includes(device), "Expected <dist> <out> desk|headset");
const xr = device === "headset", started = Date.now(), errors = [];
mkdirSync(out, { recursive: true });
const path = name => join(out, "forge-mesh-" + device + "-" + name);
const watchdog = setTimeout(() => { console.error("Mesh trial exceeded 59 seconds"); process.exit(2); }, 59000);
const browser = await chromium.launch({
  channel: "chrome", headless: true, timeout: 10000, args: [...SEALED(), ...GRAPHICS, "--mute-audio"],
});
const ending = setTimeout(() => void browser.close(), Math.max(1, 56000 - (Date.now() - started)));

try {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: xr ? 1600 : 1440, height: 900 } });
  await ctx.routeWebSocket(/^wss?:\/\//, ws => ws.close());
  if (xr) await headset(ctx);
  await serveForge(ctx, resolve(dist));
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => {
    if (/THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text())) errors.push(m.text().slice(0, 400));
  });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const until = (fn, arg) => page.waitForFunction(fn, arg, { polling: 12 });
  const shot = async name => {
    const n = await ev(() => window.__nswpTest.framesDrawn());
    await until(n => window.__nswpTest.framesDrawn() > n, n);
    await page.screenshot({ path: path(name + ".png") });
  };
  const run = async id => assert.ok(await ev(id => window.__nswpTest.controls.run(id), id), "Missing or hidden " + id);
  const panel = page.getByLabel("Forge inspector", { exact: true });
  const press = async key => {
    const id = "fg-studio-mesh-bench-" + key;
    if (xr) await run(id);
    else await panel.locator('[data-id="' + id + '"]').click();
  };
  const ready = async name => {
    await until(name => {
      const h = window.__forge.theForge().bench.mesh.hands;
      return h.error || (h.ready && !h.holding && h.name === name);
    }, name);
    assert.equal(await ev(() => window.__forge.theForge().bench.mesh.hands.error), "");
  };
  async function open(on) {
    await page.goto(origin + "/?mesh=" + Number(on), { waitUntil: "domcontentloaded" });
    await until(() => window.__nswpTest?.state?.["forge-ready"] && window.__forge?.theForge()?.ready);
    if (xr) {
      await ev(() => {
        window.__xr.position.set(0, 1.6, 0);
        window.__xr.quaternion.set(-Math.sin(.12), 0, 0, Math.cos(.12));
        if (window.__nswpTest.state.xr !== "presenting") window.__nswpTest.controls.run("vr");
      });
      await until(() => window.__nswpTest.state.xr === "presenting" && window.__forge.theForge().inXR);
      await ev(() => {
        window.__xr.controllers.left.position.set(-.65, .8, -.2);
        if (!window.__nswpTest.console.section) window.__nswpTest.controls.signal("show:forge");
      });
      // Presenting can precede the first tracked controllers and wrist menu.
      // Enter Studio through the visible Forge menu after XR has taken over.
      await until(() => {
        const f = window.__forge.theForge(), ui = window.__nswpTest;
        return f.ready && f.view.active && f.studioController("right", true) &&
          ui.console.section === "forge" && ui.controls.view().sections.some(s => s.items.some(i => i.id === "fg-tab-studio"));
      });
      await run("fg-tab-studio");
    } else {
      const begin = page.getByRole("button", { name: "Start creating" });
      if (await begin.isVisible()) await begin.click();
      await page.getByRole("button", { name: "Studio", exact: true }).click();
    }
    await until(() => !!window.__forge.theForge().bench?.view);
    assert.equal(await ev(() => !!window.__forge.theForge().bench.mesh), on, "Use the --fittings trial build");
    if (on) await ready("Chair");
    if (xr) {
      await run("fg-wrist-mesh");
      await ev(() => window.__nswpTest.console.setOpen(false));
    }
  }
  await open(false);
  await shot("00-off");
  await open(true);
  await shot("01-chair");
  assert.ok(await ev(() => window.__forge.theForge().bench.mesh.hands.mirror));
  await press("hand");
  await ready("Hand");
  await shot("02-hand");
  await press("mug");
  await ready("Mug");
  await shot("03-mug");

  await ev(() => {
    const f = window.__forge.theForge(), bench = f.bench.mesh, h = bench.hands;
    const surface = bench.view.skin;
    const t = window.meshTrial = { frames: {}, costs: {}, times: [], original: JSON.stringify(f.recipe()) };
    // Count synchronous input and worker delivery work per page frame.
    for (const [obj, method] of [[bench, "grab"], [bench, "down"], [bench, "move"], [bench, "release"], [h, "receive"]]) {
      const previous = obj[method];
      obj[method] = function (...args) {
        const frame = window.__nswpTest.framesDrawn(), start = performance.now();
        try { return previous.apply(this, args); }
        finally {
          const ms = performance.now() - start;
          t.frames[frame] = (t.frames[frame] || 0) + ms;
          const reply = method === "receive" ? Object.keys(args[0].result ?? {}) : undefined;
          (t.costs[frame] ??= []).push({ method, tool: h.tool, reply, ms });
        }
      };
    }
    const down = h.down;
    h.down = function (p) {
      t.initial = surface.geometry.attributes.position.array;
      t.started = performance.now();
      return down.call(this, p);
    };
    const drawn = surface.onAfterRender;
    surface.onAfterRender = function (...args) {
      drawn.apply(this, args);
      if (!t.started) return;
      const a = surface.geometry.attributes.position.array;
      if (a === t.initial || (a.length === t.initial.length && !a.some((v, i) => v !== t.initial[i]))) return;
      t.times.push({ tool: h.tool, gripToFirstDrawMs: performance.now() - t.started });
      t.started = 0;
    };
    t.snapshot = () => {
      const p = h.committed;
      if (surface.geometry.attributes.position.array !== p.skin.position ||
          bench.view.lines.geometry.attributes.position.array !== p.wire.position) {
        throw Error("Displayed geometry is not the accepted version");
      }
      return [p.skin, p.wire].flatMap(group => Object.values(group).map(a =>
        ArrayBuffer.isView(a) ? new Uint8Array(a.buffer, a.byteOffset, a.byteLength).slice() : new TextEncoder().encode(JSON.stringify(a))));
    };
    t.same = (a, b) => a.length === b.length && a.every((v, i) =>
      v.length === b[i].length && v.every((byte, j) => byte === b[i][j]));
  });

  // Aim in the model's own coordinates, independent of the desktop aspect
  // ratio and of the rig's position. Translate the XR hand without steering.
  const aim = async (at, delta) => {
    const points = await ev(({ at, delta, xr }) => {
      const f = window.__forge.theForge(), model = f.bench.mesh.view.model;
      const V = model.position.constructor;
      const world = p => model.localToWorld(new V(...p).multiplyScalar(.001));
      const a = world(at), b = world(at.map((v, i) => v + delta[i]));
      if (xr) {
        const rig = f.studioController("right", true).parent;
        const target = rig.worldToLocal(a), offset = rig.worldToLocal(b).sub(target);
        const start = new V(.23, 1.60, -.22), hand = window.__xr.controllers.right;
        const q = model.quaternion.clone().setFromUnitVectors(new V(0, 0, -1), target.sub(start).normalize());
        hand.position.set(...start.toArray());
        hand.quaternion.set(...q.toArray());
        return [start.toArray(), start.clone().add(offset).toArray()];
      }
      const rect = f.renderer.domElement.getBoundingClientRect();
      return [a, b].map(p => {
        p.project(f.camera);
        const xy = [rect.left + (1 + p.x) * rect.width / 2, rect.top + (1 - p.y) * rect.height / 2];
        if (document.elementFromPoint(...xy) !== f.renderer.domElement) throw Error("Mug obscured at " + xy);
        return xy;
      });
    }, { at, delta, xr });
    if (!xr) await page.mouse.move(...points[0]);
    return points[1];
  };
  const squeeze = async on => {
    if (xr) await ev(on => window.__xr.controllers.right.updateButtonValue("squeeze", Number(on)), on);
    else if (on) await page.mouse.down();
    else await page.mouse.up();
  };

  async function edit(step, tool, at, delta) {
    await press(tool);
    await until(tool => window.__forge.theForge().bench.mesh.hands.tool === tool, tool);
    const end = await aim(at, delta);
    await until(at => {
      const p = window.__forge.theForge().bench.mesh.view.mark?.at;
      return p && Math.hypot(...at.map((v, i) => p[i] - v)) < 19;
    }, at);
    await shot(step + "-hover");
    const index = await ev(() => {
      const t = window.meshTrial;
      t.before = t.snapshot();
      return t.times.length;
    });
    await squeeze(true);
    await until(() => window.__forge.theForge().bench.mesh.hands.holding);
    if (tool !== "cut") {
      if (xr) await ev(end => window.__xr.controllers.right.position.set(...end), end);
      else await page.mouse.move(...end);
    }
    await until(n => window.meshTrial.times.length > n, index);
    await shot(step + "-held");
    await squeeze(false);
    await ready("Mug");
    await shot(step + "-kept");
    assert.ok(await ev(() => {
      const t = window.meshTrial;
      t.after = t.snapshot();
      return !t.same(t.before, t.after);
    }), tool + " must change the model");
    await press("undo");
    await ready("Mug");
    assert.ok(await ev(() => window.meshTrial.same(window.meshTrial.before, window.meshTrial.snapshot())), tool + " undo bytes");
    await shot(step + "-undo");
    await press("redo");
    await ready("Mug");
    assert.ok(await ev(() => window.meshTrial.same(window.meshTrial.after, window.meshTrial.snapshot())), tool + " redo bytes");
  }
  await edit("04-belly", "grab", [37, 49, 31], [13, -3, 0]);
  await edit("05-smooth", "smooth", [40, 48, 31], [13, 0, 0]);
  await press("mode");
  await edit("06-loop", "cut", [8, 73, 49], [0, 0, 0]);
  await edit("07-lip", "extrude", [46.9, 119, 0], [20, 13, 0]);
  await press("mode");
  await shot("08-jug");
  const report = await ev(() => {
    const t = window.meshTrial, frame = Object.values(t.frames).sort((a, b) => a - b);
    return { times: t.times, workFrames: frame.length, p95PageMs: frame[Math.floor(.95 * frame.length)],
      maxPageMs: frame.at(-1), slowestFrame: t.costs[Object.keys(t.frames).find(key => t.frames[key] === frame.at(-1))],
      recipeUnchanged: t.original === JSON.stringify(window.__forge.theForge().recipe()) };
  });
  Object.assign(report, { device, elapsedMs: Date.now() - started, undoAndRedoBytes: true, errors });
  writeFileSync(path("times.json"), JSON.stringify(report, null, 2));
  console.log(report);
  assert.deepEqual(errors, []);
  assert.ok(report.recipeUnchanged);
  assert.equal(report.times.length, 4);
  assert.ok(report.maxPageMs < 4, "Mesh input or worker delivery took at least 4 ms in one frame");
} finally {
  clearTimeout(ending);
  await browser.close();
  clearTimeout(watchdog);
}
