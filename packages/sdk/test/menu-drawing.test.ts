import { vi, describe, expect, it } from "vitest";
import { createMenuDrawing, boxAt, chatAt, chatPresses, drawBar, drawSheet, kindLaid, layChat, laySheet, layBar, tabsBand, wrapWords, type Measure } from "../src/menu-drawing.js";
import { createControls, type UiItemView } from "../src/ui/model.js";
import { scrollMore, SHEET_LOOK } from "../src/ui/sheet-look.js";

/**
 * The headset's menu, laid out as the flat menu is (menu-drawing.ts; docs/plans/headset-menu.md). Words are measured
 * here by a stand-in: each letter is 0.55 of its font's size, so the numbers below are worked out by hand from the
 * flat menu's own styles. `trials/headset-menu-same.mjs` holds the layout to the flat menu in a real browser, within
 * 2 px; this holds it to known numbers in the gate, so a change to either is seen.
 */
const measure: Measure = (text, font) => text.length * 0.55 * Number(/ ([\d.]+)px /.exec(font)![1]);

const view = (add: (c: ReturnType<typeof createControls>) => void) => {
  const c = createControls({ title: "A world" });
  add(c);
  return c.view();
};
const act = () => {};

it("an opted-in world can keep its tools beside the active slider on the wrist", () => {
  const v = view(c => {
    c.addSection({id:"tools",label:"Tools",toolRail:true});
    c.add({id:"raise",label:"Raise",kind:"tile",section:"tools",act},
      {id:"radius",label:"Radius",kind:"slider",section:"tools",act,slider:{value:()=>1,max:()=>20}});
  });
  const s = v.sections.find(s => s.id === "tools")!;
  s.world = true;
  for (const width of [480,780]) {
    const rows=laySheet(v,"tools",{measure,width}).rows;
    const tile=rows.find(b=>b.id==="act:raise")!, slider=rows.find(b=>b.id==="act:radius")!;
    expect(slider.y).toBeLessThan(tile.y+tile.h);
    expect(slider.x).toBeGreaterThan(tile.x+tile.w);
    expect(slider.x+slider.w).toBeLessThanOrEqual(width);
  }
});

