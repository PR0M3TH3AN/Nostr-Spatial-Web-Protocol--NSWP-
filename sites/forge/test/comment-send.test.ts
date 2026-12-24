import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as T from "three";
import { readSpatialComment } from "@nswp/core";
import type { CommentToSend } from "nswp-sdk/three";
import type { UiAction } from "nswp-sdk/ui";
import { HANDS_ORDER } from "../../../packages/sdk/src/input.js";
import { CommentPen } from "../src/comment-pen.js";
import { pointedAt, Sends, spatialComment } from "../src/comment-send.js";
import { DRAWING_ONLY, viewpoint, type Comment } from "../src/comments.js";
import type { Forge } from "../src/forge.js";
import { memory } from "./device-memory.js";

const root = "a".repeat(64), world = "b".repeat(24), site = "https://forge.bitblocks.network";
const line: Comment["marks"] = [{ mode: "surface", pointsMm: [[12, 55, 197], [40, 55, 210]] }];
const note = (more: Partial<Comment> = {}): Comment => ({
  id: "c".repeat(24), root, world, created: 1_766_500_000_123, ink: "Aqua", weight: 2,
  view: viewpoint(new T.Group(), new T.PerspectiveCamera(), true), marks: line, text: "Face the porch toward the pond.", ...more,
});

it("makes a form the strict reader takes whole", () => {
  const made = spatialComment(note({ object: { name: "wall", id: "studio.blocks[3]" } }), { name: "Bellwater", id: world }, site);
  expect(readSpatialComment(JSON.parse(JSON.stringify(made)))).toEqual(made);
  expect(made).toMatchObject({
    id: "c".repeat(24), created: 1_766_500_000, site, frame: "recipe-mm-y-up", anchorMm: [12, 55, 197], color: "#1beaff", weight: 2,
    world: { name: "Bellwater", id: world, revision: root }, object: { name: "wall", id: "studio.blocks[3]" },
  });
  // A world never saved has no id. Lines without words go without words, a spot alone never does.
  const bare = spatialComment(note({ world: null, text: DRAWING_ONLY }), { name: "A world that isn't saved", id: null }, site);
  expect([bare.world, bare.text, "object" in bare]).toEqual([{ name: "A world that isn't saved", revision: root }, "", false]);
  expect(readSpatialComment(bare)).toEqual(bare);
  const spot = spatialComment(note({ text: DRAWING_ONLY, marks: [{ mode: "tip", pointsMm: [[1, 2, 3]] }] }), { name: "Bellwater", id: world }, site);
  expect(readSpatialComment(spot)?.text).toBe(DRAWING_ONLY);
});

it("names what was pointed at only where it is known", () => {
  const f = (hit: string, hover: unknown) => ({ displays: { hit }, blockout: { hover, state: { blocks: [{ type: "room" }, { type: "wall", sketch: { width: 900 } }] } } }) as unknown as Forge;
  expect(pointedAt(f("", null))).toBeUndefined();
  expect(pointedAt(f("", { index: 1, light: false }))).toEqual({ name: "path", id: "studio.blocks[1]" });
  expect(pointedAt(f("", { index: 0, light: true }))).toBeUndefined();
  expect(pointedAt(f("0123456789ab", { index: 0, light: false }))).toEqual({ name: "sign", id: "0123456789ab" });
});

