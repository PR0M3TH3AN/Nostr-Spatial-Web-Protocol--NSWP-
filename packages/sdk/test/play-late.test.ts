// What runs items in play is a file of its own (play-late.ts): asked for at the first sign of a thing that acts, never
// first at the press; what happens before it has come is kept and handed on; and where it doesn't come, the thing says so.
import { readFileSync } from "node:fs";
import { buildItem, buildShot, buildState, finalizeEvent, HEALTH, parseItem, type Item } from "@nswp/core";
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addItemControls } from "../src/item-controls.js";
import { createItemStore } from "../src/item-store.js";
import { PLAY_LATE, itemActs, latePlay } from "../src/play-late.js";
import type { Play, PlayOptions } from "../src/play.js";
import { createControls } from "../src/ui/model.js";

const H = (c: string) => c.repeat(64);
const secret = new Uint8Array(32).fill(9);
const thing = (more: object) =>
  finalizeEvent(buildItem({ d: "thing", title: "Dart blaster", model: { url: `https://items.example/${H("a")}.glb`, sha256: H("a") }, size: [0.05, 0.18, 0.3], behaviors: ["holdable"], now: 1_800_000_000, ...more } as Parameters<typeof buildItem>[0])!, secret);
const note = thing({ script: { url: `https://items.example/${H("c")}.js`, sha256: H("c") }, does: { use: "Fire", second: "Reload" } });
const blaster = parseItem(note)!;
const lantern = parseItem(thing({ d: "lantern", title: "Lantern" }))!;

