// The card in the crossing chamber (docs/backlog/crossing-chamber-card.md, the shape agreed with BitPortal through the
// orchestrator, 2026-12-09): the guard, a press answering only an ask that waits, the countdown, choices and switches,
// pages, Stop, and an address drawn whole.
import { describe, expect, it } from "vitest";
import { ADDRESS, CARD, cardAt, cardFont, cleanCard, createCardModel, layCard, wrapWhole, type CrossingCard } from "../src/crossing-card.js";

/** Seven pixels a letter: a measure with no browser. */
const measure = (s: string) => s.length * 7;
const door = (more: Partial<CrossingCard> = {}): CrossingCard => ({
  title: "The Gallery",
  address: "https://gallery.bitblocks.network/rooms/east-wing?from=grove&ask=1",
  lines: [{ text: "You haven't been here before." }, { text: "Its publisher changed.", warn: true }],
  switches: [{ id: "mic", label: "Bring your microphone", on: false }, { id: "room", label: "Stay in this room (no room there)", on: false, enabled: false }],
  choices: [{ id: "as", label: "Go as", options: [{ id: "name", label: "By name" }, { id: "guest", label: "A guest" }], chosen: "name" }],
  pages: [{ id: "more", label: "More about this place", lines: [{ text: "A gallery of pictures." }] }],
  buttons: [{ id: "go", label: "Go" }, { id: "back", label: "Back" }],
  lead: "go",
  ...more,
});

