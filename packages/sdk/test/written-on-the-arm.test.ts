/**
 * Writing in the menu on the arm (console.ts, console-sheet.ts, keyboard.ts): the keys are the lower part of the menu's own
 * sheet, and it stays on the arm that wears it, for a row of the menu's, for a panel a page draws itself, and for a page
 * that asks. An arm lowered takes it out of sight and ends nothing. The whole console with its keyboard, without a browser.
 */
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createConsole } from "../src/console.js";
import { createKeys } from "../src/keyboard.js";
import { createKeyboard } from "../src/keyboard-late.js";
import { createMenuAim } from "../src/menu-aim.js";
import type { Voice } from "../src/speech.js";
import { createControls, type ConsolePanel, type PanelAnswer, type PanelAsk, type PanelKit } from "../src/ui/model.js";

const g = globalThis as Record<string, unknown>;
/** Every word painted since it was last emptied. */
let painted: string[] = [];
const pen: object = new Proxy(function () {}, { get: (_t, key) => (key === "measureText" ? (s: string) => ({ width: String(s).length * 8 }) : key === "fillText" ? (s: string) => void painted.push(String(s)) : () => pen), set: () => true, apply: () => pen });
beforeEach(() => {
  g.Path2D = class {};
  g.addEventListener = g.removeEventListener = () => {};
  g.document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => pen, addEventListener() {}, setAttribute() {}, remove() {}, focus() {} }), body: { append() {} } };
});
/** A keyboard left up would count as up in the next test too (keys-told.ts). */
const standing: { dispose(): void }[] = [];
afterEach(() => {
  for (const k of standing.splice(0)) k.dispose();
  for (const k of ["document", "Path2D", "addEventListener", "removeEventListener"]) delete g[k];
});

const DT = 1 / 72;
const PANEL = { width: 1120, height: 738 };
const settled = async () => {
  for (let i = 0; i < 12; i++) await Promise.resolve();
};

