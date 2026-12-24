/**
 * "Comment to an agent" (comment-tool.ts) and what it is made of: the book a browser keeps (comment-book.ts), the one
 * mesh it draws (comment-ink.ts), what its pen meets (comment-reach.ts) and where its buttons stand (comment-sheet.ts).
 * The page, the headset's session and the sender are stand-ins; the menu's rows, its aim and the form are the kit's own.
 * Nothing here reaches a network or a key.
 */
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readSpatialComment, type SpatialComment } from "@nswp/core";
import { COMMENT_BOOK, createCommentBook, newCommentId } from "../src/comment-book.js";
import { COMMENT_COLOURS, commentPinHead, createCommentInk } from "../src/comment-ink.js";
import { createCommentReach } from "../src/comment-reach.js";
import { commentButtonBoxes, createCommentCard } from "../src/comment-sheet.js";
import { addCommentTool, COMMENT_TOOL_WORDS, type CommentTool, type CommentToolOptions } from "../src/comment-tool.js";
import type { CommentWords } from "../src/comment-words.js";
import { createKeyboard } from "../src/keyboard.js";
import { kitFront } from "../src/kit-boards.js";
import { clientFreesMouse } from "../src/mouse-free.js";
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
