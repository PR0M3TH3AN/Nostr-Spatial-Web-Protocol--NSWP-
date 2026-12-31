import { afterEach, expect, it, vi } from "vitest";
import { Group, PerspectiveCamera, Scene, Vector3 } from "three";
import { guardCosts, RoomCosts } from "../src/room-costs-stop.js";
import { lasts, type CostPage } from "../src/room-costs.js";
import type { CostRoom, GuardCosts } from "../src/room-costs-switches.js";
import type { Away } from "../src/room-costs-plan.js";
import { x10, type CostSpot } from "../src/x10-spots.js";
import { sharing } from "../src/share-tests.js";

vi.hoisted(() => { Object.assign(globalThis, { __x10SpeedTour: true }); });
vi.mock("nswp-sdk/three", async (real) => ({ ...(await real<object>()), runningBuild: () => "b".repeat(32) }));
vi.mock("nswp-sdk/menu", () => ({ arrivesUnseen: () => false }));
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

function stage(xr = false, fps = 10, realPace = false) {
  vi.useFakeTimers();
  const storage = new Map([["forge:room-costs", "untouched"]]), sent: any[] = [], top = {};
  for (const [name, value] of Object.entries({
    window: Object.assign(top, { top }), location: new URL("https://forge.bitblocks.network/?tour=guard"),
    navigator: { userAgent: "Quest 3S OculusBrowser/41.0" }, __xr: {},
    document: { hidden: false }, localStorage: { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k,v) },
    fetch: async (_url: string, init: RequestInit) => { sent.push(JSON.parse(String(init.body))); return { status:204 }; },
  })) vi.stubGlobal(name, value);
  sharing.on = true;
  const scene = new Scene(), camera = new PerspectiveCamera(), rig = new Group(), group = new Group();
  scene.add(rig,group); rig.add(camera);
  rig.position.set(-2,.05,4); rig.rotation.y = .23; camera.position.set(.04,1.6,-.15); camera.rotation.x = -.16;
  group.position.y = -1.3;
  const forge = { ready: true, inXR: xr, group, groundOffset: 1.3, standingTest: undefined as (() => void) | undefined };
  const kit = { scene, head: new Vector3(), drawnWith: { camera, renderer: { xr: { isPresenting:xr } } },
    controls: { say: vi.fn(), signal: vi.fn(), add() {} },
    editorXR: () => ({ getSession: () => xr ? { frameRate:72, renderState:{ layers:[{}] } } : null, getCamera: () => ({ cameras:[{viewport:{z:1680,w:1760}}] }) }) };
  const state = { held:false, lent:false, away:"full" as Away, seen:true, interruptions:0, dark:"", defer:false,
    programs: () => 41, inPlace: () => true, noParts: false };
  const visits: string[] = [];
  let frame: Parameters<CostPage["listen"]>[0];
  const page: CostPage = {
    inXR: () => xr, picture: () => "1680", seen: () => state.seen, interruptions: () => state.interruptions,
    programs: () => state.programs(), listen: f => { frame = f; }, hold: on => { state.held = on; },
    graphics: () => state.away === "full" ? (room.spot?.id === "road" ? 31 : 22) : state.away === "reflections" ? 10 : 18,
    load: () => state.defer && state.away !== "full" ? { end: () => new Promise(() => {}) } : undefined,
  };
  const room: CostRoom & { spot?:CostSpot } = {
    map:"guard", lend: on => { state.lent = on; }, inPlace: () => state.inPlace(), choices: () => "a", whole: () => true,
    lamps: () => "finished", ready: () => room.spot?.id !== state.dark, away: p => { state.away = p; },
    parts: () => {
      const s = room.spot!;
      visits.push(s.id);
      const at = group.worldToLocal(camera.getWorldPosition(new Vector3())), d = camera.getWorldDirection(new Vector3());
      expect(at.x).toBeCloseTo(s.x); expect(at.y).toBeCloseTo(s.y + 1.6); expect(at.z).toBeCloseTo(s.z);
      expect(Math.atan2(-d.x,-d.z)*180/Math.PI).toBeCloseTo(s.yaw);
      expect(scene.children).toHaveLength(2);
      return state.noParts ? [] : [...s.parts];
    },
  };
  const costs = new RoomCosts(kit as never, forge as never, room, () => false, page, realPace ? undefined : () => ({ settleMs:200,countMs:1100,warmMs:200 }));
  const tour = costs.attachTour(room as GuardCosts);
  const saved = () => [rig.position.toArray(), rig.quaternion.toArray(), camera.quaternion.toArray(), forge.groundOffset,
    group.position.y, state.lent, state.held, state.away, !!forge.standingTest, !!frame, scene.children.length, storage.get("forge:room-costs")];
  const before = saved();
  const until = async (so: () => boolean) => {
    for (let i=0; i<12000; i++) {
      if (so()) return;
      vi.advanceTimersByTime(1000 / fps);
      await Promise.resolve();
      forge.standingTest?.();
      frame?.(performance.now(),320,70000,6);
      await Promise.resolve(); await Promise.resolve();
    }
    throw Error("Did not reach the expected phase at " + visits.at(-1));
  };
  const phase = () => (costs.run as unknown as { phase?:string })?.phase;
  return { state, visits, sent, costs, tour, until, phase, restored: () => expect(saved()).toEqual(before), camera, kit, forge, page };
}

