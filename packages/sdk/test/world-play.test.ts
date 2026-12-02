// Items in play as a world's own code has them (world-play.ts; docs/backlog/play-from-a-worlds-code.md): the six
// calls and nothing more, a landing on a person only as that person's own say, a body never mistaken for a person,
// and a most for bodies holding at once. The kit's own Play is a stand-in here; play.ts's tests cover its flight.
import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Landed, Play } from "../src/play.js";
import { WORLD_BODIES_MOST, worldPlay, type WorldLanded } from "../src/world-play.js";
import type { Items } from "../src/items.js";

const KEY = "a".repeat(64);
const standIn = () => {
  let hear: ((l: Landed) => void) | null = null;
  const held: [string, unknown][] = [];
  const play = {
    on: (_e: string, fn: (l: Landed) => void) => ((hear = fn), () => {}),
    supply: vi.fn(),
    refill: vi.fn(),
    sentBy: vi.fn(() => 3),
    sendFor: vi.fn(() => true),
    bodyHolds: (b: { id: string }, item: unknown) => void held.push([b.id, item]),
    use: vi.fn(),
    second: vi.fn(),
    held: vi.fn(),
  } as unknown as Play;
  const items = { describe: async (c: string) => (c === "bad" ? null : ({ d: c } as never)), model: async () => new THREE.Group() } as unknown as Items;
  return { play, items, held, land: (l: Partial<Landed>) => hear!({ by: KEY, item: "37302:x:dart-blaster", name: "dart", id: 1, at: [1, 2, 3], on: "world", object: null, part: null, how: "flown", ...l } as Landed) };
};
const body = (id: string) => ({ id, head: new THREE.Object3D(), hand: new THREE.Object3D() });

afterEach(() => vi.restoreAllMocks());

