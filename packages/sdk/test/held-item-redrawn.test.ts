/**
 * An item in the visitor's hand whose files come late, or are drawn again, takes the place in the hand of what stood in
 * for it. At a desk and on a phone it was taken out and nothing put back, from 2026-12-04 to kit 0.172.0.
 */
import * as THREE from "three";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildItem, finalizeEvent, parseItem, type Item } from "@nswp/core";

const listed = JSON.parse(readFileSync(new URL("../../../sites/items/items.json", import.meta.url), "utf8")) as { d: string; script?: unknown; behaviors?: string[] }[];
const plain = listed.find((i) => !i.script && i.behaviors?.includes("holdable"))!;
const event = finalizeEvent(buildItem({ ...(plain as unknown as Parameters<typeof buildItem>[0]), now: 1_790_000_000 }), new Uint8Array(32).fill(7));
const item = parseItem(event) as Item;
const coordinate = `${event.kind}:${event.pubkey}:${plain.d}`;

class StandInAudio {
  currentTime = 0;
  destination = {};
  createGain() {
    return { gain: { value: 1, setTargetAtTime() {}, setValueAtTime() {} }, connect() {}, disconnect() {} };
  }
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.resetModules();
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  vi.stubGlobal("window", { AudioContext: StandInAudio });
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Everything already asked for has answered; no time has passed. */
const settled = async () => {
  for (let i = 0; i < 20; i++) await vi.advanceTimersByTimeAsync(0);
};
const make = async () => {
  const { createPresence } = await import("../src/presence.js");
  const scene = new THREE.Scene();
  const rig = new THREE.Group();
  const camera = new THREE.PerspectiveCamera();
  rig.add(camera);
  scene.add(rig);
  const models: THREE.Object3D[] = [];
  const model = async () => {
    const m = new THREE.Group();
    m.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()));
    models.push(m);
    return m;
  };
  let changed: (coordinate: string) => void = () => {};
  const items = { describe: async () => item, known: () => item, model, sent: model, clips: () => [], marker: () => new THREE.Group(), onChange: (fn: typeof changed) => void (changed = fn) };
  const renderer = { xr: { isPresenting: false, getSession: () => null, getController: () => new THREE.Group(), getControllerGrip: () => new THREE.Group(), getHand: () => new THREE.Group(), addEventListener() {}, removeEventListener() {} }, domElement: { addEventListener() {}, removeEventListener() {} } };
  const presence = createPresence({ scene, camera, rig, renderer, controllers: [new THREE.Group(), new THREE.Group()], items } as unknown as Parameters<typeof createPresence>[0]);
  return { presence, models, camera, filesCame: () => changed(coordinate) };
};

describe("an item in the visitor's hand, drawn again as its files come", () => {
  it("takes the first drawing's place in the hand, at a desk and on a phone", async () => {
    const { presence, models, camera, filesCame } = await make();
    expect((await presence.setHolding(coordinate)).ok).toBe(true);
    expect(models[0]!.parent).toBe(camera);
    filesCame();
    await settled();
    expect(models).toHaveLength(2);
    expect([models[0]!.parent, models[1]!.parent]).toEqual([null, camera]);
  });

  it("put away first, it stays away", async () => {
    const { presence, models, camera, filesCame } = await make();
    await presence.setHolding(coordinate);
    await presence.setHolding("");
    filesCame();
    await settled();
    expect(models.filter((m) => m.parent === camera)).toEqual([]);
  });
});