describe("the headset's menu, laid out as the flat one", () => {
  it("draws every kind of row ui/model.ts has, each its way: in a column, across, or in a run", () => {
    const all: Record<UiItemView["kind"], "half" | "full" | "run"> = { button: "half", copy: "half", save: "half", swatch: "run", tile: "run", line: "full", field: "full", file: "full", slider: "full" };
    for (const [kind, laid] of Object.entries(all)) expect(kindLaid({ kind, tone: "normal" } as UiItemView), kind).toBe(laid);
    expect(kindLaid({ kind: "button", tone: "primary" } as UiItemView)).toBe("full");
  });

  it("at a desk: tabs along the top, rows in two columns, a wide press across both", () => {
    const v = view((c) => {
      c.addSection({ id: "s", label: "Sound" });
      c.add({ id: "a", section: "s", label: "One", act }, { id: "b", section: "s", label: "Two", act }, { id: "c", section: "s", label: "Three", act, tone: "primary" }, { id: "d", section: "s", label: "Four", act });
    });
    const L = laySheet(v, "s", { measure, width: 780 });
    // The strip: 1 of edge, 12 of room, then each tab 9 + a 20.15 icon + 8 + its 2 px line under it.
    const tab = L.tabs.find((t) => t.id === "tab:s")!;
    expect(tab.y).toBe(13);
    expect(tab.h).toBeCloseTo(39.15, 2);
    const rows = Object.fromEntries(L.rows.map((b) => [b.id, b]));
    // The list: under the strip, its line, 12 of room; 754 wide inside, two columns of 374 with 6 between.
    expect(rows["act:a"]!.x).toBe(13);
    expect(rows["act:a"]!.y).toBeCloseTo(65.15, 2);
    expect(rows["act:a"]!.w).toBe(374);
    expect(rows["act:b"]!.x).toBe(393);
    expect(rows["act:b"]!.y).toBeCloseTo(rows["act:a"]!.y, 5);
    expect(rows["act:a"]!.h).toBe(46);
    expect(rows["act:c"]).toMatchObject({ x: 13, w: 754 });
    expect(rows["act:c"]!.y).toBeCloseTo(65.15 + 46 + 6, 2);
    // A half row after a wide one starts a row of its own, in the first column.
    expect(rows["act:d"]).toMatchObject({ x: 13 });
    expect(rows["act:d"]!.y).toBeCloseTo(65.15 + 2 * (46 + 6), 2);
    // Close at the foot's right, 38 tall, 12 in from the edge.
    expect(L.close.x + L.close.w).toBe(780 - 1 - 12);
    expect(L.close.h).toBe(SHEET_LOOK.foot.close.height);
  });

  it("gives a line with no icon no room for one, and a row's small words their gap, as the flat sheet does", () => {
    const words = "a word ".repeat(15).trim();
    const v = view((c) => c.add(
      { id: "plain", section: "sound", label: words, kind: "line", act },
      { id: "marked", section: "sound", label: words, kind: "line", icon: "sound", act },
      { id: "small", section: "sound", label: "One", detail: "What it does", act },
    ));
    const rows = Object.fromEntries(laySheet(v, "sound", { measure, width: 780 }).rows.map((b) => [b.id, b]));
    // 104 letters are 743.6 wide: more than the 730 between a line's margins, so both wrap, the one with an icon sooner.
    expect(rows["line:plain"]!.lines!.length).toBe(2);
    expect(rows["line:plain"]!.lines![0]!.length).toBeGreaterThan(rows["line:marked"]!.lines![0]!.length);
    const one = (icon?: "sound") => laySheet(view((c) => c.add({ id: "l", section: "sound", label: "Build", kind: "line", ...(icon ? { icon } : {}), act })), "sound", { measure, width: 780 }).rows.find((b) => b.id === "line:l")!.h;
    // Its words, 17.55, and 4 above and below; with an icon, the icon's 20.15 and the 1 it stands lower.
    expect(one()).toBeCloseTo(25.55, 2);
    expect(one("sound")).toBeCloseTo(29.15, 2);
    // The edge and room, 18, the label's 17.55, 2 between, and the small words' 14.39.
    expect(rows["act:small"]!.h).toBeCloseTo(51.94, 2);
  });

  it("on a phone's width, and on the wrist: one column", () => {
    const v = view((c) => c.add({ id: "a", section: "sound", label: "One", act }, { id: "b", section: "sound", label: "Two", act }));
    const L = laySheet(v, "sound", { measure, width: 480 });
    const [a, b] = ["act:a", "act:b"].map((id) => L.rows.find((r) => r.id === id)!);
    expect(a!.w).toBe(480 - 2 - 24);
    expect(b!.x).toBe(a!.x);
    expect(b!.y).toBeCloseTo(a!.y + 46 + 6, 5);
  });

  it("is one size on every tab, the tallest's, so it doesn't jump as tabs change", () => {
    const v = view((c) => {
      for (let i = 0; i < 12; i++) c.add({ id: `r${i}`, section: "sound", label: `Row ${i}`, act });
      c.add({ id: "x", section: "look", label: "Only one", act });
    });
    const heights = v.sections.map((s) => laySheet(v, s.id, { measure, width: 780 }).height);
    expect(new Set(heights).size).toBe(1);
    // Rounded up, as the flat menu's is.
    expect(Number.isInteger(heights[0])).toBe(true);
  });

  it("makes a said line's More pressable in the strip, and lays the whole out once it is pressed (room-notice-one-line)", () => {
    const v = view((c) => {
      c.addSection({ id: "bag", label: "Bag" });
      for (let i = 0; i < 3; i++) c.add({ id: `r${i}`, section: "bag", label: `Row ${i}`, act });
    });
    const line = laySheet(v, "bag", { measure, width: 780, most: 420, says: "You are in the room", saysMore: true });
    // The line with More behind it: one line, and the strip is the press (a ray's, an engine's) that shows the rest.
    expect(line.says.id).toBe("says-more");
    expect(line.says.lines).toEqual(["You are in the room"]);
    expect(boxAt(line, "says-more", 0)).toEqual(line.says);
    // With nothing behind it, or nothing said, it is no press.
    expect(laySheet(v, "bag", { measure, width: 780, most: 420, says: "Saved" }).says.id).toBe("says");
    expect(laySheet(v, "bag", { measure, width: 780, most: 420, saysMore: true }).says.id).toBe("says");
    expect(boxAt(laySheet(v, "bag", { measure, width: 780, most: 420, says: "Saved" }), "says-more", 0)).toBeNull();
    // Pressed: the whole, in place, as tall as it wraps; the sheet the size it was.
    const whole = laySheet(v, "bag", { measure, width: 780, most: 420, says: "You are in the room. Others here can see you. Your microphone is off: Mic, beside Leave, turns it on. Leave is where Join was. Arrive unseen, in Room, keeps you out until you join." });
    expect(whole.says.id).toBe("says");
    expect(whole.says.lines!.length).toBeGreaterThan(1);
    expect(whole.height).toBe(line.height);
  });

  it("gives More its own line in the strip where it doesn't fit after the words, as the flat strip's button wraps", () => {
    const v = view((c) => {
      c.addSection({ id: "bag", label: "Bag" });
      for (let i = 0; i < 30; i++) c.add({ id: `r${i}`, section: "bag", label: `Row ${i}`, act });
    });
    const at = (says: string, saysMore: boolean) => laySheet(v, "bag", { measure, width: 780, most: 600, says, ...(saysMore ? { saysMore } : {}) });
    // The most words that still fill one line: More, after them, doesn't fit there.
    let n = 1;
    while (at(Array(n + 1).fill("word").join(" "), false).says.lines!.length === 1) n++;
    const full = Array(n).fill("word").join(" ");
    const one = at(full, false);
    const more = at(full, true);
    expect(more.says.lines).toEqual(one.says.lines);
    expect(more.says.h).toBeGreaterThan(one.says.h + 10);
    // The strip grows up into the rows' room, and the sheet stays its size (headset-menu-same's note.y, 2026-12-16).
    expect(more.rowsAt!.h).toBeCloseTo(one.rowsAt!.h - (more.says.h - one.says.h), 5);
    expect(more.height).toBe(one.height);
    // A short line has room for More after it: no line more.
    expect(at("You are in the room", true).says.h).toBe(at("You are in the room", false).says.h);
  });

  it("keeps a gap between a tab's note and the line said under it, in a sheet as tall as it may be", () => {
    const v = view((c) => {
      c.addSection({ id: "bag", label: "Bag", note: "word ".repeat(80).trim() });
      for (let i = 0; i < 30; i++) c.add({ id: `r${i}`, section: "bag", label: `Row ${i}`, act });
    });
    const L = laySheet(v, "bag", { measure, width: 780, most: 420, says: "Saved" });
    expect(L.height).toBe(420);
    expect(L.says.y - (L.note!.y + L.note!.h)).toBeCloseTo(SHEET_LOOK.says.before, 5);
  });

  it("scrolls a tab that is taller than its room, and says so", () => {
    const v = view((c) => {
      for (let i = 0; i < 40; i++) c.add({ id: `r${i}`, section: "sound", label: `Row ${i}`, act });
    });
    const L = laySheet(v, "sound", { measure, width: 780, most: 420 });
    expect(L.height).toBe(420);
    expect(L.rowsAt!.h).toBeLessThan(L.rowsContent);
  });

  it("fades the list's edge where more of it is above or below, by the same rule as the flat list", () => {
    expect(scrollMore(0, 300, 300)).toEqual({ above: false, below: false });
    expect(scrollMore(0, 300, 600)).toEqual({ above: false, below: true });
    expect(scrollMore(150, 300, 600)).toEqual({ above: true, below: true });
    expect(scrollMore(300, 300, 600)).toEqual({ above: true, below: false });
    // A browser's scroll stops a fraction short of its end: that is the end.
    expect(scrollMore(299.6, 300, 600)).toEqual({ above: true, below: false });
    const v = view((c) => {
      for (let i = 0; i < 40; i++) c.add({ id: `r${i}`, section: "sound", label: `Row ${i}`, act });
    });
    const L = laySheet(v, "sound", { measure, width: 780, most: 420 });
    const R = L.rowsAt!;
    const F = SHEET_LOOK.rows.fade;
    // A stand-in canvas: every call is taken and none draws, and each top-to-bottom fade is noted where it is filled.
    const fadesAt = (rowsScroll: number) => {
      const fades: string[] = [];
      let gradient: { y0: number; y1: number } | null = null;
      const g = new Proxy({} as Record<string | symbol, unknown>, {
        get: (t, k) => {
          if (k === "createLinearGradient") return (x0: number, y0: number, x1: number, y1: number) => ((gradient = x0 === x1 && y1 > y0 ? { y0, y1 } : null), { addColorStop: () => {} });
          if (k === "fillRect") return (_x: number, y: number, _w: number, h: number) => {
            if (gradient && t.fillStyle && typeof t.fillStyle === "object" && Math.abs(h - F) < 0.01) fades.push(Math.abs(y - (R.y + 1)) < 0.01 ? "above" : Math.abs(y + h - (R.y + R.h)) < 0.01 ? "below" : `at ${y}`);
          };
          if (k === "measureText") return (s: string) => ({ width: s.length * 7 });
          if (k in t) return t[k];
          return () => {};
        },
        set: (t, k, value) => {
          if (k === "fillStyle" && typeof value === "object") t.fillStyle = gradient ? value : null;
          else t[k] = value;
          return true;
        },
      });
      // The icons' shapes: nothing here draws them.
      const had = (globalThis as { Path2D?: unknown }).Path2D;
      (globalThis as { Path2D?: unknown }).Path2D = class {};
      try {
        drawSheet(g as unknown as CanvasRenderingContext2D, v, L, { scale: 1, rowsScroll });
      } finally {
        (globalThis as { Path2D?: unknown }).Path2D = had;
      }
      return fades;
    };
    const most = L.rowsContent - R.h;
    expect(fadesAt(0)).toEqual(["below"]);
    expect(fadesAt(most / 2)).toEqual(["above", "below"]);
    expect(fadesAt(most)).toEqual(["above"]);
    // A tab that fits its room has nothing to fade.
    const short = view((c) => c.add({ id: "a", section: "sound", label: "One", act }));
    const S = laySheet(short, "sound", { measure, width: 780, most: 420 });
    expect(S.rowsContent).toBeLessThanOrEqual(S.rowsAt!.h);
    expect(scrollMore(0, S.rowsAt!.h, S.rowsContent)).toEqual({ above: false, below: false });
  });

  it("gives a said line that wraps its lines in the strip, to four, from the rows' room, as the flat sheet does", () => {
    // A tab filled past its room, with a note: the flat sheet's Bag at a desk, where the arrival line wrapped (2026-12-11).
    const v = view((c) => {
      c.addSection({ id: "bag", label: "Bag", note: "What you carry, kept in this browser." });
      for (let i = 0; i < 40; i++) c.add({ id: `r${i}`, section: "bag", label: `Row ${i}`, act });
    });
    const one = laySheet(v, "bag", { measure, width: 780, most: 420 });
    // 754 wide inside its margins; its words 728 (12 each side, the 2 px edge): 101 letters a line at 7.15 each.
    const two = laySheet(v, "bag", { measure, width: 780, most: 420, says: "You are in the room: others here can see you, and hear you if your microphone is on. Press Leave the room to go unseen." });
    const many = laySheet(v, "bag", { measure, width: 780, most: 420, says: "word ".repeat(200).trim() });
    // One line high with nothing said: a line of 13 px type at 1.35, and 18 of room.
    expect(one.says.h).toBeCloseTo(13 * 1.35 + 18, 2);
    expect(one.says.lines).toBeUndefined();
    // Two lines: 8 above, 8 below, each line 17.55.
    expect(two.says.lines).toHaveLength(2);
    expect(two.says.h).toBeCloseTo(16 + 2 * 17.55, 2);
    // Never more than four, however long, as the flat strip's line-clamp.
    expect(many.says.lines).toHaveLength(4);
    expect(many.says.h).toBeCloseTo(16 + 4 * 17.55, 2);
    // The sheet is the size it was; the strip's top, the note and the rows' room move up by what the strip grew.
    const grew = two.says.h - one.says.h;
    expect([two.height, two.says.y + two.says.h]).toEqual([one.height, one.says.y + one.says.h]);
    expect(two.note!.y).toBeCloseTo(one.note!.y - grew, 6);
    expect(two.rowsAt!.h).toBeCloseTo(one.rowsAt!.h - grew, 6);
    expect(two.tabs).toEqual(one.tabs);
  });

  it("slides the strip of tabs along to bring the open one into sight, clear of the arrows", () => {
    const v = view((c) => {
      for (let i = 0; i < 16; i++) c.addSection({ id: `t${i}`, label: `A long tab ${i}` });
      for (let i = 0; i < 16; i++) c.add({ id: `r${i}`, section: `t${i}`, label: "Row", act });
    });
    const last = v.sections.at(-1)!.id;
    const L = laySheet(v, last, { measure, width: 780 });
    const t = L.tabs.find((x) => x.id === `tab:${last}`)!;
    expect(L.more.left).toBe(true);
    expect(t.x - L.tabsScroll + t.w).toBeLessThanOrEqual(780 - 2 + 0.01);
    const first = laySheet(v, v.sections[0]!.id, { measure, width: 780 });
    expect(first.tabsScroll).toBe(0);
    expect(first.more).toEqual({ left: false, right: true });
  });

  it("draws and offers only whole tabs, clear of the strip's arrows: never half a tab by an arrow", () => {
    const v = view((c) => {
      for (let i = 0; i < 18; i++) c.addSection({ id: `t${i}`, label: `A long tab ${i}` });
      for (let i = 0; i < 18; i++) c.add({ id: `r${i}`, section: `t${i}`, label: "Row", act });
    });
    const arrow = 1 + SHEET_LOOK.tabs.more.width;
    const at = (scroll: number) => laySheet(v, "t0", { measure, width: 780, tabsScroll: scroll, bring: false });
    // Slid so that a tab's right edge stands `gap` past the right arrow's inner edge, with an arrow on each side.
    const slid = (id: string, gap: number) => {
      const t = at(0).tabs.find((x) => x.id === id)!;
      const L = at(t.x + t.w - (780 - arrow) - gap);
      expect(L.more).toEqual({ left: true, right: true });
      return L;
    };
    // Its edge under the arrow, by a little or by half the tab: not offered, and the band ends at its left.
    for (const gap of [1, 5, 30]) {
      const L = slid("tab:t9", gap);
      const t = L.tabs.find((x) => x.id === "tab:t9")!;
      expect(boxAt(L, "tab:t9", 0), `${gap} under`).toBeNull();
      expect(tabsBand(L).to).toBeCloseTo(t.x - L.tabsScroll, 5);
    }
    // Wholly clear of it: there to press, where it is drawn, and inside the band.
    const L = slid("tab:t9", -2);
    const t = L.tabs.find((x) => x.id === "tab:t9")!;
    expect(boxAt(L, "tab:t9", 0)).toMatchObject({ id: "tab:t9", x: t.x - L.tabsScroll });
    expect(tabsBand(L).to).toBeGreaterThanOrEqual(t.x - L.tabsScroll + t.w);
    // The same at the left arrow: a tab whose left edge is under it is not offered; one wholly clear of it is.
    const left = (gap: number) => {
      const t = at(0).tabs.find((x) => x.id === "tab:t9")!;
      return at(t.x - arrow - gap);
    };
    expect(boxAt(left(-3), "tab:t9", 0)).toBeNull();
    expect(boxAt(left(2), "tab:t9", 0)).not.toBeNull();
  });

  it("wraps a row's long words onto more lines, and the row grows for them", () => {
    const long = "A row whose words are far too many to fit on one line of a column at a desk, so they wrap";
    const v = view((c) => c.add({ id: "a", section: "sound", label: long, act }));
    const a = laySheet(v, "sound", { measure, width: 780 }).rows.find((r) => r.id === "act:a")!;
    expect(a.lines!.length).toBeGreaterThan(1);
    expect(a.h).toBeCloseTo(2 + 16 + a.lines!.length * 13 * 1.35, 5);
    expect(wrapWords(measure, "one two", "500 13px x", 1)).toEqual(["one", "two"]);
  });

  it("lays the bar out as the flat one: keys 62 wide, 10 apart, the tabs kept on it after a line", () => {
    const v = view((c) => {
      c.add({ id: "j", label: "Join", act, hotbar: true }, { id: "k", label: "Jump", act, hotbar: true }, { id: "s", section: "sound", label: "Sound on", act });
      c.setPinned("sound", true);
    });
    const B = layBar(v, { measure });
    expect(B.keys.map((k) => k.x)).toEqual([14, 86, 158 + 15]);
    expect(B.keys.at(-1)!.id).toBe("tab:sound");
    expect(B.theirs).not.toBeNull();
  });

  it("makes a key wider for a word longer than it, as the flat key's min-content does, with larger text", () => {
    const v = view((c) => {
      c.add({ id: "m", label: "Microphone", act, hotbar: true }, { id: "k", label: "Jump", act, hotbar: true });
    });
    // At 1.3 the key's name is 0.84 × 13 × 1.3 = 14.196 px: "Microphone" is 10 × 0.55 × 14.196 = 78.078 wide.
    const B = layBar({ ...v, theme: { ...v.theme, scale: 1.3 } }, { measure });
    expect(B.keys[0]!.w).toBeCloseTo(78.078, 3);
    expect(B.keys[0]!.lines).toEqual(["Microphone"]);
    expect(B.keys[1]!.x).toBeCloseTo(14 + 78.078 + 10, 3);
    // A short one stays the flat key's 62.
    expect(B.keys[1]!.w).toBe(62);
    expect(layBar(v, { measure }).keys[0]!.w).toBe(62);
  });
});

