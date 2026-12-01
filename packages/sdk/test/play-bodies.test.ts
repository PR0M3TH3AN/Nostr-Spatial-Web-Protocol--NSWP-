// A world's own bodies holding and firing the same item (play.ts; docs/plans/games-with-items.md, step 5): by the
// item's note, from the muzzle on what is drawn in their hands, counting their rounds and what the world gives them,
// with no script run and nothing said to the room; reached by others' things as this page decides; and no one sender
// taking more than its share of what flies at once.
import { buildItem, finalizeEvent, parseItem, PLAY_LIMITS, type Item, type ItemInput } from "@nswp/core";
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPlay, HEAD_BALL, type Landed } from "../src/play.js";

const H = (c: string) => c.repeat(64);
const ogg = (c: string) => ({ url: `https://items.example/${H(c)}.ogg`, sha256: H(c) });
const itemSaying = (o: Partial<ItemInput> = {}) =>
  parseItem(
    finalizeEvent(
      buildItem({
        d: "dart-blaster",
        title: "Dart blaster",
        model: { url: `https://items.example/${H("a")}.glb`, sha256: H("a") },
        size: [0.075, 0.24, 0.306],
        behaviors: ["holdable"],
        script: { url: `https://items.example/${H("c")}.js`, sha256: H("c") },
        sounds: { fire: ogg("1"), reload: ogg("2") },
        sends: [{ name: "dart", model: { url: `https://items.example/${H("b")}.glb`, sha256: H("b") }, size: [0.02, 0.02, 0.09], speed: 30, stick: 3, spread: 0 }],
        rounds: [{ of: "dart", count: 3, reload: 0.5 }],
        muzzle: [0, 0.141, -0.153],
        clips: { reload: "reload", rounds: "pose#" },
        plays: { use: "fire", reload: "reload" },
        effects: [{ of: "dart", state: "health", take: 1 }],
        now: 1_800_000_000,
        ...o,
      })!,
      sha256(utf8ToBytes("nswp sdk play bodies test maker")),
    ),
  )!;

/** The visitor at the middle facing -Z; a world's body three metres ahead, facing them, holding the blaster. */
const place = (o: { flownMost?: number } = {}) => {
  const scene = new THREE.Scene();
  const rig = new THREE.Group();
  const camera = new THREE.PerspectiveCamera();
  camera.position.y = 1.6;
  rig.add(camera);
  scene.add(rig);
  const head = new THREE.Group();
  head.position.set(0, 1.6, -3);
  head.rotation.y = Math.PI;
  const held = new THREE.Group();
  held.position.set(0.25, -0.45, -0.3);
  head.add(held);
  scene.add(head);
  scene.updateMatrixWorld(true);
  const told: string[] = [];
  const landed: Landed[] = [];
  const item = itemSaying();
  // Bo, a visitor just right of the middle, holding the blaster too.
  const people = [{ pubkey: H("2"), head: new THREE.Vector3(0.5, 1.6, 0), body: new THREE.Group(), over: new THREE.Group(), holding: item.id, held: null }];
  const items = { known: (c: string): Item | null => (c === item.id ? item : null), sent: async () => new THREE.Group(), clips: () => [], sound: async () => null, script: async () => null } as unknown as Parameters<typeof createPlay>[0]["items"];
  const play = createPlay({ scene, camera, rig, items, rule: () => "allowed", me: () => H("9"), people: () => people, itemsMuted: () => false, tell: (said) => void told.push(said), onLanded: (l) => void landed.push(l), ...(o.flownMost !== undefined ? { flownMost: o.flownMost } : {}) });
  const pass = async (seconds: number) => {
    for (let t = 0; t < seconds; t += 0.05) {
      vi.advanceTimersByTime(50);
      scene.updateMatrixWorld(true);
      play.update(0.05);
    }
    await Promise.resolve();
  };
  return { scene, play, head, held, item, told, landed, pass, body: { id: "guard-1", head, held } };
};

beforeEach(() => void vi.useFakeTimers({ toFake: ["performance", "setTimeout", "clearTimeout", "setInterval", "clearInterval"] }));
afterEach(() => void vi.useRealTimers());

