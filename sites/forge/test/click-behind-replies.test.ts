// A character's replies are up and a sign stands right under the dot: a click says the reply (the kit's `addTalk`) and
// leaves the sign alone. The Forge hears presses on the window itself (`listenDesk`), beside the kit, so it asks
// `repliesUp()`. The real Forge, its real sign and the kit's real talk, without a screen.
import { afterEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { addTalk, CLICK_AFTER_MS, repliesUp } from "nswp-sdk/three";
import { createControls } from "nswp-sdk/ui";
import { memoryStore } from "nswp-sdk/dialogue";
import { Forge } from "../src/forge.js";
import { defaults, type Sign } from "../src/signs.js";
import { studio } from "../src/voxel/studio.js";
import { normalize } from "../src/voxel/recipe.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";
import { memory } from "./device-memory.js";

class Answering {
  onmessage!: (event: { data: MeshAnswer }) => void;
  terminate() {}
  postMessage({ job, keys }: MeshJob) {
    // Told to give back what it keeps: no answer comes to that.
    if (!keys) return;
    const points = new Float32Array([0, 0, 0, 0, 0, 1, 1, 0, 0]);
    for (const key of keys) queueMicrotask(() => this.onmessage({ data: { job, key, fieldMs: 0, meshMs: 0, digest: null,
      mesh: { positions: points.slice(), normals: points.slice(), wear: new Uint8Array(3), paint: new Uint8Array(24), worn: false, indices: new Uint32Array([0, 1, 2]) } } }));
  }
}
const away: (() => void)[] = [];
afterEach(() => { away.splice(0).forEach((stop) => stop()); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const PRESS = ["pointerdown", "mousedown", "pointerup", "mouseup", "click"];

async function world(sign: Partial<Sign>, talkHearsFirst = false) {
  // The window's own listeners, in the order they were made, kept from the rest by nothing but themselves.
  const heard = new Map<string, Set<(e: unknown) => void>>();
  const listen = (type: string, fn: (e: unknown) => void) => void (heard.get(type) ?? heard.set(type, new Set()).get(type)!).add(fn);
  const forget = (type: string, fn: (e: unknown) => void) => void heard.get(type)?.delete(fn);
  const pen: object = new Proxy({}, { get: (_, k) => (k === "measureText" ? () => ({ width: 10 }) : () => pen), set: () => true });
  const page = { baseURI: "https://forge.test/", pointerLockElement: null as unknown, querySelector: () => null, addEventListener() {}, removeEventListener() {},
    createElement: () => ({ width: 1, height: 1, style: {}, dataset: {}, classList: { toggle() {}, add() {}, remove() {} }, getContext: () => pen, setAttribute() {}, append() {}, remove() {}, addEventListener() {} }),
    body: { append() {} } };
  vi.stubGlobal("Worker", Answering);
  vi.stubGlobal("document", page);
  vi.stubGlobal("window", { addEventListener: listen, removeEventListener: forget });
  vi.stubGlobal("addEventListener", listen);
  vi.stubGlobal("removeEventListener", forget);
  vi.stubGlobal("localStorage", memory().store);
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {} }));
  let t = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => t);

  const scene = new THREE.Scene(), controls = createControls({ title: "Forge" });
  const kit = { scene, head: new THREE.Vector3(), editView: (c: () => void) => c(), sign: () => new THREE.Sprite(), controls, sound() {}, note() {} };
  const f = new Forge(kit as never, normalize({ seed: 7, terrain: { heightMm: 0 },
    studio: { ...studio(), signs: [{ ...defaults, id: "addecaf00301", y: 5000, action: "toggle", channel: 3, ...sign }] } }));
  await f.build();
  const canvas = { tagName: "CANVAS", getBoundingClientRect: () => ({ left: 0, top: 0, width: 900, height: 600 }), setPointerCapture() {} };
  const camera = new THREE.PerspectiveCamera(70, 1.5, 0.05, 100);
  scene.add(camera);
  Object.assign(f, { renderer: { domElement: canvas, xr: { isPresenting: false } }, camera, published: true });
  f.displays.play(true);
  scene.updateMatrixWorld(true);
  // Stood a metre in front of the sign, looking straight at it: it is what a click would use.
  const board = (f.displays as unknown as { targets: THREE.Object3D[] }).targets[0]!;
  const at = board.getWorldPosition(new THREE.Vector3());
  camera.position.copy(at).add(new THREE.Vector3(0, 0, 1).applyQuaternion(board.getWorldQuaternion(new THREE.Quaternion())));
  camera.lookAt(at);
  scene.updateMatrixWorld(true);
  f.displays.update(f.group.worldToLocal(camera.position.clone()), camera);

  const who = new THREE.Object3D();
  who.position.copy(at);
  scene.add(who);
  if (!talkHearsFirst) f.listenDesk();
  const said: string[] = [];
  const talk = addTalk(controls, { who, name: "Mira", camera, parent: scene, presenting: () => false, frameReplies: true,
    conversation: { id: "mira", speaker: "Mira", start: "hello", nodes: { hello: { says: "Hello.", options: [{ say: "Which way?", to: "way" }] }, way: { says: "North.", options: [{ say: "Thanks.", to: "hello" }] } } },
    host: { world: "forge", visitor: "me", store: memoryStore(), say: (line: string) => said.push(line) } });
  away.push(() => talk.dispose());
  if (talkHearsFirst) f.listenDesk();
  controls.setMoving("intense");
  await Promise.resolve();
  await Promise.resolve();
  const send = (type: string, pointerType = "mouse") => {
    const e = { type, button: 0, pointerId: 1, pointerType, clientX: 450, clientY: 300, target: canvas, stopPropagation() {}, stopImmediatePropagation() {}, preventDefault() {}, composedPath: () => [canvas] };
    for (const fn of [...(heard.get(type) ?? [])]) fn(e);
  };
  return { f, talk, said, controls, send, click: () => PRESS.forEach((type) => send(type)),
    lock: (on: boolean) => void (page.pointerLockElement = on ? canvas : null), later: (ms: number) => void (t += ms),
    lever: () => f.displays.signals.active(3), open: () => { talk.open(); scene.updateMatrixWorld(true); talk.update(0); scene.updateMatrixWorld(true); } };
}

