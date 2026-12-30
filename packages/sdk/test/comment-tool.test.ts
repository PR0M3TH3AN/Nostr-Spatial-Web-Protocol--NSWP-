/**
 * "Comment to an agent" (comment-tool.ts) and what it is made of: the book a browser keeps (comment-book.ts), the one
 * mesh it draws (comment-ink.ts), what its pen meets (comment-reach.ts) and where its buttons stand (comment-sheet.ts).
 * The page, the headset's session and the sender are stand-ins; the menu's rows, its aim and the form are the kit's own.
 * Nothing here reaches a network or a key.
 */
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readSpatialComment, type CommentSessions, type CommentStanding, type SpatialComment } from "@nswp/core";
import { COMMENT_BOOK, createCommentBook, newCommentId } from "../src/comment-book.js";
import { COMMENT_COLOURS, commentPinHead, createCommentInk } from "../src/comment-ink.js";
import { createCommentReach } from "../src/comment-reach.js";
import { COMMENT_BOARD, commentButtonBoxes, createCommentBoard, createCommentCard } from "../src/comment-sheet.js";
import { addCommentTool, COMMENT_TOOL, COMMENT_TOOL_WORDS, type CommentTool, type CommentToolOptions } from "../src/comment-tool.js";
import { commentStandingSaid, createCommentChoice, COMMENT_CHOICE, COMMENT_CHOICE_SAYS } from "../src/comment-choice.js";
import type { CommentWords } from "../src/comment-words.js";
import type { CommentSessionNo, CommentSessionsLine } from "../src/signer.js";
import { createKeyboard } from "../src/keyboard.js";
import { kitFront } from "../src/kit-boards.js";
import { clientFreesMouse } from "../src/mouse-free.js";
import { FROM_YOUR_PHONE, PAYMENT_FIRST, tellOpen, tellRefused, tellSlow } from "../src/refused.js";
import type { CommentSent } from "../src/spatial-comment.js";
import type { Voice } from "../src/speech.js";
import { createControls, type Controls } from "../src/ui/model.js";
import { viewCovers } from "../src/view-covers.js";

const comment = (over: Partial<SpatialComment> = {}): SpatialComment => ({
  type: "spatial-comment",
  version: 1,
  id: newCommentId(),
  created: 1_790_000_000,
  site: "https://world.example",
  world: { name: "A world" },
  frame: "world-mm-y-up",
  anchorMm: [0, 0, -2000],
  view: { positionMm: [0, 1600, 0], xyzw: [0, 0, 0, 1], projection: new THREE.PerspectiveCamera(70, 1, 0.1, 100).projectionMatrix.toArray(), scale: 1, xr: false },
  marks: [{ mode: "surface", pointsMm: [[0, 0, -2000]] }],
  color: "#ffbb32",
  weight: 1,
  text: "Taller, please.",
  ...over,
});
const shelf = (full = false) => {
  const kept = new Map<string, string>();
  return {
    kept,
    fill(on: boolean) {
      full = on;
    },
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (full) throw Object.assign(new Error("no room"), { name: "QuotaExceededError" });
      kept.set(k, v);
    },
    removeItem: (k: string) => void kept.delete(k),
  };
};

describe("the comments that wait in a browser", () => {
  it("are there next time, each world's apart, and a spot with no words yet too", () => {
    const store = shelf();
    const [a, b] = [comment(), comment({ text: "" })];
    const book = createCommentBook("/a", store);
    expect(book.put(a)).toBe("kept");
    expect(book.put(b)).toBe("kept");
    expect(createCommentBook("/a", store).list).toEqual([b, a]);
    expect(createCommentBook("/b", store).list).toEqual([]);
    const other = { ...a, id: newCommentId(), text: "Lower." };
    book.put(other, a.id);
    expect(createCommentBook("/a", store).list).toEqual([b, other]);
    book.remove(b.id);
    book.remove(other.id);
    expect(store.kept.size).toBe(0);
  });

  it("are read as strictly as a stranger's, and never more than the book holds", () => {
    const store = shelf();
    store.setItem(`${COMMENT_BOOK.key}/a`, JSON.stringify([{ ...comment(), command: "rm" }, { type: "spatial-comment" }, 7]));
    const book = createCommentBook("/a", store);
    expect(book.list).toHaveLength(1);
    expect(book.list[0]).not.toHaveProperty("command");
    for (let i = 1; i < COMMENT_BOOK.most; i++) expect(book.put(comment())).toBe("kept");
    expect(book.put(comment())).toBe("full");
    expect(book.list).toHaveLength(COMMENT_BOOK.most);
  });

  it("stay for the visit where the browser won't keep them, and what another tab wrote isn't lost", () => {
    const book = createCommentBook("/a", shelf(true));
    expect([book.room(), book.put(comment())]).toEqual(["no-room", "no-room"]);
    expect(book.list).toHaveLength(1);
    const none = createCommentBook("/a", null);
    expect([none.room(), none.put(comment())]).toEqual(["not-kept", "not-kept"]);
    const store = shelf();
    expect([createCommentBook("/a", store).room(), store.kept.size]).toEqual(["kept", 0]);
    const [one, two] = [createCommentBook("/a", store), createCommentBook("/a", store)];
    one.put(comment());
    two.put(comment());
    expect(createCommentBook("/a", store).list).toHaveLength(2);
  });
});

describe("what is drawn of them", () => {
  it("is one mesh, nothing at all with nothing to show, and no pin for the one in hand", () => {
    const ink = createCommentInk();
    ink.show([], null);
    expect(ink.mesh.visible).toBe(false);
    const [a, b] = [comment(), comment({ anchorMm: [500, 0, -2000], marks: [{ mode: "surface", pointsMm: [[500, 0, -2000], [600, 0, -2000]] }] })];
    ink.show([a, b], null);
    const both = ink.mesh.geometry.drawRange.count;
    ink.show([a], null);
    expect(ink.mesh.geometry.drawRange.count * 2).toBe(both);
    ink.show([a], a);
    expect(ink.mesh.visible).toBe(true);
    expect(ink.mesh.children).toHaveLength(0);
    expect(Array.isArray(ink.mesh.material)).toBe(false);
  });

  it("grows point by point to the very shape it has when made at once", () => {
    const points: [number, number, number][] = [[0, 0, -2000], [100, 0, -2000], [200, 80, -2000], [200, 200, -1900]];
    const whole = comment({ marks: [{ mode: "surface", pointsMm: points }] });
    const shape = (ink: ReturnType<typeof createCommentInk>) => {
      const { count } = ink.mesh.geometry.drawRange;
      const at = ink.mesh.geometry.getAttribute("position");
      return Array.from({ length: count }, (_, i) => ink.mesh.geometry.index!.getX(i)).flatMap((i) => [at.getX(i), at.getY(i), at.getZ(i)]);
    };
    const [once, grown] = [createCommentInk(), createCommentInk()];
    once.show([], whole);
    grown.show([], { ...whole, marks: [{ mode: "surface", pointsMm: [points[0]!] }] });
    for (const p of points.slice(1)) grown.add(new THREE.Vector3(...p).divideScalar(1000));
    expect(shape(grown)).toEqual(shape(once));
    expect(shape(once).every(Number.isFinite)).toBe(true);
  });
});

it("the lines said for a moment are told where the card is, and what they hold is not", () => {
  const card = createCommentCard({ onPress() {}, onWords() {} });
  expect(viewCovers(["card"])).toEqual([]);
  card.show({ title: "", note: "", buttons: [] }, createControls({ title: "" }).theme);
  expect(viewCovers(["buttons", "card"])).toHaveLength(1);
  expect(viewCovers()).toEqual([]);
  card.hide();
  expect(viewCovers(["card"])).toEqual([]);
  card.dispose();
});

describe("what the pen meets", () => {
  const ray = (x = 0, y = 0) => new THREE.Raycaster(new THREE.Vector3(x, y, 0), new THREE.Vector3(0, 0, -1));
  const wall = (z: number, cuts = 1, material: THREE.Material = new THREE.MeshBasicMaterial()) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(4, 4, cuts, cuts), material);
    m.position.z = z;
    m.updateMatrixWorld(true);
    return m;
  };

  it("is the nearest solid thing: not a sky, nothing hidden, nothing of the tool's own", () => {
    const scene = new THREE.Scene();
    const own = wall(-1);
    const hidden = wall(-1.5);
    hidden.visible = false;
    scene.add(own, hidden, wall(-2, 1, new THREE.MeshBasicMaterial({ depthWrite: false })), wall(-5), wall(-3));
    const reach = createCommentReach(scene, (o) => o === own);
    expect(reach.cast(ray())!.point.z).toBeCloseTo(-3);
    expect(reach.cast(ray())!.facing.z).toBeCloseTo(1);
    expect(reach.cast(ray(10))).toBeNull();
  });

  it("finds the same place on a large mesh, tried run by run", () => {
    const scene = new THREE.Scene();
    scene.add(wall(-3, 64));
    const reach = createCommentReach(scene, () => false);
    const hit = reach.cast(ray(0.7, -0.3))!;
    expect(hit.point.toArray().map((n) => +n.toFixed(4))).toEqual([0.7, -0.3, -3]);
    expect(hit.facing.z).toBeCloseTo(1);
  });

  it("rests eight times as long as a look took", () => {
    const reach = createCommentReach(new THREE.Scene(), () => false);
    const times = [0, 2, 17, 18, 19];
    const now = () => times.shift()!;
    expect(reach.look(ray(), now)).toBeNull();
    expect(reach.look(ray(), now)).toBeUndefined();
    expect(reach.look(ray(), now)).toBeNull();
  });
});

