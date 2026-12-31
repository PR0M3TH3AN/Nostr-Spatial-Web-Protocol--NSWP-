// node trials/forge-x10-speed-tour.mjs <dist> <out> desk|headset. PART=1 or 2. X10_SEND=0 for an unflagged build.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";

const [dist, pictures, mode] = process.argv.slice(2), vr = mode === "headset";
assert.ok(dist && pictures && (vr || mode === "desk"), "Expected <quest-tour build> <pictures> desk|headset");
// The page beside the Forge where the folder has it: what people open is what is tried.
const beside = existsSync(resolve(dist, "x10/index.html"));
if (beside) assert.ok(existsSync(resolve(dist, "vercel.json")), "Give the joined folder with its site rules");
mkdirSync(pictures, { recursive: true });
setTimeout(() => { console.log("Out of time"); process.exit(2); }, 200000).unref();
const QUEST = "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.0 Chrome/146.0.0.0 VR Safari/537.36";
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
try {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1280, height: 900 }, ...(vr && { userAgent: QUEST }) }), sent = [], errors = [];
  await ctx.routeWebSocket(/^wss?:\/\//, (w) => w.close());
  if (vr) await headset(ctx);
  await serveForge(ctx, dist);
  await ctx.route((url) => url.origin !== origin, (route) => {
    const r = route.request();
    if (r.method() !== "POST") return route.fallback();
    sent.push(JSON.parse(r.postData()));
    return route.fulfill({ status: 204, headers: { "access-control-allow-origin": origin } });
  });
  const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a);
  page.setDefaultTimeout(90000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (/THREE\.WebGL|shader error|GL_INVALID|CONTEXT_LOST/i.test(m.text()) && !/KHR_parallel/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  const open = () => page.goto(origin + (beside ? "/x10/?costs=short" : "/?tour=guard&costs=short"));
  const ready = () => page.waitForFunction(() => window.__nswpTest?.state["forge-ready"] && window.__forge.theForge().group.userData.costs);
  const wear = async () => { await ready(); await ev(() => { window.__xr.position.set(0, 1.6, 0); window.__nswpTest.controls.run("vr"); }); await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting"); };
  const part = process.env.PART;
  assert.ok(["1","2"].includes(part), "Choose PART=1 or PART=2");
  const prefix = `${pictures}/x10-${mode}-${part}`, report = [];
  page.on("console", m => { if (m.type() === "error") errors.push(m.text().slice(0,300)); });
  await open(); await ready();
  if (vr) await wear();
  await page.waitForFunction(() => {
    const f = window.__forge.theForge();
    return f.ready && f.group.visible && !f.transitioning && f.group.userData.x10Tour &&
      !f.kit.crossingActive?.() && f.blockout.coatings.shade.rooms.place.ready && !f.settling;
  });
  const selected = await ev(part => {
    const f = window.__forge.theForge(), t = f.group.userData.x10Tour;
    if (t.spots.length !== 9) throw Error("Expected all nine stops");
    // Only this sealed page gets half the itinerary. Use the real Travel action and pacing.
    t.spots = part === "1" ? t.spots.slice(0,4) : t.spots.slice(4);
    const items = window.__nswpTest.controls.view().sections.flatMap(s => s.items);
    const row = items.find(i => i.id === "fg-x10-speed");
    const value = v => typeof v === "function" ? v() : v;
    if (!row || value(row.hidden) || value(row.label) !== "Speed test of all of X10 · about 8–12 minutes") throw Error("Missing Travel row");
    return t.spots;
  }, part);
  assert.deepEqual(selected.map(s=>s.id), part === "1" ? ["desk","corridor","control","lab"] : ["plant","flooded","yard","road","mountain"]);
  const state = () => ev(() => {
    const f = window.__forge.theForge(), c = f.kit.drawnWith.camera, rig = c.parent;
    const { close, evening } = f.group.userData, b = f.blockout;
    if (!window.__layers) {
      window.__layers = new Map();
      f.group.traverse(o => { if (o.material) window.__layers.set(o,o.layers.mask); });
    }
    const changed = [];
    f.group.traverse(o => {
      if (window.__layers.has(o) && o.layers.mask !== window.__layers.get(o)) changed.push(o.name);
    });
    const round = n => Number(n.toFixed(4));
    return { changed, place: [...rig.position.toArray(),...rig.quaternion.toArray(),rig.rotation.x,rig.rotation.y,rig.rotation.z,...c.quaternion.toArray(),f.groundOffset,f.group.position.y].map(round),
      settings: [close.on,close.setup,close.held,evening.on,evening.setup,evening.held,!!evening.lent,
        b.coatings.shade.contacts.amount.value,b.water.reflectionAmount,b.planting.lowPoly,b.planting.middleLOD,
        f.handButtons.setting,!!f.frameBudget.holding,!!f.standingTest,!!f.sceneFrame,!!f.kit.monitor?.active] };
  });
  // Turned well past a quarter turn with the stick first: every place must still be seen as planned, and the stick be as it was after.
  if (vr) { await ev(() => { window.__forge.theForge().kit.drawnWith.camera.parent.rotation.y -= 1.4; }); await page.waitForTimeout(300); }
  // The feet ease onto the floor: the place counts once they stand, before the tour and after it.
  const settled = async () => {
    for (let last, same = 0, until = Date.now() + 15000;;) {
      const now = await state(), text = JSON.stringify(now.place);
      if ((same = text === last ? same + 1 : 0) === 4) return now;
      assert.ok(Date.now() < until, "Never stood still: " + text);
      last = text;
      await page.waitForTimeout(150);
    }
  };
  const before = await settled();
  await ev(() => { if (!window.__nswpTest.controls.run("fg-x10-speed")) throw Error("Could not start from Travel"); });
  if (vr && part === "1") {
    // Keep the first finished reading and retry the interrupted second turn.
    await page.waitForFunction(() => {
      const { costs, x10Tour } = window.__forge.theForge().group.userData, run = costs.run;
      if (run?.phase !== "count" || run.at !== 1) return false;
      window.__beforePause = { run, spot: x10Tour.spot, first: run.turns[0] };
      window.__xr.updateVisibilityState("hidden");
      return true;
    });
    await page.waitForFunction(() => window.__beforePause.run.phase === "away", null, { polling: 100 });
    await ev(() => { window.__off = true; });
    await page.waitForTimeout(1100);
    const message = await ev(() => {
      const row = window.__nswpTest.controls.view().sections.flatMap(s => s.items).find(r => r.id === "fg-x10-speed");
      return typeof row.label === "function" ? row.label() : row.label;
    });
    assert.match(message, /Paused: put the headset on/);
    await ev(() => { window.__xr.updateVisibilityState("visible"); window.__on(); });
    await page.waitForFunction(() => window.__beforePause.run.phase === "count");
    assert.ok(await ev(() => {
      const { costs, x10Tour } = window.__forge.theForge().group.userData, { run, spot, first } = window.__beforePause;
      return x10Tour.spot === spot && costs.run === run && run.at === 1 && run.turns[0] === first;
    }), "Same place, same turn and completed reading after putting the headset back on");
  }
  const seen = new Set(), orders = new Map();
  for (;;) {
    const step = await ev(() => {
      const f=window.__forge.theForge(), {x10Tour:t,costs} = f.group.userData, r=costs.run;
      if (!t.running) return { done:true, list:t.list, slowest:t.slowest };
      if (!r?.running || r.phase !== "count") return null;
      const camera=f.kit.drawnWith.camera, at=f.group.worldToLocal(camera.getWorldPosition(f.kit.head.clone()));
      const d=camera.getWorldDirection(f.kit.head.clone());
      return { id:t.spot.id, turn:r.order[r.at], order:r.order, at:at.toArray(), yaw:Math.atan2(-d.x,-d.z)*180/Math.PI,
        light:costs.room.lamps(), away:costs.room.now, mirror:f.blockout.water.reflectionAmount, inPlace:costs.room.inPlace() };
    });
    if (step?.done) {
      assert.equal(step.list.length, selected.length);
      assert.match(step.slowest,/slowest spot/);
      for (const [i,result] of step.list.entries()) {
        assert.equal(result.spot.id,selected[i].id);
        assert.ok(result.fps>0, result.line);
        assert.deepEqual(result.turns.map(t=>t.name),orders.get(result.spot.id));
        report.push(result);
      }
      console.log(step.slowest);
      break;
    }
    if (step) {
      const s=selected.find(s=>s.id===step.id), key=step.id+"-"+step.turn;
      assert.ok(s && step.inPlace && step.light==="finished" && step.turn===step.away,JSON.stringify(step));
      const [x,y,z]=step.at, diff=(step.yaw-s.yaw)*Math.PI/180;
      assert.ok(Math.hypot(x-s.x,z-s.z)<.04 && Math.abs(y-s.y-1.6)<.14 && Math.cos(diff)>.999,JSON.stringify(step));
      if (step.turn==="reflections") assert.equal(step.mirror,0);
      if (!orders.has(s.id)) {
        const parts=s.parts.filter(p=>step.order.includes(p));
        assert.ok(parts.length>0);
        assert.deepEqual(step.order,["full",...parts,"full",...parts.reverse(),"full"]);
        if (s.id==="flooded") assert.ok(parts.includes("reflections") && parts.includes("water"));
        orders.set(s.id,step.order);
      }
      if (!seen.has(key)) {
        await page.screenshot({path:prefix+"-"+key+".png", timeout:5000});
        seen.add(key);
      }
    }
    await page.waitForTimeout(75);
  }
  await page.waitForTimeout(350);
  assert.deepEqual(await settled(),before);
  for (const [id,order] of orders) for (const name of order) assert.ok(seen.has(id+"-"+name),id+" missing "+name);
  const pieces = sent.filter(b=>b.v===16);
  writeFileSync(prefix+".json",JSON.stringify({report,pieces,errors},null,2));
  if (vr && process.env.X10_SEND!=="0") {
    assert.equal(pieces.length,selected.length*2);
    assert.equal(new Set(pieces.map(p=>p.run)).size,selected.length);
    for (const {id} of selected) {
      const [a,b] = pieces.filter(p=>p.map==="x10-"+id).sort((a,b)=>a.first-b.first);
      assert.equal(a.run,b.run); assert.equal(a.first,0); assert.equal(b.first,a.turns.length);
      for(const p of [a,b]) {
        assert.equal(p.planned,orders.get(id).length); assert.equal(p.lamps,"finished"); assert.ok(p.synthetic);
        for(const k of ["x","y","z","yaw","position","head"]) assert.ok(!(k in p));
      }
      assert.deepEqual([...a.turns,...b.turns].map(t=>t[0]),orders.get(id));
    }
  } else assert.deepEqual(pieces,[]);
  // On the sealed page only, keep invalidating the first stop's masks.
  // The short pass must still finish through Travel with the room restored.
  if (part === "1") {
    const at = sent.length;
    const changed = await ev(async () => {
      const {x10Tour:t,costs} = window.__forge.theForge().group.userData;
      const places = t.spots, room = costs.room, check = room.inPlace;
      try {
        t.spots = places.slice(0,1);
        room.inPlace = () => false;
        if (!window.__nswpTest.controls.run("fg-x10-speed")) throw Error("Could not restart from Travel");
        // The kit does what a row asks a moment after the press.
        for (let i = 0; i < 100 && !t.running; i++) await new Promise(r => setTimeout(r, 50));
        if (!t.running) throw Error("The row was pressed and the test never began");
        await t.done;
        return t.list[0];
      } finally {
        room.inPlace = check;
        t.spots = places;
      }
    });
    assert.match(changed.line,/still changing/);
    assert.deepEqual(changed.turns.map(t=>t.name),["full","furniture","close-up","full"]);
    await page.waitForTimeout(350);
    assert.deepEqual(await state(),before);
    const short = sent.slice(at).filter(p=>p.v===16);
    assert.deepEqual(short.map(p=>[p.map,p.first,p.planned,p.turns.length]),vr && process.env.X10_SEND!=="0" ? [["x10-desk",0,4,4]] : []);
    await page.screenshot({path:prefix+"-still-changing.png", timeout:5000});
  }
  assert.deepEqual(errors,[]);
  console.log("PASS", mode, part, report.map(r=>r.line), seen.size, "pictures");
} finally { await browser.close(); }
