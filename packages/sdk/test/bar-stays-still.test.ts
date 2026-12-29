// The bar's keys keep their place and their number while the room is changed, whoever began it (room-controls.ts,
// `joining`; presence.ts, `joining`): the page taking somebody to another room, Join pressed, the kit joining again. The
// presence and the menu are the real ones; the room's TURN servers are the stand-in that decides how long a join takes.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { headsetBar, layBar } from "../src/menu-drawing.js";
import { createPresence, type Presence } from "../src/presence.js";
import { addRoomControls } from "../src/room-controls.js";
import { RoomSession } from "../src/room.js";
import { createControls, type Controls } from "../src/ui/model.js";

const OPEN = { open: true };
let takes = 0;
let fails = false;
let p: Presence;
let c: Controls;
let kit: ReturnType<typeof addRoomControls>;
let said: string[] = [];
let vr = 0;
/** Every bar there was, as each change was told: which key stands where, by which number, and where in a headset. */
let bars: string[] = [];
const bar = () => {
  const view = c.view();
  const laid = layBar(headsetBar(view), { measure: (t) => t.length * 5 });
  return JSON.stringify([view.hotbar.map((i) => [i.key, i.id]), laid.width, laid.keys.map((k) => [k.id, k.x, k.w])]);
};
const ids = () => c.view().hotbar.map((i) => i.id);
const key = (id: string) => c.view().hotbar.find((i) => i.id === id)!;
const WHOLE = ["home", "room-join", "room-mic", "vr", "room-chat"];
const WITHOUT = ["home", "room-join", "vr"];

beforeEach(() => {
  vi.useFakeTimers();
  takes = 1000;
  fails = false;
  said = [];
  bars = [];
  vr = 0;
  vi.stubGlobal("location", { origin: "https://world.example", href: "https://world.example/", pathname: "/", search: "", hash: "", hostname: "world.example" });
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
  vi.stubGlobal("fetch", undefined);
  vi.stubGlobal("RTCPeerConnection", class {});
  vi.stubGlobal("WebSocket", class { close() {} });
  vi.spyOn(THREE.AudioContext, "getContext").mockReturnValue({ state: "running", resume: async () => {}, createGain: () => ({ connect() {} }) } as unknown as AudioContext);
  vi.spyOn(RoomSession.prototype, "askForIce").mockImplementation(() => new Promise<void>((done, no) => void setTimeout(() => (fails ? no(new Error("no way in")) : done()), takes)));
  c = createControls({ title: "A world" });
  c.onSay((t) => said.push(t));
  p = createPresence({
    scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), rig: new THREE.Group(),
    renderer: { xr: { isPresenting: false, getSession: () => null } }, controllers: [],
    onChange: () => (kit?.refresh(), void bars.push(bar())),
  } as unknown as Parameters<typeof createPresence>[0]);
  c.add({ id: "home", section: "travel", label: "Home", icon: "home", hotbar: true, act: () => {} });
  c.add({ id: "vr", section: "travel", label: "Enter VR", icon: "headset", hotbar: true, act: () => void vr++ });
  kit = addRoomControls(c, p, { arrive: "asked" });
});
afterEach(() => {
  p.leave();
  kit = undefined as never;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** Goes on for `ms`, looking at the bar every 100 ms besides at every change. */
const pass = async (ms: number) => {
  for (let i = 0; i < ms; i += 100) {
    await vi.advanceTimersByTimeAsync(100);
    bars.push(bar());
  }
};
const inRoom = async () => {
  c.run("room-join");
  await pass(1500);
  expect(p.session).not.toBeNull();
  expect(ids()).toEqual(WHOLE);
  bars = [bar()];
};
const oneBar = () => new Set(bars).size;

describe("the bar's keys while a room is joined", () => {
  it("stay where they are when the page goes from one room to another", async () => {
    await inRoom();
    void p.join("other", OPEN);
    expect(p.joining).toBe(true);
    await pass(500);
    expect(p.session).toBeNull();
    expect([key("room-mic").faint, key("room-chat").faint, key("room-join").faint, key("vr").faint]).toEqual([true, true, true, false]);
    expect(key("room-join").short).toBe("Joining…");
    await pass(1000);
    expect(p.session?.name).toBe("other");
    expect(p.joining).toBe(false);
    expect([key("room-mic").faint, key("room-chat").faint, key("room-join").faint]).toEqual([false, false, false]);
    expect(bars.length).toBeGreaterThan(15);
    expect(oneBar()).toBe(1);
  });

  it("stay for a join that takes ten seconds, at every moment of it", async () => {
    await inRoom();
    takes = 10_000;
    void p.join("other", OPEN);
    await pass(9_900);
    expect(p.session).toBeNull();
    expect(ids()).toEqual(WHOLE);
    await pass(300);
    expect(p.session?.name).toBe("other");
    expect(oneBar()).toBe(1);
  });

  it("stay when the kit begins the join, from the press on Join", async () => {
    c.run("room-join");
    await vi.advanceTimersByTimeAsync(0);
    expect(ids()).toEqual(WHOLE);
    bars = [bar()];
    await pass(1500);
    expect(p.session).not.toBeNull();
    expect(oneBar()).toBe(1);
  });

  it("stay until a join has failed, and only then change", async () => {
    await inRoom();
    [fails, takes] = [true, 10_000];
    let failed = false;
    void p.join("other", OPEN).catch(() => void (failed = true));
    await pass(9_900);
    expect([failed, p.joining]).toEqual([false, true]);
    expect(ids()).toEqual(WHOLE);
    expect(oneBar()).toBe(1);
    bars = [];
    await vi.advanceTimersByTimeAsync(200);
    expect(failed).toBe(true);
    expect(p.joining).toBe(false);
    expect(ids()).toEqual(WITHOUT);
    // The page was told of it, and the bar changed the once.
    expect(bars).toEqual([bar()]);
    expect(key("room-join").short).toBe("Join room");
  });

  it("stay when one join takes another's place, and go when they leave on the way", async () => {
    await inRoom();
    void p.join("other", OPEN);
    await pass(500);
    void p.join("third", OPEN);
    await pass(700);
    // The first would be done by now: it is not the one that counts.
    expect([p.session, p.joining]).toEqual([null, true]);
    await pass(500);
    expect(p.session?.name).toBe("third");
    expect(oneBar()).toBe(1);
    void p.join("other", OPEN);
    await pass(200);
    p.leave();
    expect(p.joining).toBe(false);
    expect(ids()).toEqual(WITHOUT);
    await pass(1500);
    expect(p.session).toBeNull();
    expect(ids()).toEqual(WITHOUT);
  });

  it("say so when pressed on the way, and start nothing", async () => {
    await inRoom();
    void p.join("other", OPEN);
    await pass(300);
    const join = vi.spyOn(p, "join");
    const mic = vi.spyOn(p, "setMicrophone");
    said = [];
    for (const id of ["room-mic", "room-chat", "room-join"]) c.run(id);
    await vi.advanceTimersByTimeAsync(0);
    expect(said).toEqual(["Still joining the room. Your microphone can go on once you're in.", "Still joining the room. Chat opens once you're in.", "Still joining the room."]);
    expect([join.mock.calls.length, mic.mock.calls.length]).toEqual([0, 0]);
    // The number under VR is VR's all along.
    c.run(c.view().hotbar.find((i) => i.key === "4")!.id);
    await vi.advanceTimersByTimeAsync(0);
    expect(vr).toBe(1);
    await pass(1000);
    expect(p.session?.name).toBe("other");
  });
});