it("the board's buttons stand apart, inside it, the colours in one line", () => {
  const buttons = [...COMMENT_COLOURS.map((c) => ({ id: c.name, label: c.name, swatch: c.hex })), ...["a", "b", "c"].map((id) => ({ id, label: id }))];
  const { boxes, bottom } = commentButtonBoxes(buttons, 40);
  expect(new Set(boxes.slice(0, 4).map((b) => b.y)).size).toBe(1);
  for (const b of boxes) {
    expect(b.x).toBeGreaterThanOrEqual(16);
    expect(b.x + b.w).toBeLessThanOrEqual(464);
    expect(b.y + b.h).toBeLessThanOrEqual(bottom);
    for (const c of boxes) if (c !== b) expect(b.x + b.w <= c.x || c.x + c.w <= b.x || b.y + b.h <= c.y || c.y + c.h <= b.y).toBe(true);
  }
});

// ------------------------------------------------------------------ the tool

/** As much of a page as the card and the board ask of one. */
class El extends EventTarget {
  hidden = false;
  value = "";
  textContent = "";
  className = "";
  dataset: Record<string, string> = {};
  style = { setProperty() {}, background: "" };
  children: unknown[] = [];
  isConnected = false;
  width = 0;
  height = 0;
  attachShadow = () => new El();
  setAttribute() {}
  append(...c: unknown[]) {
    this.children.push(...c);
    for (const e of c) if (e instanceof El) e.isConnected = true;
  }
  replaceChildren(...c: unknown[]) {
    this.children = c;
  }
  querySelector = () => null;
  focus() {}
  remove() {}
  getContext = () => pen;
  setPointerCapture() {}
  getBoundingClientRect = () => ({ x: 0, y: 0, left: 0, top: 0, width: 200, height: 200 });
}
const pen: object = new Proxy(function () {}, { get: (_t, key) => (key === "measureText" ? (s: string) => ({ width: String(s).length * 8 }) : () => pen), set: () => true, apply: () => pen });

let page: EventTarget;
let canvas: El;
let xr: EventTarget & { isPresenting: boolean; getReferenceSpace(): object };
let scene: THREE.Scene;
let camera: THREE.PerspectiveCamera;
let rig: THREE.Group;
let controls: Controls;
let store: ReturnType<typeof shelf>;
let sends: SpatialComment[];
let answer: CommentSent;
let signals: string[];
let typed: { answer: ((text: string | null) => void) | null };
let made: CommentTool[];

