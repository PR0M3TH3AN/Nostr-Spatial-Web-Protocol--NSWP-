// The Forge's plants at eye height: node trials/forge-plants.mjs <dist> <out> [desk|headset] [place …]
// For each place the same trees and the same ground from 2, 10 and 40 metres and from the entrance, by day and at dusk.
// MOVE=1 walks through it instead, and counts long frames and missing plants.
// TIME=1 measures the graphics time instead, old designs and new ones in the same page (old, new, new, old).
// LIGHT=night,torch is midnight, and midnight with a flashlight in this visitor's hand, 40 cm beside the eye.
// OAK_WALK=1 LIGHT=day with pump-house follows one clear line through both changes of drawing.
// Two builds make a pair: the views come from the world's own plants, which no build changes.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";

const [build, output, device = "desk", ...only] = process.argv.slice(2);
if (!build || !output) throw Error("Expected <dist> <out> [desk|headset] [place …]");
const dist = resolve(build), out = resolve(output), xr = device === "headset", timing = process.env.TIME === "1";
const places = only.length ? only : ["orchard", "woodland", "lantern-tarn", "bellwater640", "ravine", "highlands", "ferry", "pump-house"];
const lights = (process.env.LIGHT ?? "day,dusk").split(",");
const minutes = { day: 720, dusk: 1050, night: 0, torch: 0 };
mkdirSync(out, { recursive: true });
const rows = [], errors = [];
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
try {
  for (const place of places) {
    const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1440, height: 900 } });
    await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
    if (xr) await headset(ctx);
    await serveForge(ctx, dist);
    const page = await ctx.newPage(), ev = (fn, arg) => page.evaluate(fn, arg);
    page.setDefaultTimeout(120000);
    page.on("pageerror", (e) => errors.push(place + ": " + e.message));
    page.on("console", (m) => { if (/THREE\.WebGLProgram|shader error|GL_INVALID|Forge could not grow|Plant worker/i.test(m.text())) errors.push(place + ": " + m.text().slice(0, 800)); });
    const t0 = Date.now();
    await page.goto(origin + "/?tour=" + place);
    await page.waitForFunction(() => window.__nswpTest?.state?.["forge-ready"]);
    const ready = Date.now() - t0;
    if (xr) {
      await ev(() => { window.__xr.position.set(0, 1.6, 0); window.__nswpTest.controls.run("vr"); });
      await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting");
    }
    await ev(() => {
      const f = window.__forge.theForge();
      if (!f.playing) f.explore(true);
      window.__forge.freezeBudget?.(true);
      // The same wind in every picture.
      const wind = f.blockout.wind, advance = wind.advance.bind(wind);
      wind.advance = (...a) => { advance(...a); wind.clock.value = 3; };
      // The picture alone, without the page's own bars.
      window.__quiet = () => { for (const e of document.querySelectorAll("body *")) if (!e.querySelector("canvas") && e.tagName !== "CANVAS") e.style.visibility = "hidden"; };
    });
    const settle = async () => {
      const from = Date.now();
      await page.waitForFunction(() => {
        const f = window.__forge.theForge(), p = f.blockout.planting;
        const designs = p.instances.some((i) => /^(tree|plant)[A-Z]$/.test(i.kind));
        return f.ready && !f.refining && !p.generated.taking && !p.cards.taking && !p.grass.pending && (!designs || p.generated.ready.size > 0);
      }, undefined, { timeout: 180000 });
      await page.waitForTimeout(900);
      return Date.now() - from;
    };
    const grown = await settle();
    // A build that has the new plants but draws the old ones makes pictures that prove nothing.
    if (await ev(() => window.__forge.theForge().blockout.planting.renewed === false)) errors.push(place + ": this build draws the old plants (no __plantStart)");
    // The views, from where the world's plants stand: the tree nearest to the arrival with the clearest way to it.
    const views = await ev((oakWalk) => {
      const f = window.__forge.theForge(), b = f.blockout, at = f.localEye.clone(), list = b.visiblePlants;
      const low = (p) => /^(grass|fern|swordfern|longgrass|elephantear|plant)/.test(p.kind);
      const trees = list.filter((p) => !low(p)), cover = list.filter(low);
      const near = (l) => l.map((p) => ({ x: p.x / 1000, z: p.z / 1000, kind: p.kind, scale: p.scale ?? 100, d: Math.hypot(p.x / 1000 - at.x, p.z / 1000 - at.z) })).sort((a, b) => a.d - b.d);
      const out = [["arrival", at.x, at.z, undefined, 0]];
      const free = (x, z, y0) => { const y = f.groundBelow(f.recipe(), x, z, 60); return Number.isFinite(y) && Math.abs(y - y0) < 6 && b.water.waterLevel(x * 1000, z * 1000) / 1000 < y + .2 && b.planting.clear(x, y, z, 1.7); };
      const look = (name, t, ...distances) => {
        const y0 = f.groundBelow(f.recipe(), t.x, t.z, 60), first = Math.atan2(at.z - t.z, at.x - t.x);
        for (let i = 0; i < 24; i++) {
          const a = first + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 12;
          const line = distances.map(d => [name + "-" + d + "m", t.x + d * Math.cos(a), t.z + d * Math.sin(a), [t.x, y0, t.z], t.scale]);
          if (line.every(([, x, z]) => free(x, z, y0))) { out.push(...line); return true; }
        }
      };
      const tree = near(trees), oak = tree.find((t) => t.kind === "oak"), pine = tree.find((t) => t.kind === "pine");
      if (oakWalk) {
        if (!oak || !look("oak", oak, 20, 19, 16, 13, 11, 10, 9, 8.5, 8)) throw Error("No clear approach to the Pump House oak");
        return { out: out.slice(1), kinds: { oak: 1 } };
      }
      for (const [name, t] of [["oak", oak], ["pine", pine]]) if (t) for (const d of [2, 10, 40]) look(name, t, d);
      const c = near(cover), fern = c.find((t) => t.kind === "fern"), grass = c.find((t) => t.kind === "grass");
      for (const [name, t] of [["fern", fern], ["grass", grass]]) if (t) look(name, t, 2);
      return { out, kinds: list.reduce((m, p) => (m[p.kind] = (m[p.kind] ?? 0) + 1, m), {}) };
    }, place === "pump-house" && process.env.OAK_WALK === "1" && !timing && !process.env.MOVE);
    console.log(place, JSON.stringify({ ready, grown, kinds: views.kinds, views: views.out.length }));
    const pose = (v) => ev(([, x, z, to]) => {
      const f = window.__forge.theForge(), t = window.__nswpTest, y = f.groundBelow(f.recipe(), x, z, 60);
      if (to) {
        f.groundOffset = y; t.teleport(x, z);
        const d = Math.hypot(to[0] - x, to[2] - z), aim = d < 5 ? .5 : 1.8;
        const yaw = Math.atan2(x - to[0], z - to[2]) * 180 / Math.PI, pitch = Math.atan2(to[1] + aim - (y + 1.6), d) * 180 / Math.PI;
        t.face(yaw, pitch);
        if (window.__xr) { const a = pitch * Math.PI / 360; window.__xr.position.set(0, 1.6, 0); window.__xr.quaternion.set(Math.sin(a), 0, 0, Math.cos(a)); }
        else f.camera.position.y = 1.6;
      }
    }, v);
    const measure = () => ev(() => new Promise((done) => {
      const f = window.__forge.theForge(), r = f.renderer, gl = r.getContext(), ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
      let scene = f.group; while (scene.parent) scene = scene.parent;
      const before = scene.onBeforeRender, after = scene.onAfterRender, waiting = [], ms = [], cpu = [];
      // One picture whole, one without the plants, one with nothing but the sky. The meadow changes the ground's shader too, so the second alone
      // would hide what that costs. The chip changes its speed with what else the machine does, by half within a second or two:
      // only against the sky taken right beside it does a time say anything (`share`, `ground`).
      const meshes = [...f.blockout.planting.batches.values()], bare = [], sky = [], model = f.blockout.planting.group, shown = meshes.map((m) => m.layers.mask);
      let query, left = 186, start = 0, calls = 0, tris = 0, turn = 0;
      const counts = [], count = () => { counts.push([r.info.render.calls, r.info.render.triangles]); if (counts.length < 20) requestAnimationFrame(count); };
      count();
      scene.onBeforeRender = function (...a) {
        before.apply(this, a);
        if (a[2] !== (r.xr.isPresenting ? r.xr.getCamera() : f.camera)) return;
        while (waiting.length && gl.getQueryParameter(waiting[0].q, gl.QUERY_RESULT_AVAILABLE)) { const { q, turn: t } = waiting.shift(); [ms, bare, sky][t].push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q); }
        if (left <= 0) { model.visible = true; meshes.forEach((m, i) => (m.layers.mask = shown[i])); if (!waiting.length) { scene.onBeforeRender = before; scene.onAfterRender = after; ms.splice(0, 4); bare.splice(0, 4); sky.splice(0, 4); sky.sort((x, y) => x - y); ms.sort((x, y) => x - y); bare.sort((x, y) => x - y); cpu.sort((x, y) => x - y); calls = Math.max(...counts.map((c) => c[0])); tris = Math.max(...counts.map((c) => c[1])); done({ gpu: +ms[ms.length >> 1].toFixed(3), bare: +bare[bare.length >> 1].toFixed(3), sky: +sky[sky.length >> 1].toFixed(3), share: +(ms[ms.length >> 1] / sky[sky.length >> 1]).toFixed(2), ground: +(bare[bare.length >> 1] / sky[sky.length >> 1]).toFixed(2), cpu: +cpu[cpu.length >> 1].toFixed(3), calls, tris }); } return; }
        left--; turn = left % 3; model.visible = turn !== 2; meshes.forEach((m, i) => (m.layers.mask = turn ? 0 : shown[i]));
        if (ext && !gl.getQuery(ext.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) { query = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, query); start = performance.now(); }
      };
      scene.onAfterRender = function (...a) {
        after.apply(this, a);
        if (query) { if (!turn) cpu.push(performance.now() - start); gl.endQuery(ext.TIME_ELAPSED_EXT); waiting.push({ q: query, turn }); query = undefined; }
      };
    }));
    if (process.env.MOVE) {
      // Walks 60 m through the place at 6 m/s: the longest gap between two pictures, and whether every plant is drawn in each.
      const start = views.out[0];
      await pose(start);
      const got = await ev(() => new Promise((done) => {
        const f = window.__forge.theForge(), p = f.blockout.planting, gaps = [], from = performance.now();
        let last = from, missing = 0, frames = 0, x0, z0;
        const step = (now) => {
          const t = (now - from) / 1000;
          if (frames++) gaps.push(now - last);
          last = now;
          const shown = new Map();
          for (const m of p.batches.values()) shown.set(m.userData.formKey, (shown.get(m.userData.formKey) ?? 0) + m.count);
          const want = new Map();
          for (const i of p.instances) if (!i.hidden) want.set(i.key, (want.get(i.key) ?? 0) + 1);
          for (const [k, n] of want) missing += Math.max(0, n - (shown.get(k) ?? 0));
          x0 ??= f.localEye.x; z0 ??= f.localEye.z;
          // Round a square of 15 m.
          const go = Math.min(t, 10) * 6, k = Math.floor(go / 15), side = go % 15;
          window.__nswpTest.teleport(x0 + ([0, 15, 15, 0, 0][k] + [side, 0, -side, 0, 0][k]), z0 + ([0, 0, 15, 15, 0][k] + [0, side, 0, -side, 0][k]));
          if (t < 10) requestAnimationFrame(step); else { gaps.sort((x, y) => y - x); done({ longest: gaps.slice(0, 5).map((v) => +v.toFixed(1)), over50: gaps.filter((v) => v > 50).length, frames, missing }); }
        };
        requestAnimationFrame(step);
      }));
      console.log("walk", place, JSON.stringify(got));
      await ctx.close();
      continue;
    }
    if (process.env.PARTS) {
      // What each part costs: the time without it, against the time with everything, in the same page.
      for (const v of views.out.filter(([n]) => /10m|40m/.test(n)).slice(0, +(process.env.VIEWS ?? 2))) {
        await pose(v);
        for (const which of ["old", "new"]) {
          await ev((now) => { window.__forge.theForge().blockout.planting.renewed = now; }, which === "new");
          await settle();
          const parts = ["all", "tree2", "tree1", "tree0", "low", "blades", "all"], got = [];
          for (const part of parts) {
            const count = await ev((part) => {
              const meshes = [...window.__forge.theForge().blockout.planting.batches.values()], blades = (m) => m.name === "forge-grass", low = (m) => m.userData.low && !blades(m);
              const hit = (m) => part === "low" ? low(m) : part === "blades" ? blades(m) : part.startsWith("tree") && !m.userData.low && m.userData.detail === +part[4];
              let n = 0;
              const own = (window.__masks ??= new WeakMap());
              for (const m of meshes) { if (!own.has(m)) own.set(m, m.layers.mask); if (hit(m)) { m.layers.mask = 0; n += m.count; } else m.layers.mask = own.get(m); }
              return n;
            }, part);
            await page.waitForTimeout(400);
            const m = await measure();
            got.push(part + " " + m.share + "/" + m.ground + " (" + count + ")");
          }
          console.log("parts", place, v[0], which, got.join(" | "));
        }
      }
      await ctx.close();
      continue;
    }
    if (timing) {
      const chosen = views.out.filter(([n]) => /arrival|10m|40m/.test(n)).slice(0, +(process.env.VIEWS ?? 3));
      for (const v of chosen) {
        await pose(v);
        const got = { old: [], new: [] };
        for (const which of ["old", "new", "new", "old"]) {
          await ev((now) => { const p = window.__forge.theForge().blockout.planting; if (!("renewed" in p)) throw Error("This build has only the old designs."); p.renewed = now; }, which === "new");
          await settle();
          got[which].push(await measure());
        }
        const mean = (k, n) => +(got[k].reduce((s, m) => s + m[n], 0) / 2).toFixed(3);
        const row = { place, view: v[0], device, old: mean("old", "gpu"), new: mean("new", "gpu"), oldShare: got.old.map((m) => m.share), newShare: got.new.map((m) => m.share), oldGround: got.old.map((m) => m.ground), newGround: got.new.map((m) => m.ground), oldCpu: mean("old", "cpu"), newCpu: mean("new", "cpu"), calls: [got.old[0].calls, got.new[0].calls], tris: [got.old[0].tris, got.new[0].tris], all: got };
        rows.push(row);
        console.log(JSON.stringify({ ...row, all: undefined }));
      }
    } else for (const light of lights) {
      // A world without a sky of its own keeps its plain day. Its evening gets the Forge's ordinary air.
      await ev((m) => {
        const b = window.__forge.theForge().blockout, s = structuredClone(b.state);
        if (!s.atmosphere && m === 720) return;
        s.atmosphere = { minutes: 720, clouds: 48, scale: 65, speed: 35, haze: 30, shadows: true, ...s.atmosphere, minutes: m };
        b.apply(s);
      }, minutes[light]);
      for (const v of views.out) {
        if (process.env.VIEW && !new RegExp(process.env.VIEW).test(v[0])) continue;
        await pose(v);
        if (light === "torch") await ev(() => {
          const f = window.__forge.theForge(), c = f.kit.drawnWith.camera, Group = f.group.constructor, V = f.group.position.constructor;
          let m = window.__lamp;
          if (!m) { const lens = new Group(); m = window.__lamp = new Group(); lens.name = "flashlight"; lens.position.z = -.35; m.add(lens); f.kit.scene.add(m); f.kit.lamps.hold("", m); }
          c.updateMatrixWorld(true);
          const e = c.matrixWorld.elements, back = new V(e[8], e[9], e[10]);
          m.position.set(e[12], e[13] - .12, e[14]).addScaledVector(new V(e[0], e[1], e[2]), .4);
          m.lookAt(m.position.clone().add(back)); m.updateMatrixWorld(true);
          f.kit.lamps.set("", { lamp: true });
        });
        await settle();
        if (light === "torch") {
          await page.waitForTimeout(1500);
          if (!await ev(() => window.__forge.theForge().torch.prepared)) errors.push(place + " " + v[0] + ": the flashlight doesn't shine");
        }
        await ev(() => window.__quiet(true));
        const file = [place, light, v[0], ...(xr ? ["headset"] : [])].join("-") + ".png";
        await page.screenshot({ path: join(out, file) });
        const drawn = await ev(() => { const f = window.__forge.theForge(), r = f.renderer.info.render; return { calls: r.calls, triangles: r.triangles, designs: f.blockout.planting.generated.ready.size, stands: f.blockout.planting.instances.filter((i) => i.plant).length }; });
        rows.push({ place, light, view: v[0], file, ...drawn });
      }
    }
    await ctx.close();
  }
} finally {
  writeFileSync(join(out, (timing ? "times-" : "views-") + device + ".json"), JSON.stringify({ rows, errors }, null, 1));
  await browser.close();
}
console.log(errors.length ? "Errors:\n" + [...new Set(errors)].join("\n") : "No errors.");
process.exitCode = errors.length ? 1 : 0;