describe("links in the headset's room chat (docs/backlog/vr-chat-paste-and-links.md)", () => {
  const room = (follows: boolean, ...lines: { who: string; text: string }[]) => {
    const c = createControls({ title: "A world" });
    c.chat.attach(() => null);
    for (const l of lines) c.chat.add(l);
    if (follows) c.chat.onFollow(() => {});
    return c.view();
  };

  it("draws a link whole in its own runs, and a press on it lands on it", () => {
    const v = room(true, { who: "Ana", text: "come to https://grove.bitblocks.network/ now" });
    const L = layChat(v, "room", { measure, height: 600 });
    const line = L.lines.at(-1)!;
    expect(line.parts!.flat().filter((r) => r.link !== undefined).map((r) => r.text).join("")).toBe("https://grove.bitblocks.network/");
    expect(line.text.join(" ").replace(/ +/g, " ")).toBe("come to https://grove.bitblocks.network/ now");
    expect(L.links.map((k) => k.url)).toEqual(Array(L.links.length).fill("https://grove.bitblocks.network/"));
    for (const k of L.links) expect(chatAt(L, k.box.x + k.box.w / 2, k.box.y + k.box.h / 2)).toBe(k.box.id);
    // Off the link, on the words before it: nothing to press.
    const first = L.links[0]!.box;
    expect(chatAt(L, first.x - 3, first.y + first.h / 2)).toBeNull();
  });

  it("in a headset, a link takes only a press on itself; Send and the box beside it, which only open the keyboard, one beside them too", () => {
    const L = layChat(room(true, { who: "Ana", text: "https://grove.bitblocks.network/" }), "room", { measure, height: 600 });
    const at = (b: { x: number; y: number }) => chatPresses(L).find((p) => p.x === b.x && p.y === b.y)!;
    expect(at(L.links[0]!.box).careful).toBe(true);
    expect(at(L.send).careful).toBeUndefined();
    expect(at(L.write).careful).toBeUndefined();
    expect(at(L.close).careful).toBeUndefined();
  });

  it("breaks an address too long for a row, every piece of it the link, none wider than the panel", () => {
    const long = `https://grove.bitblocks.network/${"a".repeat(80)}`;
    const L = layChat(room(true, { who: "Ana", text: long }), "room", { measure, height: 600 });
    const line = L.lines.at(-1)!;
    expect(line.parts!.length).toBeGreaterThan(1);
    expect(line.parts!.flat().map((r) => r.text).join("")).toBe(long);
    for (const k of L.links) expect(k.box.x + k.box.w).toBeLessThanOrEqual(L.width - 1 + 0.01);
    expect(L.links.length).toBe(line.parts!.length);
  });

  it("shows a link where the page has no way through, and offers nothing to press", () => {
    const L = layChat(room(false, { who: "Ana", text: "https://grove.bitblocks.network/" }), "room", { measure, height: 600 });
    expect(L.lines.at(-1)!.parts).toBeDefined();
    expect(L.links).toEqual([]);
  });
});

