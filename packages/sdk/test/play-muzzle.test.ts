// Things sent leave from the muzzle (play.ts; protocol/17-items.md, "Where it is held from"): of what is held, as it
// is drawn, the item's own or worked out where it says none, and still toward where the visitor aims. The box an
// item's logic runs in is an iframe, which a unit test doesn't have: a stand-in here, whose asks the test makes.
import { buildItem, finalizeEvent, parseItem, parseShot, type Item, type ItemInput } from "@nswp/core";
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";

const kept = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
const boxes: { ask: (a: unknown) => void }[] = [];
vi.mock("../src/item-box.js", () => ({
  runInBox: async (_script: string, on: { ask: (a: unknown) => void }) => {
    boxes.push({ ask: on.ask });
    return { stop() {}, tell() {} };
  },
}));
const { allowScript, createPlay } = await import("../src/play.js");

const H = (c: string) => c.repeat(64);
const blasterSaying = (o: Partial<ItemInput>) =>
  parseItem(
    finalizeEvent(
      buildItem({
        d: "dart-blaster",
        title: "Dart blaster",
        model: { url: `https://items.example/${H("a")}.glb`, sha256: H("a") },
        size: [0.075, 0.24, 0.306],
        behaviors: ["holdable"],
        script: { url: `https://items.example/${H("c")}.js`, sha256: H("c") },
        sends: [{ name: "dart", model: { url: `https://items.example/${H("b")}.glb`, sha256: H("b") }, size: [0.02, 0.02, 0.09] }],
        does: { use: "Fire" },
        aim: { at: [0, 0.217, -0.076], zoom: 0.6 },
        now: 1_800_000_000,
        ...o,
      })!,
      sha256(utf8ToBytes("nswp sdk play muzzle test maker")),
    ),
  )!;

/** A visitor holding `item`, drawn low and to the right of their view, turned a little; and what they told the room. */
const holding = async (item: Item, o: { aim?: () => { from: THREE.Vector3; to: THREE.Vector3 } | null; drawn?: boolean } = {}) => {
  allowScript(H("c"));
  const scene = new THREE.Scene();
  const rig = new THREE.Group();
  rig.position.set(2, 0, -3);
  rig.rotation.y = 0.7;
  const camera = new THREE.PerspectiveCamera();
  camera.position.y = 1.6;
  rig.add(camera);
  scene.add(rig);
  const model = new THREE.Group();
  model.position.set(0.25, -0.3, -0.6);
  model.rotation.y = 0.1;
  if (o.drawn !== false) camera.add(model);
  scene.updateMatrixWorld(true);
  const told: string[] = [];
  const items = { known: (c: string): Item | null => (c === item.id ? item : null), sent: async () => new THREE.Group(), clips: () => [], sound: async () => null, script: async () => "// its logic" } as unknown as Parameters<typeof createPlay>[0]["items"];
  const play = createPlay({ scene, camera, rig, items, rule: () => "allowed", me: () => H("9"), people: () => [], itemsMuted: () => false, tell: (said) => void told.push(said), scripts: true, ...(o.aim ? { aim: o.aim } : {}) });
  await play.held(item, model);
  boxes.at(-1)!.ask({ ask: "send", name: "dart", speed: 30, stick: 3, lift: 0, spread: 0 });
  const shot = parseShot(told.find((t) => t.startsWith("shot:"))!)!;
  return { shot, model, camera };
};
const v = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2]);

describe("a thing sent", () => {
  it("leaves from the muzzle the item says, on its model as drawn, toward the middle of the view 18 m on", async () => {
    const item = blasterSaying({ muzzle: [0, 0.141, -0.153] });
    const { shot, model, camera } = await holding(item);
    const muzzle = model.localToWorld(new THREE.Vector3(0, 0.141, -0.153));
    expect(v(shot.from).distanceTo(muzzle)).toBeLessThan(0.002);
    const to = camera.localToWorld(new THREE.Vector3(0, 0, -18));
    expect(v(shot.velocity).normalize().angleTo(to.sub(muzzle).normalize())).toBeLessThan(0.002);
  });

  it("leaves from the middle of its front, at 0.7 of its height, where it says no muzzle", async () => {
    const { shot, model } = await holding(blasterSaying({}));
    expect(v(shot.from).distanceTo(model.localToWorld(new THREE.Vector3(0, 0.168, -0.153)))).toBeLessThan(0.002);
  });

  it("in a headset, leaves from the muzzle toward where the hand's ray points", async () => {
    const ray = { from: new THREE.Vector3(2.2, 1.3, -3.4), to: new THREE.Vector3(-4, 1.1, -20) };
    const { shot, model } = await holding(blasterSaying({ muzzle: [0, 0.141, -0.153] }), { aim: () => ray });
    const muzzle = model.localToWorld(new THREE.Vector3(0, 0.141, -0.153));
    expect(v(shot.from).distanceTo(muzzle)).toBeLessThan(0.002);
    expect(v(shot.velocity).normalize().angleTo(ray.to.clone().sub(muzzle).normalize())).toBeLessThan(0.002);
  });

  it("leaves from where it did before where nothing held is drawn in the scene", async () => {
    const { shot, camera } = await holding(blasterSaying({ muzzle: [0, 0.141, -0.153] }), { drawn: false });
    expect(v(shot.from).distanceTo(camera.localToWorld(new THREE.Vector3(0.14, -0.12, -0.35)))).toBeLessThan(0.002);
  });
});
