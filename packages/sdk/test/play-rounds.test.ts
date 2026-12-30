// The kit counts and flies by an item's note (play.ts; docs/plans/games-with-items.md, step 2): what it sends flies by
// the note's numbers whatever its script asks, the kit keeps its rounds and reloads, tells the script, shows the count,
// and plays and says the moments the note ties to its sounds and clips. The box an item's logic runs in is an iframe,
// which a unit test doesn't have: a stand-in here, whose asks the test makes and which keeps what it is told.
import { buildItem, finalizeEvent, parseItem, parseShot, type Item, type ItemInput } from "@nswp/core";
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const kept = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
const boxes: { ask: (a: unknown) => void; told: [string, number | undefined][] }[] = [];
vi.mock("../src/item-box.js", () => ({
  runInBox: async (_script: string, on: { ask: (a: unknown) => void }) => {
    const box = { ask: on.ask, told: [] as [string, number | undefined][] };
    boxes.push(box);
    return { stop() {}, tell(e: string, arg?: number) { box.told.push([e, arg]); } };
  },
}));
const { allowScript, createPlay } = await import("../src/play.js");

const H = (c: string) => c.repeat(64);
const ogg = (c: string) => ({ url: `https://items.example/${H(c)}.ogg`, sha256: H(c) });
const itemSaying = (o: Partial<ItemInput>) =>
  parseItem(
    finalizeEvent(
      buildItem({
        d: "dart-blaster",
        title: "Dart blaster",
        model: { url: `https://items.example/${H("a")}.glb`, sha256: H("a") },
        size: [0.075, 0.24, 0.306],
        behaviors: ["holdable"],
        script: { url: `https://items.example/${H("c")}.js`, sha256: H("c") },
        sounds: { fire: ogg("1"), reload: ogg("2"), equip: ogg("3") },
        sends: [{ name: "dart", model: { url: `https://items.example/${H("b")}.glb`, sha256: H("b") }, size: [0.02, 0.02, 0.09], speed: 20, stick: 2, spread: 0 }],
        rounds: [{ of: "dart", count: 3, reload: 0.5 }],
        clips: { reload: "reload", rounds: "pose#" },
        plays: { use: "fire", reload: "reload", held: "equip" },
        does: { use: "Fire", second: "Reload" },
        now: 1_800_000_000,
        ...o,
      })!,
      sha256(utf8ToBytes("nswp sdk play rounds test maker")),
    ),
  )!;

/** A visitor holding `item` in a room, its logic running in the stand-in box; what they told the room and the box. */
const holding = async (item: Item) => {
  allowScript(H("c"));
  const scene = new THREE.Scene();
  const rig = new THREE.Group();
  const camera = new THREE.PerspectiveCamera();
  camera.position.y = 1.6;
  rig.add(camera);
  scene.add(rig);
  const model = new THREE.Group();
  camera.add(model);
  scene.updateMatrixWorld(true);
  const told: string[] = [];
  const items = { known: (c: string): Item | null => (c === item.id ? item : null), sent: async () => new THREE.Group(), clips: () => [], sound: async () => null, script: async () => "// its logic" } as unknown as Parameters<typeof createPlay>[0]["items"];
  const play = createPlay({ scene, camera, rig, items, rule: () => "allowed", me: () => H("9"), people: () => [], itemsMuted: () => false, tell: (said) => void told.push(said), scripts: true });
  await play.held(item, model);
  const box = boxes.at(-1)!;
  const send = (speed = 40) => box.ask({ ask: "send", name: "dart", speed, stick: 3, lift: 0, spread: 0 });
  const shots = () => told.filter((t) => t.startsWith("shot:")).map((t) => parseShot(t)!);
  const did = () => told.filter((t) => t.startsWith("did:"));
  // The kit keeps time by the real clock, faked here.
  const pass = (seconds: number) => {
    for (let t = 0; t < seconds; t += 0.05) {
      vi.advanceTimersByTime(50);
      play.update(0.05);
    }
  };
  return { play, box, send, shots, did, pass, told };
};

beforeEach(() => void vi.useFakeTimers({ toFake: ["performance"] }));
afterEach(() => void vi.useRealTimers());