it("allows a client panel only in the opted-in console and never for a world tab", () => {
  const c = createControls({title:"Room"});
  c.addSection({id:"client",label:"Client"});
  c.add({id:"item",section:"client",label:"Item",act});
  const g = new Proxy({createLinearGradient:()=>({addColorStop:act}),measureText:()=>({width:20})}, {get:(o,k)=>Reflect.get(o,k) ?? (()=>{})});
  vi.stubGlobal("Path2D",class {});
  vi.stubGlobal("document",{createElement:()=>({getContext:()=>g})});
  try {
    const localPanel = vi.fn(() => ({
      width:1000,height:600,key:"panel",press:act,scroll:act,
      draw:()=>({fixed:[{id:"local:send",label:"Send",x:945,y:535,w:50,h:50}],
        rows:[],viewport:{y:0,h:600},content:600}),
    }));
    const draw = createMenuDrawing(c,{workspace:true,localPanel});
    draw.section="client";
    draw.paint();
    expect(draw.sheetAt(980,550)).toBe("local:send");
    expect(draw.sheetAt(930,550)).toBeNull();
    const other = createMenuDrawing(c,{localPanel});
    other.section="client";
    other.paint();
    const view=c.view();
    view.sections.find(s=>s.id==="client")!.world=true;
    vi.spyOn(c,"view").mockReturnValue(view);
    draw.paint();
    expect(draw.sheetLayout?.local).toBeUndefined();
    expect(localPanel).toHaveBeenCalledTimes(1);
  } finally { vi.unstubAllGlobals(); }
});