function room({ hands = true, load }: { hands?: boolean; load?: () => Promise<{ createKeys: typeof createKeys }> } = {}) {
  const scene = new THREE.Scene();
  const rig = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(90, 1, 0.05, 100);
  camera.position.set(0, 1.6, 0);
  const grips = [new THREE.Group(), new THREE.Group()] as const;
  const [left, right] = grips;
  rig.add(camera);
  scene.add(rig);
  const session = Object.assign(new EventTarget(), { inputSources: [], visibilityState: "visible" });
  const voice = { source: null, state: "idle", toggle() {}, cancel() {}, subscribe: () => () => {} } as unknown as Voice;
  const renderer = { xr: { isPresenting: true, getControllerGrip: (i: number) => grips[i], getSession: () => session } } as unknown as THREE.WebGLRenderer;
  const controls = createControls({ title: "A world" });
  const ran: string[] = [];
  controls.addSection({ id: "agents", label: "Agents", icon: "bag" });
  controls.add({ id: "look-for", section: "play", kind: "field", label: "Search the songs", act: (typed) => void ran.push(typed ?? "") });
  controls.add({ id: "write", section: "play", label: "Write answer", act: () => void ran.push("write") });
  controls.add({ id: "chat", section: "agents", label: "A chat", act() {} });

  // A page's own panel, as large as BitAgents': two fields, a button below them, and one in the corner.
  const pressed: string[] = [];
  const rooms: (number | null)[] = [];
  const scrolled: number[] = [];
  let onPress = (_id: string, _kit?: PanelKit) => {};
  const button = (id: string, x: number, y: number) => ({ id: `local:${id}`, x, y, w: 200, h: 60, label: id });
  const panel: ConsolePanel = {
    key: "agents", ...PANEL,
    draw: () => ({ fixed: [button("first", 40, 40), button("second", 300, 40), button("low", 40, 640)], rows: [], viewport: { x: 0, y: 0, w: 1120, h: 738 }, content: 738 }) as never,
    press: (id, kit) => (pressed.push(id), onPress(id.slice(6), kit)),
    room: (h) => void rooms.push(h),
    scroll: (_x, _y, d) => void scrolled.push(d),
  };
  const made = { scene, camera, voice, session: () => session as unknown as XRSession };
  const keyboard = load ? createKeyboard(made, load) : createKeys(made);
  standing.push(keyboard);
  const con = createConsole(controls, { renderer, rig, ask: (a) => keyboard.ask(a), localPanel: (s) => (s === "agents" ? panel : undefined) });
  scene.add(con.group);
  const menus = createMenuAim(scene, { console: con, panels: { keyboard, pick: (r) => keyboard.pick(r), aim: (h) => keyboard.aim(h), press: (h) => keyboard.press(h), boards: () => keyboard.boards() } as never });

  const down = () => {
    left.position.set(-0.25, 0.9, -0.2);
    left.quaternion.identity();
  };
  const up = (x = -0.06) => {
    left.position.set(x, 1.3, -0.35);
    left.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
  };
  down();
  right.position.set(0.25, 0.9, -0.2);
  if (hands) ["left", "right"].forEach((handedness, i) => grips[i]!.dispatchEvent({ type: "connected", data: { handedness } } as never));
  else for (const x of grips) x.visible = false;
  let t = 1;
  const frames = (seconds = DT) => {
    for (let s = 0; s < seconds - 1e-6; s += DT) {
      t += DT;
      scene.updateMatrixWorld(true);
      keyboard.update(t);
      con.update(DT, camera, true);
    }
    scene.updateMatrixWorld(true);
  };
  frames();
  const rayAt = (p: THREE.Vector3) => new THREE.Raycaster(p.clone().add(new THREE.Vector3(0.05, 0.12, 0.2)), new THREE.Vector3(-0.05, -0.12, -0.2).normalize());
  const strike = (...ids: string[]) => {
    for (const id of ids) {
      const ray = rayAt(keyboard.pointOf(`kb:${id}`)!);
      menus.down(ray, 0);
      menus.up(ray, 0);
    }
  };
  /** A keyboard stands in the room by itself. */
  const alone = () => keyboard.group.visible;
  const openOn = (section: string, seconds = 1) => {
    up();
    frames(0.5);
    controls.signal(`show:${section}`);
    frames(seconds);
  };
  return { scene, rig, camera, session, left, right, controls, con, keyboard, menus, ran, pressed, rooms, scrolled, frames, up, down, rayAt, strike, alone, openOn, onPress: (fn: typeof onPress) => (onPress = fn) };
}
type Room = ReturnType<typeof room>;

/** The panel asks as "first" is pressed; what it heard, and what came of it. */
function asking(r: Room, o: Partial<PanelAsk> = {}) {
  const heard: string[] = [];
  const got: Record<string, PanelAnswer | null> = {};
  const order: string[] = [];
  r.onPress((id, kit) => {
    order.push(`press ${id}`);
    if (id !== "first" && id !== "second") return;
    void kit!.ask({ title: `Your message, ${id}`, multiline: true, does: "Put it in", onText: (x) => heard.push(x), ...o }).then((a) => {
      got[id] = a;
      order.push(`answer ${id}`);
    });
  });
  return { heard, got, order };
}
/** How wide and tall a key is, in degrees, from this far. */
const degrees = (r: Room, id: string, from: number) => {
  const on = r.keyboard.boards()[0]!;
  const key = on.boxes.find((b) => b.id === `kb:${id}`)!;
  const size = new THREE.Vector3();
  new THREE.Box3().setFromObject(on.surface).getSize(size);
  const scale = on.surface.getWorldScale(new THREE.Vector3());
  const deg = (m: number) => (Math.atan(m / from) * 180) / Math.PI;
  return { w: deg((key.w / on.width) * scale.x), h: deg((key.h / on.height) * scale.y) };
};

