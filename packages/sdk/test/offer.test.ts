// A place offers more than walking about (`controls.offer`, offer.ts; docs/plans/intent-in-every-mode.md, section 6):
// the orchestrator's answer A, with its three conditions. Time is the test's own.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { describeWorld } from "../src/menu-above.js";
import { OFFER_WAITS_MS, OFFER_WORDS } from "../src/offer.js";
import { createControls, type Controls } from "../src/ui/model.js";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const moving = (c: Controls) => c.view().sections.find((s) => s.id === "moving")?.items ?? [];
const offerRows = (c: Controls) => moving(c).filter((i) => i.id.startsWith("offer-"));
const said = (c: Controls) => {
  const out: string[] = [];
  c.onSay((t) => void out.push(t));
  return out;
};
const settle = async () => {
  await vi.advanceTimersByTimeAsync(OFFER_WAITS_MS + 50);
};

describe("a place's offer", () => {
  it("at a casual desk offers the intense way: a row in Moving leading the bar, Not now beside it, the line said once", async () => {
    const c = createControls({ title: "The Range" });
    c.setMoving("casual");
    const heard = said(c);
    let ran = 0;
    c.add({ id: "fps", section: "moving", label: "Casual", act: () => void ran++ });
    const offered = c.offer({ intense: true, pad: true, says: "This range is played the intense way." });
    const answers: boolean[] = [];
    offered.onAnswer((t) => void answers.push(t));
    // Not before the kit's own question would have come.
    expect(offerRows(c)).toEqual([]);
    await settle();
    const rows = offerRows(c);
    expect(rows.map((r) => r.label)).toEqual([OFFER_WORDS.intense, OFFER_WORDS.notNow]);
    expect(c.view().hotbar.some((i) => i.id === rows[0]!.id && i.lead)).toBe(true);
    expect(heard).toEqual(["This range is played the intense way."]);
    // Taken: the same switch as their own row in Moving.
    c.run(rows[0]!.id);
    await vi.advanceTimersByTimeAsync(0);
    expect(ran).toBe(1);
    expect(answers).toEqual([true]);
    expect(offered.taken).toBe(true);
    expect(offerRows(c)).toEqual([]);
  });

  it("turned down: told no, not put again in the visit, its row left in Moving to ask for it; done puts it away", async () => {
    const c = createControls({ title: "The Range" });
    c.setMoving("touch");
    const heard = said(c);
    const offered = c.offer({ pad: true, says: "This room is played with a stick and buttons." });
    const answers: boolean[] = [];
    offered.onAnswer((t) => void answers.push(t));
    await settle();
    expect(offerRows(c).map((r) => r.label)).toEqual([OFFER_WORDS.pad, OFFER_WORDS.notNow]);
    c.run(offerRows(c)[1]!.id);
    await vi.advanceTimersByTimeAsync(0);
    expect(answers).toEqual([false]);
    // Left: one plain row, not on the bar.
    const left = offerRows(c);
    expect(left.map((r) => r.label)).toEqual([OFFER_WORDS.pad]);
    expect(c.view().hotbar.some((i) => i.id.startsWith("offer-"))).toBe(false);
    // Asked for: taken.
    c.run(left[0]!.id);
    await vi.advanceTimersByTimeAsync(0);
    expect(answers).toEqual([false, true]);
    // The same place's offer again in this visit: said no more.
    const again = c.offer({ pad: true, says: "This room is played with a stick and buttons." });
    await settle();
    expect(heard).toHaveLength(1);
    again.done();
    expect(again.taken).toBe(false);
    expect(offerRows(c)).toEqual([]);
  });

  it("turned down is turned down for the visit, by kind: a later offer of that kind, whatever its words, comes up turned down", async () => {
    const c = createControls({ title: "The Range" });
    c.setMoving("touch");
    const heard = said(c);
    const first = c.offer({ pad: true, says: "The range is played with a stick and buttons." });
    await settle();
    // On the bar, short; in Moving, in full.
    const bar = c.view().hotbar.find((i) => i.id === "offer-1-show");
    expect([bar?.label, bar?.short]).toEqual([OFFER_WORDS.pad, OFFER_WORDS.padShort]);
    c.run("offer-1-not-now");
    await vi.advanceTimersByTimeAsync(0);
    first.done();
    // Another place, other words, the same kind: told no at once; its row in Moving only; nothing on the bar or said.
    const answers: boolean[] = [];
    const second = c.offer({ pad: true, says: "The arena is played with a stick and buttons too." });
    second.onAnswer((t) => void answers.push(t));
    expect(second.taken).toBe(false);
    await settle();
    expect(answers).toEqual([false]);
    expect(offerRows(c).map((r) => [r.id, r.label])).toEqual([["offer-2-show", OFFER_WORDS.pad]]);
    expect(c.view().hotbar.some((i) => i.id.startsWith("offer-"))).toBe(false);
    expect(heard).toEqual(["The range is played with a stick and buttons."]);
    // Asked for from its row: taken, and the kind is theirs again.
    c.run("offer-2-show");
    await vi.advanceTimersByTimeAsync(0);
    expect(answers).toEqual([false, true]);
    second.done();
    const third = c.offer({ pad: true, says: "A third." });
    await settle();
    expect(c.view().hotbar.some((i) => i.id === "offer-3-show")).toBe(true);
    third.done();
  });

  it("one at a time, and behind the kit's own questions", async () => {
    const c = createControls({ title: "The Range" });
    c.setMoving("casual");
    c.add({ id: "fps", section: "moving", label: "Casual", act: () => {} });
    // The kit's question on how they move at a desk, up.
    c.addSection({ id: "how-you-move-desk", label: "How you move", note: "You can change this whenever you like." });
    const first = c.offer({ intense: true, says: "One." });
    const second = c.offer({ intense: true, says: "Two." });
    await settle();
    expect(offerRows(c)).toEqual([]);
    // The question answered: its tab goes, and the first offer comes up; the second waits for it.
    c.addSection({ id: "how-you-move-desk", label: "How you move", note: "" });
    c.say("");
    await vi.advanceTimersByTimeAsync(10);
    expect(offerRows(c).map((r) => r.id)).toEqual(["offer-1-show", "offer-1-not-now"]);
    first.done();
    await vi.advanceTimersByTimeAsync(10);
    expect(first.taken).toBe(false);
    expect(offerRows(c).map((r) => r.id)).toEqual(["offer-2-show", "offer-2-not-now"]);
    second.done();
  });

  it("in a headset nothing is shown or said, and the world is told no at once; already intense, it is taken", async () => {
    const c = createControls({ title: "The Range" });
    const heard = said(c);
    c.setMoving("headset");
    const answers: boolean[] = [];
    c.offer({ pad: true, intense: true, says: "Played with a stick and buttons." }).onAnswer((t) => void answers.push(t));
    await settle();
    expect(answers).toEqual([false]);
    expect(offerRows(c)).toEqual([]);
    expect(heard).toEqual([]);
    c.setMoving("intense");
    const taken: boolean[] = [];
    c.offer({ intense: true, says: "Intense." }).onAnswer((t) => void taken.push(t));
    await vi.advanceTimersByTimeAsync(0);
    expect(taken).toEqual([true]);
  });

  it("under a client: the rows go up in Moving, the bar's lead never does", async () => {
    const c = createControls({ title: "The Range" });
    c.setMoving("touch");
    c.offer({ pad: true, says: "Played with a stick and buttons." });
    await settle();
    const up = describeWorld(c.view()) as { sections: { id: string; rows: { id: string; bar?: boolean }[] }[]; hand?: unknown[] };
    const rows = up.sections.find((s) => s.id === "moving")?.rows.filter((r) => r.id.startsWith("offer-")) ?? [];
    expect(rows.map((r) => r.id)).toEqual(["offer-1-show", "offer-1-not-now"]);
    expect(JSON.stringify(rows)).not.toMatch(/"bar":true/);
    expect(JSON.stringify(up.hand ?? [])).not.toMatch(/offer-/);
  });

  it("a pad taken on a touch screen puts the kit's stick and buttons up, and the place left puts them away", async () => {
    const c = createControls({ title: "The Range" });
    c.setMoving("touch");
    const offered = c.offer({ pad: true, says: "Played with a stick and buttons." });
    await settle();
    expect(c.pad).toBe(false);
    expect(c.view().pad).toBe(false);
    c.run("offer-1-show");
    await vi.advanceTimersByTimeAsync(0);
    expect(offered.taken).toBe(true);
    expect(c.pad).toBe(true);
    expect(c.view().pad).toBe(true);
    offered.done();
    expect(c.pad).toBe(false);
    // Turned down, nothing comes up.
    const again = c.offer({ pad: true, says: "Again." });
    await settle();
    c.run("offer-2-not-now");
    await vi.advanceTimersByTimeAsync(0);
    expect(c.pad).toBe(false);
    again.done();
  });
});