it("places Compare softer edges beside X10 and keeps both tests exclusive even while moving", async () => {
  const {kit, forge} = stage(true);
  const rows: { id:string; section:string; hidden?:()=>boolean; act():void }[] = [];
  const listener = { addEventListener() {}, removeEventListener() {} };
  Object.assign(document, listener);
  vi.stubGlobal("addEventListener", listener.addEventListener);
  vi.stubGlobal("removeEventListener", listener.removeEventListener);
  Object.assign(kit.controls, { add: (...items: typeof rows) => rows.push(...items) });
  Object.assign(kit, { editorXR: () => ({ getSession: () => null }) });
  Object.assign(forge, {
    blockout: {coatings:{shade:{rooms:{},contacts:{}}}}, frameBudget:{hold(){},release(){}}, testClock:{gpu:{stop(){}}},
  });
  const stop = () => ({ setup:{}, comes:{}, timing:false }) as never;
  const costs = guardCosts(kit as never, forge as never, stop(), stop(), "?tour=guard");
  const travel = rows.filter(r=>r.section==="travel");
  const tour = travel.find(r=>r.id==="fg-x10-speed")!, edges = travel.find(r=>r.id==="fg-softer")!;
  expect(edges).toBeDefined();
  expect(edges.hidden?.()).toBe(true);
  vi.stubGlobal("nswp", { can:()=>true, testSofterEdges:()=>true, gpuTime:async()=>null });
  expect(edges.hidden?.()).toBe(false);
  expect(travel.filter(r => !r.id.endsWith("-how") && !r.id.endsWith("-goes")).slice(-2)).toEqual([tour, edges]);
  tour.act();
  expect(costs.tour!.running).toBe(true);
  expect(edges.hidden?.()).toBe(true);
  edges.act();
  expect(forge.group.userData.softer.running).toBe(false);
  costs.tour!.stop(); await costs.tour!.done;
  edges.act();
  expect(forge.group.userData.softer.running).toBe(true);
  expect(tour.hidden?.()).toBe(true);
  expect(costs.tour!.start()).toBeUndefined();
  edges.act();
  expect(tour.hidden?.()).toBe(false);
});

