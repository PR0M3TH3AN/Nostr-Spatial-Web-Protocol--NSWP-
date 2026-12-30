// The maker writes the lab's lines by pressing alone: the rows, what they say, and where they lead.
import { Group, Vector3 } from "three";
import { afterEach, expect, it, vi } from "vitest";
import { ChrLevel } from "../src/character-level.js";
import { normalize, recipeText, type Recipe } from "../src/voxel/recipe.js";
import { studio, type Studio } from "../src/voxel/studio.js";
import { defaults } from "../src/signs.js";
import type { Scene } from "../src/story-data.js";
import { cast, lab, MARLOW, SEVEN, people } from "./lab-scene.js";
import { made } from "./workshop-page.js";

vi.hoisted(() => { vi.stubGlobal("__forgeCast", true); vi.stubGlobal("__forgeStory", true); });
afterEach(() => vi.restoreAllMocks());
function maker(more: Partial<Studio> = {}, team?: { active: boolean }) {
  const t = made(normalize({ seed: 7, terrain: { baseMm: 0, heightMm: 0 }, studio: { ...studio(), cast, ...more } } as unknown as Recipe)), said: string[] = [], tried: unknown[] = [];
  const story = { trying: false, attempt(id: number) { tried.push(id); this.trying = true; }, stopTrying() { this.trying = false; }, hear: (text: string, v: { pitch: number }) => tried.push([text, v.pitch]) };
  const f = { recipe: t.page.recipe, workshopPage: () => t.page, gameSession: 1, ready: true, handles: { dragging: false, show() {} }, group: new Group(), setMode() {}, view: { active: true }, blockout: {}, story, team };
  const c = t.page.cast = (f as any).cast = new ChrLevel({ controls: { add() {}, say: (s: string) => said.push(s) }, head: new Vector3() } as any, f as any), rows: any[] = [];
  c.actions((a) => rows.push(a)); c.active = true;
  const text = (v: any) => (typeof v === "function" ? v() : v), seen = () => rows.filter((r) => !r.hidden?.());
  const row = (label: string | RegExp) => seen().find((r) => (typeof label === "string" ? text(r.label) === label : label.test(text(r.label)))) ?? (() => { throw Error("no row " + label + " among " + seen().map((r) => text(r.label)).join(" | ")); })();
  return { t, c, f, said, tried, story, labels: () => seen().map((r) => text(r.label)), row, holds: (l: string) => text(row(l).holds), press: async (l: string | RegExp, v?: string) => { const r = row(l); expect(r.kind).not.toBe("line"); await r.act(v); },
    choose: (id: number) => (c as any).select(id), scene: () => t.page.recipe().studio!.scenes?.[0] as Scene | undefined, before: recipeText(t.page.recipe()) };
}
it("writes the four lines by pressing, tries them, and Undo takes each back", async () => {
  const m = maker(); m.choose(SEVEN);
  expect(m.labels()).toContain("Say something");
  await m.press("Say something"); expect(m.labels()).toEqual(["What does Robot say?", "Up to 120 letters", "Save", "Cancel"]);
  await m.press("Save", lab.lines[0]!.text);
  expect(m.labels()).toEqual(expect.arrayContaining(["“The reading is too high.”", "Try it", "More lines", "Somebody comes near", "Something happened", "Name", "Warm", "Deep", "Bright", "Machine"]));
  expect(m.row("Somebody comes near").on()).toBe(true); expect(m.row("Machine").on()).toBe(true);
  await m.press("Name", "Seven"); expect(m.holds("Name")).toBe("Seven");
  await m.press("More lines"); expect(m.labels()).toEqual(["‹ Seven", "1 of 12 lines", "Seven “The reading is too high.”", "Add a line", "Try it"]);
  for (const [n, l] of lab.lines.entries()) {
    if (n) { await m.press("Add a line"); await m.press("Save", l.text); }
    // A new line is of whoever's page this is, and for the player, until somebody else is chosen.
    await m.press("Seven “" + l.text + "”");
    expect(m.labels()).toEqual(expect.arrayContaining(["Who says it", "Says it to", "The player", "Take out"]));
    if (l.by === MARLOW) await m.press("Tobin");
    if (l.to) await toRow(m, l.to === SEVEN ? "Seven" : "Tobin");
    await m.press("‹ All lines");
  }
  expect(m.scene()!.lines.map(({ id: _, ...l }) => l)).toEqual(lab.lines.map(({ id: _, ...l }) => l));
  await m.press("Try it"); expect(m.tried).toEqual([m.scene()!.id]); expect(m.labels()).toContain("Stop"); await m.press("Stop");
  expect(m.said).toEqual([]);
  // Four lines, a name, two given to Tobin, three said to somebody: each was one job, and is one Undo.
  for (let i = 0; i < 9; i++) { m.t.undo(); expect(recipeText(m.t.page.recipe())).not.toBe(m.before); }
  m.t.undo();
  expect(recipeText(m.t.page.recipe())).toBe(m.before);
});
it("somebody who says nothing can have a name", async () => {
  const m = maker(); m.choose(MARLOW);
  expect(m.labels()).toEqual(expect.arrayContaining(["Say something", "Name"])); expect(m.labels()).not.toContain("Voice"); expect(m.holds("Name")).toBe("Tobin");
  await m.press("Name", "Marlow"); expect([m.holds("Name"), m.t.page.recipe().studio!.people]).toEqual(["Marlow", [{ id: MARLOW, name: "Marlow" }]]);
  await m.press("Name", "Tobin"); expect(recipeText(m.t.page.recipe())).toBe(m.before);
});
async function toRow(m: ReturnType<typeof maker>, name: string) {
  const all: any[] = []; m.c.actions((a) => all.push(a));
  const r = all.filter((a) => a.id.startsWith("fg-cast-say-to-") && !a.hidden()).find((a) => typeof a.label === "function" && a.label() === name); expect(r, "to " + name).toBeTruthy(); await r.act();
}
it("moves, takes out, and leads back to where one was", async () => {
  const m = maker({ scenes: [lab], people }); m.choose(SEVEN);
  await m.press("All 4 lines"); await m.press(/Finally/); expect(m.labels()).toEqual(expect.arrayContaining(["Move up", "Move down"]));
  await m.press("Move up"); expect(m.scene()!.lines.map((l) => l.id)).toEqual([1, 3, 2, 4]);
  await m.press("Move up"); expect(m.labels()).not.toContain("Move up"); await m.press("Move down");
  await m.press("Take out"); expect(m.labels()).toContain("3 of 12 lines");
  // By the grip: the last one before the first, then a place that changes nothing.
  await m.c.says!.drop(2, -1); expect(m.scene()!.lines.map((l) => l.id)).toEqual([4, 1, 2]);
  const now = recipeText(m.t.page.recipe()); await m.c.says!.drop(1, 0); await m.c.says!.drop(1, 1); expect(recipeText(m.t.page.recipe())).toBe(now);
  // Another character is chosen: it is their own page, not a line of somebody else's.
  m.choose(MARLOW); expect(m.labels()).toContain("Say something");
});
it("says that the scene is full while one types, before the line is at its end", async () => {
  const wide = (id: number) => ({ id, by: SEVEN, text: "é".repeat(id < 11 ? 120 : 80) }), m = maker({ scenes: [{ id: 1, at: SEVEN, when: "press", lines: Array.from({ length: 11 }, (_, i) => wide(i + 1)) }] as Scene[], people });
  m.choose(SEVEN); await m.press("All 11 lines"); await m.press("Add a line");
  const w = m.c.says!, room = w.typing("").most; expect(room).toBeGreaterThan(10); expect(m.labels()).toContain("Up to " + room + " letters");
  let text = ""; const notes: string[] = [];
  while (!w.typing(text).full && text.length < 120) { text += "é"; notes.push(w.typing(text).note); }
  expect(text.length).toBeLessThan(120); expect(w.typing(text)).toEqual({ most: text.length, note: "This scene is full. Start a new one.", full: true });
  expect(notes.at(-2)).toMatch(/^\d+ letters? left in this scene$/);
  // So much of it is saved.
  await m.press("Save", text); expect(m.said).toEqual([]); expect(m.scene()!.lines).toHaveLength(12);
  await m.press("Add a line"); expect(m.said).toEqual(["This scene is full. Start a new one."]);
});
it("counts the finished sounds of the other lines while one types, and not the one that goes with these words", async () => {
  const lines = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, by: SEVEN, to: MARLOW, text: "é".repeat(i ? 64 : 5), clip: "ab".repeat(32), clipMs: 1500 })), m = maker({ scenes: [{ id: 1, at: SEVEN, when: "press", lines }] as Scene[], people });
  m.choose(SEVEN); await m.press("All 12 lines"); await m.press(/ “é{5}”$/); await m.press(/^“|é{5}/);
  const { clip: _, clipMs: __, ...first } = lines[0]!, bytes = (n: number) => new TextEncoder().encode(JSON.stringify({ ...m.scene()!, lines: [{ ...first, text: "é".repeat(n) }, ...lines.slice(1)] })).length, most = m.c.says!.typing("é").most;
  expect(most).toBeLessThan(120); expect([bytes(most) <= 3000, bytes(most + 1) <= 3000]).toEqual([true, false]);
  await m.press("Save", "é".repeat(most)); expect(m.said).toEqual([]); expect(m.scene()!.lines[0]).toEqual({ ...first, text: "é".repeat(most) });
});
it("keeps what was typed where it can't be saved, and says why", async () => {
  const m = maker(); m.choose(SEVEN); await m.press("Say something"); await m.press("Save", "Look at <this>");
  expect(m.said).toEqual(["Use plain words, without links or signs like < > [ ] * #."]); expect(m.holds("Save")).toBe("Look at <this>");
  await m.press("Cancel"); await m.press("Say something"); expect(m.holds("Save")).toBe("");
});
it("something that happens is chosen by the words on it", async () => {
  const bare = maker({ scenes: [lab], people }); bare.choose(SEVEN); await bare.press("Something happened"); expect(bare.labels()).toEqual(["‹ When", "Add a push button or an area first."]);
  const sign = { ...defaults, id: "abcdef123456", y: 1000, text: "Ring", action: "toggle", channel: 5 };
  const m = maker({ scenes: [lab], people, signs: [sign] as never }); m.choose(SEVEN); await m.press("Something happened"); await m.press("Ring");
  expect(m.scene()).toMatchObject({ when: "signal", channel: 5 }); expect(m.labels()).toContain("Something happened · Ring");
});
it("where people build together a sentence says why nothing can be written, and no button is dead", () => {
  const m = maker({ scenes: [lab], people }, { active: true }); m.choose(SEVEN);
  expect(m.labels()).toContain("Lines can’t be written yet while you build together. They play for everybody, and nothing of them is lost.");
  for (const l of ["Say something", "All 4 lines", "Name", "Somebody comes near"]) expect(m.labels()).not.toContain(l);
  expect(m.labels()).toContain("Try it");
});
it("a voice is heard as it is chosen", async () => {
  const m = maker({ scenes: [lab], people }); m.choose(SEVEN); await m.press("Bright");
  expect(m.tried).toEqual([["The reading is too high.", 212]]); expect(m.row("Bright").on()).toBe(true);
});