describe("a world's own body holding and firing an item", () => {
  it("fires by the item's note from the muzzle in its hand, reaching the visitor, with nothing said to the room", async () => {
    const p = place();
    p.play.bodyHolds(p.body, p.item);
    expect(p.play.sendFor("guard-1", { at: new THREE.Vector3(0, 1.2, 0) })).toBe(true);
    await Promise.resolve();
    const thing = p.play.info().things[0]!;
    expect(thing.by).toBe("guard-1");
    // From its muzzle as drawn in the body's hand.
    expect(new THREE.Vector3(...thing.from).distanceTo(p.held.localToWorld(new THREE.Vector3(0, 0.141, -0.153)))).toBeLessThan(0.002);
    await p.pass(0.4);
    expect(p.play.health.value).toBe(4);
    expect(p.landed.map((l) => [l.by, l.on, l.how])).toEqual([["guard-1", H("9"), "said"]]);
    expect(p.told.filter((t) => t.startsWith("shot:") || t.startsWith("did:") || t.startsWith("hit:"))).toEqual([]);
  });

  it("counts its rounds and reloads by itself, none sent while it does", async () => {
    const p = place();
    p.play.bodyHolds(p.body, p.item);
    const at = new THREE.Vector3(2, 1.2, 0);
    expect([1, 2, 3].map(() => p.play.sendFor("guard-1", { at }))).toEqual([true, true, true]);
    expect(p.play.info().bodies).toEqual([{ id: "guard-1", item: p.item.id, left: 0, reloading: true }]);
    expect(p.play.sendFor("guard-1", { at })).toBe(false);
    await p.pass(0.6);
    expect(p.play.info().bodies[0]).toMatchObject({ left: 3, reloading: false });
    expect(p.play.sentBy("guard-1")).toBe(3);
  });

  it("draws its reloads on what the world gives it, by its id", async () => {
    const p = place();
    p.play.bodyHolds(p.body, p.item);
    p.play.supply("dart", { carried: 1, most: 10 }, "guard-1");
    const at = new THREE.Vector3(2, 1.2, 0);
    for (let i = 0; i < 3; i++) p.play.sendFor("guard-1", { at });
    await p.pass(0.6);
    expect(p.play.info().bodies[0]).toMatchObject({ left: 1 });
    p.play.sendFor("guard-1", { at });
    await p.pass(0.6);
    expect(p.play.info().bodies[0]).toMatchObject({ left: 0, reloading: false });
    expect(p.play.sendFor("guard-1", { at })).toBe(false);
    p.play.refill("dart", 5, "guard-1");
    p.play.sendFor("guard-1", { at });
    await p.pass(0.6);
    expect(p.play.info().bodies[0]).toMatchObject({ left: 3 });
  });

  it("is reached by others' things as this page decides: on its own head where they passed within its ball", async () => {
    const p = place();
    p.play.bodyHolds(p.body, p.item);
    // The body's eyes at (0, 1.6, -3), facing +Z (toward the middle): its head's middle a little behind, at -Z.
    const middle = new THREE.Vector3(0, 1.6 + HEAD_BALL.up, -3 - HEAD_BALL.back);
    const toward = (to: THREE.Vector3, id: number) => {
      const from = new THREE.Vector3(0.5, 1.6, 0);
      const d = to.clone().sub(from);
      const t = d.length() / 30;
      return `shot:${id},dart,${from.x},${from.y},${from.z},${d.x / t},${d.y / t + 0.5 * 9.8 * t},${d.z / t},3`;
    };
    p.play.heard(H("2"), toward(middle, 1));
    await vi.advanceTimersByTimeAsync(0);
    await p.pass(0.3);
    p.play.heard(H("2"), toward(new THREE.Vector3(0, 1.0, -3), 2));
    await vi.advanceTimersByTimeAsync(0);
    await p.pass(0.3);
    expect(p.landed.map((l) => [l.by, l.on, l.part, l.how])).toEqual([
      [H("2"), "guard-1", "head", "flown"],
      [H("2"), "guard-1", "body", "flown"],
    ]);
    // Stuck on it, and staying there (until they drop off, as on anyone), not cleared as if it weren't here.
    expect(p.play.info().things.map((t) => [t.on, t.state])).toEqual([
      ["guard-1", "stuck"],
      ["guard-1", "stuck"],
    ]);
    // Put away, its body is no longer the world's: what was stuck on it goes.
    p.play.bodyHolds(p.body, null);
    await p.pass(0.1);
    expect(p.play.info().things).toEqual([]);
  });

  it("lets no one sender keep more than its share in flight, and the world raise the ceiling no higher than the top", async () => {
    const p = place({ flownMost: 1000 });
    p.play.bodyHolds(p.body, p.item);
    p.play.bodyHolds({ id: "guard-2", head: p.head, held: p.held }, p.item);
    const far = new THREE.Vector3(0, 20, -60);
    // Sent fast and far, many times over, reloads let pass: one sender never has more than its share.
    for (let i = 0; i < 40; i++) {
      p.play.sendFor("guard-1", { at: far });
      await p.pass(0.55);
    }
    expect(p.play.info().things.filter((t) => t.by === "guard-1").length).toBeLessThanOrEqual(PLAY_LIMITS.flownEach);
    expect(PLAY_LIMITS.flownEach).toBe(12);
    // A world's own ceiling, everyone's together: here 2.
    const q = place({ flownMost: 2 });
    q.play.bodyHolds(q.body, q.item);
    q.play.bodyHolds({ id: "guard-2", head: q.head, held: q.held }, q.item);
    for (const id of ["guard-1", "guard-2", "guard-1", "guard-2"]) q.play.sendFor(id, { at: far });
    await q.pass(0.1);
    expect(q.play.info().things.length).toBeLessThanOrEqual(2);
    // Anything but a number is the default ceiling, never none.
    const z = place({ flownMost: Number.NaN });
    z.play.bodyHolds(z.body, z.item);
    for (let i = 0; i < 6; i++) {
      for (const id of ["a", "b", "c", "d", "e"]) {
        // Each stood apart, well clear of the others' way.
        const head = new THREE.Group();
        head.position.set(8 + i * 3, 1.6, 20 + "abcde".indexOf(id) * 3);
        z.scene.add(head);
        z.play.bodyHolds({ id: `${id}${i}`, head, held: null }, z.item);
        z.play.sendFor(`${id}${i}`, { at: far });
      }
      await vi.advanceTimersByTimeAsync(0);
      await z.pass(0.05);
    }
    expect(z.play.info().things.length).toBeLessThanOrEqual(PLAY_LIMITS.flown);
    expect(z.play.info().things.length).toBeGreaterThan(20);
    expect(PLAY_LIMITS.flownTop).toBe(192);
    expect(PLAY_LIMITS.flown).toBe(48);
  });
});