describe("the kit keeping an item's rounds", () => {
  it("sends as many as the note says it holds, tells the script each, reloads by itself when the last goes, and counts", async () => {
    const { play, box, send, shots, pass } = await holding(itemSaying({}));
    expect(play.words).toBe("3 / 3");
    send();
    expect(play.words).toBe("2 / 3");
    send();
    send();
    expect(shots()).toHaveLength(3);
    expect(box.told.filter(([e]) => e === "sent")).toEqual([["sent", 2], ["sent", 1], ["sent", 0]]);
    // The last one sent: reloading, by itself, and nothing more is sent until it is done.
    expect(box.told.at(-1)).toEqual(["reloading", undefined]);
    expect(play.words).toBe("Reloading");
    send();
    expect(shots()).toHaveLength(3);
    pass(0.6);
    expect(box.told.at(-1)).toEqual(["reloaded", undefined]);
    expect(play.words).toBe("3 / 3");
    send();
    expect(shots()).toHaveLength(4);
  });

  it("reloads as it always has, however its note says it is reloaded in a headset: that is read, and nothing goes by it yet", async () => {
    for (const by of ["hand", "button", "itself"] as const) {
      const { play, send, pass } = await holding(itemSaying({ rounds: [{ of: "dart", count: 3, reload: 0.5, by, from: "chest", dropped: "gone" }] }));
      for (let i = 0; i < 3; i++) send();
      expect(play.words, by).toBe("Reloading");
      pass(0.6);
      expect(play.words, by).toBe("3 / 3");
      send();
      play.second();
      expect(play.words, by).toBe("Reloading");
    }
  });

  it("flies by the note's numbers, whatever its script asks", async () => {
    const { send, shots } = await holding(itemSaying({}));
    send(40);
    const shot = shots()[0]!;
    expect(Math.hypot(...shot.velocity)).toBeCloseTo(20, 3);
    expect(shot.stick).toBe(2);
  });

  it("sends none closer than `every` to the last", async () => {
    const { send, shots, pass } = await holding(itemSaying({ rounds: [{ of: "dart", count: 5, every: 0.3 }] }));
    send();
    send();
    expect(shots()).toHaveLength(1);
    pass(0.35);
    send();
    expect(shots()).toHaveLength(2);
  });

  it("reloads on the second press, or when its script asks, where it isn't full; and tells the script `empty` asked with none", async () => {
    const { play, box, send, pass } = await holding(itemSaying({ rounds: [{ of: "dart", count: 3, reload: 0.5 }] }));
    play.second();
    expect(box.told.some(([e]) => e === "reloading")).toBe(false);
    send();
    play.second();
    expect(box.told.at(-1)).toEqual(["reloading", undefined]);
    pass(0.6);
    send();
    box.ask({ ask: "reload" });
    expect(box.told.at(-1)).toEqual(["reloading", undefined]);
  });

  it("plays and says the moments its note ties to its sounds and clips: taken up, a send with its count's pose once a second at most, a reload with the full pose", async () => {
    const { send, did, pass } = await holding(itemSaying({}));
    expect(did()).toEqual(["did:sound,equip"]);
    send();
    expect(did().slice(1)).toEqual(["did:sound,fire", "did:clip,pose2"]);
    send();
    send();
    // The others count along: no more poses said so soon. Then a reload begins: its sound, its clip, and the full pose.
    expect(did().slice(3)).toEqual(["did:sound,fire", "did:sound,fire", "did:sound,reload", "did:clip,reload", "did:clip,pose3"]);
    pass(1.1);
    send();
    expect(did().slice(-2)).toEqual(["did:sound,fire", "did:clip,pose2"]);
  });

  it("leaves an item whose note says none of it as it was: its script counts, and it flies as its script asks", async () => {
    const { play, send, shots, did } = await holding(itemSaying({ rounds: [], plays: {}, clips: {}, sends: [{ name: "dart", model: { url: `https://items.example/${H("b")}.glb`, sha256: H("b") }, size: [0.02, 0.02, 0.09] }] }));
    for (let i = 0; i < 6; i++) send(30);
    expect(shots()).toHaveLength(6);
    expect(Math.hypot(...shots()[0]!.velocity)).toBeCloseTo(30, 3);
    expect(did()).toEqual([]);
    expect(play.words).toBe("");
  });
});

describe("a world's say over what a visitor carries (docs/plans/games-with-items.md, 3)", () => {
  it("draws a reload from what is carried; a dry one can't reload with none carried; a refill lets it", async () => {
    const { play, box, send, shots, pass } = await holding(itemSaying({}));
    play.supply("dart", { carried: 4, most: 10 });
    expect(play.words).toBe("3 / 3 · 4");
    send();
    send();
    send();
    // The last one sent: it reloads by itself, and what goes in is no longer carried from the moment it begins.
    expect(play.words).toBe("Reloading · 1");
    pass(0.6);
    expect(play.words).toBe("3 / 3 · 1");
    send();
    send();
    send();
    pass(0.6);
    // Only one was carried: one goes in.
    expect(play.words).toBe("1 / 3 · 0");
    send();
    pass(0.6);
    expect(play.words).toBe("0 / 3 · 0");
    const before = shots().length;
    send();
    expect(shots().length).toBe(before);
    expect(box.told.at(-1)).toEqual(["empty", undefined]);
    // A pack picked up: ten more, up to the most.
    play.refill("dart", 12);
    expect(play.info().supply).toEqual({ dart: { carried: 10, most: 10 } });
    play.second();
    pass(0.6);
    expect(play.words).toBe("3 / 3 · 7");
  });

  it("takes one a send where the item holds no count of its own; none sent with none carried; and none of it once the world says no end", async () => {
    const { play, box, send, shots } = await holding(itemSaying({ rounds: [] }));
    play.supply("dart", { carried: 2, most: 20 });
    expect(play.words).toBe("2");
    send();
    send();
    send();
    expect(shots()).toHaveLength(2);
    expect(box.told.at(-1)).toEqual(["empty", undefined]);
    play.supply("dart", null);
    send();
    expect(shots()).toHaveLength(3);
    expect(play.words).toBe("");
  });

  it("counts what each member of the room has sent, for a world to check against what it gave", async () => {
    const { play, send } = await holding(itemSaying({ rounds: [] }));
    send();
    send();
    expect(play.sentBy("9".repeat(64))).toBe(2);
    expect(play.sentBy("1".repeat(64))).toBe(0);
  });
});
