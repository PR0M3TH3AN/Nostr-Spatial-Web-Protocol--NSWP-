/**
 * Pointing at the kit's menus in a headset (menu-aim.ts): every pressable thing of every one of them is found by it, a
 * press just beside a button is that button's, and near an open menu the pointer shows the way to it. The whole console,
 * keyboard, library, panels and crossing card, without a browser: what a ray meets is what `pick` says.
 */
import { readdirSync, readFileSync } from "node:fs";
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createCrossing } from "../src/chamber.js";
import { createConsole } from "../src/console.js";
import { besideButton, boardPoint, createMenuAim, MENU_AIM, offEdge, type AimedMenus, type MenuAimFrame } from "../src/menu-aim.js";
import { createPanels } from "../src/panels.js";
import { carefulRow, type PressBoard } from "../src/press-boxes.js";
import { PRESS_POINTER } from "../src/press-pointer.js";
import { createControls } from "../src/ui/model.js";

const DEG = Math.PI / 180;
const g = globalThis as Record<string, unknown>;
const pen: object = new Proxy(function () {}, { get: (_t, key) => (key === "measureText" ? (s: string) => ({ width: String(s).length * 8 }) : () => pen), set: () => true, apply: () => pen });
beforeEach(() => {
  g.Path2D = class {};
  g.addEventListener = g.removeEventListener = () => {};
  g.document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => pen, addEventListener() {}, setAttribute() {}, remove() {}, focus() {} }), body: { append() {} } };
});
afterEach(() => {
  delete g.document;
  delete g.Path2D;
  delete g.addEventListener;
  delete g.removeEventListener;
});

const act = () => {};
/** A room with all of the kit's menus in it, none of them up. */
function room(more: Pick<AimedMenus, "beside"> = {}) {
  const scene = new THREE.Scene();
  const rig = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(90, 1, 0.05, 100);
  camera.position.set(0, 1.6, 0);
  rig.add(camera);
  scene.add(rig);
  const grips = [new THREE.Group(), new THREE.Group()];
  rig.add(...grips);
  const renderer = { xr: { isPresenting: true, getControllerGrip: (i: number) => grips[i], getSession: () => ({ inputSources: [] }) } } as unknown as THREE.WebGLRenderer;
  const controls = createControls({ title: "The Gallery" });
  const pressed: string[] = [];
  controls.addSection({ id: "play", label: "Play", icon: "bag" });
  for (let i = 0; i < 24; i++) controls.add({ id: `row${i}`, section: "play", icon: "door", label: `Row ${i}`, act: () => pressed.push(`row${i}`) });
  controls.add({ id: "gone", section: "play", label: "Delete it all", act: () => pressed.push("gone") });
  controls.add({ id: "line", section: "play", kind: "line", label: "Only words", act });
  controls.add({ id: "loud", section: "play", kind: "slider", label: "Volume", act, slider: { value: () => 1, max: () => 20 } });
  for (let i = 0; i < 4; i++) controls.add({ id: `key${i}`, section: "play", icon: "door", label: `Key ${i}`, hotbar: true, act });
  for (let i = 0; i < 14; i++) {
    controls.addSection({ id: `tab${i}`, label: `Another tab ${i}` });
    controls.add({ id: `in${i}`, section: `tab${i}`, label: "Something", act });
  }
  const con = createConsole(controls, { renderer, rig });
  scene.add(con.group);
  const panels = createPanels({ scene, camera });
  const crossing = createCrossing({ scene, camera, accent: "#ffb65c", motion: () => false });
  let t = 0;
  const frames = (n = 40) => {
    for (let i = 0; i < n; i++) {
      scene.updateMatrixWorld(true);
      t += 0.05;
      con.update(0.05, camera, true);
      panels.update(t, 0.05);
      crossing.update(t, 0.05);
    }
    scene.updateMatrixWorld(true);
  };
  const ticks: number[] = [];
  const aim = createMenuAim(scene, { console: con, panels, crossing, ...more, tick: (hand) => void ticks.push(hand) });
  frames(4);
  return { scene, camera, grips, controls, con, panels, crossing, frames, aim, ticks, pressed };
}
type Room = ReturnType<typeof room>;
const HAND = new THREE.Vector3(0.18, 1.4, -0.3);
const rayTo = (at: THREE.Vector3, from = HAND) => new THREE.Raycaster(from.clone(), at.clone().sub(from).normalize());
/** Straight at a point of a board, from a hand's breadth in front of it: nothing else is in between. */
const straightAt = (b: PressBoard, x: number, y: number) => {
  const at = boardPoint(b, x, y, new THREE.Vector3());
  const face = new THREE.Vector3(0, 0, 1).transformDirection(b.surface.matrixWorld);
  return new THREE.Raycaster(at.clone().addScaledVector(face, 0.004), face.negate());
};
const middleOf = (r: Room, id: string) => {
  const b = r.aim.boards().find((k) => k.boxes.some((x) => x.id === id))!;
  const box = b.boxes.find((x) => x.id === id)!;
  return { b, box, at: boardPoint(b, box.x + box.w / 2, box.y + box.h / 2, new THREE.Vector3()) };
};
/** Turned this many degrees up (or down) and aside. */
const turned = (ray: THREE.Raycaster, up: number, aside = 0) => {
  const d = ray.ray.direction;
  const right = new THREE.Vector3().crossVectors(d, new THREE.Vector3(0, 1, 0)).normalize();
  d.applyAxisAngle(right, up * DEG).applyAxisAngle(new THREE.Vector3(0, 1, 0), -aside * DEG);
  return ray;
};