it("shows the sender's sentence as it is, and a comment that didn't go can be sent again", async () => {
  const changed = vi.fn(), answers = [{ ok: false, said: "Try again in a minute." }, { ok: true, said: "Waiting in BitAgents. Open it to send." }];
  const way = vi.fn(async (_o: CommentToSend) => answers.shift()!), sends = new Sends(changed, way, () => ({}) as never), c = note();
  const going = sends.send(c, { name: "Bellwater", id: world }, site);
  expect([way.mock.calls.length, sends.busy(c)]).toEqual([1, true]);
  void sends.send(c, { name: "Bellwater", id: world }, site);
  await going;
  expect([way.mock.calls.length, sends.said(c), sends.busy(c), sends.done(c)]).toEqual([1, "Try again in a minute.", false, false]);
  await sends.send(c, { name: "Bellwater", id: world }, site);
  expect([sends.said(c), sends.done(c)]).toEqual(["Waiting in BitAgents. Open it to send.", true]);
  expect(changed.mock.calls.flat().filter(Boolean)).toEqual(["Try again in a minute.", "Waiting in BitAgents. Open it to send."]);
  // What comes after the kit has asked for messages.
  way.mockImplementationOnce(async (o) => { queueMicrotask(() => queueMicrotask(() => o.later!({ ok: true, said: "Later" }))); return { ok: false, said: "Allow messages." }; });
  await sends.send(c, { name: "Bellwater", id: world }, site);
  await new Promise((r) => setTimeout(r));
  expect(sends.said(c)).toBe("Later");
  way.mockRejectedValueOnce(Error("x"));
  await sends.send(c, { name: "Bellwater", id: world }, site);
  expect(sends.done(c)).toBe(false);
});

// ---- Point, hold, speak, let go.
class Mic {
  static all: Mic[] = [];
  static available = async () => "available";
  onend!: () => void;
  onresult!: (e: unknown) => void;
  onerror!: (e: unknown) => void;
  stop = vi.fn();
  abort = vi.fn();
  start() { Mic.all.push(this); }
  hears(transcript: string) { this.onresult({ results: [Object.assign([{ transcript }], { isFinal: true })] }); }
}
beforeEach(() => { Mic.all = []; });
afterEach(() => { vi.unstubAllGlobals(); });
async function headset(listens = true) {
  const { raw, store } = memory();
  vi.stubGlobal("localStorage", store);
  vi.stubGlobal("SpeechRecognition", listens ? Mic : undefined);
  const said: string[] = [], opened = vi.fn();
  const f = {
    ready: true, root, playing: false, prefix: "forge:", panel: "comments", inXR: true, group: new T.Group(), wrist: { open: opened },
    reviewWorld: () => world, reviewAbout: () => ({ name: "Bellwater", versions: [] }), displays: { hit: "" }, blockout: { hover: null }, setMode() {}, penColour() {},
  };
  const pen = new CommentPen(f as unknown as Forge, () => {}, (s) => { if (s) said.push(s); });
  pen.open();
  await new Promise((r) => setTimeout(r));
  return { f, pen, said, opened, raw, camera: new T.PerspectiveCamera(), at: new T.Vector3(1, 2, 3) };
}

it("makes a comment with one hold: the spot, all that is said, and no more", async () => {
  const { f, pen, said, at, camera, opened } = await headset();
  expect(pen.speak(at, 1, camera)).toBe(false);
  expect(pen.speaking?.hand).toBe(1);
  expect(pen.book!.draft!.marks).toEqual([{ mode: "surface", pointsMm: [[1000, 2000, 3000]] }]);
  // A browser ends after each sentence. While the button is held it listens on.
  Mic.all[0].hears("Make the porch wider.");
  expect([Mic.all.length, pen.book!.saved.length]).toEqual([2, 0]);
  pen.letGo();
  expect(Mic.all[1].stop).toHaveBeenCalled();
  Mic.all[1].hears("And face it to the pond.");
  expect(pen.selected).toMatchObject({ text: "Make the porch wider. And face it to the pond.", root, world });
  expect([pen.book!.draft, pen.speaking, pen.sendable]).toEqual([null, undefined, true]);
  expect(said.at(-1)).toBe("Comment saved. B sends it to an agent.");
  expect(opened).not.toHaveBeenCalled();
  // B then lays that one ready, and opens nothing.
  const send = vi.spyOn(pen, "send").mockImplementation(() => {});
  expect(pen.finish()).toBe(false);
  expect(send).toHaveBeenCalledOnce();
  // Opened again it is one of the list: B must not send something old. Y while speaking takes nothing but the listening back.
  pen.begin(at, 1, camera); pen.end();
  pen.speak(at, 0, camera);
  pen.undo();
  expect([pen.speaking, pen.book!.draft!.marks.length, Mic.all[2].abort.mock.calls.length]).toEqual([undefined, 1, 1]);
  pen.undo();
  const later = new CommentPen(f as unknown as Forge, () => {}, () => {});
  later.open();
  expect([!!later.selected, later.sendable]).toEqual([true, false]);
});