it("visits nine places with one press, repeats a spoiled turn and sends separate balanced v16 runs", async () => {
  const s = stage(true);
  s.tour.rows().find(r => r.id === "fg-x10-speed")!.act();
  await s.until(() => s.phase() === "count" && s.state.away === "evening");
  s.state.seen = false; s.state.interruptions++;
  await s.until(() => s.phase() === "away");
  s.state.seen = true;
  await s.until(() => !s.tour.running);
  await s.tour.done;
  s.restored();
  expect(s.visits).toEqual(x10.map(s => s.id));
  expect(s.tour.list).toHaveLength(9);
  expect(s.tour.slowest).toContain("Road");
  expect(s.tour.list[5]?.line).toContain("Water reflections");
  expect(s.sent).toHaveLength(18);
  expect(new Set(s.sent.map(b => b.run)).size).toBe(9);
  let time = 2000;
  for (const [i,spot] of x10.entries()) {
    const expected = ["full", ...spot.parts, "full", ...[...spot.parts].reverse(), "full"];
    const r = s.tour.list[i]!;
    time += lasts(expected.length,spot.parts.length+2);
    expect(r.turns.map(t => t.name)).toEqual(expected);
    expect(r.gpu).toBe(spot.id === "road" ? 31 : 22);
    expect(r.fps).toBeCloseTo(10);
    const [a,b] = s.sent.slice(2*i,2*i+2);
    expect(a).toMatchObject({ v:16, map:"x10-"+spot.id, first:0, planned:expected.length, lamps:"finished" });
    expect(b).toMatchObject({ map:a.map, run:a.run, first:a.turns.length, planned:expected.length });
    expect([...a.turns,...b.turns].map(t => t[0])).toEqual(expected);
    for (const key of ["x","y","z","yaw"]) expect(a).not.toHaveProperty(key);
  }
  expect(time).toBeLessThan(540000);
  expect(s.kit.controls.signal).toHaveBeenCalledWith("show:x10-speed-tour");
});

const paused = "Paused: put the headset on";
function expectPaused(s: ReturnType<typeof stage>) {
  expect(s.tour.running).toBe(true);
  expect(s.kit.controls.say).toHaveBeenLastCalledWith(paused);
  const label = s.tour.rows().find(r => r.id === "fg-x10-speed")!.label;
  expect(typeof label === "function" && label()).toContain(paused);
}

it("waits through repeated dozes in one corridor turn, with the same plan, earlier turns and piece offsets", async () => {
  const s = stage(true, 15, true);
  s.tour.start();
  await s.until(() => s.tour.spot?.id === "corridor" && s.costs.run?.at === 6 && s.phase() === "count");
  const run = s.costs.run!, before = [...run.turns], sent = [...s.sent];
  expect(sent).toHaveLength(3);
  for (let i = 0; i < 2; ++i) {
    s.state.seen = false; ++s.state.interruptions;
    vi.advanceTimersByTime(800_000);
    expectPaused(s);
    expect(s.state.away).toBe("full");
    s.state.seen = true; ++s.state.interruptions;
    await s.until(() => s.phase() === "count");
    expect(s.costs.run).toBe(run);
    expect(run.turns).toEqual(before);
    expect(s.state.away).toBe(run.order[6]);
    expect(s.sent).toEqual(sent);
  }
  await s.until(() => !s.tour.running);
  await s.tour.done;
  expect(s.visits).toEqual(x10.map(s=>s.id));
  expect(s.tour.list).toHaveLength(9);
  expect(s.sent).toHaveLength(18);
  expect(s.sent[3]).toMatchObject({map:"x10-corridor", run:sent[2].run, planned:9, first:5});
  expect(s.tour.list[1]!.turns.every(t=>t.longestMs < 100)).toBe(true);
  s.restored();
});

it("does not blame repeated interrupted samples on a changing room", async () => {
  const s = stage(true, 15, true);
  s.tour.start();
  await s.until(() => s.costs.run?.at === 7 && s.phase() === "count");
  const run = s.costs.run!;
  for (let i = 0; i < 6; ++i) {
    const start = performance.now();
    await s.until(() => performance.now() - start >= 4000);
    s.state.seen = false;
    await s.until(() => s.phase() === "away");
    s.state.seen = true;
    await s.until(() => s.phase() === "count" || !run.running);
    expect(run.running).toBe(true);
    expect(run.at).toBe(7);
  }
  await s.until(() => s.tour.list.length === 1);
  expect(s.tour.list[0]!.turns).toHaveLength(11);
  s.tour.stop(); await s.tour.done; s.restored();
});

it.each(["warm","settle","count","read"])("detects missing frames in %s with no visibility event, and resumes only on a picture", async phase => {
  const s = stage(true, 15, true);
  s.state.defer = phase === "read";
  s.tour.start();
  await s.until(() => s.phase() === phase);
  const run = s.costs.run!, at = run.at;
  vi.advanceTimersByTime(70_000);
  expectPaused(s);
  expect(s.phase()).toBe("away");
  s.state.defer = false;
  await s.until(() => s.phase() === "count");
  expect(run.at).toBe(at);
  await s.until(() => s.tour.list.length === 1);
  expect(s.tour.list[0]!.turns).toHaveLength(11);
  expect(s.tour.list[0]!.line).not.toContain("still changing");
  s.tour.stop(); await s.tour.done; s.restored();
});