for (const first of [false, true])
  it(`a click says the reply and leaves the sign behind it alone, ${first ? "the talk" : "the Forge"} hearing it first`, async () => {
    const w = await world({}, first);
    w.lock(true);
    // With no replies up the same click works the sign: it is there, under the dot and in reach.
    w.click();
    expect(w.lever()).toBe(true);
    // The click was the sign's: it doesn't look closer as well (`leftFree`).
    expect(w.f.pressMeant).toBe(true);
    w.click();
    expect(w.lever()).toBe(false);
    w.open();
    expect(repliesUp()).toBe(true);
    // Too soon to say one: still not the sign's.
    w.click();
    expect([w.said, w.lever()]).toEqual([["Hello."], false]);
    w.later(CLICK_AFTER_MS);
    w.click();
    expect([w.said, w.lever()]).toEqual([["Hello.", "North."], false]);
    // Goodbye: the press that closes the talk isn't the sign's either, and the next one is.
    w.later(CLICK_AFTER_MS);
    w.talk.aim("line:1");
    w.click();
    expect([w.talk.isOpen, w.lever()]).toEqual([false, false]);
    w.click();
    expect(w.lever()).toBe(true);
  });

it("a finger still holds a sign on a phone while a talk stands open", async () => {
  const w = await world({ hold: true });
  w.controls.setMoving("touch");
  w.open();
  expect(repliesUp()).toBe(false);
  w.send("pointerdown", "touch");
  expect(w.lever()).toBe(true);
  w.send("pointerup", "touch");
  expect(w.lever()).toBe(false);
});
