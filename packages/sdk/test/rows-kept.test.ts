import { describe, expect, it } from "vitest";
import { placeAll, rowsKept, type PlacedIn } from "../src/ui/rows-kept.js";

/**
 * The menu's rows across a redraw (ui/rows-kept.ts, used by ui/hud.ts). A stand-in for the list: its children, and
 * how far it is scrolled, which goes back to the top whenever the list is emptied (as a browser's does: with nothing
 * in it, there is nothing to be scrolled along), and which it keeps while what is in it is only added to and taken
 * from. Each row is a stand-in element; a row pressed is one that is the same element when the press comes up.
 */
class Row {
  constructor(readonly words: string) {}
}
class List implements PlacedIn<Row> {
  childNodes: Row[] = [];
  scrollTop = 0;
  /** Every child put in or taken out, as the browser would: a row taken out and put back has lost the pointer. */
  touched = new Set<Row>();
  insertBefore(node: Row, before: Row | null) {
    const from = this.childNodes.indexOf(node);
    if (from !== -1) this.childNodes.splice(from, 1);
    const at = before ? this.childNodes.indexOf(before) : this.childNodes.length;
    this.childNodes.splice(at === -1 ? this.childNodes.length : at, 0, node);
    this.touched.add(node);
  }
  removeChild(node: Row) {
    this.childNodes.splice(this.childNodes.indexOf(node), 1);
    this.touched.add(node);
    if (!this.childNodes.length) this.scrollTop = 0;
  }
  /** What `replaceChildren` does, as the menu drew before. */
  replaceChildren(...rows: Row[]) {
    for (const r of [...this.childNodes]) this.removeChild(r);
    for (const r of rows) this.insertBefore(r, null);
  }
}

/** A menu's tab, drawn: each row by what it shows, as hud.ts's `keepRow` keys them. */
const drawTab = (kept: ReturnType<typeof rowsKept<Row>>, words: readonly string[]) => {
  kept.begin();
  const rows = words.map((w) => kept.keep(w, () => new Row(w)));
  kept.end();
  return rows;
};
const sound = ["Music", "Volume", "Sound effects", "Voices", "Echo", "Captions", "Sound check", "Delay", "Nudge"];

describe("the menu's rows across a redraw", () => {
  it("drawn again with nothing changed: the same rows, the same elements, scrolled where they were, none touched", () => {
    const kept = rowsKept<Row>();
    const list = new List();
    placeAll(list, drawTab(kept, sound));
    list.scrollTop = 17;
    const under = list.childNodes[7]!;
    list.touched.clear();
    for (let i = 0; i < 20; i++) expect(placeAll(list, drawTab(kept, sound))).toBe(0);
    expect(list.scrollTop).toBe(17);
    expect(list.childNodes[7]).toBe(under);
    expect(list.childNodes.map((r) => r.words)).toEqual(sound);
    expect(list.touched.size).toBe(0);
  });

  it("drawn as before (every row anew, the list emptied): back at the top, and the row under the pointer gone", () => {
    const list = new List();
    list.replaceChildren(...sound.map((w) => new Row(w)));
    list.scrollTop = 17;
    const under = list.childNodes[7]!;
    list.replaceChildren(...sound.map((w) => new Row(w)));
    expect(list.scrollTop).toBe(0);
    expect(list.childNodes[7]).not.toBe(under);
  });

  it("one row's words change: only that row is made anew, in its place; the rest are untouched", () => {
    const kept = rowsKept<Row>();
    const list = new List();
    placeAll(list, drawTab(kept, sound));
    list.scrollTop = 17;
    const before = [...list.childNodes];
    list.touched.clear();
    const now = sound.map((w) => (w === "Volume" ? "Volume: 60%" : w));
    expect(placeAll(list, drawTab(kept, now))).toBe(1);
    expect(list.childNodes.map((r) => r.words)).toEqual(now);
    expect(list.childNodes.filter((r, i) => r !== before[i]).map((r) => r.words)).toEqual(["Volume: 60%"]);
    expect([...list.touched].map((r) => r.words).sort()).toEqual(["Volume", "Volume: 60%"]);
    expect(list.scrollTop).toBe(17);
  });

  it("a row comes and one goes, a card above them made anew: the rest stay the same elements, none moved", () => {
    const kept = rowsKept<Row>();
    const list = new List();
    const card = () => new Row("card");
    placeAll(list, [card(), ...drawTab(kept, sound)]);
    const stay = list.childNodes.slice(2);
    list.touched.clear();
    const now = [...sound.filter((w) => w !== "Music"), "Organ"];
    placeAll(list, [card(), ...drawTab(kept, now)]);
    expect(list.childNodes.map((r) => r.words)).toEqual(["card", ...now]);
    expect(list.childNodes.slice(1, -1)).toEqual(stay);
    // Taken out: the old card and Music. Put in: the new card and Organ. Nothing that stayed was moved.
    expect([...list.touched].map((r) => r.words).sort()).toEqual(["Music", "Organ", "card", "card"]);
  });

  it("rows in a new order: each is still its own element, and the list says them in the new order", () => {
    const kept = rowsKept<Row>();
    const list = new List();
    placeAll(list, drawTab(kept, ["a", "b", "c"]));
    const [a, b, c] = list.childNodes;
    placeAll(list, drawTab(kept, ["c", "a", "b"]));
    expect(list.childNodes).toEqual([c, a, b]);
  });

  it("two rows that show the same are two elements; a row not drawn once is made anew when it comes back", () => {
    const kept = rowsKept<Row>();
    const [x, y] = drawTab(kept, ["same", "same"]);
    expect(x).not.toBe(y);
    const first = drawTab(kept, ["gone soon"])[0]!;
    drawTab(kept, []);
    expect(drawTab(kept, ["gone soon"])[0]).not.toBe(first);
  });
});