it("shows the press that sends it: no two rows of Comments have one id", async () => {
  const { pen, at, camera } = await headset(), rows: UiAction[] = [];
  pen.actions((row) => rows.push(row), () => {}, () => false, () => undefined, () => false);
  const ids = rows.map((r) => r.id), is = (v: unknown) => (typeof v === "function" ? v() : v);
  expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  const shown = () => rows.filter((r) => !is(r.hidden) && is(r.label) === "Send to an agent").length;
  expect(shown()).toBe(0);
  pen.speak(at, 1, camera);
  pen.letGo();
  Mic.all[0].hears("Make the porch wider.");
  expect(shown()).toBe(1);
});

it("says words about lines that are drawn already, and keeps the drawing when nothing was heard", async () => {
  const { pen, said, at, camera } = await headset();
  pen.begin(at, 1, camera); pen.move(new T.Vector3(2, 2, 3)); pen.end();
  pen.speak(null, 0, camera);
  pen.letGo();
  Mic.all[0].onend();
  expect([pen.book!.draft!.marks.length, pen.book!.saved.length, said.at(-1)]).toEqual([1, 0, "No speech heard. Try again or type."]);
  pen.speak(null, 0, camera);
  Mic.all[1].hears("Lower this ridge.");
  pen.letGo();
  Mic.all[2].onend();
  expect(pen.selected).toMatchObject({ text: "Lower this ridge.", marks: [{ pointsMm: [[1000, 2000, 3000], [2000, 2000, 3000]] }] });
});

it("asks once where the browser sends the sound away, and then goes on in one hold", async () => {
  vi.spyOn(Mic, "available").mockResolvedValue("downloadable");
  const { pen, said, at, camera } = await headset();
  pen.speak(at, 1, camera);
  expect([Mic.all.length, pen.speaking]).toEqual([0, undefined]);
  expect(said.at(-1)).toMatch(/may send your voice/);
  pen.speak(at, 1, camera);
  Mic.all[0].hears("Yes, this one.");
  pen.letGo();
  Mic.all[1].onend();
  expect([pen.selected?.text, pen.selected?.marks.length]).toEqual(["Yes, this one.", 1]);
  // The next comment needs no question.
  pen.speak(at, 0, camera);
  expect(pen.speaking?.hand).toBe(0);
  pen.close();
  vi.restoreAllMocks();
});

it("asks for a spot first, stops with the tool, and opens the wrist where nothing can listen", async () => {
  const { pen, said, at, camera } = await headset();
  pen.speak(null, 1, camera);
  expect([Mic.all.length, said.at(-1)]).toEqual([0, "Point at a spot first, then hold to speak."]);
  pen.speak(at, 1, camera);
  const book = pen.book!;
  pen.close();
  expect(Mic.all[0].abort).toHaveBeenCalled();
  Mic.all[0].hears("Too late");
  expect([book.saved.length, book.draft?.marks.length]).toEqual([0, 1]);
  const none = await headset(false);
  expect(none.pen.speak(none.at, 1, none.camera)).toBe(true);
  expect([none.pen.finishing, none.opened.mock.calls.length, none.pen.book!.draft!.marks.length]).toEqual([true, 1, 1]);
});

it("draws the ink under the visitor's hands, and over the sky", async () => {
  const { pen } = await headset();
  expect(pen.mesh!.renderOrder).toBeLessThan(HANDS_ORDER);
  expect((pen.mesh!.material as T.Material).transparent).toBe(true);
});