it("freezes the remaining patience when both frames and timers sleep, even across XR exit and reentry", async () => {
  const s = stage(true, 15, true);
  s.state.dark = "desk";
  s.tour.start();
  await s.until(() => s.phase() === "warm");
  const start = performance.now();
  await s.until(() => performance.now() - start >= 20_000);
  vi.clearAllTimers(); // This browser freezes the watchdog too.
  vi.advanceTimersByTime(900_000);
  await s.until(() => s.phase() === "away");
  expectPaused(s);
  s.page.inXR = () => false;
  const flat = performance.now();
  await s.until(() => performance.now() - flat > 10_000);
  expectPaused(s);
  s.page.inXR = () => true;
  const back = performance.now();
  await s.until(() => s.phase() === "count");
  expect(performance.now() - back).toBeGreaterThan(4900);
  expect(performance.now() - back).toBeLessThan(6500);
  s.tour.stop(); await s.tour.done; s.restored();
});

it("does not move or begin measuring in a sleeping headset and still lets Stop give back the rig", async () => {
  const s = stage(true, 15);
  const from = s.camera.parent!.position.clone();
  s.tour.start();
  s.state.seen = false;
  vi.advanceTimersByTime(1200); await Promise.resolve();
  expect(s.camera.parent!.position).toEqual(from);
  expect(s.visits).toEqual([]);
  expectPaused(s);
  s.state.seen = true;
  await s.until(() => s.tour.list.length === 1);
  s.state.seen = false;
  vi.advanceTimersByTime(800_000);
  expectPaused(s);
  s.tour.stop(); await s.tour.done; s.restored();
});

it.each(["dark","warm","settle","count","read","away","home"])("Stop during %s restores every borrowed value and cancels late work", async phase => {
  const s = stage(), done = s.tour.start();
  if (phase === "dark") vi.advanceTimersByTime(100);
  else if (phase === "home") await s.until(() => !s.tour.spot);
  else {
    if (phase === "read") s.state.defer = true;
    if (phase === "away") { await s.until(() => s.phase() === "count"); s.state.seen = false; }
    await s.until(() => s.phase() === phase && (phase === "away" || s.state.away !== "full"));
  }
  s.tour.stop(); s.restored();
  vi.advanceTimersByTime(1000);
  await done;
  s.restored();
});

it("continues at the interrupted spot and still measures a room with unfinished light", async () => {
  const s = stage();
  s.tour.start();
  await s.until(() => s.visits.length === 2 && s.phase() === "count");
  s.tour.stop();
  await s.tour.done; s.restored();
  s.state.dark = "lab";
  s.tour.start();
  await s.until(() => !s.tour.running);
  await s.tour.done;
  expect(s.visits).toEqual(["desk","corridor", ...x10.slice(1).map(p=>p.id)]);
  expect(s.tour.list[3]!.turns.map(t => t.name)).toEqual(["full","close-up","small-pieces","full"]);
  expect(s.tour.list[3]!.line).toMatch(/Lab.*still changing/);
  expect(s.tour.list).toHaveLength(9);
  expect(s.sent).toEqual([]);
  s.restored();
});

