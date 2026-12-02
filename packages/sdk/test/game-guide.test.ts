// docs/a-game-with-items.md is a guide for strangers (docs/backlog/guides-for-items-and-games.md): held to the kit
// here, so it can't go stale without the gate saying so. Everything it points at exists, the words it says are said
// to the room are the kit's, and its worked example (docs/examples/a-round.ts) runs against the kit's own controls.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { HEALTH } from "@nswp/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { targetPractice } from "../../../docs/examples/a-round.js";
import { createControls } from "../src/ui/model.js";
import { WORLD_BODIES_MOST, type WorldLanded, type WorldPlay } from "../src/world-play.js";

const root = join(import.meta.dirname, "../../..");
const guide = join(root, "docs", "a-game-with-items.md");
const text = readFileSync(guide, "utf8");

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("docs/a-game-with-items.md", () => {
  it("points only at files that exist, and has no key in it", () => {
    const links = [...text.matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)].map((m) => m[1]!).filter((l) => !/^[a-z]+:/.test(l));
    expect(links.length).toBeGreaterThan(8);
    for (const link of links) expect(existsSync(resolve(dirname(guide), link)), link).toBe(true);
    for (const path of ["sites/arcade/src/main.ts", "packages/sdk/src/play.ts"]) expect(existsSync(join(root, path)), path).toBe(true);
    expect(text).not.toMatch(/\b[0-9a-f]{64}\b/);
  });

  it("says to the room only what the room hears, and health as the kit keeps it", () => {
    // The words a room carries of items in play (room.ts), every one named, and no other.
    const room = readFileSync(join(root, "packages", "sdk", "src", "room.ts"), "utf8");
    const words = /const PLAY_WORD = \/\^\(([a-z|]+)\):\//.exec(room)![1]!.split("|");
    for (const w of words) expect(text).toContain(`\`${w}:\``);
    expect([...text.matchAll(/`([a-z]+):`/g)].map((m) => m[1]).sort()).toEqual([...words].sort());
    expect(text).toContain(`full at ${HEALTH.full}`);
    expect(text).toContain(`after ${HEALTH.restSeconds} s`);
    expect(text).toContain(`down for ${HEALTH.downSeconds} s`);
    expect(text).toContain(`At most ${WORLD_BODIES_MOST} bodies hold at once`);
  });

  it("with items in play, its example counts the visitor's own shots come to rest on a target, in every way of playing", async () => {
    const controls = createControls({ title: "The Range" });
    let hear: ((l: WorldLanded) => void) | null = null;
    const play = { onLanded: (fn: (l: WorldLanded) => void) => ((hear = fn), () => void (hear = null)) } as unknown as WorldPlay;
    const a = { name: "a" };
    const wall = { name: "wall" };
    const kept: number[] = [];
    const round = targetPractice(controls, [a], { play, seconds: 10, record: (n) => void kept.push(n) });
    // No clicks are taken on the targets: the shot is the item's own, however it is fired.
    expect(controls.meantThings()).toEqual([]);
    const land = (l: Partial<WorldLanded>) => hear?.({ by: "", mine: true, item: "i", name: "dart", id: 1, at: [0, 0, 0], on: "world", who: null, object: a as never, part: null, how: "flown", ...l });
    round.start();
    land({});
    land({ object: wall as never });
    land({ mine: false, by: "f".repeat(64) });
    land({ mine: false, by: "range-guard" });
    land({ on: "person", who: "f".repeat(64), object: null, how: "said" });
    expect(round.hits).toBe(1);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(kept).toEqual([1]);
    round.leave();
    expect(hear).toBeNull();
  });

  it("its worked example runs against the kit: the bar steps aside, a target counts, the time ends it, the score is kept", async () => {
    const controls = createControls({ title: "The Range" });
    controls.setMoving("casual");
    const said: string[] = [];
    controls.onSay((t) => void said.push(t));
    const a = { name: "a" };
    const b = { name: "b" };
    const kept: number[] = [];
    const round = targetPractice(controls, [a, b], { seconds: 30, record: (n) => void kept.push(n) });
    // Before a round, a target counts for nothing.
    controls.meanOn("fire", a);
    round.start();
    expect(controls.view().playing).toBe(true);
    controls.meanOn("fire", a);
    controls.meanOn("fire", b);
    // Not a target: nothing.
    controls.meanOn("fire", { name: "the floor" });
    expect(round.hits).toBe(2);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(round.running).toBe(false);
    expect(controls.view().playing).toBe(false);
    expect(kept).toEqual([2]);
    // The round's own words (the kit says its own too, as the bar steps aside).
    expect(said.filter((t) => /^(Go|Time)\b/.test(t))).toEqual(["Go: 30 seconds.", "Time. 2 hits."]);
    // Left: nothing more is heard.
    round.leave();
    expect(controls.meantThings()).toEqual([]);
    round.start();
    controls.meanOn("fire", a);
    expect(round.hits).toBe(0);
    round.leave();
  });
});
