// Somebody else's lamp and what moves of what they hold, as a room tells of it (presence.ts, play.ts).
import type { Item } from "@nswp/core";
import * as THREE from "three";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createPlay } from "../src/play.js";
import { createPresence } from "../src/presence.js";
import { mayHold } from "../src/hold.js";
import { SAID_LINE } from "../src/said-line.js";
import { RoomSession } from "../src/room.js";

const canvas = () => ({ width: 0, height: 0, style: {}, getContext: () => new Proxy({}, { get: (_t, k) => (k === "measureText" ? () => ({ width: 10 }) : () => ({ addColorStop() {}, data: new Uint8ClampedArray(4) })), set: () => true }) });
const RIFLE = `37303:${"a".repeat(64)}:rifle`, TORCH = `37303:${"a".repeat(64)}:torch`, THEM = "1".padStart(64, "0");
const itemOf = (id: string) => ({ id, title: "Rifle", maker: "a".repeat(64), behaviors: ["holdable"], fits: [], sends: [], rounds: [], clips: {}, sounds: {}, plays: {}, effects: [], tints: [], does: {}, use: "anyone", guests: true, size: [0.1, 0.1, 0.5], model: { sha256: id } }) as unknown as Item;
const model = async () => {
  const m = new THREE.Group();
  m.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.5), new THREE.MeshStandardMaterial()));
  for (const name of ["flashlight", "laser"]) m.add(Object.assign(new THREE.Group(), { name }));
  return m;
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("location", { origin: "https://world.example", pathname: "/" });
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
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

const room = async () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), rig = new THREE.Group();
  rig.add(camera);
  const items = { describe: async (id: string) => itemOf(id), known: (id: string) => itemOf(id), model, sent: model, clips: () => [], marker: () => new THREE.Group(), onChange: () => {} };
  const { createHeldLamps } = await import("../src/held-lamp.js");
  const p = createPresence({ scene, camera, rig, renderer: { xr: { isPresenting: false, getSession: () => null } }, controllers: [], items, itemsRule: () => "allowed", lamps: createHeldLamps({ lights: true }) } as unknown as Parameters<typeof createPresence>[0]);
  await p.join(null);
  const session = p.session as unknown as { emit(event: string, ...args: unknown[]): void };
  const member = { pubkey: THEM, name: "Guest", color: "#88aaff", look: { mark: "", color: "#88aaff" }, recording: false };
  session.emit("member", member);
  const frame = () => {
    try { p.update(0.05); } catch { /* the rest of a frame needs a real page */ }
  };
  return { p, frame, say: async (event: "holding" | "play", words: string) => { session.emit(event, member, words); await vi.advanceTimersByTimeAsync(1); }, lit: () => p.lamps.lit(THEM) };
};

it("mutes somebody's lamp and laser with their items, and shows them as they have it then once they are unmuted", async () => {
  const r = await room();
  await r.say("holding", RIFLE), await r.say("play", "lit:lamp,laser");
  expect(r.lit()).toEqual({ lamp: true, laser: true });
  r.p.muteItems(THEM, true), r.frame();
  expect(r.lit()).toEqual({ lamp: false, laser: false });
  await vi.advanceTimersByTimeAsync(3000);
  await r.say("play", "lit:laser"), r.frame();
  expect(r.lit()).toEqual({ lamp: false, laser: false });
  r.p.muteItems(THEM, false), r.frame();
  expect(r.lit()).toEqual({ lamp: false, laser: true });
  r.p.leave();
});

it("keeps what they said is on where word of what they hold was lost and comes after it, and nothing of what they held long before", async () => {
  const r = await room();
  await r.say("play", "lit:lamp");
  await vi.advanceTimersByTimeAsync(700);
  await r.say("holding", RIFLE);
  expect(r.lit()).toEqual({ lamp: true, laser: false });
  await vi.advanceTimersByTimeAsync(5000);
  await r.say("holding", TORCH), r.frame();
  await vi.advanceTimersByTimeAsync(2000), r.frame();
  expect(r.lit()).toEqual({ lamp: false, laser: false });
  r.p.leave();
});

it("moves nothing any more of what somebody put away, nor of who left", () => {
  const scene = new THREE.Scene(), rig = new THREE.Group(), camera = new THREE.PerspectiveCamera();
  rig.add(camera), scene.add(rig);
  const item = { ...itemOf(RIFLE), rounds: [{ of: "tracer", count: 30 }], clips: { rounds: "pose#" } } as unknown as Item;
  const clips = [new THREE.AnimationClip("pose5", 0.1, [new THREE.NumberKeyframeTrack(".position[x]", [0, 0.1], [0, 1])])];
  const person = { pubkey: THEM, head: new THREE.Vector3(0, 1.6, 0), turn: new THREE.Quaternion(), body: new THREE.Object3D(), over: new THREE.Object3D(), holding: RIFLE, held: new THREE.Group() as THREE.Object3D | null };
  const play = createPlay({ scene, camera, rig, items: { known: () => item, clips: () => clips, sent: model, sound: async () => null, describe: async () => item }, rule: () => "play", me: () => "9".repeat(64), people: () => [person], itemsMuted: () => false, tell() {}, scripts: true } as unknown as Parameters<typeof createPlay>[0]);
  const moved = vi.spyOn(THREE.AnimationMixer.prototype, "update");
  const each = () => (moved.mockClear(), play.update(0.016), moved.mock.calls.length);
  for (let i = 0; i < 100; i++) (person.held = new THREE.Group()), play.heard(THEM, "did:clip,pose5");
  expect(each()).toBe(1);
  person.held = null;
  expect(each()).toBe(0);
  person.held = new THREE.Group(), play.heard(THEM, "did:clip,pose5");
  play.left(THEM);
  expect(each()).toBe(0);
});

it("asks whether a thing's code may run in no more words than a headset's line has room for", () => {
  for (const title of ["Rifle", "Dart blaster", "A very long name for a thing somebody made one day"]) {
    const asked = mayHold({ ...itemOf(RIFLE), title, script: { sha256: title, url: "" } } as unknown as Item, { rule: "allowed", scripts: true, asked: { sha: "" } });
    const said = asked.ok ? "" : asked.said.replace("Press Hold again to let it.", "Squeeze the grip again to take it.");
    expect(said).toContain("grip again");
    // Rows of 332 points in letters of 15: 42 on the narrow side, and a word less where a row ends.
    expect(said.length).toBeLessThanOrEqual(SAID_LINE.rows * 42 - 8);
  }
});