describe("what a hand points at", () => {
  /** A canvas that writes down each fill and each line: its colour, and how wide. */
  const drawn = (paint: (g: CanvasRenderingContext2D) => void) => {
    const said: string[] = [];
    const now: Record<string, unknown> = { lineWidth: 1 };
    const g: object = new Proxy({}, {
      get: (_t, key) => key === "measureText" ? (s: string) => ({ width: String(s).length * 8 })
        : key === "stroke" ? () => void said.push(`line ${String(now.strokeStyle)} ${String(now.lineWidth)}`)
        : key === "fill" ? () => void said.push(`fill ${String(now.fillStyle)}`)
        : key === "createLinearGradient" || key === "createRadialGradient" ? () => ({ addColorStop() {} })
        : () => g,
      set: (_t, key, value) => ((now[String(key)] = value), true),
    });
    vi.stubGlobal("Path2D", class {});
    try {
      paint(g as CanvasRenderingContext2D);
    } finally {
      vi.unstubAllGlobals();
    }
    return said;
  };
  const v = view((c) => {
    c.addSection({ id: "s", label: "Sound" });
    c.addSection({ id: "t", label: "Travel" });
    c.add({ id: "grove", section: "t", label: "The Grove", act }, { id: "a", section: "s", label: "One", act, hotbar: true }, { id: "on", section: "s", label: "Two", act, on: () => true }, { id: "p", section: "s", label: "Three", act, tone: "primary" }, { id: "tile", section: "s", label: "Four", kind: "tile", act }, { id: "vol", section: "s", label: "Five", kind: "slider", act, slider: { value: () => 1, max: () => 20 } }, { id: "swatch", section: "s", label: "Six", kind: "swatch", color: "#ff0000", act });
  });
  const { fill, edge, line } = SHEET_LOOK.aimed;
  /** The lines and fills there with `hot` that aren't there without it, and those that went. */
  const change = (all: (hot: string | null) => string[], hot: string) => {
    const [without, withIt] = [all(null), all(hot)];
    const gone = [...without];
    const come = withIt.filter((x) => { const i = gone.indexOf(x); if (i >= 0) gone.splice(i, 1); return i < 0; });
    return { come, gone };
  };

  it("is lit in the colour of the words, whatever it is, and keeps its own colours under it", () => {
    const L = laySheet(v, "s", { measure, width: 780 });
    const sheet = (hot: string | null) => drawn((g) => drawSheet(g, v, L, { scale: 1, hot }));
    for (const id of ["tab:s", "tab:t", "act:a", "act:on", "act:p", "act:tile", "act:vol", "pin", "close"]) {
      expect([...L.tabs, ...L.rows].some((b) => b.id === id) || id === "pin" || id === "close", id).toBe(true);
      const { come } = change(sheet, id);
      expect(come.filter((x) => x.startsWith("line")).some((x) => x.endsWith(`, ${edge}) ${line}`)), id).toBe(true);
      expect(come.some((x) => x.startsWith("fill") && x.endsWith(`, ${fill})`)), id).toBe(true);
    }
    // A colour to choose keeps its colour: a line round it, and nothing over it.
    const swatch = change(sheet, "act:swatch").come;
    expect(swatch.some((x) => x.endsWith(`, ${edge}) ${line}`))).toBe(true);
    expect(swatch.some((x) => x.endsWith(`, ${fill})`))).toBe(false);
  });

  it("the strip of tabs' two arrows as well", () => {
    const many = view((c) => {
      for (let i = 0; i < 16; i++) {
        c.addSection({ id: `t${i}`, label: `A tab ${i}` });
        c.add({ id: `in${i}`, section: `t${i}`, label: "Something", act });
      }
    });
    const L = laySheet(many, "t8", { measure, width: 780, tabsScroll: 300 });
    expect(L.more).toEqual({ left: true, right: true });
    for (const id of ["tabs-left", "tabs-right"]) {
      const { come } = change((hot) => drawn((g) => drawSheet(g, many, L, { scale: 1, hot })), id);
      expect(come.some((x) => x.startsWith("line") && x.endsWith(`, ${edge}) ${line}`)), id).toBe(true);
      expect(come.some((x) => x.startsWith("fill") && x.endsWith(`, ${fill})`)), id).toBe(true);
    }
  });

  it("come forward, nothing of its light stays behind on the sheet", () => {
    const many = view((c) => {
      for (let i = 0; i < 16; i++) {
        c.addSection({ id: `t${i}`, label: `A tab ${i}` });
        c.add({ id: `in${i}`, section: `t${i}`, label: "Something", act });
      }
    });
    const L = laySheet(many, "t8", { measure, width: 780, tabsScroll: 300 });
    const tab = L.tabs.find((t) => boxAt(L, t.id, 0))!.id;
    for (const id of [tab, "act:in8", "pin", "close", "tabs-left", "tabs-right"]) {
      expect(boxAt(L, id, 0), id).not.toBeNull();
      const left = change((hot) => drawn((g) => drawSheet(g, many, L, { scale: 1, hot, hollow: hot })), id).come;
      expect(left.filter((x) => x.endsWith(`, ${edge}) ${line}`) || x.endsWith(`, ${fill})`)), id).toEqual([]);
    }
  });

  it("drawn alone, it is the same thing as on the whole sheet, and the rows away from it are left out", () => {
    const L = laySheet(v, "s", { measure, width: 780 });
    const sheet = (id: string, part?: { x: number; y: number; w: number; h: number }) => drawn((g) => drawSheet(g, v, L, { scale: 1, hot: id, ...(part ? { part } : {}) }));
    for (const id of ["tab:t", "act:a", "act:vol", "pin", "close"]) {
      const b = boxAt(L, id, 0)!;
      const alone = sheet(id, b);
      expect(alone.length, id).toBeLessThan(sheet(id).length);
      expect(alone.filter((x) => x.endsWith(`, ${edge}) ${line}`)), id).toEqual(sheet(id).filter((x) => x.endsWith(`, ${edge}) ${line}`)));
    }
    const B = layBar(v, { measure });
    const key = B.keys.find((k) => k.id === "act:a")!;
    expect(drawn((g) => drawBar(g, v, B, { scale: 1, hot: "act:a", part: key })).filter((x) => x.endsWith(`, ${edge}) ${line}`))).toHaveLength(1);
  });

  it("shown over the pictures by the caller, going from row to row draws neither of them anew", () => {
    const c = createControls({ title: "A world" });
    c.add({ id: "a", section: "s", label: "One", act, hotbar: true }, { id: "b", section: "s", label: "Two", act });
    for (const aimedApart of [true, false]) {
      const painted: string[] = [];
      const g: object = new Proxy({}, { get: (_t, key) => (key === "measureText" ? (s: string) => ({ width: String(s).length * 8 }) : key === "createLinearGradient" ? () => ({ addColorStop() {} }) : () => g), set: () => true });
      vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: () => g }) });
      vi.stubGlobal("Path2D", class {});
      try {
        const d = createMenuDrawing(c, { aimedApart, painted: (what) => painted.push(what) });
        d.section = "s";
        d.paint();
        painted.length = 0;
        for (const id of ["act:a", "act:b"]) ((d.aimed = d.hollow = id), d.paint());
        ((d.barAimed = d.barHollow = "act:a"), d.paint());
      } finally {
        vi.unstubAllGlobals();
      }
      expect(painted).toEqual(aimedApart ? [] : ["sheet", "sheet", "bar"]);
    }
  });

  it("never in the accent, which says what is open or on: nothing pointed at can be taken for that", () => {
    const [red, green, blue] = [1, 3, 5].map((i) => parseInt(v.theme.accent.slice(i, i + 2), 16));
    const accent = new RegExp(`rgba\\(${red}, ?${green}, ?${blue}`);
    const L = laySheet(v, "s", { measure, width: 780 });
    const B = layBar(v, { measure });
    expect(drawn((g) => drawSheet(g, v, L, { scale: 1 })).some((x) => accent.test(x))).toBe(true);
    for (const id of ["tab:t", "tab:s", "act:a", "act:on", "act:p", "pin", "close"]) {
      const { come, gone } = change((hot) => drawn((g) => drawSheet(g, v, L, { scale: 1, hot })), id);
      expect([...come, ...gone].filter((x) => accent.test(x)), id).toEqual([]);
    }
    const { come } = change((hot) => drawn((g) => drawBar(g, v, B!, { scale: 1, hot })), "act:a");
    expect(come.filter((x) => accent.test(x))).toEqual([]);
    expect(come.some((x) => x.endsWith(`, ${edge}) ${line}`))).toBe(true);
  });
});

