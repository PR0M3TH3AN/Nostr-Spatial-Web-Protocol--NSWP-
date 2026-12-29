// Two real Forges in one co-op session, over a line that carries each word to the other. Stub the build's switches before this is imported.
import { afterEach, beforeEach, expect, vi } from "vitest";
import * as T from "three";
import { room } from "nswp-sdk";
import { readValueWord } from "../../../packages/sdk/src/room-values.js";
import type { WorldKit } from "../../shared/world.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";
import type { Model } from "../src/studio-model.js";
import { Forge } from "../src/forge.js";
import { Coop } from "../src/coop.js";
import { normalize } from "../src/voxel/recipe.js";
import { memory } from "./device-memory.js";

export const me = "a".repeat(64), friend = "b".repeat(64);
class FlatGround {
  onmessage!: (event: { data: MeshAnswer }) => void;
  postMessage({ job, keys }: MeshJob) {
    for (const key of keys ?? []) queueMicrotask(() => this.onmessage({ data: { job, key, fieldMs: 0, meshMs: 0, digest: null, mesh: null } }));
  }
}
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
  vi.stubGlobal("__forgeLibrary", true);
  vi.stubGlobal("Worker", FlatGround);
  vi.stubGlobal("document", { hidden: false, baseURI: "https://forge.test/", createElement: () => ({ dataset: {}, getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }) }) });
  vi.stubGlobal("Image", class {});
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("localStorage", memory().store);
  vi.stubGlobal("location", new URL("https://forge.test/"));
  vi.stubGlobal("addEventListener", () => {});
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

type Line = { on: Map<string, (...a: unknown[]) => void>; self: string };
/** `old`: what the page of this one says that it reads, where that isn't all. */
export async function page(self: string, lines: Line[], old?: () => number[] | undefined) {
  const rows = new Map<string, { act(v?: string): unknown }>(), said: string[] = [];
  const kit = { scene: new T.Scene(), head: new T.Vector3(), editView: (fn: () => void) => fn(), sign: () => new T.Sprite(), sound() {}, note() {}, warn: (m: string) => said.push(m),
    controls: { say: (m: string) => said.push(m), add: (...i: { id: string; act(): unknown }[]) => i.forEach((x) => rows.set(x.id, x)), signal() {}, means: () => ({ done() {} }) } } as unknown as WorldKit;
  const f = new Forge(kit, normalize({ seed: 7, terrain: { heightMm: 0 } } as never));
  await f.build();
  await vi.waitFor(() => expect(f.root).toBeTruthy());
  Object.defineProperty(f.view, "active", { value: true, configurable: true });
  f.team = new Coop(kit, f);
  const line: Line = { on: new Map(), self };
  const join = async () => {
    lines.push(line);
    return { self: { pubkey: self }, get members() { return lines.filter((l) => l !== line).map((l) => ({ pubkey: l.self, name: l.self === me ? "Ada" : "Ben" })); },
      on: (k: string, fn: never) => line.on.set(k, fn), sendPose() {}, block() {}, leave() {},
      tellValue(word: string, to: string) {
        const v = readValueWord(word)!, value = structuredClone(v.value) as { reads?: number[]; behind?: string[] }, says = old?.();
        if (old && value && "reads" in value) { delete value.behind; if (says) value.reads = says; else delete value.reads; }
        queueMicrotask(() => lines.find((l) => l.self === to)?.on.get("value")?.({ pubkey: self }, v.name, value));
      } };
  };
  return { f, said, join, act: (id: string, v?: string) => rows.get(id)!.act(v),
    put(model: Model, scale = 100, x = 0) { f.placeModel(model, 0, scale); f.begin(new T.Vector3(x, 4, 0), "mouse"); f.placing = undefined; },
    kinds: () => (f.blockout.state.models ?? []).map((a) => a.hash) };
}
export async function together(old?: () => number[] | undefined, hostIsOld = false) {
  const lines: Line[] = [], a = await page(me, lines, hostIsOld ? old : undefined), b = await page(friend, lines, hostIsOld ? undefined : old), join = vi.spyOn(room, "join");
  const beat = async (n = 3) => { for (let i = 0; i < n; i++) { vi.advanceTimersByTime(1500); for (let k = 0; k < 15; k++) await new Promise((r) => setTimeout(r, 1)); } };
  join.mockImplementation(a.join as never); await a.act("team-host"); await beat(1);
  const session = join.mock.calls[0]![0]!.name!.slice(6);
  join.mockImplementation(b.join as never); await b.act("team-connect", "https://forge.test/#forge-invite=" + session + "." + me); await beat(1);
  await a.act("team-allow-0"); await beat();
  expect([a.f.team!.blocked, b.f.team!.blocked]).toEqual([false, false]);
  a.said.length = b.said.length = 0;
  return { a, b, beat };
}