const tool = (more: Partial<CommentToolOptions> = {}): CommentTool => {
  const words: CommentWords = {
    canSpeak: true,
    speaking: "idle",
    speak: (onText) => onText("Said aloud."),
    type: () => new Promise((ok) => (typed.answer = ok)),
    keys: null,
    stop() {},
    onChange() {},
    dispose() {},
  };
  const t = addCommentTool(controls, {
    renderer: { domElement: canvas, xr } as unknown as THREE.WebGLRenderer,
    rig,
    camera,
    scene: () => scene,
    site: "https://world.example",
    store,
    words: () => words,
    send: async (c) => {
      sends.push(c);
      return answer;
    },
    ...more,
  });
  made.push(t);
  return t;
};
/** A press on the page, at a place from -1 to 1 across and up. Says whether it was left for the world. */
const pointer = (type: string, x: number, y: number, more: object = {}): boolean => {
  const e = Object.assign(new Event(type, { cancelable: true }), { pointerId: 1, button: 0, clientX: (x + 1) * 100, clientY: (1 - y) * 100, ...more });
  Object.defineProperty(e, "target", { value: canvas });
  return page.dispatchEvent(e);
};
const drag = (...at: [number, number][]) => {
  pointer("pointerdown", ...at[0]!);
  for (const p of at.slice(1)) vi.advanceTimersByTime(50), pointer("pointermove", ...p);
  pointer("pointerup", ...at.at(-1)!);
};
const row = (id: string) => controls.view().sections.flatMap((s) => s.items).find((a) => a.id === id);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  page = new EventTarget();
  canvas = new El();
  vi.stubGlobal("window", page);
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("Path2D", class {});
  vi.stubGlobal("document", { createElement: () => new El(), createElementNS: () => new El(), body: new El(), pointerLockElement: null, querySelector: () => null });
  xr = Object.assign(new EventTarget(), { isPresenting: false, getReferenceSpace: () => ({}) });
  scene = new THREE.Scene();
  rig = new THREE.Group();
  camera = new THREE.PerspectiveCamera(70, 1, 0.1, 100);
  camera.position.y = 1.6;
  rig.add(camera);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshBasicMaterial());
  wall.position.set(0, 1.6, -2);
  scene.add(rig, wall);
  scene.updateMatrixWorld(true);
  controls = createControls({ title: "The Mill" });
  signals = [];
  controls.onSignal((s) => void signals.push(s));
  store = shelf();
  sends = [];
  answer = { ok: true, said: "Waiting in BitAgents. Open it to send." };
  typed = { answer: null };
  made = [];
});
afterEach(() => {
  for (const t of made) t.dispose();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("on the page", () => {
  it("is a row in the menu that closes it, and nothing in the scene or on the page before", async () => {
    const heard = vi.spyOn(page, "addEventListener");
    const before = scene.children.length;
    const t = tool();
    expect(row("comment")?.label).toBe("Comment to an agent");
    expect(heard).not.toHaveBeenCalled();
    expect(scene.children).toHaveLength(before);
    expect(pointer("pointerdown", 0, 0)).toBe(true);
    controls.run("comment");
    await vi.waitFor(() => expect(t.state.stage).toBe("draw"));
    expect(signals).toContain("closeMenu");
    expect(t.state.stage).toBe("draw");
    expect(clientFreesMouse()).toBe(true);
    t.press("away");
    expect(t.state.stage).toBe("off");
    expect(clientFreesMouse()).toBe(false);
    expect(pointer("pointerdown", 0, 0)).toBe(true);
  });

  it("a press is a pin on what is there, a drag a line, and neither reaches the world", () => {
    const t = tool();
    t.start();
    expect(pointer("pointerdown", 0, 0)).toBe(false);
    pointer("pointerup", 0, 0);
    expect(t.state.hand!.marks).toEqual([{ mode: "surface", pointsMm: [[0, 1600, -2000]] }]);
    drag([0.1, 0], [0.2, 0], [0.3, 0.1]);
    expect(t.state.hand!.marks).toHaveLength(2);
    expect(t.state.hand!.marks[1]!.pointsMm).toHaveLength(3);
    // The other button is the world's: it looks round.
    expect(pointer("pointerdown", 0, 0, { button: 2 })).toBe(true);
    t.press("look");
    expect(pointer("pointerdown", 0, 0)).toBe(true);
    t.press("look");
    t.press("undo");
    expect(t.state.hand!.marks).toHaveLength(1);
    t.press("undo");
    expect(t.state.hand).toBeNull();
    expect(t.state.waiting).toHaveLength(0);
  });

  it("a line broken over an edge is one line to Undo", () => {
    const post = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 4), new THREE.MeshBasicMaterial());
    post.position.set(0.55, 1.6, -0.8);
    scene.add(post);
    scene.updateMatrixWorld(true);
    const t = tool();
    t.start();
    pointer("pointerdown", 0, 0);
    pointer("pointerup", 0, 0);
    drag([0, 0], [0.05, 0], [0.1, 0], [0.7, 0], [0.75, 0]);
    expect(t.state.hand!.marks).toHaveLength(3);
    t.press("undo");
    expect(t.state.hand!.marks).toEqual([{ mode: "surface", pointsMm: [[0, 1600, -2000]] }]);
  });

  it("with nothing to draw on, it is in the air at arm's length", () => {
    scene.children.filter((c) => c !== rig).forEach((c) => c.removeFromParent());
    const t = tool();
    t.start();
    drag([0, 0], [0.2, 0]);
    expect(t.state.hand!.marks[0]!.mode).toBe("plane");
    expect(t.state.hand!.anchorMm).toEqual([0, 1600, -700]);
    expect(t.state.hand!.marks[0]!.pointsMm[1]![2]).toBe(-700);
  });

  it("the menu has the presses while it is open, and the pen again after", () => {
    const t = tool();
    t.start();
    controls.signal("menuOpen");
    expect(pointer("pointerdown", 0, 0)).toBe(true);
    controls.signal("menuClose");
    expect(pointer("pointerdown", 0, 0)).toBe(false);
  });

  it("what it sends is the form, whole, and it goes away once it is laid ready", async () => {
    const t = tool({ world: () => ({ id: "mill", revision: "abc123" }) });
    t.start();
    drag([0, 0]);
    t.press("done");
    expect(t.state.stage).toBe("words");
    t.press("send");
    expect(sends).toHaveLength(0); // a spot alone says nothing
    t.press("say");
    t.press(`ink:${COMMENT_COLOURS[1]!.hex}`);
    vi.advanceTimersByTime(600);
    t.press("send");
    await vi.waitFor(() => expect(t.state.stage).toBe("off"));
    expect(sends).toHaveLength(1);
    expect(readSpatialComment(sends[0])).toEqual(sends[0]);
    expect(sends[0]).toMatchObject({ text: "Said aloud.", color: COMMENT_COLOURS[1]!.hex, site: "https://world.example", world: { name: "The Mill", id: "mill", revision: "abc123" } });
    expect(t.state.waiting).toHaveLength(0);
    expect(row("comments-waiting")?.hidden ?? true).toBeTruthy();
  });

  it("words typed and rested are the comment that is sent, under the id it waits by", async () => {
    let box: El | null = null;
    vi.stubGlobal("document", { ...document, createElement: (tag: string) => { const e = new El(); if (tag === "textarea") box = e; return e; } });
    const t = tool();
    t.start();
    drag([0, 0]);
    t.press("done");
    box!.value = "A step here.";
    box!.dispatchEvent(new Event("input"));
    vi.advanceTimersByTime(5000);
    const [waits] = t.state.waiting;
    expect(waits!.text).toBe("A step here.");
    t.press("send");
    await vi.waitFor(() => expect(sends).toHaveLength(1));
    expect(sends[0]!.id).toBe(waits!.id);
  });

  it("refused, it says why in the sender's own words, and stays with Send", async () => {
    answer = { ok: false, said: "Try again in a minute." };
    const t = tool();
    t.start();
    drag([0, 0], [0.2, 0]);
    t.press("done");
    vi.advanceTimersByTime(600);
    t.press("send");
    await vi.waitFor(() => expect(t.state.note).toBe("Try again in a minute."));
    expect(t.state.stage).toBe("words");
    expect(t.state.waiting).toHaveLength(1);
    answer = { ok: true, said: "Waiting in BitAgents. Open it to send." };
    t.press("send");
    await vi.waitFor(() => expect(t.state.stage).toBe("off"));
    // The same one again has the same id, so it can't come to stand there twice.
    expect(sends[1]!.id).toBe(sends[0]!.id);
  });

  it("a changed one has another id; saved, it is a pin here and next time, and a press on the pin opens it", () => {
    const t = tool();
    t.start();
    drag([0, 0]);
    const first = t.state.hand!.id;
    t.press("done");
    t.press("say");
    expect(t.state.hand!.id).not.toBe(first);
    t.press("save");
    expect(t.state.stage).toBe("off");
    const mesh = () => scene.getObjectByName("nswp-comments");
    expect(mesh()?.visible).toBe(true);
    t.dispose();
    expect(mesh()).toBeUndefined();
    controls = createControls({ title: "The Mill" });
    const next = tool();
    expect(mesh()?.visible).toBe(true);
    const at = commentPinHead(next.state.waiting[0]!, new THREE.Sphere()).center.project(camera);
    expect(pointer("pointerdown", -0.9, -0.9)).toBe(true);
    expect(pointer("pointerdown", at.x, at.y)).toBe(false);
    expect(next.state.stage).toBe("words");
    expect(next.state.hand!.text).toBe("Said aloud.");
    next.press("away");
    expect(next.state.waiting).toHaveLength(0);
    expect(mesh()).toBeUndefined();
  });

  it("a full store is said before anything is written, Save leaves the words on the sheet, and Send needs no saving", async () => {
    store.fill(true);
    const heard: string[] = [];
    vi.spyOn(controls, "say").mockImplementation((words) => void heard.push(String(words)));
    const elements: El[] = [];
    vi.stubGlobal("document", { ...document, createElement: () => (elements.push(new El()), elements.at(-1)) });
    const shows = (words: string) => elements.some((e) => (e as { textContent?: string }).textContent === words);
    const t = tool();
    t.start();
    expect(shows(COMMENT_TOOL_WORDS.noRoom)).toBe(true);
    drag([0, 0]);
    t.press("done");
    t.press("say");
    expect(shows(COMMENT_TOOL_WORDS.noRoom)).toBe(true);
    t.press("save");
    expect(t.state).toMatchObject({ stage: "words", note: COMMENT_TOOL_WORDS.noRoomSave });
    expect(shows(COMMENT_TOOL_WORDS.noRoomSave)).toBe(true);
    expect(t.state.hand!.text).toBe("Said aloud.");
    expect(heard).toEqual([]);
    vi.advanceTimersByTime(600);
    t.press("send");
    await vi.waitFor(() => expect(t.state.stage).toBe("off"));
    expect(sends.map((c) => c.text)).toEqual(["Said aloud."]);
    expect(t.state.waiting).toHaveLength(0);
  });

  it("not kept, a second Save puts it away for this visit, and one with room again is saved", () => {
    store.fill(true);
    const t = tool();
    t.start();
    drag([0, 0], [0.2, 0]);
    const escape = () => page.dispatchEvent(Object.assign(new Event("keydown", { cancelable: true }), { key: "Escape" }));
    escape();
    expect(t.state).toMatchObject({ stage: "words", note: COMMENT_TOOL_WORDS.noRoomSave });
    escape();
    expect([t.state.stage, t.state.waiting.length, store.kept.size]).toEqual(["off", 1, 0]);
    t.start();
    drag([0, 0], [0.2, 0]);
    t.press("done");
    store.fill(false);
    t.press("save");
    expect([t.state.stage, t.state.waiting.length, store.kept.size]).toEqual(["off", 2, 1]);
  });

  it("Escape puts it away and keeps what was drawn", () => {
    const t = tool();
    t.start();
    drag([0, 0], [0.2, 0]);
    page.dispatchEvent(Object.assign(new Event("keydown", { cancelable: true }), { key: "Escape" }));
    expect(t.state.stage).toBe("off");
    expect(t.state.waiting).toHaveLength(1);
  });
});