/** What `pick` says for a place of a menu with nothing to press: everything else it says must be in `boards()`. */
const EMPTY = new Set(["pane", "card:pane", "kb:", "lib:"]);
const up: Record<string, (r: Room) => void> = {
  "the menu, its bar and its tabs": (r) => (r.con.setOpen(true), r.controls.signal("show:play")),
  "the menu with its list slid along": (r) => {
    r.controls.signal("show:tab9");
  },
  "a line said, with More": (r) => {
    r.controls.say("The first of it.", "And a good deal more that is behind More, for whoever wants to read on.");
  },
  "the arch": () => {},
  "the keyboard": (r) => void r.panels.keyboard.ask({ title: "A name" }),
  "the keyboard for a terminal": (r) => r.panels.keyboard.live({ title: "Terminal", onKey: act } as never),
  "the library": (r) => (r.panels.library.showing = true),
  "a note that hangs": (r) => void r.panels.open({ kind: "note", title: "Read me", text: "Hello" }),
  "a world's own panel": (r) => void r.panels.open({ kind: "custom", title: "A board", texture: new THREE.Texture(), aspect: 1.5, onPress: act }),
  "a world's own panel that names its buttons": (r) =>
    void r.panels.open({ kind: "custom", title: "Counts", texture: new THREE.Texture(), aspect: 1.5, onPress: act, buttons: () => [{ id: "week", x: 0.05, y: 0.8, w: 0.2, h: 0.12 }, { id: "a:b#c", x: 0.3, y: 0.8, w: 0.2, h: 0.12 }, { id: "off", x: 0.55, y: 0.8, w: 0.2, h: 0.12, off: true }] }),
  "the crossing's card": (r) =>
    void r.crossing.ask({ title: "The Gallery", address: "gallery.test", lines: Array.from({ length: 30 }, (_, i) => ({ text: `Line ${i}` })), switches: [{ id: "mic", label: "Microphone", on: false }], buttons: [{ id: "go", label: "Go" }, { id: "off", label: "Not now", enabled: false }] } as never),
};

