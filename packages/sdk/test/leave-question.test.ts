// The question before leaving (leave-question.ts): what a world may say, that only "Go" goes, and that it fits.
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { createLeaveQuestion, layLeaveQuestion, LEAVE_ASKS, leaveWhy } from "../src/leave-question.js";
import type { Panels } from "../src/panels.js";

const at = (id: "stay" | "go", boxes: readonly { id: string; x: number; y: number; w: number; h: number }[]) => {
  const b = boxes.find((x) => x.id === id)!;
  return [b.x + b.w / 2, b.y + b.h / 2] as const;
};
/** In a headset, with a stand-in for the page's panels and its clock. */
const worn = () => {
  const opened: { content: any; opts: any; closed: boolean }[] = [];
  const panels = {
    open(content: any, opts: any) {
      const rec = { content, opts, closed: false };
      opened.push(rec);
      return { group: new THREE.Group(), close: () => { if (!rec.closed) { rec.closed = true; content.onClose?.(); } } } as never;
    },
  } as unknown as Panels;
  let ms = 0;
  // No canvas here: the words are measured by their length.
  (globalThis as any).OffscreenCanvas ??= class { width = 0; height = 0; getContext() { return null; } };
  const seen: boolean[] = [];
  const q = createLeaveQuestion({ panels, camera: new THREE.PerspectiveCamera(), flat: () => false, now: () => ms, onOpen: () => seen.push(q.open) });
  const press = (id: "stay" | "go") => { const p = opened.at(-1)!.content; p.onPress(...at(id, p.buttons())); };
  return { q, opened, press, later: (by: number) => (ms += by), seen };
};

describe("what leaving costs, as a sentence", () => {
  it("a plain yes is the kit's own words, a world's sentence is its own, and anything else asks nothing", () => {
    expect(leaveWhy(true)).toBe("Something here isn't saved yet.");
    expect(leaveWhy("  Your save is\n still on its way. ")).toBe("Your save is still on its way.");
    for (const no of [false, "", "   ", null, undefined]) expect(leaveWhy(no)).toBeNull();
    expect(leaveWhy("x".repeat(500))!.length).toBe(LEAVE_ASKS.most);
  });
});

describe("the question in a headset", () => {
  it("goes at Go, and only then", async () => {
    const w = worn();
    const said = w.q.ask("Why.");
    expect(w.q.open).toBe(true);
    // What lets go of the mouse and the keys runs with it already open.
    expect(w.seen).toEqual([true]);
    w.later(1000);
    w.press("go");
    expect(await said).toBe(true);
    expect([w.q.open, w.opened[0]!.closed, w.opened[0]!.opts.keep, w.opened[0]!.opts.over]).toEqual([false, true, false, true]);
  });
  it("Stay, the cross and being put away all stay", async () => {
    for (const how of ["stay", "cross", "away"] as const) {
      const w = worn();
      const said = w.q.ask("Why.");
      w.later(1000);
      if (how === "stay") w.press("stay");
      else if (how === "cross") w.opened[0]!.content.onClose();
      else w.q.close();
      expect(await said, how).toBe(false);
      expect(w.q.open, how).toBe(false);
    }
  });
  it("the second half of a double press is no Go", async () => {
    const w = worn();
    const said = w.q.ask("Why.");
    w.later(LEAVE_ASKS.restMs - 1);
    w.press("go");
    expect(w.q.open).toBe(true);
    w.later(1);
    w.press("go");
    expect(await said).toBe(true);
  });
  it("a second question answers the first with Stay", async () => {
    const w = worn();
    const first = w.q.ask("One.");
    const second = w.q.ask("Two.");
    expect(await first).toBe(false);
    expect([w.q.open, w.q.why]).toEqual([true, "Two."]);
    w.later(1000);
    w.press("go");
    expect(await second).toBe(true);
  });
});

describe("how it is laid out", () => {
  const measure = (t: string) => t.length * 18;
  it("wraps the words, cuts one that is wider than the panel, and keeps both buttons under them", () => {
    for (const why of [LEAVE_ASKS.why, "w".repeat(140), "Your save is still on its way, and the last three walls aren't on this device either."]) {
      const L = layLeaveQuestion(why, measure);
      for (const l of L.lines) expect(measure(l.text), l.text).toBeLessThanOrEqual(640 - 72);
      expect(L.lines.map((l) => l.text).join("").replace(/ /g, "")).toBe((why + LEAVE_ASKS.ask).replace(/ /g, ""));
      const last = L.lines.at(-1)!.y;
      for (const b of L.boxes) {
        expect(b.y).toBeGreaterThan(last + 34);
        expect(b.y + b.h).toBeLessThan(L.height);
      }
      expect(L.boxes.map((b) => [b.id, !!b.careful])).toEqual([["stay", false], ["go", true]]);
    }
  });
});