describe("a field of the menu's own, on the arm", () => {
  it("is written in where the menu is: on that arm, at the menu's own width, with no second keyboard", async () => {
    const r = room();
    r.openOn("play");
    expect(r.con.describe().mount).toBe("wrist");
    const wrist = r.left.getWorldPosition(new THREE.Vector3());
    const far = () => r.con.group.getWorldPosition(new THREE.Vector3()).distanceTo(wrist);
    const before = far();
    expect(r.con.pressLabelled("Search the songs")).toBe(true);
    r.frames(1);
    expect(r.keyboard.open).toBe(true);
    expect(r.keyboard.inMenu).toBe(true);
    expect(r.alone()).toBe(false);
    expect(r.con.describe().mount).toBe("wrist");
    expect(far()).toBeLessThan(before + 0.1);
    const { surface } = r.keyboard.boards()[0]!;
    expect(surface.getWorldScale(new THREE.Vector3()).x).toBeCloseTo(0.26, 2);
    // From 45 cm, an ordinary arm's distance: no key under 2.5 degrees.
    const { w, h } = degrees(r, "a", 0.45);
    expect(w).toBeGreaterThan(2.5);
    expect(h).toBeGreaterThan(2.5);
    r.strike("o", "w", "l", "done");
    await settled();
    expect(r.ran).toEqual(["Owl"]);
    expect(r.con.open).toBe(true);
  });

  it("goes with the arm, and stands still under the other hand's press: a shaking arm changes no key", () => {
    const r = room();
    r.openOn("play");
    r.con.pressLabelled("Search the songs");
    r.frames(1);
    const at = () => r.keyboard.pointOf("kb:g")!.clone();
    const was = at();
    r.up(0.06);
    r.frames(0.5);
    expect(at().distanceTo(was)).toBeGreaterThan(0.05);
    // The trigger down, and the arm shakes under it.
    const stood = at();
    r.right.dispatchEvent({ type: "selectstart" } as never);
    r.left.position.x += 0.02;
    r.frames(0.2);
    expect(at().distanceTo(stood)).toBeLessThan(0.002);
    r.right.dispatchEvent({ type: "selectend" } as never);
    r.frames(0.5);
    expect(at().distanceTo(stood)).toBeGreaterThan(0.01);
  });

  it("takes no press from the arm that wears it", () => {
    const r = room();
    r.openOn("play");
    r.con.pressLabelled("Search the songs");
    r.frames(1);
    expect(r.keyboard.boards()[0]!.worn).toBe("left");
    expect(r.con.guideSheet(0)).toBe(null);
    expect(r.con.guideSheet(1)).not.toBe(null);
  });
});