describe("the card's model", () => {
  it("presses nothing sooner than the guard, then answers the ask and stays up", async () => {
    const m = createCardModel();
    const asked = m.ask(door(), 1000);
    expect(m.press("button:go", 1000 + CARD.guardMs - 1)).toBe(false);
    expect(m.press("button:go", 1000 + CARD.guardMs)).toBe(true);
    expect(await asked).toEqual({ button: "go", switches: { mic: false, room: false }, choices: { as: "name" } });
    expect(m.up).toBe(true);
    expect(m.read(3000)?.asking).toBe(false);
  });

  it("does nothing with a press while no ask waits, and never keeps it for the next", async () => {
    const m = createCardModel();
    const first = m.ask(door(), 0);
    m.press("button:back", 2000);
    await first;
    // Pressed with nothing waiting: nothing, not even a switch.
    expect(m.press("button:go", 3000)).toBe(false);
    expect(m.press("switch:mic", 3000)).toBe(false);
    const next = m.ask(door(), 4000);
    // The same card asked again: the guard isn't started again, and the next press is this one, not the old one.
    let got: string | null = null;
    void next.then((a) => (got = a.button));
    await Promise.resolve();
    expect(got).toBeNull();
    expect(m.press("button:go", 4001)).toBe(true);
    expect((await next).button).toBe("go");
  });

  it("starts the guard again where an update changes the buttons, and not where it doesn't", () => {
    const m = createCardModel();
    void m.ask(door(), 0);
    m.update({ lines: [{ text: "Signing your pass…" }] }, 5000);
    expect(m.read(5001)?.guarded).toBe(false);
    m.update({ buttons: [{ id: "go", label: "Try again" }, { id: "back", label: "Back" }] }, 6000);
    expect(m.read(6001)?.guarded).toBe(true);
    expect(m.press("button:go", 6500)).toBe(false);
    expect(m.press("button:go", 6000 + CARD.guardMs)).toBe(true);
  });

  it("leaves a disabled button, switch or option unpressed, the reason in its label", () => {
    const m = createCardModel();
    void m.ask(door({ buttons: [{ id: "go", label: "Go (signing…)", enabled: false }, { id: "back", label: "Back" }], choices: [{ id: "as", label: "Go as", options: [{ id: "name", label: "By name" }, { id: "guest", label: "A guest (not here)", enabled: false }], chosen: "name" }] }), 0);
    expect(m.press("button:go", 5000)).toBe(false);
    expect(m.press("switch:room", 5000)).toBe(false);
    expect(m.press("option:as:guest", 5000)).toBe(false);
    expect(m.read(5000)?.buttons.map((b) => b.enabled)).toEqual([false, true]);
  });

  it("tells each switch and choice pressed, and answers with them", async () => {
    const m = createCardModel();
    const seen: unknown[] = [];
    const asked = m.ask(door({ onChange: (now) => void seen.push(now) }), 0);
    expect(m.press("switch:mic", 10)).toBe(true);
    expect(m.press("option:as:guest", 20)).toBe(true);
    expect(seen).toEqual([
      { switches: { mic: true, room: false }, choices: { as: "name" } },
      { switches: { mic: true, room: false }, choices: { as: "guest" } },
    ]);
    m.press("button:go", 2000);
    expect(await asked).toEqual({ button: "go", switches: { mic: true, room: false }, choices: { as: "guest" } });
  });

  it("counts down on the card, answers timeout at 0 and nothing more, and Cancel or a page stops it", async () => {
    const m = createCardModel();
    const asked = m.ask(door({ countdown: 3 }), 0);
    m.tick(100);
    expect(m.read(100)?.countdown).toBe(3);
    m.tick(2100);
    expect(m.read(2100)?.countdown).toBe(1);
    m.tick(3000);
    expect((await asked).button).toBe("timeout");
    expect(m.up).toBe(true);
    expect(m.read(3000)?.countdown).toBeNull();

    const c = createCardModel();
    const cancelled = c.ask(door({ countdown: 5 }), 0);
    expect(c.press("cancel", 500)).toBe(false);
    expect(c.press("cancel", 1000)).toBe(true);
    expect((await cancelled).button).toBe("cancel");

    const p = createCardModel();
    const paged = p.ask(door({ countdown: 2 }), 0);
    p.press("page:more", 500);
    expect(p.read(500)?.page).toBe("more");
    p.tick(5000);
    expect(p.read(5000)?.countdown).toBeNull();
    let settled = false;
    void paged.then(() => (settled = true));
    await Promise.resolve();
    expect(settled).toBe(false);
    p.press("back", 5100);
    expect(p.read(5100)?.page).toBeNull();
  });

  it("shows only Stop while going straight through, under the guard, and the card after", async () => {
    const m = createCardModel();
    const stopped = m.stop(undefined, 0);
    expect(m.read(0)?.stop).toBe("Stop");
    expect(m.press("stop", 300)).toBe(false);
    expect(m.press("stop", 1000)).toBe(true);
    await stopped;
    expect(m.up).toBe(false);
    void m.ask(door(), 1100);
    expect(m.read(1200)?.stop).toBeNull();
    m.dismiss();
    expect(m.up).toBe(false);
    expect(m.read(1300)).toBeNull();
  });

  it("keeps three buttons at most, and a chosen that is one of the options", () => {
    const c = cleanCard(door({ buttons: [1, 2, 3, 4].map((n) => ({ id: `b${n}`, label: `B${n}` })), lead: "b4", choices: [{ id: "x", label: "X", options: [{ id: "a", label: "A", enabled: false }, { id: "b", label: "B" }], chosen: "z" }] }));
    expect(c.buttons.map((b) => b.id)).toEqual(["b1", "b2", "b3"]);
    expect(c.lead).toBeUndefined();
    expect(c.choices?.[0]?.chosen).toBe("b");
  });
});