describe("the strip of tabs as the menu comes up", () => {
  /** A world with every tab the kit has, and two of its own: far more than the strip holds. */
  const busy = () => {
    const c = createControls({ title: "A world" });
    for (const id of ["travel", "agents", "you", "room", "people", "bag", "camera", "panels", "view", "moving", "sound", "look", "help", "world-settings", "my-worlds"]) c.add({ id: `${id}-1`, section: id, label: "A row", act });
    return c;
  };
  const drawing = (width: number) => {
    const g: object = new Proxy({}, { get: (_t, key) => (key === "measureText" ? (s: string) => ({ width: String(s).length * 8 }) : /Gradient$/.test(String(key)) ? () => ({ addColorStop() {} }) : () => g), set: () => true });
    vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: () => g }) });
    vi.stubGlobal("Path2D", class {});
    return createMenuDrawing(busy(), { width });
  };
  const inSight = (d: ReturnType<typeof createMenuDrawing>) => d.sheetLayout!.tabs.map((t) => t.id).filter((id) => boxAt(d.sheetLayout!, id, 0));

  it("starts with Travel and BitAgents, wherever it was slid to before, on the wide sheet and the narrow one", () => {
    try {
      for (const width of [SHEET_LOOK.sheet.wide, SHEET_LOOK.sheet.narrow]) {
        const d = drawing(width);
        d.openOn("");
        d.paint();
        expect(inSight(d).slice(0, 2)).toEqual(["tab:travel", "tab:agents"]);
        // Slid along with Travel still open, put away, and brought up again.
        d.tabsScroll = 500;
        d.paint();
        expect(inSight(d)).not.toContain("tab:travel");
        d.openOn("");
        d.paint();
        expect([d.section, ...inSight(d).slice(0, 2)]).toEqual(["travel", "tab:travel", "tab:agents"]);
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("keeps the open tab in sight as the text grows and shrinks, and leaves a strip slid away from it alone", () => {
    try {
      let font = "";
      const g: object = new Proxy({}, { get: (_t, key) => (key === "measureText" ? (s: string) => ({ width: String(s).length * 0.6 * Number(/([\d.]+)px/.exec(font)?.[1] ?? 13) }) : /Gradient$/.test(String(key)) ? () => ({ addColorStop() {} }) : () => g), set: (_t, key, v) => (key === "font" && (font = String(v)), true) });
      vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: () => g }) });
      vi.stubGlobal("Path2D", class {});
      const c = busy();
      const d = createMenuDrawing(c, { width: SHEET_LOOK.sheet.wide });
      const ids = c.view().sections.map((s) => s.id);
      let slid = 0;
      for (const id of ids) {
        c.setTheme({ scale: 1 });
        d.openOn(id);
        d.paint();
        for (const scale of [1.25, 1, 1.25]) {
          const before = d.tabsScroll;
          c.setTheme({ scale });
          d.paint();
          expect(inSight(d), `${id} at ${scale}`).toContain(`tab:${id}`);
          if (d.tabsScroll !== before) slid++;
        }
      }
      expect(slid).toBeGreaterThan(0);
      d.openOn(ids[0]!);
      d.paint();
      d.tabsScroll = 400;
      d.paint();
      expect(inSight(d)).not.toContain(`tab:${ids[0]}`);
      c.setTheme({ scale: 1 });
      d.paint();
      expect(d.tabsScroll).toBe(400);
      // Slid and made larger between two drawings.
      d.openOn(ids[0]!);
      d.paint();
      d.tabsScroll = 300;
      c.setTheme({ scale: 1.25 });
      d.paint();
      expect(d.tabsScroll).toBe(300);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("brought up on a tab further along, that tab is in sight, the second time as the first", () => {
    try {
      const d = drawing(SHEET_LOOK.sheet.wide);
      for (let i = 0; i < 2; i++) {
        d.openOn("my-worlds");
        d.paint();
        expect(inSight(d)).toContain("tab:my-worlds");
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