describe("the arm lowered while they write", () => {
  it("takes the menu out of sight and ends nothing: raised, it goes on in the same place", async () => {
    const r = room();
    r.openOn("play");
    r.con.pressLabelled("Search the songs");
    r.frames(1);
    r.strike("o", "w");
    r.down();
    r.frames(2);
    expect(r.con.open).toBe(true);
    expect(r.con.section).toBe("play");
    expect(r.con.lowered).toBe(true);
    // Nothing in sight, nothing to press, and the world has its buttons.
    expect(r.alone()).toBe(false);
    expect(r.keyboard.open).toBe(false);
    expect(r.keyboard.inMenu).toBe(true);
    expect(r.keyboard.boards()).toEqual([]);
    expect(r.con.boards().filter((b) => b.menu)).toEqual([]);
    expect(r.ran).toEqual([]);
    r.up();
    r.frames(1);
    expect(r.con.lowered).toBe(false);
    expect(r.keyboard.open).toBe(true);
    expect(r.alone()).toBe(false);
    expect(r.keyboard.info().value).toBe("Ow");
    r.strike("l", "done");
    await settled();
    expect(r.ran).toEqual(["Owl"]);
  });

  it("a question of BitLogin's waits at the wrist, and says so; the menu isn't up with it unseen", () => {
    const r = room();
    r.controls.addSection({ id: "bl-asks", label: "BitLogin", icon: "bag" });
    r.controls.add({ id: "yes", section: "bl-asks", label: "Allow", act() {} });
    r.openOn("play");
    r.con.pressLabelled("Search the songs");
    r.frames(1);
    r.strike("o", "w");
    r.down();
    r.frames(1);
    r.controls.signal("show:bl-asks");
    r.frames(1);
    expect(r.con.open).toBe(false);
    expect(r.alone()).toBe(false);
    expect(r.controls.rowsNow!.waits).toMatch(/Look at your wrist/);
    r.up();
    r.frames(1);
    expect(r.con.section).toBe("bl-asks");
    expect(r.alone()).toBe(false);
  });

  it("while a window of the headset's own is up it stays where it was, and one opened with the arm down brings nothing up", () => {
    const r = room();
    r.openOn("play");
    r.con.pressLabelled("Search the songs");
    r.frames(1);
    r.session.visibilityState = "visible-blurred";
    r.down();
    r.frames(2);
    expect(r.con.lowered).toBe(false);
    r.session.visibilityState = "visible";
    r.frames(1);
    expect(r.con.lowered).toBe(true);
    r.session.visibilityState = "visible-blurred";
    r.frames(1);
    expect(r.con.lowered).toBe(true);
  });
});

