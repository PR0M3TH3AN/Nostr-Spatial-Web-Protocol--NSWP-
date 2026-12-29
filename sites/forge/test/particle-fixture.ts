import { afterEach, vi } from "vitest";
import * as THREE from "three";
import { Forge } from "../src/forge.js";

import { AgentWorkshop, type Answer } from "../src/workshop.js";
import { normalize } from "../src/voxel/recipe.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";
import type { WorldKit } from "../../shared/world.js";
import { memory } from "./device-memory.js";

// The Forge itself, without a screen: what the workshop builds goes the same way as a change by hand.
class Answering {
  constructor(url:URL) {
    // Plant cards use the inline fallback on a page without a painter worker.
    if (String(url).endsWith("plant-card-worker.js")) throw Error("No painter worker");
  }
  onmessage!: (event: { data: MeshAnswer }) => void;
  postMessage({ job, keys }: MeshJob) {
    // Told to give back what it keeps: no answer comes to that.
    if (!keys) return;
    const points = new Float32Array([0, 0, 0, 0, 0, 1, 1, 0, 0]);
    for (const key of keys) queueMicrotask(() => this.onmessage({ data: { job, key, fieldMs: 0, meshMs: 0, digest: null,
      mesh: { positions: points.slice(), normals: points.slice(), wear: new Uint8Array(3), paint: new Uint8Array(24), worn: false, indices: new Uint32Array([0, 1, 2]) } } }));
  }
}
afterEach(() => vi.unstubAllGlobals());

export async function forge(drawing:unknown={ seed: 7, terrain: { heightMm: 0 } }, mode: "normal" | "tour" | "saved-tour" = "normal") {
  const { raw, store } = memory();
  vi.stubGlobal("Worker", Answering);
  const pen: object = new Proxy({}, { get: (_, k) => k === "measureText" ? () => ({ width: 10 }) : () => pen, set: () => true });
  vi.stubGlobal("document", { baseURI: "https://forge.test/", createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => pen }) });
  vi.stubGlobal("localStorage", store);
  const f = new Forge({ audio: { context: { state: "suspended" } }, scene: new THREE.Scene(), head: new THREE.Vector3(), editView: (c: () => void) => c(), sign: () => new THREE.Sprite(), controls: { say() {}, add() {}, means: () => ({ done() {} }) }, sound() {}, note() {} } as unknown as WorldKit,
    mode === "normal" ? normalize(drawing) : drawing as ReturnType<typeof normalize>);
  await f.build(mode !== "tour");
  const w = new AgentWorkshop(f.workshopPage()), tag = w.author({ name: "Claude", kind: "agent" });
  let id = 0;
  const build = (...steps: object[]) => w.run(tag, "build", { id: "b" + ++id, job: "a", steps }) as Promise<Answer & { pieces: string[] }>;
  return { f, raw, store, w, tag, build };
}
