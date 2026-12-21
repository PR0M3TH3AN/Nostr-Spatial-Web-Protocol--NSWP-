/**
 * A carried item is drawn once its shader programs are made (`holdUntilWarm`, `WARM.itemsWithinMs`), not made inside
 * the frame it arrives in: on a real Quest 3S every visit to Cyberspace on 2026-12-18 stood still for about 250 ms as
 * the visitor's item reached their hand (docs/backlog/performance-whole-stack.md).
 */
import * as THREE from "three";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildItem, finalizeEvent, generatedLook, parseItem, type Item } from "@nswp/core";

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
  const { heldUntilWarm, WARM } = await import("../src/warm.js");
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
  return { presence, models, camera, heldUntilWarm, WARM, filesCame: () => changed(coordinate) };
};

describe("a carried item reaching the hand", () => {
  it("is in the hand at once, and drawn once its programs are made, or after its own cap", async () => {
    const { presence, models, camera, heldUntilWarm, WARM } = await make();
    expect((await presence.setHolding(coordinate)).ok).toBe(true);
    const mine = models[0]!;
    expect(mine.parent).toBe(camera);
    expect([mine.visible, heldUntilWarm()]).toEqual([false, 1]);
    vi.advanceTimersByTime(WARM.itemsWithinMs - 1);
    expect(mine.visible).toBe(false);
    vi.advanceTimersByTime(1);
    expect([mine.visible, heldUntilWarm()]).toEqual([true, 0]);
  });

  it("put away before then, it leaves the hand and nothing stays held", async () => {
    const { presence, models, heldUntilWarm, WARM } = await make();
    await presence.setHolding(coordinate);
    await presence.setHolding("");
    expect(models[0]!.parent).toBe(null);
    vi.advanceTimersByTime(WARM.itemsWithinMs);
    expect([models[0]!.parent, heldUntilWarm()]).toEqual([null, 0]);
  });

  it("drawn again as its files come, it takes the box's place in the hand, held back the same way", async () => {
    const { presence, models, camera, WARM, filesCame } = await make();
    await presence.setHolding(coordinate);
    vi.advanceTimersByTime(WARM.itemsWithinMs);
    filesCame();
    await settled();
    expect(models).toHaveLength(2);
    expect([models[0]!.parent, models[1]!.parent]).toEqual([null, camera]);
    expect(models[1]!.visible).toBe(false);
    vi.advanceTimersByTime(WARM.itemsWithinMs);
    expect(models[1]!.visible).toBe(true);
  });

  it("in someone else's hand too", async () => {
    // Enough of a page to draw their name on.
    const pen = new Proxy({}, { get: (_, k) => (k === "measureText" ? () => ({ width: 10 }) : () => pen), set: () => true }) as Record<string, unknown>;
    vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => pen, addEventListener() {} }), addEventListener() {}, visibilityState: "visible" });
    vi.stubGlobal("location", { origin: "https://world.example", pathname: "/" });
    vi.stubGlobal("RTCPeerConnection", class {});
    vi.stubGlobal("WebSocket", class { close() {} });
    vi.spyOn(THREE.AudioContext, "getContext").mockReturnValue({ state: "running", resume: async () => {}, createGain: () => ({ connect() {} }) } as unknown as AudioContext);
    const { RoomSession } = await import("../src/room.js");
    vi.spyOn(RoomSession.prototype, "askForIce").mockResolvedValue(undefined);
    vi.spyOn(RoomSession.prototype, "start").mockImplementation(() => {});
    const { presence, models, WARM } = await make();
    void presence.join(null);
    await settled();
    const room = presence.session as unknown as { emit(event: string, ...args: unknown[]): void };
    const member = { pubkey: "ab".repeat(32), name: "Someone", look: generatedLook("ab".repeat(32)) };
    room.emit("member", member);
    room.emit("holding", member, coordinate);
    await settled();
    expect(models).toHaveLength(1);
    expect(models[0]!.parent).not.toBe(null);
    expect(models[0]!.visible).toBe(false);
    vi.advanceTimersByTime(WARM.itemsWithinMs);
    expect(models[0]!.visible).toBe(true);
    presence.leave();
    vi.restoreAllMocks();
  });
});