describe("a page's own panel asks", () => {
  it("on its own sheet, which keeps its size and its place: the field and the keys over its lower part, and it hears what is left", async () => {
    const r = room();
    const { heard, got } = asking(r);
    r.openOn("agents");
    const corner = () => new THREE.Vector3(...r.con.sheet.whereIs("first")!);
    const was = corner();
    expect(r.con.pressLabelled("first")).toBe(true);
    r.frames(1);
    expect(r.keyboard.inMenu).toBe(true);
    expect(r.alone()).toBe(false);
    expect(r.con.describe().mount).toBe("wrist");
    expect(corner().distanceTo(was)).toBeLessThan(0.002);
    const free = r.rooms.at(-1)!;
    expect(free).toBeGreaterThan(230);
    expect(free).toBeLessThan(330);
    const on = r.keyboard.boards()[0]!;
    expect([on.width, on.height]).toEqual([PANEL.width, PANEL.height]);
    for (const b of on.boxes) {
      expect(b.y, b.id).toBeGreaterThanOrEqual(free);
      expect(b.y + b.h, b.id).toBeLessThanOrEqual(PANEL.height);
      expect(b.x + b.w, b.id).toBeLessThanOrEqual(PANEL.width);
    }
    const { w, h } = degrees(r, "a", 0.45);
    expect(w).toBeGreaterThan(2.5);
    expect(h).toBeGreaterThan(2.5);
    // What the keys cover can't be pressed through them.
    const ids = r.con.boards().flatMap((b) => b.boxes.map((x) => x.id));
    expect(ids).toContain("sheet:local:first");
    expect(ids).not.toContain("sheet:local:low");
    r.strike("h");
    r.frames();
    r.strike("i");
    r.frames();
    expect(heard).toEqual(["H", "Hi"]);
    r.strike("done");
    await settled();
    expect(got.first).toEqual({ text: "Hi", by: "done" });
    r.frames(0.5);
    expect(r.rooms.at(-1)).toBe(null);
    expect(r.con.section).toBe("agents");
  });

  it("every key is painted there, from the first row to the last, whatever is written", async () => {
    const r = room();
    asking(r, { value: "" });
    r.openOn("agents");
    const rows = ["1", "0", "q", "p", "a", "l", "z", "m", "space"];
    painted = [];
    expect(r.con.pressLabelled("first")).toBe(true);
    r.frames(1);
    expect(painted.map((x) => x.toLowerCase())).toEqual(expect.arrayContaining(rows));
    // As many lines of words as it shows: the field is taller, and all of it is painted anew.
    const more = room();
    asking(more, { value: "The lamps along the bridge are lit from dusk on. ".repeat(20) });
    more.openOn("agents");
    painted = [];
    expect(more.con.pressLabelled("first")).toBe(true);
    more.frames(1);
    expect(painted.map((x) => x.toLowerCase())).toEqual(expect.arrayContaining(rows));
  });

  it("another field pressed ends this one first and begins the next; a press elsewhere hands over the words", async () => {
    const r = room();
    const { got, order } = asking(r);
    r.openOn("agents");
    r.con.pressLabelled("first");
    r.frames(1);
    r.strike("h", "i");
    r.con.pressLabelled("second");
    await settled();
    r.frames(1);
    expect(order).toEqual(["press first", "answer first", "press second"]);
    expect(got.first).toEqual({ text: "Hi", by: "left" });
    expect(r.keyboard.open).toBe(true);
    expect(r.keyboard.info().value).toBe("");
    expect(r.alone()).toBe(false);
  });

  it("the arm down ends nothing there either; the menu closed, or another tab, leaves the words with the panel", async () => {
    for (const how of ["close", "tab"] as const) {
      const r = room();
      const { heard, got } = asking(r);
      r.openOn("agents");
      r.con.pressLabelled("first");
      r.frames(1);
      r.strike("h", "i");
      r.down();
      r.frames(2);
      expect(got).toEqual({});
      expect([r.con.open, r.con.section]).toEqual([true, "agents"]);
      r.up();
      r.frames(1);
      expect(r.keyboard.info().value).toBe("Hi");
      if (how === "close") r.con.setOpen(false);
      else r.controls.signal("show:play");
      r.frames(1);
      await settled();
      expect(got.first).toEqual({ text: "Hi", by: "left" });
      expect(heard.at(-1)).toBe("Hi");
      expect(r.keyboard.open).toBe(false);
      expect(r.alone()).toBe(false);
      expect(r.rooms.at(-1)).toBe(null);
    }
  });

  it("closed at once after the first letter it is over too, and no keyboard goes on in the room", async () => {
    const r = room();
    const { got } = asking(r);
    r.openOn("agents");
    r.con.pressLabelled("first");
    r.frames();
    r.con.setOpen(false);
    r.frames(1);
    await settled();
    expect(got.first).toEqual({ text: "", by: "left" });
    expect(r.alone()).toBe(false);
  });

  it("the page ends it with the words so far; given up on purpose it is null", async () => {
    const until = new AbortController();
    const r = room();
    const { got } = asking(r, { until: until.signal, value: "Now" });
    r.openOn("agents");
    r.con.pressLabelled("first");
    r.frames(1);
    r.strike("a");
    until.abort();
    await settled();
    expect(got.first).toEqual({ text: "Nowa", by: "left" });
    expect(r.keyboard.open).toBe(false);

    const other = room();
    const b = asking(other, { value: "Now" });
    other.openOn("agents");
    other.con.pressLabelled("first");
    other.frames(1);
    other.keyboard.press("kb:cancel");
    await settled();
    expect(b.got.first).toBe(null);
  });

  it("taken back while the arm is down, the menu is put away as on any lowered arm", async () => {
    const until = new AbortController();
    const r = room();
    const { got } = asking(r, { until: until.signal });
    r.openOn("agents");
    r.con.pressLabelled("first");
    r.frames(1);
    r.down();
    r.frames(1);
    until.abort();
    r.frames(1);
    await settled();
    expect(got.first).toEqual({ text: "", by: "left" });
    expect(r.con.open).toBe(false);
  });

  it("the session over, the words are handed over as they are", async () => {
    const r = room();
    const { got, heard } = asking(r, { value: "Half a" });
    r.openOn("agents");
    r.con.pressLabelled("first");
    r.frames(1);
    // The last letter, with no frame after it.
    r.strike("b");
    r.session.dispatchEvent(new Event("end"));
    await settled();
    expect(got.first).toEqual({ text: "Half ab", by: "left" });
    expect(heard).toEqual(["Half ab"]);
  });

  it("eight thousand characters: the keys stay where they are, the caret is in sight, and a letter goes in at it", async () => {
    const r = room();
    const { heard } = asking(r, { value: "word ".repeat(1600), maxLength: 9000 });
    r.openOn("agents");
    r.con.pressLabelled("first");
    r.frames(1);
    const free = r.rooms.at(-1)!;
    // Three lines of it, not four: what is answered keeps more of the panel (BitAgents, 2026-12-30).
    expect(free).toBeGreaterThan(155);
    r.strike("a");
    r.frames();
    expect(heard.at(-1)).toHaveLength(8001);
    expect(heard.at(-1)!.endsWith("a")).toBe(true);
    expect(r.rooms.at(-1)).toBe(free);
  });

  it("where nobody has hands, it stays as large as it was read and where it is", async () => {
    const r = room({ hands: false });
    const { got } = asking(r);
    r.controls.signal("show:agents");
    r.frames(1);
    const at = r.con.group.position.clone();
    r.con.pressLabelled("first");
    r.frames(1);
    expect(r.con.group.position.distanceTo(at)).toBeLessThan(0.001);
    expect(r.alone()).toBe(false);
    r.strike("h", "i", "done");
    await settled();
    expect(got.first).toEqual({ text: "Hi", by: "done" });
  });
});

