import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * What somebody holding a Quest's controllers sees in their hands in a headset's first moments (input.ts, held-hands.ts):
 * the kit's plain drawing isn't shown for the moment before the hands, but nobody holds nothing for more than a second.
 */
const files = join(dirname(fileURLToPath(import.meta.url)), "..", "assets", "hands");
const AT = "http://127.0.0.1/hands/kit/";
const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((ok) => setImmediate(ok)); };

const asked: string[] = [];
/** What the world's server does with a hand's file. */
let serve: (url: string) => Promise<Response> = async () => new Response(null, { status: 404 });
const real = (url: string) => new Response(readFileSync(join(files, url.slice(url.lastIndexOf("/") + 1))));

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["performance", "setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  // The loader's file reader, where it is used, tells of its progress.
  vi.stubGlobal("ProgressEvent", class extends Event {});
  asked.length = 0;
  vi.stubGlobal("fetch", (from: string | Request) => {
    const url = typeof from === "string" ? from : from.url;
    asked.push(url);
    return serve(url);
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const wearing = async () => {
  const { createXrInput } = await import("../src/input.js");
  const spaces = [0, 1].map(() => ({ ray: new THREE.Group(), grip: new THREE.Group(), hand: new THREE.Group() }));
  const xr = { isPresenting: true, getController: (i: number) => spaces[i]!.ray, getControllerGrip: (i: number) => spaces[i]!.grip, getHand: (i: number) => spaces[i]!.hand, addEventListener() {}, removeEventListener() {} };
  const rig = new THREE.Group();
  const camera = new THREE.PerspectiveCamera();
  rig.add(camera);
  const input = createXrInput({ renderer: { xr } as unknown as THREE.WebGLRenderer, scene: new THREE.Scene(), rig, camera, handsAt: AT });
  const { ray, grip } = spaces[1]!;
  const connect = (profiles: string[]) => ray.dispatchEvent({ type: "connected", data: { handedness: "right", profiles, gamepad: { buttons: [], axes: [] } } } as never);
  /** What is drawn on the grip after `ms` more: the kit's plain drawing, the hand, both or nothing. */
  const after = async (ms: number) => {
    await vi.advanceTimersByTimeAsync(ms);
    await settle();
    // As a picture drawn before the next `update` would have it: the hand can be let out in between.
    expect(grip.children.filter((c) => c.visible).length).toBeLessThan(2);
    input.update(1 / 72);
    return grip.children.filter((c) => c.visible).map((c) => (c.name === "nswp-held-hand" ? "hand" : "plain"));
  };
  return { input, connect, after };
};
const QUEST = ["meta-quest-touch-plus", "oculus-touch-v3"];

describe("a Quest's controllers as they are told of", () => {
  it("are drawn as nothing while the hands' files come, and as the kit's own from a second on", async () => {
    let come = () => {};
    const gate = new Promise<void>((ok) => (come = ok));
    serve = async (url) => (await gate, real(url));
    const w = await wearing();
    w.connect(QUEST);
    expect(await w.after(0)).toEqual([]);
    expect(await w.after(700)).toEqual([]);
    expect(await w.after(299)).toEqual(["plain"]);
    // The hand, late: the kit's own drawing stays until it is really drawn, and they are never both there.
    come();
    expect(await w.after(1)).toEqual(["plain"]);
    expect(await w.after(200)).toEqual(["hand"]);
    w.input.dispose();
  });

  it("are the hands, with no plain drawing first, where the files come in time", async () => {
    serve = async (url) => real(url);
    const w = await wearing();
    w.connect(QUEST);
    const seen = [await w.after(0), await w.after(50), await w.after(150)];
    expect(seen.flat()).not.toContain("plain");
    expect(seen.at(-1)).toEqual(["hand"]);
    w.input.dispose();
  });

  it("are the kit's own at once where the files can't be had", async () => {
    serve = async () => new Response(null, { status: 404 });
    const w = await wearing();
    w.connect(QUEST);
    await settle();
    expect(await w.after(20)).toEqual(["plain"]);
    w.input.dispose();
  });

  it("and any other make's are the kit's own from the first picture, with nothing fetched", async () => {
    const w = await wearing();
    w.connect(["valve-index"]);
    expect(await w.after(0)).toEqual(["plain"]);
    expect(asked).toEqual([]);
    w.input.dispose();
  });
});

describe("the hands' files, ahead", () => {
  it("aren't fetched for somebody nobody knows to wear a headset", async () => {
    const w = await wearing();
    await w.after(5000);
    expect(asked).toEqual([]);
    w.input.dispose();
  });

  it("are asked for once, and the hand is made from what came", async () => {
    serve = async (url) => real(url);
    const { fetchHeldHands, heldHand } = await import("../src/held-hands.js");
    fetchHeldHands(AT);
    fetchHeldHands(AT);
    await settle();
    expect(asked.map((u) => u.slice(AT.length)).sort()).toEqual(["controller-left.glb", "controller-right.glb", "hand-left.glb", "hand-right.glb"]);
    expect(await heldHand(AT, "left", () => {})).not.toBeNull();
    expect(asked).toHaveLength(4);
  });

  it("are asked for again as the controller is told of, where the first asking failed", async () => {
    serve = async () => { throw new Error("no network"); };
    const { fetchHeldHands, heldHand } = await import("../src/held-hands.js");
    fetchHeldHands(AT);
    await settle();
    serve = async (url) => real(url);
    expect(await heldHand(AT, "right", () => {})).not.toBeNull();
    expect(asked).toHaveLength(6);
  });
});