describe("in a headset", () => {
  let session: EventTarget & { inputSources: object[]; requestAnimationFrame(fn: (t: number, f: object) => void): number };
  let frames: ((t: number, f: object) => void)[];
  let hand: { targetRayMode: string; handedness: string; targetRaySpace: object };
  const at = new THREE.Matrix4();
  const frame = { getPose: () => ({ transform: { matrix: at.toArray() } }) };
  /** The hand at a place, pointing at another. */
  const aim = (from: [number, number, number], to: [number, number, number]) =>
    at.lookAt(new THREE.Vector3(...from), new THREE.Vector3(...to), new THREE.Vector3(0, 1, 0)).setPosition(...from);
  const trigger = (type: string): boolean => session.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { inputSource: hand, frame }));
  const step = () => {
    vi.advanceTimersByTime(50);
    for (const fn of frames.splice(0)) fn(performance.now(), frame);
  };
  const enter = (t: CommentTool) => {
    frames = [];
    hand = { targetRayMode: "tracked-pointer", handedness: "right", targetRaySpace: {} };
    session = Object.assign(new EventTarget(), { inputSources: [hand], requestAnimationFrame: (fn: (t: number, f: object) => void) => frames.push(fn) });
    t.watch(session as unknown as XRSession);
    xr.isPresenting = true;
    xr.dispatchEvent(new Event("sessionstart"));
  };

  it("takes no trigger and no frame until it is out", () => {
    const t = tool();
    enter(t);
    aim([0, 1.4, 0], [0, 1.6, -2]);
    expect(trigger("selectstart")).toBe(true);
    expect(trigger("select")).toBe(true);
    expect(trigger("selectend")).toBe(true);
    expect(frames).toHaveLength(0);
    // A press that began before it is the world's to its end.
    trigger("selectstart");
    t.start();
    expect(trigger("select")).toBe(true);
    expect(trigger("selectend")).toBe(true);
    expect(frames).toHaveLength(1);
  });

  it("the arch, and so the menu, is theirs to press while the pen is out", () => {
    const t = tool();
    enter(t);
    t.start();
    step();
    aim([0, 1.6, 0], [0, 1.6, -2]);
    const stop = kitFront({ pick: () => "open" });
    for (const type of ["selectstart", "select", "selectend"]) expect(trigger(type)).toBe(true);
    expect(t.state.hand).toBeNull();
    controls.signal("menuOpen");
    stop();
    for (const type of ["selectstart", "select", "selectend"]) expect(trigger(type)).toBe(true);
    controls.signal("menuClose");
    expect(trigger("selectstart")).toBe(false);
    trigger("selectend");
    expect(t.state.hand!.marks).toHaveLength(1);
  });

  it("the trigger held draws on what is there, and in the air from the hand's own tip", () => {
    const t = tool();
    enter(t);
    t.start();
    step();
    aim([0, 1.6, 0], [0, 1.6, -2]);
    expect(trigger("selectstart")).toBe(false);
    aim([0, 1.6, 0], [0.1, 1.6, -2]);
    step();
    expect(trigger("select")).toBe(false);
    expect(trigger("selectend")).toBe(false);
    expect(t.state.hand!.marks[0]!).toMatchObject({ mode: "surface", pointsMm: [[0, 1600, -2000], [100, 1600, -2000]] });
    expect(t.state.hand!.view.xr).toBe(true);
    t.press("air");
    aim([0, 1.6, -0.3], [0, 1.6, -2]);
    trigger("selectstart");
    trigger("selectend");
    expect(t.state.hand!.marks[1]!).toEqual({ mode: "tip", pointsMm: [[0, 1600, -330]] });
  });

  it("Done brings the keyboard, the board is pressed with the trigger, and away it asks for no more frames", async () => {
    const t = tool();
    enter(t);
    t.start();
    step();
    aim([0, 1.6, 0], [0, 1.6, -2]);
    trigger("selectstart");
    trigger("selectend");
    t.press("done");
    expect(typed.answer).not.toBeNull();
    typed.answer!("A wheel here.");
    await vi.waitFor(() => expect(t.state.hand!.text).toBe("A wheel here."));
    step();
    // "Save for later", where it stands on the board.
    const board = scene.getObjectByName("nswp-comment-board")!;
    expect(board.visible).toBe(true);
    const sheet = board.children[0] as THREE.Mesh;
    let pressed = false;
    for (let y = 0.49; y > -0.5 && !pressed; y -= 0.02) {
      const spot = new THREE.Vector3(0.25, y, 0).applyMatrix4(sheet.matrixWorld);
      aim([0, 1.4, 0], spot.toArray() as [number, number, number]);
      const before = t.state.stage;
      // Only the row that is looked for: the others are read off the kept boxes by their place.
      const box = boxAt(sheet, y);
      if (box !== "save") continue;
      expect(trigger("selectstart")).toBe(false);
      expect(trigger("select")).toBe(false);
      trigger("selectend");
      pressed = before === "words" && t.state.stage === "off";
    }
    expect(pressed).toBe(true);
    expect(t.state.waiting).toHaveLength(1);
    step();
    expect(frames).toHaveLength(0);
    expect(board.visible).toBe(false);
  });

  it("a key is typed as the trigger goes down, once, and Done as it is let go", async () => {
    vi.stubGlobal("addEventListener", () => {});
    vi.stubGlobal("removeEventListener", () => {});
    const voice = { source: null, state: "idle", toggle() {}, warm() {}, cancel() {}, add: () => () => {}, subscribe: () => () => {} } as unknown as Voice;
    const keys = createKeyboard({ scene, camera, voice });
    const words: CommentWords = {
      canSpeak: false,
      speaking: "idle",
      speak() {},
      type: (ask) => keys.ask(ask),
      get keys() {
        return keys.open ? keys : null;
      },
      stop: () => keys.cancel(),
      onChange() {},
      dispose() {},
    };
    const t = tool({ words: () => words });
    enter(t);
    t.start();
    step();
    aim([0, 1.6, 0], [0, 1.6, -2]);
    trigger("selectstart");
    trigger("selectend");
    t.press("done");
    step();
    scene.updateMatrixWorld(true);
    const on = (id: string) => aim([0, 1.3, 0], keys.pointOf(`kb:${id}`)!.toArray() as [number, number, number]);
    on("g");
    step();
    expect(trigger("selectstart")).toBe(false);
    expect(keys.info().value).toBe("G");
    on("b"); // the hand dips while it pulls
    trigger("select");
    trigger("selectend");
    expect(keys.info().value).toBe("G");
    on("done");
    step();
    trigger("selectstart");
    expect(keys.open).toBe(true);
    trigger("select");
    trigger("selectend");
    expect(keys.open).toBe(false);
    await vi.waitFor(() => expect(t.state.hand!.text).toBe("G"));
    expect(t.state.hand!.marks).toHaveLength(1);
  });

  it("the board's foot stays where it is as a line above it comes and goes, so no button moves", () => {
    const board = createCommentBoard(scene, () => {});
    const theme = controls.theme;
    const buttons = ["send", "away"].map((id) => ({ id, label: id }));
    const feet = ["", "One line.", "A line that is much longer than the board is wide, so that it takes a second one and then some more."].map((note) => {
      board.show({ title: "Your comment", note, buttons }, theme);
      const sheet = board.group.children[0]!;
      return [sheet.position.y - sheet.scale.y / 2, sheet.scale.y] as const;
    });
    for (const [foot] of feet) expect(foot).toBeCloseTo(COMMENT_BOARD.foot, 6);
    expect(feet[1]![1]).toBeGreaterThan(feet[0]![1]);
    board.dispose();
  });

  /** Which button of the words' board stands at this height, on its right. */
  const boxAt = (sheet: THREE.Mesh, y: number): string | undefined => {
    const height = (sheet.scale.y / sheet.scale.x) * 480;
    const buttons = ["say", "type", "send", "save", "more", "away"].map((id) => ({ id, label: id }));
    const { boxes, bottom } = commentButtonBoxes(buttons, 0);
    const down = (0.5 - y) * height - (height - 16 - bottom);
    return boxes.find((b) => b.x > 200 && down > b.y + 8 && down < b.y + b.h - 8)?.id;
  };

  it("a trigger on a waiting pin opens it", () => {
    store.setItem(`${COMMENT_BOOK.key}/`, JSON.stringify([comment({ anchorMm: [0, 1000, -1500], marks: [{ mode: "plane", pointsMm: [[0, 1000, -1500]] }] })]));
    const t = tool({ place: () => "/" });
    enter(t);
    const head = commentPinHead(t.state.waiting[0]!, new THREE.Sphere()).center;
    aim([0, 1.4, 0], head.toArray() as [number, number, number]);
    expect(trigger("selectstart")).toBe(false);
    expect(t.state.stage).toBe("words");
    expect(trigger("select")).toBe(false);
    expect(trigger("selectend")).toBe(false);
    expect(t.state.stage).toBe("words");
  });
});

it("every sentence is short and plain", () => {
  for (const w of Object.values(COMMENT_TOOL_WORDS)) expect((typeof w === "function" ? w(3) : w).length).toBeLessThan(70);
});