describe("a page asks for a row of its own (XrConsole.ask)", () => {
  it("on the tab that is up, with what is asked over the field", async () => {
    const r = room();
    r.openOn("play");
    const answer = r.con.ask({ title: "Your answer to a question long enough that it needs more than the one line beside the keys", value: "" });
    expect(answer).toBeInstanceOf(Promise);
    r.frames(1);
    expect(r.con.describe().mount).toBe("wrist");
    expect(r.keyboard.inMenu).toBe(true);
    expect(r.alone()).toBe(false);
    r.strike("y", "e", "s", "done");
    expect(await answer).toEqual({ text: "Yes", by: "done" });
    r.frames(1);
    expect(r.con.describe().buttons).toContain("Write answer");
  });

  it("is null at once, no promise, while the menu is put away", () => {
    const r = room();
    expect(r.con.ask({ title: "Anything" })).toBe(null);
  });
});

describe("the keys are still on their way", () => {
  const coming = () => {
    let come = () => {};
    const load = () => new Promise<{ createKeys: typeof createKeys }>((ok) => (come = () => ok({ createKeys })));
    return { load, come: async () => (come(), await settled()) };
  };

  it("the field pressed meanwhile gets them on the arm as they come, and nothing else has moved", async () => {
    const file = coming();
    const r = room({ load: file.load });
    const { got } = asking(r);
    r.openOn("agents");
    r.con.press("sheet:local:first");
    r.frames(0.3);
    expect([r.con.open, r.keyboard.open, r.alone(), r.rooms.at(-1) ?? null]).toEqual([true, false, false, null]);
    await file.come();
    r.frames(0.3);
    expect([r.con.open, r.keyboard.open, r.keyboard.inMenu, r.alone()]).toEqual([true, true, true, false]);
    r.strike("h", "i", "done");
    await settled();
    expect(got.first).toEqual({ text: "Hi", by: "done" });
  });

  it("on another tab by then, no keys come up, the asker hears that it was left, and the next press writes", async () => {
    const file = coming();
    const r = room({ load: file.load });
    const { got } = asking(r, { value: "Owl" });
    r.openOn("agents");
    r.con.press("sheet:local:first");
    r.frames(0.1);
    r.controls.signal("show:play");
    r.frames(0.3);
    await file.come();
    r.frames(0.3);
    expect([r.keyboard.open, r.alone(), got.first]).toEqual([false, false, { text: "Owl", by: "left" }]);
    r.controls.signal("show:agents");
    r.frames(0.3);
    r.con.press("sheet:local:second");
    r.frames(0.1);
    expect([r.keyboard.open, r.keyboard.inMenu]).toEqual([true, true]);
  });
});