/** What runs them, as a stand-in that writes down what it is told; its thing in hand can act once `box` is let go. */
const inner = () => {
  const told: unknown[][] = [];
  let does: Play["does"] = null;
  const landed: ((l: never) => void)[] = [];
  const play = new Proxy({} as Play, {
    get: (_t, k) => {
      if (k === "does") return does;
      if (k === "on") return (_e: string, fn: (l: never) => void) => void landed.push(fn);
      if (k === "held")
        return async (item: Item | null) => {
          told.push(["held", item?.title ?? null]);
          await null;
          does = item?.does.use ? { use: item.does.use, second: item.does.second ?? "" } : null;
        };
      if (["words", "health", "laserDotSeen", "notReady", "ready"].includes(String(k))) return undefined;
      return (...a: unknown[]) => void told.push([String(k), ...a]);
    },
  });
  return { play, told, landed };
};
const page = (o: { rule?: string; items?: object } = {}) => {
  const real = inner();
  const asks: { come: () => Promise<void>; fail: () => Promise<void> }[] = [];
  const made: PlayOptions[] = [];
  const load = () =>
    new Promise<{ createPlay: (x: PlayOptions) => Play }>((ok, no) => {
      asks.push({
        come: async () => void (ok({ createPlay: (x) => (made.push(x), real.play) }), await vi.advanceTimersByTimeAsync(1)),
        fail: async () => void (no(new Error("no such file")), await vi.advanceTimersByTimeAsync(1)),
      });
    });
  const now = { rule: o.rule ?? "allowed", lasers: [] as { on: boolean }[] };
  const options = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), rig: new THREE.Group(), items: o.items ?? {}, rule: () => now.rule, me: () => H("9"), people: () => [], tell: () => {}, lamps: now } as unknown as PlayOptions;
  const play = latePlay(options, load as unknown as Parameters<typeof latePlay>[1]);
  const said: string[] = [];
  const controls = createControls({ title: "A world" });
  const say = controls.say.bind(controls);
  controls.say = (line: string) => (said.push(line), say(line));
  const rows = addItemControls(controls, { play: () => play, holdingHand: () => 0, presenting: () => true });
  return { play, real, asks, made, options, now, said, rows };
};
type Page = ReturnType<typeof page>;
const pages: Page[] = [];
const open = (o?: Parameters<typeof page>[0]) => (pages.push(page(o)), pages.at(-1)!);
const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers();
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
});
afterEach(() => {
  for (const p of pages.splice(0)) p.rows.dispose(), p.play.dispose();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("asked for at the first sign of a thing that acts", () => {
  it("never in a visit with none", async () => {
    const p = open();
    for (let i = 0; i < 50; i++) p.play.update(0.016), await tick(16);
    expect(p.asks).toHaveLength(0);
    expect([p.play.does, p.play.health, p.play.words, p.play.info().sent, p.play.snapshot().things]).toEqual([null, { value: HEALTH.full, full: HEALTH.full }, "", 0, []]);
  });

  it("where items are the game, somebody's laser is on, a member says something of one, or one is seen", () => {
    const game = open({ rule: "play" });
    expect(game.asks).toHaveLength(0);
    game.play.update(0.016);
    const laser = open();
    laser.now.lasers.push({ on: true });
    laser.play.update(0.016);
    const word = open();
    word.play.heard(H("1"), "anything");
    const seen = open();
    seen.play.seen(blaster);
    const quiet = open();
    quiet.play.seen(lantern);
    expect([game, laser, word, seen, quiet].map((p) => p.asks.length)).toEqual([1, 1, 1, 1, 0]);
  });

  it("as this page reads the note of one, for the Bag, a desk or a hand: before anything is pressed", async () => {
    const store = createItemStore({ query: (async (_r: unknown, _f: unknown, q?: { onEvent?: (e: unknown) => void }) => (q?.onEvent?.(note), { events: [note], relays: {} })) as never, viewer: () => null, keep: null });
    const p = open({ items: store });
    expect(p.asks).toHaveLength(0);
    const read = store.describe(blaster.id);
    await tick(100);
    expect((await read)?.title).toBe("Dart blaster");
    expect(p.asks).toHaveLength(1);
    // One read before this was made counts too.
    expect(open({ items: store }).asks).toHaveLength(1);
  });

  it("not while this place draws no items, and at once when it does", async () => {
    const p = open({ rule: "none" });
    p.play.seen(blaster);
    p.play.update(0.016);
    expect(p.asks).toHaveLength(0);
    p.now.rule = "allowed";
    p.play.update(0.016);
    expect(p.asks).toHaveLength(1);
  });
});

describe("what happens before it has come", () => {
  it("a trial's bullet strikes nothing before it is here, sends for it, and goes straight through after", async () => {
    const p = open();
    expect(p.play.strike([0, 1, 0], [0, 1, 1])).toBeNull();
    expect(p.asks).toHaveLength(1);
    await p.asks[0]!.come();
    p.play.strike([0, 1, 0], [0, 1, 2]);
    expect(p.real.told).toContainEqual(["strike", [0, 1, 0], [0, 1, 2]]);
  });

  it("is handed on in its order, once, and then everything goes straight through", async () => {
    const p = open({ rule: "play" });
    const landed: unknown[] = [];
    p.play.on("landed", (l) => void landed.push(l));
    p.play.supply("dart", { carried: 3, most: 10 });
    p.play.refill("dart", 4);
    p.play.supply("ball", { carried: 1, most: 1 }, "guard");
    p.play.supply("ball", null, "guard");
    const guard = { id: "guard", head: new THREE.Group(), held: new THREE.Group() };
    p.play.bodyHolds(guard, blaster);
    p.play.bodyHolds({ ...guard, id: "gone" }, blaster);
    p.play.bodyHolds({ ...guard, id: "gone" }, null);
    p.play.seen(blaster);
    expect([p.asks.length, p.play.info().supply]).toEqual([1, { dart: { carried: 7, most: 10 } }]);
    await p.asks[0]!.come();
    expect(p.made).toEqual([p.options]);
    expect(p.real.told).toEqual([["supply", "dart", { carried: 7, most: 10 }, undefined], ["bodyHolds", guard, blaster], ["seen", blaster]]);
    p.real.landed.forEach((fn) => fn("one" as never));
    p.play.clicked("switch");
    p.play.update(0.5);
    expect([landed, p.real.told.slice(3)]).toEqual([["one"], [["clicked", "switch"], ["update", 0.5]]]);
  });

  it("what members said: how each is by their last word, a thing sent out while it still flies, nothing of who left", async () => {
    const p = open();
    const [one, two] = [H("1"), H("2")];
    const health = (value: number) => buildState({ name: "health", value, full: 5 })!;
    const shot = (id: number) => buildShot({ id, name: "dart", from: [0, 1, 0], velocity: [0, 0, -9], stick: 0 } as unknown as Parameters<typeof buildShot>[0])!;
    expect(shot(1)).toBeTruthy();
    p.play.heard(one, health(4));
    p.play.heard(one, shot(1));
    p.play.heard(two, shot(2));
    await tick(PLAY_LATE.heardMs + 100);
    p.play.heard(one, health(2));
    p.play.heard(one, shot(3));
    p.play.heard(two, shot(4));
    p.play.left(two);
    await p.asks[0]!.come();
    expect(p.real.told).toEqual([["heard", one, health(2)], ["heard", one, shot(3)]]);
  });
});

describe("a thing taken in hand", () => {
  it("waits for it as for its own files, so the first press is never lost, and says so where that takes a moment", async () => {
    const p = open();
    const inHand = p.play.ready!(blaster);
    await tick(PLAY_LATE.slowMs - 1);
    expect([p.asks.length, p.said]).toEqual([1, []]);
    await tick(2400);
    expect(p.said).toEqual(["Dart blaster isn't ready yet. One moment…"]);
    await p.asks[0]!.come();
    expect(await inHand).toBe(true);
    await p.play.held(blaster, new THREE.Group());
    expect([p.play.does, p.play.notReady]).toEqual([{ use: "Fire", second: "Reload" }, null]);
    p.play.use();
    expect(p.real.told).toEqual([["held", "Dart blaster"], ["use", undefined]]);
  });

  it("it is waited for from when a thing is taken in hand, however long the file was on its way by then, and once", async () => {
    const p = open();
    p.play.seen(blaster);
    await tick(PLAY_LATE.waitMs - 500);
    let there: boolean | null = null;
    void p.play.ready!(blaster).then((is) => (there = is));
    await tick(PLAY_LATE.waitMs - 100);
    expect([there, p.asks.length, p.said]).toEqual([null, 1, ["Dart blaster isn't ready yet. One moment…"]]);
    await tick(200);
    expect(there).toBe(false);
    // What was in hand before is put away first, as the presence does it; the thing is then in hand without waiting anew.
    void p.play.held(null, null);
    let inHand = false;
    void p.play.held(blaster, new THREE.Group()).then(() => (inHand = true));
    await tick();
    expect([inHand, p.play.does]).toEqual([true, { use: "Fire", second: "Reload" }]);
    // Taken in hand again, it is waited for again.
    void p.play.held(null, null);
    inHand = false;
    void p.play.held(blaster, new THREE.Group()).then(() => (inHand = true));
    await tick(PLAY_LATE.waitMs - 100);
    expect(inHand).toBe(false);
    await p.asks[0]!.come();
    expect(inHand).toBe(true);
  });

  it("one that does nothing doesn't wait", async () => {
    const p = open();
    await p.play.held(lantern, new THREE.Group());
    expect([p.asks.length, p.said, p.play.does, p.play.notReady]).toEqual([1, [], null, null]);
    expect([itemActs(lantern), itemActs(blaster)]).toEqual([false, true]);
  });

  it("on a network slower than it waits, one press is kept, carried out once, and never long after", async () => {
    for (const [late, uses] of [[1000, 1], [PLAY_LATE.keptMs + 500, 0]] as const) {
      const p = open();
      const held = p.play.held(blaster, new THREE.Group());
      expect(p.play.does).toBeNull();
      await tick(PLAY_LATE.waitMs);
      await held;
      expect([p.play.does, p.said]).toEqual([{ use: "Fire", second: "Reload" }, ["Dart blaster isn't ready yet. One moment…"]]);
      expect(p.rows.trigger(0)).toBe(true);
      expect(p.rows.trigger(0)).toBe(true);
      await tick(late);
      await p.asks[0]!.come();
      expect(p.real.told.filter((t) => t[0] === "use")).toHaveLength(uses);
      expect([p.asks.length, p.play.notReady]).toEqual([1, null]);
    }
  });

  it("where it can't be loaded it is in hand and says so; a press asks again, and so does time", async () => {
    const p = open();
    const held = p.play.held(blaster, new THREE.Group());
    await p.asks[0]!.fail();
    await held;
    const failed = "What Dart blaster does didn't load. Press again, or refresh the page.";
    expect([p.said, p.play.notReady]).toEqual([[failed], failed]);
    p.play.update(0.016);
    expect(p.asks).toHaveLength(1);
    p.rows.trigger(0);
    expect([p.asks.length, p.said.at(-1)]).toEqual([2, "Dart blaster isn't ready yet. One moment…"]);
    await p.asks[1]!.fail();
    expect(p.said.at(-1)).toBe(failed);
    await tick(PLAY_LATE.againMs * 2);
    p.play.update(0.016);
    expect(p.asks).toHaveLength(3);
    await p.asks[2]!.come();
    expect([p.play.does, p.play.notReady, p.real.told]).toEqual([{ use: "Fire", second: "Reload" }, null, [["held", "Dart blaster"]]]);
  });

  it("put away again before it came, nothing of it is left waiting", async () => {
    const p = open();
    const held = p.play.held(blaster, new THREE.Group());
    await p.play.held(null, null);
    await p.asks[0]!.come();
    await held;
    expect([p.real.told, p.said, p.play.does]).toEqual([[], [], null]);
  });
});

it("nothing of the kit's that is there from the start takes it, or what only it needs, along", () => {
  const src = new URL("../src/", import.meta.url);
  const late = ["play", "bullets", "bullet-heard", "bullet-sounds", "made-sound", "first-shape", "laser"];
  const seen = new Set<string>();
  const follow = (file: string): void => {
    if (seen.has(file)) return;
    seen.add(file);
    const text = readFileSync(new URL(file, src), "utf8");
    for (const [, words, to] of text.matchAll(/^(?:import|export)\s+(type\s+)?(?:[^;"]*?from\s+)?"(\.{1,2}\/[^"]+)\.js"/gm)) if (!words) follow(new URL(`${to}.ts`, new URL(file, src)).href.slice(src.href.length));
  };
  follow("three.ts");
  expect(seen.size).toBeGreaterThan(100);
  expect(late.filter((name) => seen.has(`${name}.ts`))).toEqual([]);
});
