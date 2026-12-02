// docs/controls-in-every-mode.md is a guide for strangers (docs/backlog/guides-for-items-and-games.md): held to the
// kit here, so it can't go stale without the gate saying so. Its table is the kit's table, everything it points at
// exists, and its worked example (docs/examples/controls-in-every-mode.ts) runs against the kit's own controls.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { meaningSaid, type Meaning, type PlayingWay } from "@nswp/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openRange } from "../../../docs/examples/controls-in-every-mode.js";
import { MEANT_THINGS_MOST } from "../src/means.js";
import { OFFER_WAITS_MS, OFFER_WORDS } from "../src/offer.js";
import { createControls } from "../src/ui/model.js";

const root = join(import.meta.dirname, "../../..");
const guide = join(root, "docs", "controls-in-every-mode.md");
const text = readFileSync(guide, "utf8");

const handlers = new Map<string, Set<(e: unknown) => void>>();
const g = globalThis as unknown as { addEventListener?: unknown; removeEventListener?: unknown };
beforeEach(() => {
  handlers.clear();
  g.addEventListener = (type: string, fn: (e: unknown) => void) => void (handlers.get(type) ?? handlers.set(type, new Set()).get(type)!).add(fn);
  g.removeEventListener = (type: string, fn: (e: unknown) => void) => void handlers.get(type)?.delete(fn);
  vi.useFakeTimers();
});
afterEach(() => {
  delete g.addEventListener;
  delete g.removeEventListener;
  vi.useRealTimers();
});
const key = (type: "keydown" | "keyup", code: string) => {
  for (const fn of [...(handlers.get(type) ?? [])]) fn({ code, repeat: false, ctrlKey: false, metaKey: false, altKey: false, target: null });
};

describe("docs/controls-in-every-mode.md", () => {
  it("points only at files that exist, and has no key in it", () => {
    const links = [...text.matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)].map((m) => m[1]!).filter((l) => !/^[a-z]+:/.test(l));
    expect(links.length).toBeGreaterThan(4);
    for (const link of links) expect(existsSync(resolve(dirname(guide), link)), link).toBe(true);
    expect(text).not.toMatch(/\b[0-9a-f]{64}\b/);
    expect(text).not.toMatch(/nsec1[0-9a-z]+/);
  });

  it("its table is the kit's table, cell by cell", () => {
    const ways: PlayingWay[] = ["headset", "intense", "casual", "touch"];
    const rows = [...text.matchAll(/^\| ([a-z-]+) \| (.+) \|$/gm)].filter((m) => !["Way", "Meaning"].includes(m[1]!) && m[2]!.split(" | ").length === 4);
    expect(rows.length).toBeGreaterThanOrEqual(6);
    for (const [, meaning, cells] of rows) {
      cells!.split(" | ").forEach((cell, i) => expect(cell, `${meaning} ${ways[i]}`).toBe(meaningSaid(meaning as Meaning, ways[i]!)));
    }
  });

  it("names the kit's own words for an offer", () => {
    for (const words of Object.values(OFFER_WORDS)) expect(text).toContain(`"${words}"`);
    expect(text).toContain(`at most ${MEANT_THINGS_MOST} things`);
  });

  it("its worked example runs against the kit: keys, a press on the ball, an agent, the offer, and leaving", async () => {
    const controls = createControls({ title: "The Range" });
    controls.setMoving("casual");
    const ball = { name: "ball" };
    const range = openRange(controls, ball);
    // A click on the ball takes it, with the ball.
    expect(controls.meantThings().map((t) => [t.meaning, t.thing])).toEqual([["take", ball]]);
    controls.meanOn("take", ball);
    // The offer comes up after the kit's own question would have, and is turned down.
    await vi.advanceTimersByTimeAsync(OFFER_WAITS_MS + 50);
    const notNow = controls.view().sections.find((s) => s.id === "moving")?.items.find((i) => i.label === OFFER_WORDS.notNow);
    expect(notNow).toBeTruthy();
    controls.run(notNow!.id);
    await vi.advanceTimersByTimeAsync(0);
    // At an intense desk, R reloads.
    controls.setMoving("intense");
    key("keydown", "KeyR");
    key("keyup", "KeyR");
    // An agent fires through the same call.
    range.means.mean("fire", true);
    range.means.mean("fire", false);
    range.leave();
    // Left: nothing more is heard, and nothing is meant on the ball.
    key("keydown", "KeyR");
    expect(controls.meantThings()).toEqual([]);
    expect(range.log).toEqual(["playing: casual", "take: the ball", "offer: not now", "now playing: intense", "reload", "fire: down", "fire: up"]);
  });
});