it("at 15 fps bounds slow preparation, late shaders and repeated replacements, keeping the closed corridor", async () => {
  const s = stage(true, 15, true), current = () => s.tour.spot?.id;
  const churn = () => current() === "yard" || current() === "corridor" && (s.costs.run?.at ?? 0) >= 5;
  s.state.programs = () => churn() ? 140 + Math.floor(performance.now()/450) % 2 : 140;
  s.state.inPlace = () => current() !== "road";
  s.state.dark = "plant";
  s.tour.start();
  await s.until(() => current() === "plant" && s.phase() === "warm");
  const start = performance.now();
  await s.until(() => current() === "plant" && s.phase() === "count");
  expect(performance.now() - start).toBeLessThan(26_300);
  s.state.dark = "flooded";
  await s.until(() => !s.tour.running);
  await s.tour.done;
  expect(s.tour.list).toHaveLength(9);
  for (const r of s.tour.list) {
    const id = r.spot.id, pieces = s.sent.filter(p => p.map === "x10-" + id);
    expect(r.fps).toBeCloseTo(15, 0);
    if (["plant","flooded","yard","road","corridor"].includes(id)) {
      expect(r.line).toContain("still changing");
      expect(pieces).toHaveLength(1);
      expect(pieces[0]).toMatchObject({ v:16, first:0, planned:id === "corridor" ? 9 : 4 });
      expect(pieces[0]).not.toHaveProperty("stillChanging");
      expect(r.turns.map(t => t.name)).toEqual(id === "corridor" ? ["full","close-up","small-pieces","marks","full"] :
        ["full", ...r.spot.parts.slice(0,2), "full"]);
      expect(pieces[0].turns.map((t: unknown[]) => t[0])).toEqual(r.turns.map(t => t.name));
    }
  }
  s.restored();
});

it("at 15 fps retiring old programs alone does not restart a turn", async () => {
  const s = stage(true, 15, true);
  s.state.programs = () => 200 - Math.floor(performance.now() / 2000);
  s.tour.start();
  await s.until(() => s.tour.list.length > 0);
  expect(s.tour.list[0]!.turns).toHaveLength(11);
  expect(performance.now()).toBeLessThan(76_000);
  s.tour.stop();
  await s.tour.done;
  s.restored();
});

it("pauses on the same spot if the world closes during a move", async () => {
  const s = stage(true, 15);
  s.tour.start();
  s.forge.ready = false;
  await s.until(() => !s.tour.running);
  await s.tour.done;
  expect(s.tour.spot?.id).toBe("desk");
  expect(s.tour.list).toHaveLength(0);
  s.restored();
});

it("doesn't lose a stop when the meshes haven't arrived at the end of the move", async () => {
  const s = stage(true, 15);
  s.state.noParts = true;
  s.tour.start();
  await s.until(() => s.tour.list.length > 0);
  expect(s.tour.list[0]!.turns.map(t => t.name)).toEqual(["full","furniture","close-up","full"]);
  expect(s.tour.list[0]!.line).toMatch(/still changing.*parts/);
  expect(s.sent[0]).toMatchObject({v:16, first:0, planned:4});
  s.tour.stop();
  await s.tour.done;
  s.restored();
});

it("shortens around the two costliest observed parts and retries headset loss separately", async () => {
  const s = stage(true, 15);
  s.tour.start();
  await s.until(() => s.costs.run?.at === 4);
  const run = s.costs.run!;
  // The original order includes evening before furniture.
  run.turns[2]!.gpuMs = 21;
  run.turns[3]!.gpuMs = 12;
  s.state.inPlace = () => false;
  await s.until(() => run.order.length === 4 && s.phase() === "count" && s.state.away === "furniture");
  s.state.seen = false; s.state.interruptions++;
  await s.until(() => s.phase() === "away");
  expect(s.state.away).toBe("full");
  s.state.seen = true;
  await s.until(() => s.tour.list.length > 0);
  expect(s.sent).toHaveLength(1);
  expect(s.sent[0].turns.map((t: unknown[]) => t[0])).toEqual(["full","furniture","close-up","full"]);
  expect(s.tour.list[0]!.line).toMatch(/still changing.*objects/);
  s.tour.stop();
  await s.tour.done;
  s.restored();
});

it("keeps a closed piece on Stop and replaces its row in place when continued", async () => {
  const s = stage(true, 15);
  s.tour.start();
  await s.until(() => s.costs.run?.at === 7);
  s.tour.stop(); await s.tour.done;
  expect(s.tour.list[0]!.turns).toHaveLength(6);
  expect(s.tour.list[0]!.line).toContain("Stopped");
  s.tour.start();
  await s.until(() => s.tour.spot?.id === "corridor");
  expect(s.tour.list).toHaveLength(1);
  expect(s.tour.list[0]!.turns).toHaveLength(11);
  s.tour.stop(); await s.tour.done;
  s.restored();
});

