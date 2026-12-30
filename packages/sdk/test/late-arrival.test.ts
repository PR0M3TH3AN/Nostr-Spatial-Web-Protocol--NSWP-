/**
 * Two people on one spot whose connection takes longer than the first six seconds: the one who came later is stepped
 * aside when the other is first drawn, if they have done nothing since they arrived (docs/backlog/spawn-points.md).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { createPresence } from "../src/presence.js";
import { RoomSession } from "../src/room.js";
import { ARRIVAL_STILL } from "../src/arrival-still.js";

const heard = new Map<string, Set<(e: unknown) => void>>();
const press = (name: string) => [...(heard.get(name) ?? [])].forEach((fn) => fn({}));
const listening = () => [...heard.values()].reduce((n, s) => n + s.size, 0);
const canvas = () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: (_t, k) => (k === "measureText" ? () => ({ width: 10 }) : () => ({ addColorStop() {} })), set: () => true }) });

beforeEach(() => {
  heard.clear();
  vi.useFakeTimers();
  vi.stubGlobal("location", { origin: "https://world.example", pathname: "/" });
  vi.stubGlobal("addEventListener", (name: string, fn: (e: unknown) => void) => void (heard.get(name) ?? heard.set(name, new Set()).get(name)!).add(fn));
  vi.stubGlobal("removeEventListener", (name: string, fn: (e: unknown) => void) => void heard.get(name)?.delete(fn));
  vi.stubGlobal("document", { createElement: canvas });
  vi.stubGlobal("RTCPeerConnection", class {});
  vi.stubGlobal("WebSocket", class { close() {} });
  vi.spyOn(THREE.AudioContext, "getContext").mockReturnValue({ state: "running", resume: async () => {}, createGain: () => ({ connect() {} }) } as unknown as AudioContext);
  vi.spyOn(RoomSession.prototype, "askForIce").mockResolvedValue(undefined);
  vi.spyOn(RoomSession.prototype, "start").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const places = [[0, 0], [2, 0], [4, 0]].map(([x, z]) => ({ position: [x!, 0, z!] as [number, number, number], yaw: 0 }));
type Place = { places: typeof places; canStand?: (x: number, z: number) => boolean };
const arrive = async (presenting = false, arrival: () => Place | null = () => ({ places })) => {
  const before = listening();
  const rig = new THREE.Group();
  const camera = new THREE.PerspectiveCamera();
  camera.position.y = 1.6;
  rig.add(camera);
  const pad = new THREE.Group();
  const p = createPresence({ scene: new THREE.Scene(), camera, rig, renderer: { xr: { isPresenting: presenting, getSession: () => null } }, controllers: [pad], arrival } as unknown as Parameters<typeof createPresence>[0]);
  const own = listening();
  await p.join(null);
  let n = 0;
  /** Someone's connection comes up, and they are drawn at (x, z). */
  const drawn = (x: number, z: number, joinedAfterYou = false) => {
    const session = p.session as unknown as { emit(event: string, ...args: unknown[]): void };
    const pubkey = String(++n).padStart(64, "0");
    const member = { pubkey, guest: true, name: `Guest ${n}`, color: "#88aaff", look: { mark: "", color: "#88aaff" }, recording: false, ...(joinedAfterYou ? { joinedAfterYou } : {}) };
    session.emit("member", member);
    const at = (x: number, z: number) => session.emit("pose", member, { head: { position: [x, 1.6, z], quaternion: [0, 0, 0, 1] } });
    at(x, z);
    return { goes: at };
  };
  // Only who stands where is asked: the rest of a frame needs a real page.
  const frame = (dt = 0.1) => {
    try {
      p.update(dt);
    } catch (e) {
      if (!drawFault) drawFault = e;
    }
  };
  let drawFault: unknown = null;
  const seconds = (s: number) => { for (let i = 0; i < s * 10; i++) frame(); };
  return { p, rig, camera, pad, drawn, frame, seconds, at: () => [rig.position.x, rig.position.z], left: () => listening() - own, before, fault: () => drawFault };
};