describe("worldPlay: items in play for a world's own code", () => {
  it("hands six calls, and nothing that fires, reloads or gives what a visitor holds", () => {
    const { play, items } = standIn();
    const wp = worldPlay(play, { items });
    expect(Object.keys(wp).sort()).toEqual(["bodyHolds", "onLanded", "refill", "sendFor", "sentBy", "supply"]);
    wp.supply("dart", { carried: 10, most: 20 });
    wp.refill("dart", 5, "guard");
    expect(wp.sentBy(KEY)).toBe(3);
    expect(play.use).not.toHaveBeenCalled();
    expect(play.second).not.toHaveBeenCalled();
    expect(play.held).not.toHaveBeenCalled();
  });

  it("on a person, only their own say: this page's guess about someone else is never handed, and no figure", async () => {
    const { play, items, land } = standIn();
    const wp = worldPlay(play, { items });
    const heard: WorldLanded[] = [];
    wp.onLanded((l) => void heard.push(l));
    const figure = new THREE.Object3D();
    land({ on: "b".repeat(64), how: "flown", object: figure, part: "head" });
    expect(heard).toEqual([]);
    land({ on: "b".repeat(64), how: "said", object: figure, part: "head" });
    expect(heard).toHaveLength(1);
    expect(heard[0]).toMatchObject({ on: "person", who: "b".repeat(64), how: "said", object: null, part: "head", by: KEY });
    // On the world: the world's own shape, and nobody.
    const wall = new THREE.Object3D();
    land({ on: "world", object: wall, part: null });
    expect(heard[1]).toMatchObject({ on: "world", who: null, object: wall, part: null, how: "flown" });
    // On one of its own bodies: the body, by its id.
    const guard = body("guard");
    await wp.bodyHolds(guard, "37302:x:dart-blaster");
    land({ on: "guard", object: guard.head, part: "body", by: "guard" });
    expect(heard[2]).toMatchObject({ on: "body", who: "guard", object: guard.head, by: "guard" });
  });

  it("a body's item is drawn in its hand and put away; a body's id is never a person's key; a most holding at once", async () => {
    const { play, items, held } = standIn();
    const wp = worldPlay(play, { items });
    const warned: unknown[] = [];
    vi.spyOn(console, "warn").mockImplementation((w) => void warned.push(w));
    const guard = body("guard");
    const drawn = await wp.bodyHolds(guard, "37302:x:dart-blaster");
    expect(drawn && guard.hand.children.includes(drawn)).toBe(true);
    expect(await wp.bodyHolds(guard, null)).toBeNull();
    expect(guard.hand.children).toHaveLength(0);
    expect(held.map(([id, item]) => [id, item === null])).toEqual([["guard", false], ["guard", true]]);
    // Refused: what isn't described, and an id that looks like a key (said once).
    expect(await wp.bodyHolds(body("ghost"), "bad")).toBeNull();
    expect(await wp.bodyHolds(body(KEY), "37302:x:dart-blaster")).toBeNull();
    expect(await wp.bodyHolds(body("c".repeat(64)), "37302:x:dart-blaster")).toBeNull();
    expect(warned).toHaveLength(1);
    // The most: WORLD_BODIES_MOST hold; the next is refused until one puts its item away.
    for (let i = 0; i < WORLD_BODIES_MOST; i++) expect(await wp.bodyHolds(body(`b${i}`), "37302:x:dart-blaster")).not.toBeNull();
    expect(await wp.bodyHolds(body("one-more"), "37302:x:dart-blaster")).toBeNull();
    await wp.bodyHolds(body("b0"), null);
    expect(await wp.bodyHolds(body("one-more"), "37302:x:dart-blaster")).not.toBeNull();
  });

  it("says which shots are this visitor's own (mine), from nothing but who sent them", async () => {
    const { play, items, land } = standIn();
    const wp = worldPlay(play, { items, me: () => KEY });
    const heard: WorldLanded[] = [];
    wp.onLanded((l) => void heard.push(l));
    await wp.bodyHolds(body("guard"), "37302:x:dart-blaster");
    land({ by: KEY });
    land({ by: "" });
    land({ by: "e".repeat(64) });
    land({ by: "guard" });
    expect(heard.map((l) => l.mine)).toEqual([true, true, false, false]);
  });

  it("asked for later, as a world's kit makes it before the presence: calls wait for the play, landings come by its host", async () => {
    const { play, items, land } = standIn();
    let now: Play | null = null;
    const hosts = new Set<(l: Landed) => void>();
    const wp = worldPlay(() => now, { items, listen: (fn) => void hosts.add(fn) });
    const heard: WorldLanded[] = [];
    wp.onLanded((l) => void heard.push(l));
    expect(wp.sentBy(KEY)).toBe(0);
    expect(await wp.bodyHolds(body("guard"), "37302:x:dart-blaster")).toBeNull();
    now = play;
    expect(wp.sentBy(KEY)).toBe(3);
    for (const fn of hosts) fn({ by: KEY, item: "i", name: "dart", id: 2, at: [0, 0, 0], on: "world", object: null, part: null, how: "flown" });
    expect(heard).toHaveLength(1);
    void land;
  });

  it("keeps the most when calls overlap: a hundred bodies given items in one loop, not awaited in turn", async () => {
    const { play, items } = standIn();
    const wp = worldPlay(play, { items });
    const all = await Promise.all(Array.from({ length: 100 }, (_, i) => wp.bodyHolds(body(`crowd-${i}`), "37302:x:dart-blaster")));
    expect(all.filter((m) => m !== null)).toHaveLength(WORLD_BODIES_MOST);
    // A refusal gives its place back: one put away, one refused for what isn't described, and another still gets in.
    await wp.bodyHolds(body("crowd-0"), null);
    // The place freed is taken at once by the next call, before anything is fetched: a call made while it is
    // being fetched finds none.
    const bad = wp.bodyHolds(body("late-bad"), "bad");
    expect(await wp.bodyHolds(body("too-soon"), "37302:x:dart-blaster")).toBeNull();
    expect(await bad).toBeNull();
    expect(await wp.bodyHolds(body("late-good"), "37302:x:dart-blaster")).not.toBeNull();
  });

  it("lets the newest call for a body win: one resolving late does nothing", async () => {
    // What each fetch waits for, released by the test in any order.
    const gates: (() => void)[] = [];
    const { play, held } = standIn();
    const items = {
      describe: (c: string) => new Promise((r) => void gates.push(() => r({ d: c }))),
      model: async () => new THREE.Group(),
    } as unknown as Items;
    const wp = worldPlay(play, { items });
    // Taken, then put away before the take has resolved: put away it stays.
    const a = body("a");
    const taking = wp.bodyHolds(a, "37302:x:dart-blaster");
    const away = wp.bodyHolds(a, null);
    gates.shift()!();
    expect(await taking).toBeNull();
    expect(await away).toBeNull();
    expect(a.hand.children).toHaveLength(0);
    expect(held.filter(([id]) => id === "a").map(([, item]) => item === null)).toEqual([true]);
    // Two items one after the other, the first resolving last: the second is what is held.
    const b = body("b");
    const first = wp.bodyHolds(b, "37302:x:first");
    const second = wp.bodyHolds(b, "37302:x:second");
    gates[1]!();
    const drawn = await second;
    gates[0]!();
    expect(await first).toBeNull();
    expect(b.hand.children).toEqual([drawn]);
    expect(held.filter(([id]) => id === "b").map(([, item]) => (item as { d: string }).d)).toEqual(["37302:x:second"]);
  });
});