describe("every pressable thing of the kit's menus is found by the pointer", () => {
  it.each(Object.keys(up))("%s", (name) => {
    const r = room();
    up[name]!(r);
    r.frames();
    const boards = r.aim.boards();
    expect(boards.length).toBeGreaterThan(0);
    const listed = new Set(boards.flatMap((b) => b.boxes.map((x) => x.id)));
    const met = new Set<string>();
    // The whole of each menu, point by point: whatever its own pick calls a thing is on its list, and is where that says.
    for (const b of boards) {
      const n = b.boxes.length === 1 && b.boxes[0]!.w === b.width ? 5 : 90;
      for (let i = 0; i <= n; i++)
        for (let j = 0; j <= n; j++) {
          const x = ((i + 0.5) / (n + 1)) * b.width;
          const y = ((j + 0.5) / (n + 1)) * b.height;
          const ray = straightAt(b, x, y);
          const id = [r.crossing, r.panels.keyboard, r.con, r.panels].map((k) => k.pick(ray)).find(Boolean);
          if (!id || EMPTY.has(id) || /:(bar|body)$/.test(id)) continue;
          met.add(id);
          if (!listed.has(id)) throw new Error(`${name}: "${id}" can be pressed at ${Math.round(x)}, ${Math.round(y)} and isn't in boards(), so the pointer doesn't know it`);
          expect(boards.some((k) => k.boxes.some((q) => q.id === id)), id).toBe(true);
        }
      // And each thing on its list is pressed at its middle.
      for (const box of b.boxes) {
        if (b.areas && !b.areas.some((a) => box.y >= a.y)) continue;
        const on = r.aim.pick(straightAt(b, box.x + box.w / 2, box.y + box.h / 2));
        expect(on, `${name}: ${box.id}`).toMatchObject({ id: box.id, button: !box.off });
      }
    }
    expect(met.size).toBeGreaterThan(0);
  });

  it("and anything new in the kit that a ray picks says where its things are", () => {
    const src = new URL("../src/", import.meta.url);
    for (const file of readdirSync(src).filter((f) => f.endsWith(".ts") && f !== "menu-aim.ts")) {
      const words = readFileSync(new URL(file, src), "utf8");
      if (/^\s+pick\(raycaster: THREE\.Raycaster\): string \| null;/m.test(words)) expect(words, `${file} has a pick(raycaster) and no boards(): see menu-aim.ts`).toMatch(/^\s+boards\(.*\): PressBoard\[\];/m);
    }
  });
});