describe("someone first drawn after the first six seconds", () => {
  it("steps the one who came later aside, once, and stops listening", async () => {
    const t = await arrive();
    t.seconds(20);
    expect(t.at()).toEqual([0, 0]);
    t.drawn(0.2, 0);
    t.frame();
    expect(t.at()).toEqual([2, 0]);
    expect(t.left()).toBe(0);
    t.drawn(2, 0);
    t.frame();
    expect(t.at()).toEqual([2, 0]);
    expect(t.fault()).toBeNull();
  });

  it("knows each as they are drawn, however late, and takes a place nobody is on", async () => {
    const t = await arrive();
    t.seconds(10);
    t.drawn(2, 0);
    t.seconds(30);
    t.drawn(0, 0);
    t.frame();
    expect(t.at()).toEqual([4, 0]);
  });

  it("looks once: someone who walks up to them afterwards moves nobody", async () => {
    const t = await arrive();
    t.seconds(10);
    const other = t.drawn(3, 3);
    t.frame();
    other.goes(0.1, 0);
    t.seconds(2);
    expect(t.at()).toEqual([0, 0]);
  });

  it("never moves the one who was there first", async () => {
    const t = await arrive();
    t.seconds(10);
    t.drawn(0, 0, true);
    t.seconds(2);
    expect(t.at()).toEqual([0, 0]);
  });

  for (const [what, act] of [
    ["walked a step", (t) => (t.rig.position.x += 0.3)],
    ["turned", (t) => (t.rig.rotation.y += 0.2)],
    ["looked round", (t) => (t.camera.rotation.y += 0.2)],
    ["pressed the page", () => press("pointerdown")],
    ["pressed a key, as for the menu or the chat", () => press("keydown")],
    ["pulled a trigger", (t) => t.pad.dispatchEvent({ type: "selectstart" } as never)],
  ] as [string, (t: Awaited<ReturnType<typeof arrive>>) => void][])
    it(`leaves them alone once they have ${what}`, async () => {
      const t = await arrive();
      t.seconds(8);
      act(t);
      t.frame();
      const at = t.at();
      t.drawn(at[0]!, at[1]!);
      t.seconds(2);
      expect(t.at()).toEqual(at);
      expect(t.left()).toBe(0);
    });

  it("allows for a head that is never quite still, in a headset only", async () => {
    for (const [presenting, to] of [[true, 2], [false, 0.15]] as const) {
      const t = await arrive(presenting);
      t.seconds(8);
      t.camera.position.x = 0.15;
      t.camera.rotation.y = THREE.MathUtils.degToRad(10);
      t.frame();
      t.drawn(0, 0);
      t.frame();
      expect(t.camera.getWorldPosition(new THREE.Vector3()).x, `presenting ${presenting}`).toBeCloseTo(to);
    }
    expect(ARRIVAL_STILL.headset.metres).toBeLessThan(1);
  });

  it("listens to nothing once the room is left", async () => {
    const t = await arrive();
    expect(t.left()).toBeGreaterThan(0);
    t.p.leave();
    expect(t.left()).toBe(0);
  });
});

describe("the first six seconds, as before", () => {
  it("steps them aside though they have pressed something", async () => {
    const t = await arrive();
    t.seconds(1);
    press("keydown");
    t.seconds(2);
    t.drawn(0, 0);
    t.frame();
    expect(t.at()).toEqual([2, 0]);
  });

  it("not once they have walked off", async () => {
    const t = await arrive();
    t.rig.position.x = 1.2;
    t.frame();
    t.drawn(1.2, 0);
    t.frame();
    expect(t.at()).toEqual([1.2, 0]);
  });
});

describe("another room, on the same page", () => {
  /** A page whose place changes under them, as BitPortal's does: their own room, then Cyberspace, 100 m off. */
  const far = places.map((p) => ({ ...p, position: [p.position[0] + 100, 0, p.position[2]] as [number, number, number] }));

  it("steps them aside there too, at that place's own places", async () => {
    let here = places;
    const t = await arrive(false, () => ({ places: here }));
    t.seconds(8);
    here = far;
    t.rig.position.x = 100;
    await t.p.join("cyberspace", { open: true });
    t.drawn(100.2, 0);
    t.frame();
    expect(t.at()).toEqual([102, 0]);
  });

  it("leaves them where they are in the middle of a place: they aren't arriving", async () => {
    const t = await arrive();
    t.seconds(8);
    t.rig.position.set(30, 0, 12);
    await t.p.join("a-friends-room");
    t.drawn(30, 12);
    t.seconds(2);
    expect(t.at()).toEqual([30, 12]);
    expect(t.left()).toBe(0);
  });

  it("the same room joined again, after signing in or a lost line, is no new arrival", async () => {
    const t = await arrive();
    t.seconds(8);
    press("keydown");
    t.frame();
    await t.p.join(null);
    t.drawn(0, 0);
    t.seconds(2);
    expect(t.at()).toEqual([0, 0]);
  });

  it("a world that names no places steps them round their spot once, at the first room only", async () => {
    const t = await arrive(false, () => null);
    const at = t.at();
    expect(at).not.toEqual([0, 0]);
    await t.p.join("another");
    expect(t.at()).toEqual(at);
  });
});

it("nobody is moved to a place nobody may stand on", async () => {
  // The places of another part of the page, 600 m from where they came in.
  const off = places.map((p) => ({ ...p, position: [p.position[0] + 600, 0, p.position[2]] as [number, number, number] }));
  const t = await arrive(false, () => ({ places: off, canStand: () => false }));
  t.drawn(0.2, 0);
  t.seconds(1);
  expect(t.at()).toEqual([0, 0]);
  const some = await arrive(false, () => ({ places, canStand: (x) => x === 4 }));
  some.drawn(0.2, 0);
  some.seconds(1);
  expect(some.at()).toEqual([4, 0]);
});