describe("a browser with a keyboard of its own hears when these keys are up", () => {
  let said: boolean[] = [];
  const browser = (offers = true) => {
    said = [];
    g.nswp = { can: (name: string) => offers && name === "keys", keys: (on: boolean) => (said.push(on), Promise.reject(new Error("nobody reads this")).catch(() => {})) };
  };
  afterEach(() => void delete g.nswp);
  const writing = () => {
    const r = room();
    asking(r);
    r.openOn("agents");
    r.con.press("sheet:local:first");
    r.frames(0.2);
    return r;
  };

  it("once as they come, whatever is typed, and once as the words are done", async () => {
    browser();
    const r = writing();
    r.strike("h", "i");
    r.frames(0.5);
    expect(said).toEqual([true]);
    r.strike("done");
    await settled();
    r.frames(0.2);
    expect(said).toEqual([true, false]);
  });

  for (const [how, close] of [
    ["the menu closed", (r: Room) => r.con.setOpen(false)],
    ["another tab", (r: Room) => r.controls.signal("show:play")],
    ["the arm lowered", (r: Room) => r.down()],
    ["the session over", (r: Room) => void r.session.dispatchEvent(new Event("end"))],
    ["the page putting the keyboard away", (r: Room) => r.keyboard.cancel()],
    ["the keyboard thrown away", (r: Room) => r.keyboard.dispose()],
  ] as const)
    it(`false after ${how}`, async () => {
      browser();
      const r = writing();
      expect(said).toEqual([true]);
      close(r);
      if (how !== "the keyboard thrown away") r.frames(1);
      await settled();
      expect(said).toEqual([true, false]);
    });

  it("true again as the arm comes up with the words", () => {
    browser();
    const r = writing();
    r.down();
    r.frames(1);
    r.up();
    r.frames(1);
    expect([said, r.keyboard.open]).toEqual([[true, false, true], true]);
  });

  it("said once more as the page is back from sleep, or the headset is on a head again, as it stands then", () => {
    const wakes: (() => void)[] = [];
    Object.assign(g.document as object, { visibilityState: "visible", addEventListener: (name: string, fn: () => void) => name === "visibilitychange" && wakes.push(fn) });
    browser();
    const r = writing();
    const doc = g.document as { visibilityState: string };
    doc.visibilityState = "hidden";
    wakes.forEach((w) => w());
    expect(said).toEqual([true]);
    doc.visibilityState = "visible";
    wakes.forEach((w) => w());
    expect(said).toEqual([true, true]);
    r.session.visibilityState = "hidden";
    r.session.dispatchEvent(new Event("visibilitychange"));
    r.session.visibilityState = "visible";
    r.session.dispatchEvent(new Event("visibilitychange"));
    expect(said).toEqual([true, true, true]);
    r.con.setOpen(false);
    r.frames(0.5);
    wakes.forEach((w) => w());
    expect(said).toEqual([true, true, true, false, false]);
  });

  it("one that doesn't offer it is never called, and one that throws harms nothing", async () => {
    browser(false);
    const quiet = writing();
    quiet.con.setOpen(false);
    quiet.frames(0.5);
    expect(said).toEqual([]);
    g.nswp = { can: () => true, keys: () => { throw new Error("no"); } };
    const r = writing();
    r.strike("h");
    expect([r.keyboard.open, r.keyboard.info().value]).toEqual([true, "H"]);
    r.keyboard.cancel();
  });
});