describe("a press just beside a button", () => {
  /** A board a metre away with two buttons on it, 60 and 60 wide, with `gap` between. In thousandths of a metre. */
  const two = (gap: number, more: object = {}): PressBoard => {
    const surface = new THREE.Mesh(new THREE.PlaneGeometry(1, 1));
    surface.position.set(0, 0, -1);
    surface.updateMatrixWorld(true);
    return { surface, width: 1000, height: 1000, menu: true, boxes: [{ id: "left", x: 440 - gap / 2, y: 470, w: 60, h: 60 }, { id: "right", x: 500 + gap / 2, y: 470, w: 60, h: 60, ...more }] };
  };
  const to = (x: number, y = 500) => new THREE.Ray(new THREE.Vector3(), new THREE.Vector3((x - 500) / 1000, (500 - y) / 1000, -1).normalize());
  const beside = (b: PressBoard, ray: THREE.Ray) => besideButton([b], ray, new THREE.Vector3())?.id ?? null;

  it("is the nearest one's, up to its measure", () => {
    const b = two(200);
    // The left ends at 400. One degree is 17 thousandths, a metre off.
    expect(beside(b, to(400 + 17))).toBe("left");
    expect(beside(b, to(400 + 24))).toBe("left");
    expect(beside(b, to(400 + 40))).toBeNull();
    expect(beside(b, to(370, 470 - 20))).toBe("left");
  });
  it("is nobody's where two are as near, and never crosses to the farther", () => {
    const b = two(30);
    expect(beside(b, to(500))).toBeNull();
    expect(beside(b, to(494))).toBe("left");
    expect(beside(b, to(506))).toBe("right");
  });
  it("is never a careful one's, nor given to the one beyond it", () => {
    const b = two(30, { careful: true });
    expect(beside(b, to(506))).toBeNull();
    expect(beside(b, to(494))).toBe("left");
    expect(beside(two(30, { off: true }), to(506))).toBeNull();
  });
  it("knows what leaves, deletes and pays by its words, or by what the row says of itself", () => {
    for (const label of ["Leave", "Delete this", "Pay 21 sats", "Buy a lamp · 5 sats", "Sign out", "Block them", "🗑 Remove it"]) expect(carefulRow({ label }), label).toBe(true);
    for (const label of ["Settings", "Payments", "Leaves on the floor", "Close", "Sound"]) expect(carefulRow({ label }), label).toBe(false);
    expect(carefulRow({ label: "Go on", tone: "warn" })).toBe(true);
    expect(carefulRow({ label: "Go on", careful: true })).toBe(true);
    expect(carefulRow({ label: "Send", careful: false })).toBe(false);
  });

  it("is nobody's for a hand the page takes the help from: not lit, not pressed; on the button itself as ever", () => {
    const fires = 1; // the hand whose trigger must always fire
    const r = room({ beside: (hand) => hand !== fires });
    up["the menu, its bar and its tabs"]!(r);
    r.frames();
    const { b, box, at } = middleOf(r, "sheet:act:row0");
    // Just past its left end, half a degree off it, where nothing else is.
    const end = boardPoint(b, box.x, box.y + box.h / 2, new THREE.Vector3());
    const away = end.clone().sub(at).normalize();
    const past = rayTo(end.clone().addScaledVector(away, HAND.distanceTo(end) * Math.tan(0.5 * DEG)));
    const at0 = { id: box.id, button: true };
    expect(r.aim.pick(past, 0)).toMatchObject(at0);
    expect(r.aim.pick(past, fires)?.button ?? false).toBe(false);
    expect(r.aim.pick(past)?.button ?? false).toBe(false); // no hand said: never more than what is lit
    expect(r.aim.pick(rayTo(at), fires)).toMatchObject(at0);
    const look = (hand: number, ray: THREE.Raycaster) => r.aim.update(0.05, r.camera, [{ hand, down: false }], { ray: () => ray });
    expect(look(0, past)).toMatchObject({ says: "button", on: at0 });
    const ticks = r.ticks.length;
    expect(look(fires, past).says).not.toBe("button");
    expect(r.ticks.length).toBe(ticks);
    expect(look(fires, rayTo(at))).toMatchObject({ says: "button", on: at0 });
  });

  it("is pressed on the real menu as it is lit, and a row that deletes only on itself", async () => {
    const r = room();
    up["the menu, its bar and its tabs"]!(r);
    r.frames();
    const { b, box } = middleOf(r, "sheet:act:row0");
    const above = straightAt(b, box.x + box.w / 2, box.y - 2);
    above.ray.origin.copy(HAND);
    above.ray.direction.copy(boardPoint(b, box.x + box.w / 2, box.y - 2, new THREE.Vector3())).sub(HAND).normalize();
    const way = above.ray.direction.clone();
    expect(r.con.pick(above)).toBe("pane");
    const on = r.aim.pick(above);
    expect(on).toEqual({ of: "menu", id: "sheet:act:row0", button: true });
    expect(above.ray.direction).toEqual(way);
    r.aim.press(on!);
    await Promise.resolve(); // a row's act runs after the press
    expect(r.pressed).toEqual(["row0"]);
    for (const k of r.aim.boards().flatMap((q) => q.boxes)) if (k.id === "sheet:act:gone") expect(k.careful).toBe(true);
  });
});