it("keeps the sent plan and first offsets if a short pass follows a dark control", async () => {
  const s = stage(true, 15);
  s.tour.start();
  await s.until(() => s.phase() === "warm");
  // The X10 page inserts this control after the first very slow full view.
  const run = s.costs.run!;
  run.order.splice(1, 0, "nothing", "full");
  await s.until(() => run.at === 3);
  s.state.dark = "desk";
  await s.until(() => s.tour.list.length > 0);
  const [a,b] = s.sent;
  expect(a).toMatchObject({ first:0, planned:13 });
  expect(b).toMatchObject({ run:a.run, first:3, planned:13 });
  expect([...a.turns,...b.turns].map(t=>t[0])).toEqual(["full","nothing","full","furniture","close-up","full"]);
  expect(s.tour.list[0]!.turns).toHaveLength(6);
  s.tour.stop(); await s.tour.done;
  s.restored();
});

it("calls the spot with the most graphics work the slowest where the display holds several at one rate", () => {
  const s = stage(), spot = (id: string) => x10.find(q => q.id === id)!;
  s.tour.list.push({ spot: spot("control"), line: "", fps: 30.1, gpu: 7.7, turns: [] }, { spot: spot("mountain"), line: "", fps: 30.2, gpu: 11.6, turns: [] }, { spot: spot("lab"), line: "", fps: 36, gpu: 20, turns: [] });
  expect(s.tour.slowest).toBe("The slowest spot was Mountain from the road.");
});

it("sends the guard room's own tests under X10's name, never under the old room's", async () => {
  const { guardMap } = await import("../src/x10-spots.js"), { roomCosts } = await import("../src/room-costs-body.js");
  expect(guardMap).toBe("x10-desk");
  const turn = (name: string) => ({ name, frames: 360, seconds: 5, longestMs: 20, gpuMs: 12, MHz: 500, readings: 5, cpuMs: 6, draws: 100, triangles: 1e5, programs: 40 }) as never;
  const head = { run: "a".repeat(32), planned: 3, map: guardMap, whole: true, lamps: "finished", picture: { width: 1680, height: 1760, samples: 4, route: "projection", backend: null }, overlap: false, ran: {}, session: "xr", hz: 72 } as never;
  expect(roomCosts(head, 0, [turn("full"), turn("window-light"), turn("full")])?.map).toBe("x10-desk");
});

it("X10 only measures the bare control room, resumes after headset removal and closes one v16 piece",async()=>{
  vi.stubGlobal("__x10Try",true);
  const s=stage(true,9,true);
  const rows=s.tour.rows();
  const row=rows.find(r=>r.id==="fg-x10-bare");
  expect(row).toBeDefined();
  expect(rows.find(r=>r.id==="fg-x10-bare-how")?.label).toContain("The room turns gray for a few seconds at a time. That is the test.");
  row!.act();
  await s.until(()=>s.phase()==="count" && s.state.away==="plain");
  s.state.seen=false;s.state.interruptions++;
  await s.until(()=>!!s.tour.clock?.paused);
  expect(s.state.away).toBe("full");
  s.state.seen=true;
  await s.until(()=>!s.tour.running);
  s.restored();
  const expected=["full","plain","side-pictures","walls-once","walls-once","side-pictures","plain","full"];
  expect(s.costs.run!.turns.map(t=>t.name)).toEqual(expected);
  expect(s.costs.run!.turns.every(t=>t.seconds>=6)).toBe(true);
  expect(s.sent).toHaveLength(1);
  expect(s.sent[0]).toMatchObject({map:"x10-control",planned:8,v:16});
  expect(s.sent[0].turns.map((t:any)=>t[0])).toEqual(expected);
  expect(s.tour.spots).toHaveLength(9);
});

it("never offers the gray comparison on the regular page",()=>{
  vi.stubGlobal("__x10Try",false);
  expect(stage(true).tour.rows().some(r=>r.id==="fg-x10-bare")).toBe(false);
});

it("discards the entire bare run on a new program after warm-up", async()=>{
  vi.stubGlobal("__x10Try",true);
  const s=stage(true);
  s.tour.rows().find(r=>r.id==="fg-x10-bare")!.act();
  await s.until(()=>s.phase()==="count" && s.state.away==="plain");
  s.state.programs=()=>42;
  await s.until(()=>!s.tour.running);
  s.restored();
  expect(s.sent).toEqual([]);
  expect(s.tour.list).toEqual([]);
});