describe("the card's layout", () => {
  it("never cuts the address: every letter is drawn, broken after a / or a . where it can be", () => {
    const address = door().address;
    const lines = wrapWhole(measure, address, "x", 200);
    expect(lines.join("")).toBe(address);
    for (const l of lines) expect(measure(l)).toBeLessThanOrEqual(200);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.some((l) => l.endsWith("…"))).toBe(false);
  });

  it("never ends a line of an address with a hyphen, so a reader can't take it for a wrap hyphen", () => {
    const address = "https://gallery.bitblocks.network/rooms/east-wing/the-long-hall-of-pictures-and-the-garden-beyond?from=grove";
    for (const width of [70, 100, 140, 200, 260, 330]) {
      const lines = wrapWhole(measure, address, "x", width);
      expect(lines.join("")).toBe(address);
      for (const l of lines) expect(measure(l)).toBeLessThanOrEqual(width);
      expect(lines.slice(0, -1).filter((l) => l.endsWith("-"))).toEqual([]);
    }
    // A run with no / . ? & = in reach breaks mid-word, with no mark, never at a hyphen.
    const run = wrapWhole(measure, "aaaa-bbbb-cccc-dddd-eeee-ffff", "x", 70);
    expect(run.join("")).toBe("aaaa-bbbb-cccc-dddd-eeee-ffff");
    expect(run.slice(0, -1).filter((l) => l.endsWith("-"))).toEqual([]);
  });

  it("draws the address 1.15 times the card's words (about 15 px), whole, its lines as tall as its letters", () => {
    const px = (f: string) => Number.parseFloat(f.split(" ")[1]!);
    expect(ADDRESS).toBe(1.15);
    expect(px(cardFont("address"))).toBeCloseTo(px(cardFont("text")) * 1.15, 5);
    expect(Math.round(px(cardFont("address")))).toBe(15);
    // Measured by its own size: larger letters, more lines, every letter still there.
    const sized = (s: string, f: string) => s.length * px(f) * 0.6;
    const m = createCardModel();
    void m.ask(door(), 0);
    const address = layCard(m, null, sized).boxes.find((b) => b.kind === "address")!;
    expect(address.lines.join("")).toBe(door().address);
    expect(address.h).toBeCloseTo(address.lines.length * px(cardFont("address")) * 1.35, 5);
  });

  it("lays out the card, its foot of buttons with the lead first, and what is pressed where", () => {
    const m = createCardModel();
    void m.ask(door({ buttons: [{ id: "back", label: "Back" }, { id: "go", label: "Go" }] }), 0);
    const L = layCard(m, null, measure);
    const buttons = L.boxes.filter((b) => b.kind === "button");
    expect(buttons.map((b) => b.id)).toEqual(["button:go", "button:back"]);
    expect(buttons.every((b) => !b.scrolls)).toBe(true);
    const go = buttons[0]!;
    expect(cardAt(L, go.x + 5, go.y + 5, 0)).toBe("button:go");
    const mic = L.boxes.find((b) => b.id === "switch:mic")!;
    expect(cardAt(L, mic.x + 5, mic.y + 5, 0)).toBe("switch:mic");
    expect(L.boxes.find((b) => b.kind === "address")?.lines.join("")).toBe(door().address);
    expect(L.height).toBeLessThanOrEqual(CARD.most);
  });

  it("scrolls what doesn't fit, the buttons staying at the foot, and shows the countdown with Cancel", () => {
    const m = createCardModel();
    const many = Array.from({ length: 40 }, (_, i) => ({ text: `Line ${i} of what to know before going on through this door.` }));
    void m.ask(door({ lines: many, countdown: 3 }), 0);
    const L = layCard(m, 3, measure);
    expect(L.height).toBe(CARD.most);
    expect(L.content).toBeGreaterThan(L.view.h);
    expect(L.boxes.find((b) => b.id === "count")?.lines).toEqual(["Continuing in 3…"]);
    const cancel = L.boxes.find((b) => b.id === "cancel")!;
    expect(cancel.y).toBeGreaterThanOrEqual(L.view.h);
    // A row scrolled out of view isn't pressed.
    const mic = L.boxes.find((b) => b.id === "switch:mic")!;
    expect(cardAt(L, mic.x + 5, mic.y + 5, 0)).not.toBe("switch:mic");
    expect(cardAt(L, mic.x + 5, mic.y - (L.content - L.view.h) + 5, L.content - L.view.h)).toBe("switch:mic");
  });

  it("reads the open page's own lines for a trial, and none while the card itself is up", () => {
    const m = createCardModel();
    void m.ask(door(), 0);
    expect(m.read(0)?.pageLines).toEqual([]);
    m.openPage("more");
    const r = m.read(0)!;
    expect([r.page, r.pageLines]).toEqual(["more", [{ text: "A gallery of pictures." }]]);
    // The card's own lines are still the card's.
    expect(r.lines.map((l) => l.text)).toEqual(["You haven't been here before.", "Its publisher changed."]);
    m.openPage(null);
    expect(m.read(0)?.pageLines).toEqual([]);
    const s = createCardModel();
    void s.stop("Stop", 0);
    expect(s.read(0)?.pageLines).toEqual([]);
  });

  it("lays out a page with Back and no buttons, and Stop alone", () => {
    const m = createCardModel();
    void m.ask(door(), 0);
    m.openPage("more");
    const L = layCard(m, null, measure);
    expect(L.boxes.map((b) => b.kind)).toEqual(["back", "title", "line"]);
    const s = createCardModel();
    void s.stop("Stop", 0);
    expect(layCard(s, null, measure).boxes.map((b) => b.id)).toEqual(["stop"]);
  });
});