describe("the line and dot say what they are on", () => {
  const drive = (r: Room) => {
    const [line, dot] = ["nswp-press-line", "nswp-press-dot"].map((n) => r.scene.getObjectByName(n) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>) as [THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>, THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>];
    const go = (rays: THREE.Raycaster[], more: Partial<MenuAimFrame> = {}, s = 0.6) => {
      let seen = null as ReturnType<typeof r.aim.update> | null;
      for (let t = 0; t < s; t += 1 / 72) seen = r.aim.update(1 / 72, r.camera, rays.map((_, hand) => ({ hand, side: hand ? "right" : "left", down: false })), { ray: (hand) => rays[hand]!, ...more });
      return seen!;
    };
    const drawn = () => ({ line: r.aim.pointer.group.visible && line.visible ? line.material.opacity : 0, dot: r.aim.pointer.group.visible ? dot.material.opacity : 0, across: dot.scale.x / dot.position.distanceTo(r.camera.position) / (PRESS_POINTER.dot * DEG), at: dot.position.clone() });
    return { go, drawn, line };
  };

  it("nothing for nothing: with no menu up, no line, wherever a hand points", () => {
    const r = room();
    const d = drive(r);
    for (const at of [[0, 1.3, -1], [0.5, 0, -2], [0, 3, -1]] as const) expect(d.go([rayTo(new THREE.Vector3(...at))]).says).toBeNull();
    expect(d.drawn()).toMatchObject({ line: 0, dot: 0 });
  });

  it("a hand beside the menu it was just using doesn't take it to its own arm, however long it points there", () => {
    const r = room();
    r.controls.signal("show:play");
    const right = r.grips[1]!;
    right.dispatchEvent({ type: "connected", data: { handedness: "right" } } as never);
    r.frames();
    expect(r.con.describe().mount).toBe("floating");
    const { b } = middleOf(r, "sheet:act:row0");
    // As in the trial: 16 cm to the right of the eyes, 20 below and 32 ahead, pointing left across the body at the sheet's
    // left edge. Held so, the inside of the wrist faces the eyes, as on reading a watch.
    const from = new THREE.Vector3(0.16, 1.4, -0.32);
    const point = (x: number, seconds: number, roll = 0) => {
      const at = boardPoint(b, x * b.width, b.height * 0.5, new THREE.Vector3());
      const way = at.clone().sub(from).normalize();
      right.position.copy(from);
      right.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), way).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll));
      let says = null as string | null;
      for (let t = 0; t < seconds; t += 0.05) {
        r.scene.updateMatrixWorld(true);
        const ray = new THREE.Raycaster(from.clone(), way.clone());
        says = r.aim.update(0.05, r.camera, [{ hand: 1, side: "right", down: false }], { ray: () => ray }).says;
        r.con.update(0.05, r.camera, true);
      }
      return { says, mount: r.con.describe().mount, open: r.con.open };
    };
    expect(point(0.02, 0.5).says).not.toBeNull();
    expect(point(-0.12, 4)).toEqual({ says: "near", mount: "floating", open: true });
    // Turned palm up there, it asks for the menu, and has it.
    expect(point(-0.12, 2, -Math.PI / 2)).toMatchObject({ mount: "wrist", open: true });
  });

  it("large on a button, small and quiet on an empty place, faint with the dot on the edge near by, and gone far off", () => {
    const r = room();
    up["the menu, its bar and its tabs"]!(r);
    r.frames();
    const d = drive(r);
    const row = middleOf(r, "sheet:act:row0");
    expect(d.go([rayTo(row.at)]).says).toBe("button");
    const button = d.drawn();
    expect(button.dot).toBeCloseTo(1);
    expect(button.line).toBeCloseTo(PRESS_POINTER.lineAlpha);
    expect(button.across).toBeCloseTo(1, 1);

    // An empty place: found by going over the sheet.
    const { b } = row;
    let bare: THREE.Raycaster | null = null;
    for (let y = 2; y < b.height && !bare; y += 3) {
      const ray = rayTo(boardPoint(b, b.width * 0.5, y, new THREE.Vector3()));
      if (r.aim.pick(ray)?.button === false) bare = ray;
    }
    expect(bare).not.toBeNull();
    expect(d.go([bare!]).says).toBe("empty");
    expect(d.drawn().across).toBeLessThan(button.across * 0.7);
    expect(d.drawn().dot).toBeCloseTo(PRESS_POINTER.quiet.clear);

    // Above its top edge, by a few degrees.
    const whole = { x: 0, y: 0, w: b.width, h: b.height };
    const edge = new THREE.Vector3();
    const top = () => rayTo(boardPoint(b, b.width / 2, 0, new THREE.Vector3()));
    const near = d.go([turned(top(), 6)]);
    expect(near).toMatchObject({ says: "near", on: null, hand: null });
    const shown = d.drawn();
    expect(shown.line).toBeGreaterThan(0.2);
    expect(shown.line).toBeLessThan(button.line * 0.5);
    const off = offEdge(b, whole, turned(top(), 6).ray, edge);
    // The menu is seen a little aslant from the hand, so its edge is nearer than straight down.
    expect(off).toBeGreaterThan(4.5);
    expect(off).toBeLessThan(6.01);
    expect(shown.at.distanceTo(edge)).toBeLessThan(0.01);
    expect(shown.at.distanceTo(boardPoint(b, b.width / 2, 0, new THREE.Vector3()))).toBeLessThan(0.05);
    // The line lies along the hand, not to the dot.
    expect(new THREE.Vector3(0, 0, 1).applyQuaternion(d.line.quaternion).angleTo(turned(top(), 6).ray.direction)).toBeLessThan(0.01);

    // Fainter farther off, and nothing past the measure.
    d.go([turned(top(), MENU_AIM.near)]);
    expect(d.drawn().line).toBeLessThan(shown.line * 0.8);
    expect(d.go([turned(top(), MENU_AIM.near + 8)]).says).toBeNull();
    expect(d.drawn()).toMatchObject({ line: 0, dot: 0 });
    // Never from a hand with a mark of its own, and never more than the two shapes.
    expect(d.go([turned(top(), 6)], { shows: () => false }).says).toBeNull();
    expect(r.aim.pointer.group.children).toHaveLength(2);
  });

  it("ticks once as a hand arrives on a button, and not while it stays", () => {
    const r = room();
    up["the menu, its bar and its tabs"]!(r);
    r.frames();
    const d = drive(r);
    d.go([rayTo(middleOf(r, "sheet:act:row0").at)]);
    expect(r.ticks).toEqual([0]);
    d.go([rayTo(middleOf(r, "sheet:act:row1").at)]);
    expect(r.ticks).toEqual([0, 0]);
    d.go([rayTo(new THREE.Vector3(0, 4, 1))]);
    expect(r.ticks).toHaveLength(2);
  });

  it("lights the lead's, and the other's only where the lead is on nothing; the world is asked only off the menus", () => {
    const r = room();
    up["the menu, its bar and its tabs"]!(r);
    r.frames();
    const d = drive(r);
    const [one, two] = [rayTo(middleOf(r, "sheet:act:row0").at), rayTo(middleOf(r, "sheet:act:row1").at)];
    expect(d.go([one, two])).toMatchObject({ hand: 0, on: { id: "sheet:act:row0" } });
    const away = rayTo(new THREE.Vector3(0, 4, 1));
    const asked: number[] = [];
    expect(d.go([away, two], { world: (hand) => (asked.push(hand), null) })).toMatchObject({ hand: 1, on: { id: "sheet:act:row1" } });
    expect(new Set(asked)).toEqual(new Set([0]));
    expect(d.go([away, two], { world: () => ({ what: "door", hit: { point: new THREE.Vector3(0, 1, -2), facing: new THREE.Vector3(0, 0, 1) } }) })).toMatchObject({ hand: 0, on: null, what: "door", says: "button" });
  });

  it("takes in a panel of the page's own, lit, pressed and pointed the way to like the kit's", () => {
    const r = room();
    const surface = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4));
    surface.position.set(0, 1.4, -0.9);
    r.scene.add(surface);
    r.scene.updateMatrixWorld(true);
    const did: (string | null)[] = [];
    const dash = {
      pick: (k: THREE.Raycaster) => {
        const uv = k.intersectObject(surface, false)[0]?.uv;
        return uv ? (uv.x < 0.5 ? "exit" : "pane") : null;
      },
      aim: (id: string | null) => void (did.at(-1) !== id && did.push(id)),
      press: (id: string) => void did.push(`pressed ${id}`),
      boards: () => [{ surface, width: 2, height: 1, boxes: [{ id: "exit", x: 0, y: 0, w: 1, h: 1 }], menu: true }],
    };
    const aim = createMenuAim(r.scene, { console: r.con, own: () => [dash] });
    const see = (at: THREE.Vector3) => aim.update(0.2, r.camera, [{ hand: 0, down: false }], { ray: () => rayTo(at) });
    expect(see(new THREE.Vector3(-0.1, 1.4, -0.9))).toMatchObject({ says: "button", on: { of: "own", id: "exit" } });
    aim.press(aim.pick(rayTo(new THREE.Vector3(-0.1, 1.4, -0.9)))!);
    expect(see(new THREE.Vector3(0.25, 1.4, -0.9))).toMatchObject({ says: "near", on: null });
    expect(did).toEqual(["exit", "pressed exit", null]);
  });

  it("while a card is up, only the card is a menu", () => {
    const r = room();
    r.con.setOpen(true);
    up["the crossing's card"]!(r);
    r.frames();
    expect(r.aim.boards().map((b) => b.surface.name)).toEqual(["nswp-crossing-card"]);
  });
});