describe("straight to a session of theirs", () => {
  const handle = (n: number) => n.toString(16).padStart(32, "0");
  const NOW = 1_800_000_000;
  const list = (...sessions: [number, string, number][]): CommentSessions => ({ asOf: NOW, computers: [{ name: "Desktop", heard: NOW - 3, sessions: sessions.map(([n, name, lastUsed]) => ({ id: handle(n), name, kind: "claude" as const, state: "idle" as const, lastUsed })) }] });
  /** A signer's line that answers as it is told, and keeps what it was sent. */
  const lineOf = (first: CommentSessions | CommentSessionNo) => {
    const heard = new Set<() => void>();
    const l = {
      got: first,
      may: true,
      answer: "sent" as CommentStanding["step"] | CommentSessionNo,
      stands: new Map<string, CommentStanding["step"]>(),
      sent: [] as [string, SpatialComment][],
      asks: [] as string[],
      looks: 0,
      /** What the list's next answer waits for. */
      wait: null as Promise<CommentSessions | CommentSessionNo> | null,
      change: () => [...heard].forEach((fn) => fn()),
    };
    const line: CommentSessionsLine = {
      sessions: async () => (l.looks++, l.wait ? l.wait : l.got),
      allow: async () => (l.asks.push("page"), l.may),
      send: async (to, c) => (l.sent.push([to, c]), typeof l.answer === "string" ? { id: c.id, step: l.answer } : l.answer),
      standing: async (ids) => ids.flatMap((id) => (l.stands.has(id) ? [{ id, step: l.stands.get(id)! }] : [])),
      onChange: (fn) => (heard.add(fn), () => void heard.delete(fn)),
    };
    return Object.assign(l, { line });
  };
  const said: string[] = [];
  const ready = async (l: ReturnType<typeof lineOf>, more: Partial<CommentToolOptions> = {}) => {
    said.length = 0;
    controls.onSay((t) => said.push(t));
    const t = tool({ line: () => l.line, ...more });
    t.start();
    drag([0, 0]);
    t.press("done");
    t.press("say");
    await settled();
    vi.advanceTimersByTime(600);
    return t;
  };
  const settled = async () => {
    for (let i = 0; i < 12; i++) await Promise.resolve();
  };
  const button = (t: CommentTool, id: string) => t.sheet?.buttons.find((b) => b.id === id);

  it("never straight to a session where the world says so: laid ready, and nothing asked of the line", async () => {
    const l = lineOf(list([1, "Worlds", 5]));
    const t = await ready(l, { toSession: false });
    expect(button(t, "send")?.label).not.toMatch(/^Send to: /);
    t.press("send");
    await settled();
    expect([l.looks, l.asks.length, l.sent.length, sends.length]).toEqual([0, 0, 0, 1]);
  });

  it("the button names the one used last, one press sends, and the pin goes once the session has it", async () => {
    const l = lineOf(list([1, "Worlds", 5], [2, "Forge", 9]));
    const t = await ready(l);
    expect(button(t, "send")).toMatchObject({ label: "Send to: Forge", detail: "Desktop \u00b7 idle", main: true, off: false });
    const { id } = t.state.hand!;
    t.press("send");
    await settled();
    expect(l.sent.map(([to, c]) => [to, c.id, c.text])).toEqual([[handle(2), id, "Said aloud."]]);
    expect([t.state.stage, t.state.waiting.length, sends.length]).toEqual(["off", 1, 0]);
    expect(said.at(-1)).toBe("On its way to Forge.");
    expect(row("comments-waiting")?.label).toBe("Comments on their way \u00b7 1");
    l.stands.set(id, "waiting");
    l.change();
    await settled();
    expect(said.at(-1)).toBe("Waiting its turn in Forge.");
    // Read again after a reload: the pin is there, says where it stands, and offers nothing that would send it twice.
    made.pop()!.dispose();
    const next = tool({ line: () => l.line });
    await settled();
    controls.run("comments-waiting");
    await settled();
    expect(next.state.stage).toBe("sent");
    expect([next.sheet!.title, next.sheet!.note, next.sheet!.buttons.map((b) => b.id)]).toEqual(["You sent: Said aloud.", "Waiting its turn in Forge.", ["unpin", "close"]]);
    l.stands.set(id, "given");
    l.change();
    await settled();
    expect([next.state.stage, next.state.waiting.length, said.at(-1)]).toEqual(["off", 0, "Sent to Forge."]);
  });

  it("choosing one from the list sends it there, and the second half of the press before does nothing", async () => {
    const l = lineOf(list(...Array.from({ length: 8 }, (_, i): [number, string, number] => [i + 1, `S${i + 1}`, 100 - i])));
    const t = await ready(l);
    t.press("choose");
    await settled();
    expect(t.sheet!.buttons.map((b) => b.label)).toEqual(["Send to S1", "Send to S2", "Send to S3", "Send to S4", "Send to S5", "Send to S6", "More (1 of 2)", "Leave it in BitAgents", "Back"]);
    t.press(`to:${handle(1)}`);
    t.press("next");
    expect(t.sheet!.buttons.slice(0, 2).map((b) => b.label)).toEqual(["Send to S7", "Send to S8"]);
    t.press(`to:${handle(8)}`);
    await settled();
    expect([t.state.stage, l.sent.length]).toEqual(["choose", 0]);
    vi.advanceTimersByTime(600);
    t.press(`to:${handle(8)}`);
    t.press(`to:${handle(8)}`);
    await settled();
    expect(l.sent.map(([to]) => to)).toEqual([handle(8)]);
    expect(t.state.stage).toBe("off");
  });

  it("the name on the button never changes by itself, and a session that is gone leaves none chosen", async () => {
    const l = lineOf(list([1, "Forge", 9], [2, "Worlds", 5]));
    const t = await ready(l);
    l.got = list([1, "Forge", 9], [2, "Worlds", 50]);
    l.change();
    await settled();
    expect(button(t, "send")!.label).toBe("Send to: Forge");
    l.got = list([2, "Worlds", 50]);
    l.change();
    await settled();
    expect(button(t, "send")).toBeUndefined();
    expect(button(t, "pick")).toMatchObject({ label: "Choose who gets it", main: true });
  });

  it("a computer that is off is said to be, and the comment waits for it", async () => {
    const off = list([1, "Forge", 9]);
    off.computers[0]!.heard = NOW - 3 * 3600;
    const l = lineOf(off);
    const t = await ready(l);
    expect(button(t, "send")!.detail).toBe("Desktop \u00b7 last heard 3 hours ago");
    t.press("send");
    await settled();
    expect(said.at(-1)).toBe("Your computer is off. It gets there when it's back on.");
    expect(t.state.waiting).toHaveLength(1);
  });

  it("no word from a computer that is on is said after a while, once", async () => {
    const l = lineOf(list([1, "Forge", 9]));
    const t = await ready(l);
    t.press("send");
    await settled();
    vi.advanceTimersByTime(COMMENT_CHOICE.quietMs + 10);
    expect(said.at(-1)).toBe(COMMENT_CHOICE_SAYS.quiet);
  });

  it("asks once for their yes, from the press: with one session it then goes there by itself", async () => {
    const l = lineOf({ refused: "not-allowed" });
    const t = await ready(l);
    expect([button(t, "send")!.label, button(t, "send")!.detail, t.sheet!.note]).toEqual(["Send to an agent", COMMENT_CHOICE_SAYS.notAllowed, ""]);
    l.may = false;
    t.press("send");
    await settled();
    expect([t.sheet!.note, l.sent.length, sends.length]).toEqual([COMMENT_CHOICE_SAYS.notYes, 0, 0]);
    l.may = true;
    l.got = list([1, "Forge", 9]);
    t.press("send");
    await settled();
    expect([l.sent.map(([to]) => to), t.state.stage]).toEqual([[handle(1)], "off"]);
  });

  it("where the question wasn't put to them, it says why, and never that pressing again brings it up", async () => {
    const l = lineOf({ refused: "not-allowed" });
    const t = await ready(l);
    l.may = false;
    const pressed = async () => {
      t.press("send");
      await settled();
      vi.advanceTimersByTime(600);
      return t.sheet!.note;
    };
    try {
      expect(await pressed()).toBe(COMMENT_CHOICE_SAYS.notYes);
      tellSlow(true);
      expect(await pressed()).toBe("You were asked a moment ago, so nothing went. Try again in a minute.");
      tellSlow(false);
      tellOpen(PAYMENT_FIRST);
      expect(await pressed()).toBe(PAYMENT_FIRST);
      tellOpen("");
      tellRefused({ device: true });
      expect(await pressed()).toBe(FROM_YOUR_PHONE);
      tellRefused({ device: false });
      expect(await pressed()).toBe(COMMENT_CHOICE_SAYS.notYes);
      expect([l.asks.length, l.sent.length, sends.length]).toEqual([5, 0, 0]);
    } finally {
      tellSlow(false);
      tellOpen("");
      tellRefused({ device: false });
    }
  });

  it("their yes given, and several sessions: the list comes up, nothing has gone, and choosing sends", async () => {
    const l = lineOf({ refused: "not-allowed" });
    const t = await ready(l);
    l.may = true;
    l.got = list([1, "Forge", 9], [2, "Builder", 5]);
    t.press("send");
    await settled();
    expect([t.sheet!.title, t.sheet!.buttons.slice(0, 2).map((b) => b.label), l.sent.length]).toEqual(["Who gets it?", ["Send to Forge", "Send to Builder"], 0]);
    t.press(`to:${handle(2)}`);
    await settled();
    expect(l.sent).toHaveLength(0);
    vi.advanceTimersByTime(600);
    t.press(`to:${handle(2)}`);
    await settled();
    expect(l.sent.map(([to]) => to)).toEqual([handle(2)]);
  });

  it("in a headset that shows no window, their phone is where they allow it, and leaving VR is the second way", async () => {
    const l = lineOf({ refused: "not-allowed" });
    const t = await ready(l, { siteName: "the Forge" });
    l.may = false;
    xr.isPresenting = true;
    expect(button(t, "allow-out")).toBeUndefined();
    t.press("send");
    expect([t.sheet!.note, button(t, "send")!.off]).toEqual([COMMENT_CHOICE_SAYS.asking, true]);
    await settled();
    expect(t.sheet!.note).toBe("Allow the Forge on your phone, under Sites you allowed. Then press again.");
    expect(button(t, "allow-out")).toMatchObject({ label: "Leave VR to allow it" });
    expect(l.asks).toEqual([]);
    t.press("allow-out");
    await settled();
    expect(l.asks).toEqual(["page"]);
    // Allowed on the phone meanwhile: the next press finds it, and it goes to the one there is.
    l.may = true;
    l.got = list([1, "Forge", 9]);
    t.press("send");
    await settled();
    expect(l.asks).toEqual(["page"]);
    expect([l.sent.map(([to]) => to), t.state.stage]).toEqual([[handle(1)], "off"]);
    // Where the browser shows a window in VR, it is asked there at once.
    vi.stubGlobal("nswp", { can: (what: string) => what === "windows" });
    xr.isPresenting = false;
    const m = lineOf({ refused: "not-allowed" });
    const u = await ready(m);
    xr.isPresenting = true;
    u.press("send");
    await settled();
    expect(m.asks).toEqual(["page"]);
    vi.unstubAllGlobals();
  });

  it("in a headset that shows no window, the phone is named only where they haven't allowed it, never where that isn't known", async () => {
    const l = lineOf({ refused: "not-allowed" });
    const t = await ready(l, { siteName: "the Forge" });
    xr.isPresenting = true;
    for (const why of ["unread", "unanswered", "slow"] as const) {
      l.got = { refused: why };
      t.press("send");
      await settled();
      expect([t.sheet!.note, button(t, "send")!.label, button(t, "send")!.off, button(t, "allow-out")]).toEqual([COMMENT_CHOICE_SAYS.unread, "Send to an agent", false, undefined]);
    }
    l.got = { refused: "not-allowed" };
    t.press("send");
    await settled();
    expect(t.sheet!.note).toBe(COMMENT_CHOICE_SAYS.onPhone("the Forge"));
    // Allowed there, and heard of by itself: who gets it stands there, and the line about the phone is gone.
    l.got = list([1, "Forge", 9]);
    l.change();
    await settled();
    expect([button(t, "send")!.label, button(t, "allow-out"), t.sheet!.note]).toEqual(["Send to: Forge", undefined, ""]);
    expect([l.asks, l.sent.length]).toEqual([[], 0]);
    xr.isPresenting = false;
  });

  it("a look on its way from before the press is no answer to it, and changes nothing once it comes", async () => {
    for (const vr of [true, false]) {
      const l = lineOf({ refused: "not-allowed" });
      const t = await ready(l);
      xr.isPresenting = vr;
      let late = (_: CommentSessions | CommentSessionNo) => {};
      l.wait = new Promise((done) => (late = done));
      l.change();
      await settled();
      const before = l.looks;
      l.wait = null;
      l.got = list([1, "Forge", 9]);
      t.press("send");
      await settled();
      expect(l.looks).toBe(before + 1);
      expect([l.sent.length, t.state.stage]).toEqual([1, "off"]);
      late({ refused: "not-allowed" });
      await settled();
      expect([l.sent.length, t.state.stage]).toEqual([1, "off"]);
      xr.isPresenting = false;
    }
  });

  it("nothing went: the words stay, with why; nothing is known: the same comment again, by its id", async () => {
    const l = lineOf(list([1, "Forge", 9]));
    const t = await ready(l);
    for (const [answer, note] of [["unreached", COMMENT_CHOICE_SAYS.unreached], [{ refused: "unanswered" }, COMMENT_CHOICE_SAYS.unanswered], [{ refused: "slow" }, COMMENT_CHOICE_SAYS.limited]] as const) {
      l.answer = answer as typeof l.answer;
      t.press("send");
      await settled();
      expect([t.state.stage, t.sheet!.note]).toEqual(["words", note]);
    }
    expect(new Set(l.sent.map(([, c]) => c.id)).size).toBe(1);
    l.answer = "gone";
    t.press("send");
    await settled();
    expect([t.sheet!.note, button(t, "pick")!.label]).toEqual([COMMENT_CHOICE_SAYS.gone, "Choose who gets it"]);
  });

  it("not confirmed: it goes again only at a press of theirs, as another comment", async () => {
    const l = lineOf(list([1, "Forge", 9]));
    l.answer = "unsure";
    const t = await ready(l);
    const { id } = t.state.hand!;
    t.press("send");
    await settled();
    expect(said.at(-1)).toBe(COMMENT_CHOICE_SAYS.unsure);
    controls.run("comments-waiting");
    await settled();
    expect([t.state.stage, button(t, "again")?.label]).toEqual(["sent", "Send again"]);
    t.press("again");
    await settled();
    expect([t.state.stage, l.sent.length, t.state.hand!.id === id, t.state.waiting.length]).toEqual(["words", 1, false, 1]);
  });

  it("can still be left in BitAgents, and is where the signer offers no list", async () => {
    const l = lineOf(list([1, "Forge", 9]));
    const t = await ready(l);
    t.press("choose");
    vi.advanceTimersByTime(600);
    t.press("leave");
    await settled();
    expect([sends.length, l.sent.length, t.state.stage]).toEqual([1, 0, "off"]);
    const plain = await ready(l, { line: () => null });
    expect(button(plain, "send")).toMatchObject({ label: "Send to an agent" });
    expect(button(plain, "choose")).toMatchObject({ label: "Another agent", detail: "in BitAgents", off: true });
    plain.press("send");
    await settled();
    expect([sends.length, l.sent.length]).toEqual([2, 0]);
  });

  it("no row moves and none grows, whatever is known, on the page and in a headset", async () => {
    for (const vr of [false, true]) {
      const l = lineOf(list([1, "Forge", 9], [2, "A session with quite a long name to it", 5]));
      const t = await ready(l, { siteName: "the Forge" });
      xr.isPresenting = vr;
      const seen: { places: string; under: string }[] = [];
      const look = () => {
        const { boxes, bottom } = commentButtonBoxes(t.sheet!.buttons, 0);
        seen.push({
          places: JSON.stringify(boxes.map((b) => [b.x, bottom - b.y, b.w, b.h])),
          under: JSON.stringify(boxes.map((b) => (["pick", "look-again"].includes(b.id) ? "send" : b.id === "allow-out" ? "choose" : b.id))),
        });
      };
      look();
      for (const got of [list(), { refused: "unanswered" } as const, { refused: "not-allowed" } as const, list([1, "Forge", 9]), list([2, "Worlds", 9])]) {
        l.got = got;
        l.change();
        look();
        await settled();
        look();
      }
      l.may = false;
      l.got = { refused: "not-allowed" };
      l.change();
      await settled();
      vi.advanceTimersByTime(600);
      t.press("send");
      look();
      await settled();
      look();
      expect(new Set(seen.map((s) => s.places)).size).toBe(1);
      expect(new Set(seen.map((s) => s.under)).size).toBe(1);
      const ids = t.sheet!.buttons.filter((b) => !b.swatch).map((b) => b.id);
      expect(ids.slice(-4)).toEqual([vr ? "allow-out" : "choose", "save", "more", "away"]);
      // The same with no list at all, where it goes by way of BitAgents.
      xr.isPresenting = false;
      const plain = await ready(l, { line: () => null });
      xr.isPresenting = vr;
      const { boxes, bottom } = commentButtonBoxes(plain.sheet!.buttons, 0);
      expect(JSON.stringify(boxes.map((b) => [b.x, bottom - b.y, b.w, b.h]))).toBe(seen[0]!.places);
      xr.isPresenting = false;
    }
  });

  it("says that no computer was found only at their own press, on both pages of the card, and not once one is there", async () => {
    const l = lineOf({ asOf: NOW, computers: [] });
    const t = await ready(l);
    const all = () => JSON.stringify(t.sheet);
    expect(button(t, "look-again")).toMatchObject({ label: "Send to an agent", off: false });
    expect(all()).not.toContain("No computers");
    // News from the signer is no press of theirs.
    l.change();
    await settled();
    expect(all()).not.toContain("No computers");
    t.press("look-again");
    await settled();
    expect(t.sheet!.note).toBe("No computers found. If you've added one, open BitPortal once.");
    expect(l.sent).toHaveLength(0);
    t.press("choose");
    await settled();
    expect([t.sheet!.title, t.sheet!.note]).toEqual(["Who gets it?", COMMENT_CHOICE_SAYS.noComputer]);
    t.press("back");
    t.press("look-again");
    await settled();
    l.got = list([1, "Forge", 9]);
    l.change();
    await settled();
    expect(all()).not.toContain("No computers");
    expect(button(t, "send")!.label).toBe("Send to: Forge");
  });

  it("says so as well when their yes to this world was the press", async () => {
    const l = lineOf({ refused: "not-allowed" });
    const t = await ready(l);
    l.got = { asOf: NOW, computers: [] };
    t.press("send");
    await settled();
    await settled();
    expect(l.asks).toEqual(["page"]);
    expect(t.sheet!.note).toBe(COMMENT_CHOICE_SAYS.noComputer);
  });

  it("gives a card of a world's own the same sentence, at the same moment", async () => {
    const l = lineOf({ asOf: NOW, computers: [] });
    const c = createCommentChoice({ line: () => l.line, who: () => "a" });
    await c.look();
    expect([c.noComputer, c.nobody]).toEqual([true, ""]);
    await c.look(true);
    expect(c.nobody).toBe(COMMENT_CHOICE_SAYS.noComputer);
    l.got = list();
    await c.look();
    expect([c.noComputer, c.nobody]).toEqual([false, COMMENT_CHOICE_SAYS.none]);
    l.got = list([1, "Forge", 9]);
    await c.look();
    expect(c.nobody).toBe("");
    c.dispose();
  });

  it("says of a target whether it can build, only where the list does", async () => {
    const got = list([1, "Forge", 9], [2, "Harbour", 8], [3, "Tarn", 7]);
    got.computers[0]!.sessions[0]!.builds = "yes";
    got.computers[0]!.sessions[1]!.builds = "no";
    got.computers[0]!.sessions[0]!.buildsIn = { site: "https://forge.example", name: "Harbor" };
    const l = lineOf(got);
    const c = createCommentChoice({ line: () => l.line, who: () => "a" });
    await c.look();
    expect(c.targets.map((t) => [t.name, t.builds])).toEqual([["Forge", "yes"], ["Harbour", "no"], ["Tarn", undefined]]);
    expect(c.targets[2]).not.toHaveProperty("builds");
    expect(c.targets.map((t) => t.buildsIn?.name)).toEqual(["Harbor", undefined, undefined]);
    c.dispose();
  });

  describe("a new session, started for a comment", () => {
    const withStart = (...sessions: Parameters<typeof list>) => {
      const got = list(...sessions);
      got.computers[0]!.starts = [{ id: handle(90), kind: "claude" }];
      return got;
    };
    /** A choice whose line answers with `reply`, and says of a comment what `stands` does. */
    const choiceOf = (l: ReturnType<typeof lineOf>) => {
      const t = { reply: {} as Partial<CommentStanding> | CommentSessionNo, stands: null as Partial<CommentStanding> | null };
      const line: CommentSessionsLine = {
        ...l.line,
        send: async (to, c) => (l.sent.push([to, c]), "refused" in t.reply ? t.reply : { id: c.id, step: "sent", ...t.reply }),
        standing: async (ids) => (t.stands ? ids.map((id) => ({ id, step: "given" as const, ...t.stands })) : []),
      };
      return Object.assign(t, { c: createCommentChoice({ line: () => line, who: () => "a" }) });
    };

    it("stands apart from the sessions, is never chosen by itself, and is nowhere on the kit's own card", async () => {
      const l = lineOf(withStart());
      const { c } = choiceOf(l);
      await c.look();
      expect([c.targets, c.chosen]).toEqual([[], null]);
      expect(c.starts).toEqual([{ id: handle(90), name: "New chat that can build", kind: "claude", computer: "Desktop", off: false, detail: "Claude · Desktop", starts: true }]);
      l.got = list([1, "Forge", 9]);
      await c.look();
      expect([c.starts, c.chosen?.name]).toEqual([[], "Forge"]);
      const t = await ready(lineOf(withStart([1, "Forge", 9], [2, "Harbour", 8])));
      t.press("choose");
      await settled();
      expect(t.sheet!.buttons.filter((b) => /New chat/.test(b.label))).toEqual([]);
    });

    it("is started by one comment: the next goes to the one it started, once that stands in the list", async () => {
      const l = lineOf(withStart([1, "Forge", 9]));
      const t = choiceOf(l);
      const one = comment();
      await t.c.look();
      t.c.choose(handle(90));
      expect(await t.c.send(one)).toEqual({ went: true, step: "sent", said: COMMENT_CHOICE_SAYS.starting });
      expect(l.sent.map(([to]) => to)).toEqual([handle(90)]);
      // Nobody is chosen meanwhile: another press can't start a second.
      expect(t.c.chosen).toBeNull();
      await t.c.look();
      expect(t.c.chosen).toBeNull();
      l.got = withStart([5, "Builds in Harbor", 10], [1, "Forge", 9]);
      t.stands = { session: handle(5) };
      expect(await t.c.standing([one.id])).toEqual([{ id: one.id, step: "given", session: handle(5) }]);
      await settled();
      expect(t.c.chosen).toMatchObject({ id: handle(5), name: "Builds in Harbor" });
      expect(t.c.chosen).not.toHaveProperty("starts");
    });

    it("takes leave to build with the first comment, in one press", async () => {
      const l = lineOf(withStart([1, "Forge", 9]));
      const calls: unknown[][] = [];
      const line = { ...l.line, send: async (...args: Parameters<CommentSessionsLine["send"]>) => (calls.push(args), { id: args[1].id, step: "sent" as const, build: true }) };
      const c = createCommentChoice({ line: () => line, who: () => "a" });
      await c.look();
      c.choose(handle(90));
      const one = comment();
      const build = { v: 1 as const, page: "a".repeat(64), relays: ["wss://relay.example.org"], seat: "b".repeat(32), place: { x: 1, z: 2 }, world: "Bellwater", until: NOW + 60 };
      expect(await c.send(one, build)).toEqual({ went: true, step: "sent", said: COMMENT_CHOICE_SAYS.starting, build: true });
      expect(calls).toEqual([[handle(90), one, build]]);
      expect(c.chosen).toBeNull();
      c.dispose();
    });

    it("is followed by the choice itself, at each change and once a minute, until it is known or nothing was started", async () => {
      vi.useFakeTimers();
      try {
        const asked: string[][] = [];
        const l = lineOf(withStart([1, "Forge", 9]));
        let stands: Partial<CommentStanding> = { step: "given" };
        const line: CommentSessionsLine = { ...l.line, standing: async (ids) => (asked.push(ids), ids.map((id) => ({ id, step: "sent" as const, ...stands }))) };
        const c = createCommentChoice({ line: () => line, who: () => "a" });
        const start = async () => {
          await c.look();
          c.choose(handle(90));
          const one = comment();
          await c.send(one);
          return one.id;
        };
        // Given, with nobody named yet: a card has no more to ask, and the choice goes on.
        const id = await start();
        l.change();
        await vi.advanceTimersByTimeAsync(0);
        expect([asked, c.chosen]).toEqual([[[id]], null]);
        await vi.advanceTimersByTimeAsync(COMMENT_CHOICE.startAskMs);
        expect(asked.length).toBe(2);
        l.got = withStart([5, "Builds in Harbor", 10], [1, "Forge", 9]);
        stands = { step: "given", session: handle(5) };
        l.change();
        await vi.advanceTimersByTimeAsync(0);
        expect(c.chosen?.name).toBe("Builds in Harbor");
        l.change();
        await vi.advanceTimersByTimeAsync(COMMENT_CHOICE.startAskMs * 3);
        expect(asked.length).toBe(3);
        // Nothing was started: nothing is left to ask about.
        stands = { step: "late" };
        await start();
        l.change();
        await vi.advanceTimersByTimeAsync(COMMENT_CHOICE.startAskMs * 3);
        expect(asked.length).toBe(4);
        // Never told: it ends by itself. And so does a choice that is put away.
        stands = { step: "sent" };
        await start();
        await vi.advanceTimersByTimeAsync(COMMENT_CHOICE.startAskMs * (COMMENT_CHOICE.startAsks + 5));
        expect(asked.length).toBe(4 + COMMENT_CHOICE.startAsks);
        await start();
        c.dispose();
        await vi.advanceTimersByTimeAsync(COMMENT_CHOICE.startAskMs * 3);
        expect(asked.length).toBe(4 + COMMENT_CHOICE.startAsks);
      } finally {
        vi.useRealTimers();
      }
    });

    it("is asked for once, straight from the press that starts it, where the list says so; the sessions that are there go on meanwhile", async () => {
      const asking = withStart([1, "Forge", 9]);
      asking.computers[0]!.starts![0]!.ask = true;
      const l = lineOf(asking);
      const allows: unknown[][] = [];
      let answer: CommentStanding["step"] | CommentSessionNo = { refused: "not-allowed" };
      const line: CommentSessionsLine = {
        ...l.line,
        allow: async (...args) => (allows.push(args), l.may),
        send: async (to, c) => (l.sent.push([to, c]), to === handle(1) ? { id: c.id, step: "sent" } : typeof answer === "string" ? { id: c.id, step: answer } : answer),
      };
      const c = createCommentChoice({ line: () => line, who: () => "a" });
      await c.look();
      expect([c.starts[0]!.ask, c.targets[0]!]).toEqual([true, expect.not.objectContaining({ ask: true })]);
      c.choose(handle(90));
      // Sent before they were asked: not allowed, and nothing else changes, nor is the list read again.
      const { looks } = l;
      expect(await c.send(comment())).toEqual({ went: false, step: null, said: COMMENT_CHOICE_SAYS.notAllowed, refused: "not-allowed" });
      await settled();
      expect([c.state, c.targets.length, c.starts.length, c.chosen?.id, l.looks]).toEqual(["ready", 1, 1, handle(90), looks]);
      // A no leaves all as it was.
      l.may = false;
      expect(await c.allow({ start: true })).toBe(false);
      expect([c.state, c.chosen?.id, c.starts[0]!.ask]).toEqual(["ready", handle(90), true]);
      // A comment to a session that is there never asks.
      c.choose(handle(1));
      expect(await c.send(comment())).toMatchObject({ went: true, step: "sent" });
      expect(allows.length).toBe(1);
      // A yes: asked within the press, what is known stays up, and then the list is read again.
      c.choose(handle(90));
      l.may = true;
      const states: string[] = [];
      c.onChange(() => states.push(c.state));
      const may = c.allow({ start: true });
      expect(allows).toEqual([[{ start: true }], [{ start: true }]]);
      l.got = withStart([1, "Forge", 9]);
      expect(await may).toBe(true);
      expect(new Set(states)).toEqual(new Set(["ready"]));
      expect(c.chosen).toMatchObject({ id: handle(90), starts: true });
      expect(c.chosen).not.toHaveProperty("ask");
      answer = "sent";
      expect(await c.send(comment())).toMatchObject({ went: true, said: COMMENT_CHOICE_SAYS.starting });
      // The first yes of all is asked for as before.
      await c.allow();
      expect(allows.at(-1)).toEqual([]);
      c.dispose();
    });

    it("refused though the list didn't say they are to be asked: the list is read again, and says which yes is missing", async () => {
      const l = lineOf(withStart([1, "Forge", 9]));
      const t = choiceOf(l);
      await t.c.look();
      t.c.choose(handle(90));
      t.reply = { refused: "not-allowed" };
      l.got = withStart([1, "Forge", 9]);
      l.got.computers[0]!.starts![0]!.ask = true;
      expect(await t.c.send(comment())).toMatchObject({ went: false, refused: "not-allowed" });
      await settled();
      expect([t.c.state, t.c.chosen?.id, t.c.chosen?.ask]).toEqual(["ready", handle(90), true]);
      l.got = { refused: "not-allowed" };
      await t.c.look();
      expect([t.c.state, t.c.targets, t.c.starts]).toEqual(["ask", [], []]);
    });

    it("many at once is said of a comment only where that is the reason", () => {
      const to = { name: "Forge" };
      expect([commentStandingSaid("limited", to, false, "many"), commentStandingSaid("limited", to)]).toEqual([COMMENT_CHOICE_SAYS.limited, COMMENT_CHOICE_SAYS.cantTake]);
    });

    it("whoever they chose meanwhile stays", async () => {
      const l = lineOf(withStart([1, "Forge", 9]));
      const t = choiceOf(l);
      const one = comment();
      await t.c.look();
      t.c.choose(handle(90));
      await t.c.send(one);
      t.c.choose(handle(1));
      l.got = withStart([5, "Builds in Harbor", 10], [1, "Forge", 9]);
      t.stands = { session: handle(5) };
      await t.c.standing([one.id]);
      await t.c.look();
      expect(t.c.chosen!.name).toBe("Forge");
    });

    it("says what is true of one that wasn't started, and stays chosen for the same comment again", async () => {
      const l = lineOf(withStart());
      const t = choiceOf(l);
      await t.c.look();
      t.c.choose(handle(90));
      const says = COMMENT_CHOICE_SAYS;
      for (const [reply, words] of [[{ step: "unreached" }, says.notThere], [{ step: "late" }, says.tooLate], [{ step: "limited" }, says.noneStarted], [{ step: "limited", why: "many" }, says.manyChats], [{ step: "limited", why: "building" }, says.enoughBuild], [{ step: "limited", why: "seat" }, says.sameBuild], [{ refused: "slow" }, says.manyChats], [{ refused: "unanswered" }, says.unanswered]] as const) {
        t.reply = reply;
        expect(await t.c.send(comment())).toMatchObject({ went: false, said: words });
        expect(t.c.chosen?.id).toBe(handle(90));
      }
      t.reply = { step: "unsure" };
      expect(await t.c.send(comment())).toMatchObject({ went: true, said: says.startUnsure });
    });
  });

  it("gives a session leave to build only where a world's own card hands it over, and hands its answer back", async () => {
    const l = lineOf(list([1, "Forge", 9]));
    const calls: unknown[][] = [];
    let answer: CommentStanding | CommentSessionNo = { id: "a1".repeat(12), step: "sent", build: true };
    const line = { ...l.line, send: async (...args: Parameters<CommentSessionsLine["send"]>) => (calls.push(args), answer) };
    const card = createCommentChoice({ line: () => line, who: () => "a" });
    await card.look();
    const one = comment();
    const build = { v: 1 as const, page: "a".repeat(64), relays: ["wss://relay.example.org"], seat: "b".repeat(32), place: { x: 1, z: 2 }, world: "Bellwater", until: NOW + 60 };
    expect(await card.send(one, build)).toEqual({ went: true, step: "sent", said: "On its way to Forge.", build: true });
    answer = { id: one.id, step: "gone", build: false };
    expect(await card.send(one, build)).toMatchObject({ went: false, step: "gone", build: false });
    await card.look();
    card.choose(card.targets[0]!.id);
    answer = { refused: "build" };
    expect(await card.send(one, build)).toEqual({ went: false, step: null, said: COMMENT_CHOICE_SAYS.build, refused: "build" });
    answer = { id: one.id, step: "sent" };
    expect(await card.send(one)).not.toHaveProperty("build");
    expect(calls.map((x) => x.slice(2))).toEqual([[build], [build], [build], []]);
    card.dispose();
  });

  it("a press already on its way as the name arrives sends nothing", async () => {
    const l = lineOf(list());
    const t = await ready(l);
    expect(button(t, "look-again")).toMatchObject({ detail: COMMENT_CHOICE_SAYS.none });
    l.got = list([1, "Forge", 9]);
    l.change();
    await settled();
    expect(button(t, "send")!.label).toBe("Send to: Forge");
    t.press("send");
    await settled();
    expect(l.sent).toHaveLength(0);
    vi.advanceTimersByTime(600);
    t.press("send");
    await settled();
    expect(l.sent).toHaveLength(1);
  });

  it("a press on the world ends the offer to bring one back, and is the world's; the second half of a double press isn't one", async () => {
    const t = await ready(lineOf(list([1, "Forge", 9])));
    t.press("away");
    expect(clientFreesMouse()).toBe(true);
    pointer("pointerdown", 0.9, 0.9);
    expect(t.state.stage).toBe("thrown");
    vi.advanceTimersByTime(600);
    expect(pointer("pointerdown", 0.9, 0.9)).toBe(true);
    expect([t.state.stage, t.state.waiting.length, clientFreesMouse()]).toEqual(["off", 0, false]);
  });

  it("one thrown away comes back whole at a press, and is gone after a few seconds or by Close", async () => {
    const l = lineOf(list([1, "Forge", 9]));
    const t = await ready(l);
    const one = t.state.hand!;
    t.press("away");
    expect([t.state.stage, t.state.waiting.length, t.sheet!.title, t.sheet!.buttons.map((b) => b.id)]).toEqual(["thrown", 0, "Thrown away.", ["bring-back", "close"]]);
    t.press("close"); // the second half of the press that threw it away
    expect(t.state.stage).toBe("thrown");
    t.press("bring-back");
    await settled();
    expect([t.state.stage, t.state.hand, t.state.waiting.length]).toEqual(["words", one, 1]);
    vi.advanceTimersByTime(COMMENT_TOOL.bringBack + 10); // the time of the first is over, and takes nothing with it
    expect(t.state.stage).toBe("words");
    t.press("away");
    vi.advanceTimersByTime(COMMENT_TOOL.bringBack - 10);
    expect(t.state.stage).toBe("thrown");
    vi.advanceTimersByTime(20);
    expect([t.state.stage, t.state.waiting.length]).toEqual(["off", 0]);
    // Another one may be begun at once, and the time of the last doesn't end it.
    t.start();
    drag([0, 0]);
    vi.advanceTimersByTime(600);
    t.press("away");
    t.start();
    expect(t.state.stage).toBe("draw");
    vi.advanceTimersByTime(COMMENT_TOOL.bringBack + 10);
    expect(t.state.stage).toBe("draw");
  });
});
