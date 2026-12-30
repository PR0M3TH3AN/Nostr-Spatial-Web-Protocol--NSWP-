import { afterEach, expect, it, vi } from "vitest";
import { Group, PerspectiveCamera, Scene, Vector3 } from "three";
import { RoomCosts } from "../src/room-costs-stop.js";
import { lasts, type CostPage } from "../src/room-costs.js";
import type { CostRoom, GuardCosts } from "../src/room-costs-switches.js";
import type { Away } from "../src/room-costs-plan.js";
import { x10, type CostSpot } from "../src/x10-spots.js";
import { sharing } from "../src/share-tests.js";

vi.hoisted(() => { Object.assign(globalThis, { __x10SpeedTour: true }); });
vi.mock("nswp-sdk/three", async (real) => ({ ...(await real<object>()), runningBuild: () => "b".repeat(32) }));
vi.mock("nswp-sdk/menu", () => ({ arrivesUnseen: () => false }));
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

function stage(xr = false) {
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
  const state = { held:false, lent:false, away:"full" as Away, seen:true, interruptions:0, dark:"", defer:false };
  const visits: string[] = [];
  let frame: Parameters<CostPage["listen"]>[0];
  const page: CostPage = {
    inXR: () => xr, picture: () => "1680", seen: () => state.seen, interruptions: () => state.interruptions,
    programs: () => 41, listen: f => { frame = f; }, hold: on => { state.held = on; },
    graphics: () => state.away === "full" ? (room.spot?.id === "road" ? 31 : 22) : state.away === "reflections" ? 10 : 18,
    load: () => state.defer && state.away !== "full" ? { end: () => new Promise(() => {}) } : undefined,
  };
  const room: CostRoom & { spot?:CostSpot } = {
    map:"guard", lend: on => { state.lent = on; }, inPlace: () => true, choices: () => "a", whole: () => true,
    lamps: () => "finished", ready: () => room.spot?.id !== state.dark, away: p => { state.away = p; },
    parts: () => {
      const s = room.spot!;
      visits.push(s.id);
      const at = group.worldToLocal(camera.getWorldPosition(new Vector3())), d = camera.getWorldDirection(new Vector3());
      expect(at.x).toBeCloseTo(s.x); expect(at.y).toBeCloseTo(s.y + 1.6); expect(at.z).toBeCloseTo(s.z);
      expect(Math.atan2(-d.x,-d.z)*180/Math.PI).toBeCloseTo(s.yaw);
      expect(scene.children).toHaveLength(2);
      return [...s.parts];
    },
  };
  const costs = new RoomCosts(kit as never, forge as never, room, () => false, page, () => ({ settleMs:200,countMs:1100,warmMs:200 }));
  const tour = costs.attachTour(room as GuardCosts);
  const saved = () => [rig.position.toArray(), rig.quaternion.toArray(), camera.quaternion.toArray(), forge.groundOffset,
    group.position.y, state.lent, state.held, state.away, !!forge.standingTest, !!frame, scene.children.length, storage.get("forge:room-costs")];
  const before = saved();
  const until = async (so: () => boolean) => {
    for (let i=0; i<4000; i++) {
      if (so()) return;
      vi.advanceTimersByTime(100);
      await Promise.resolve();
      forge.standingTest?.();
      frame?.(performance.now(),320,70000,6);
      await Promise.resolve(); await Promise.resolve();
    }
    throw Error("Did not reach the expected phase at " + visits.at(-1));
  };
  const phase = () => (costs.run as unknown as { phase?:string })?.phase;
  return { state, visits, sent, costs, tour, until, phase, restored: () => expect(saved()).toEqual(before), camera, kit };
}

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

it("continues at the interrupted spot, skips a room with no light and counts no turns there", async () => {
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
  expect(s.tour.list[3]).toMatchObject({ turns: [], line: expect.stringMatching(/Lab.*Skipped.*ready/) });
  expect(s.tour.list).toHaveLength(9);
  expect(s.sent).toEqual([]);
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