describe("a page's own panel that names its buttons", () => {
  const hung = (r: Room) => {
    const at: [number, number][] = [];
    let list = [{ id: "day", x: 0.1, y: 0.7, w: 0.2, h: 0.2 }, { id: "week", x: 0.6, y: 0.7, w: 0.2, h: 0.2 }];
    const panel = r.panels.open({ kind: "custom", title: "Counts", texture: new THREE.Texture(), aspect: 2, onPress: (x, y) => void at.push([x, y]), buttons: () => list });
    r.frames();
    const b = r.panels.boards().find((k) => k.boxes.some((x) => x.id.endsWith("#week")))!;
    return { panel, at, b, id: (name: string) => `${panel.id}:body#${name}`, name: (next: typeof list) => void (list = next) };
  };
  const light = (r: Room) => r.scene.getObjectByName("nswp-panel-lit");

  it("lights the one pointed at, just over it, and none beside them", () => {
    const r = room();
    const { panel, b, id } = hung(r);
    r.panels.aim(r.panels.pick(straightAt(b, 0.7, 0.8)));
    r.scene.updateMatrixWorld(true);
    const lit = light(r)!;
    expect(lit.parent).toBe(panel.group);
    expect(lit.getWorldPosition(new THREE.Vector3()).distanceTo(boardPoint(b, 0.7, 0.8, new THREE.Vector3()))).toBeLessThan(0.006);
    expect([lit.scale.x, lit.scale.y]).toEqual([0.2, 0.1]);
    expect(r.panels.pick(straightAt(b, 0.45, 0.3))).toBe(`${panel.id}:body`);
    r.panels.aim(`${panel.id}:body`);
    expect(light(r)).toBeUndefined();
    r.panels.aim(id("day"));
    expect(light(r)!.position.x).toBeCloseTo(-0.3);
    panel.close();
    expect(light(r)).toBeUndefined();
  });

  it("hears the press where it was, and just beside one as on it", () => {
    const r = room();
    const { at, b, id } = hung(r);
    r.aim.press(r.aim.pick(straightAt(b, 0.65, 0.75))!);
    expect(at[0]![0]).toBeCloseTo(0.65);
    expect(at[0]![1]).toBeCloseTo(0.75);
    r.panels.press(id("day"));
    expect(at[1]![0]).toBeCloseTo(0.2);
    expect(at[1]![1]).toBeCloseTo(0.8);
    const edge = boardPoint(b, 0.805, 0.8, new THREE.Vector3());
    const on = r.aim.pick(rayTo(edge))!;
    expect(on).toMatchObject({ id: id("week"), button: true });
    r.aim.press(on);
    expect(at[2]![0]).toBeGreaterThan(0.6);
    expect(at[2]![0]).toBeLessThanOrEqual(0.8);
  });

  it("follows a picture drawn anew: the light goes with the button, and out with it", () => {
    const r = room();
    const { id, name } = hung(r);
    r.panels.aim(id("week"));
    name([{ id: "week", x: 0, y: 0, w: 0.1, h: 0.1 }]);
    r.panels.aim(id("week"));
    expect(light(r)!.position.x).toBeCloseTo(-0.45);
    name([]);
    r.panels.aim(id("week"));
    expect(light(r)).toBeUndefined();
  });
});
