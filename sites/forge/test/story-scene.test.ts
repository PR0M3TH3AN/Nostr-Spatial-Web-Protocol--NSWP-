// A world with a scene, played: it begins as somebody comes near, its words are shown just as they were written, and a press plays it again.
import * as T from "three";
import { expect, it, vi } from "vitest";
import { StoryShow } from "../src/story-show.js";
import { StoryTips, tips } from "../src/story-tips.js";
import { StoryWords } from "../src/story-words.js";
import { IN_SCENE } from "nswp-sdk/music";
import { FIND_ARM_LINE } from "../../../packages/sdk/src/arm-up.js";
import { checked } from "../src/library.js";
import { studio } from "../src/voxel/studio.js";
import { cast, lab, MARLOW, SEVEN, speakers } from "./lab-scene.js";
import { forge } from "./particle-fixture.js";
import type { Scene } from "../src/story-data.js";

/** An element that holds words, or others that do. */
function page(e: any) {
  let own = "", rows: any[] = [];
  return Object.defineProperties(e, { append: { value: (...more: any[]) => { rows.push(...more); } }, rows: { get: () => rows.map((r) => r.textContent) }, textContent: { get: () => own + rows.map((r) => r.textContent).join(""), set: (s: string) => { own = s; rows = []; } } });
}
async function world(scenes: Scene[] = [lab], more = {}) {
  const { f } = await forge(checked({ seed: 7, terrain: { baseMm: 0, heightMm: 0 }, studio: { ...studio(), cast, scenes, speakers, ...more } })), inside = f as any, kit = inside.kit;
  const made: any[] = [], pen: object = new Proxy({}, { get: (_, k) => (k === "measureText" ? (s: string) => ({ width: 20 * s.length }) : () => pen), set: () => true });
  vi.stubGlobal("document", { body: { append() {} }, createElement: (kind: string) => { const e = page({ kind, style: {}, attributes: {} as Record<string, string>, setAttribute(k: string, v: string) { this.attributes[k] = v; }, remove() {}, getContext: () => pen }); made.push(e); return e; } });
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  const node = () => ({ connect() {}, disconnect() {}, positionX: {}, positionY: {}, positionZ: {}, gain: {} });
  Object.assign(kit, { others: () => [], audio: { context: { state: "suspended", createPanner: node, createGain: node }, voices: {}, canSpeak: () => false }, holdMusicBack: () => () => {} });
  kit.controls.means = () => ({ on() {}, done() {} });
  vi.stubGlobal("window", { addEventListener() {} });
  Object.assign((globalThis as any).document, { addEventListener() {} });
  inside.displays.prompt = { hidden: true, dataset: {}, style: {} };
  const eye = new T.Vector3(0, 1.6, -9), camera = new T.PerspectiveCamera(), show: any = inside.story;
  let playing = false;
  Object.defineProperty(f, "playing", { get: () => playing, configurable: true });
  const tick = async (seconds: number) => { for (let i = 0; i < seconds * 50; i++) {
    camera.position.copy(eye); camera.updateMatrixWorld(true);
    f.displays.update(eye, camera);
    f.mechanics.tick(0.02, eye, playing ? f.root : null, (c) => f.displays.signals.active(c), false, f.displays.signals);
    show.update(0.02, eye, camera, false);
    if (i % 25 === 0) await new Promise((r) => setTimeout(r, 0));
  } };
  const box = () => made.find((e) => e.className === "forge-story-words");
  return { f, show, eye, camera, tick, box, enter() { playing = true; f.displays.play(true); }, leave() { playing = false; f.displays.play(false); }, prompt: () => inside.displays.prompt };
}
it("begins as somebody comes near, and says it all, in words", async () => {
  const { show, eye, tick, box, enter } = await world(); enter(); await tick(2);
  await vi.waitFor(() => expect(show.shown).toBeTruthy());
  expect([show.story.busy(SEVEN), box().textContent, box().style.opacity]).toEqual([false, "", "0"]);
  eye.set(0, 1.6, 2); await tick(0.5);
  expect([show.story.busy(MARLOW), box().rows, box().style.opacity, box().attributes.role]).toEqual([true, ["Seven", "The reading is too high."], "1", "status"]);
  // It looks at Marlow's face, not at his feet.
  expect(show.part(SEVEN).look).toMatchObject({ x: 0.9, z: 4 }); expect(show.part(SEVEN).look.y).toBeGreaterThan(1.2);
  await tick(3); expect(box().rows).toEqual(["Marlow", "The reading is fine."]);
  await tick(9); expect([box().textContent, box().style.opacity, show.part(SEVEN)]).toEqual(["", "0", undefined]);
});
it("is pressed to hear it again, not while it is played, and nobody is there to press once play is over", async () => {
  const { f, show, eye, camera, tick, enter, leave, prompt } = await world([{ ...lab, when: "press" }]); enter();
  eye.set(-0.9, 1.2, 2); camera.lookAt(-0.9, 0.9, 4); await tick(0.5);
  expect([show.play.count(0), prompt().hidden, prompt().textContent]).toEqual([0, false, expect.stringContaining("Talk to Seven")]);
  expect(f.displays.activate("KeyE")).toBe(true); await tick(0.5);
  expect([show.play.count(0), prompt().hidden]).toEqual([1, true]);
  await tick(12);
  expect(prompt().hidden).toBe(false); f.displays.activate("KeyE"); await tick(0.5);
  expect(show.play.count(0)).toBe(2);
  leave(); await tick(0.1);
  expect([show.story, show.bodies, f.displays.interactive]).toEqual([undefined, [], false]);
});
it("a world without scenes, or with one that can't be played, has nothing of it", async () => {
  for (const scenes of [[], [{ ...lab, at: 77 }]] as Scene[][]) {
    vi.unstubAllGlobals();
    const { f, show, tick, enter, box } = await world(scenes); enter(); await tick(0.5);
    expect([f.mechanics.play, show.story, show.shown, box(), f.displays.interactive]).toEqual([undefined, undefined, undefined, undefined, false]);
  }
});
it("shows markup as the letters it is, and never as a page", () => {
  const made: any[] = [], drawn: string[] = [], pen = new Proxy({}, { get: (_, k) => (k === "measureText" ? (s: string) => ({ width: 20 * s.length }) : (s: string) => { if (k === "fillText") drawn.push(s); }), set: () => true });
  vi.stubGlobal("document", { createElement: () => { const e = page({ style: {}, set innerHTML(_: string) { throw Error("as a page"); }, setAttribute() {}, remove() {}, getContext: () => pen }); made.push(e); return e; } });
  const text = '<img src=x onerror="alert(1)"> & <b>no</b>', w = new StoryWords(new T.Group(), { append() {} });
  const view = { eye: { x: 0, y: 1.6, z: 0 }, forward: { x: 0, y: 0, z: -1 }, inside: true };
  w.show("<i>Seven</i>", text, view, 0.02);
  const box = made.find((e) => e.className === "forge-story-words");
  expect(box.rows).toEqual(["<i>Seven</i>", text]);
  expect(drawn.slice(0, -1).join(" ")).toBe(text); expect(drawn.at(-1)).toBe("<i>Seven</i>");
  // Worn: low ahead, and not on a page nobody sees. It hangs under a song's words, over legs, and is narrower.
  expect([w.ahead.visible, box.style.opacity]).toEqual([true, "0"]);
  expect(w.ahead.position.z).toBeCloseTo(-1.6);
  const lower = (Math.atan2(1.6 - w.ahead.position.y, 1.6) - Math.atan2(IN_SCENE.below, IN_SCENE.ahead)) * 180 / Math.PI;
  expect(lower).toBeGreaterThan(3.5); expect(lower).toBeLessThan(5.5);
  expect(w.ahead.scale.x).toBeLessThan(IN_SCENE.width);
  const count = drawn.length; w.show("<i>Seven</i>", text, { ...view, inside: false }, 0.02);
  expect([drawn.length, w.ahead.visible, box.style.opacity]).toEqual([count, false, "1"]);
  // On a phone it may take nearly the whole width, so a short line stays in one or two rows.
  expect(box.style.maxWidth).toBe("min(92vw, 760px)");
  w.dispose();
});
it("a tip waits until they are done, on the page and in a headset, and is said once then", () => {
  const says = new Set<(words: string) => void>(), said: string[] = [], line = new T.Mesh(), scene = new T.Scene(), eye = new T.PerspectiveCamera(), marks = new Set<string>();
  line.name = "nswp-said"; scene.add(line);
  vi.stubGlobal("document", { querySelector: () => ({ toggleAttribute: (name: string, on: boolean) => (on ? marks.add(name) : marks.delete(name)) }) });
  const controls = { onSay: (fn: (words: string) => void) => { says.add(fn); return () => says.delete(fn); }, say: (words: string) => { said.push(words); for (const fn of says) fn(words); } };
  let playing = true;
  const t = new StoryTips({ controls, scene } as any, (words) => words !== tips[0] || playing), seen = () => line.layers.test(eye.layers);
  // Said a moment before they begin, and one more while they talk.
  controls.say(tips[0]); t.update(0.1, false); t.update(0.1, true);
  expect([seen(), marks.has("data-forge-talking")]).toEqual([false, true]);
  controls.say("Saved."); t.update(0.1, true); expect(seen()).toBe(true);
  controls.say(tips[1]); t.update(5, true); expect(seen()).toBe(false);
  t.update(0.1, false);
  expect([said, marks.size]).toEqual([[tips[0], "Saved.", tips[1], tips[0], tips[1]], 0]);
  t.update(0.1, false); expect(seen()).toBe(true);
  // Read long ago, or of a play that is over: not again.
  said.length = 0; t.update(20, false); t.update(0.1, true); t.update(0.1, false); expect(said).toEqual([]);
  t.update(0.1, true); controls.say(tips[0]); playing = false; t.update(0.1, false); expect(said).toEqual([tips[0]]);
  // The kit still says them in these words.
  expect(FIND_ARM_LINE).toBe(tips[1]);
});
