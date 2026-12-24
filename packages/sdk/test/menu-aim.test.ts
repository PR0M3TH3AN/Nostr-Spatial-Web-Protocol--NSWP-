/**
 * Pointing at the kit's menus in a headset (menu-aim.ts): every pressable thing of every one of them is found by it, a
 * press just beside a button is that button's, and near an open menu the pointer shows the way to it. The whole console,
 * keyboard, library, panels and crossing card, without a browser: what a ray meets is what `pick` says.
 */
import { readdirSync, readFileSync } from "node:fs";
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createCrossing, WORMHOLE_CARD_ORDER } from "../src/chamber.js";
import { createConsole } from "../src/console.js";
import { CARD } from "../src/crossing-card.js";
import { besideButton, boardPoint, createMenuAim, holdHands, MENU_AIM, offEdge, type MenuAimFrame } from "../src/menu-aim.js";
import { drawnLast } from "../src/input.js";
import { createLeadHand } from "../src/lead-hand.js";
import { createPanels } from "../src/panels.js";
import type { PressBoard } from "../src/press-boxes.js";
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
function room(own: Parameters<typeof createConsole>[1] | object = {}, style: "chamber" | "wormhole" = "chamber") {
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
  for (let i = 0; i < 24; i++) controls.add({ id: `row${i}`, section: "play", icon: "door", label: `Row ${i}`, careful: false, act: () => pressed.push(`row${i}`) });
  controls.add({ id: "gone", section: "play", label: "Delete it all", act: () => pressed.push("gone") });
  controls.add({ id: "line", section: "play", kind: "line", label: "Only words", act });
  controls.add({ id: "loud", section: "play", kind: "slider", label: "Volume", act, slider: { value: () => 1, max: () => 20 } });
  for (let i = 0; i < 4; i++) controls.add({ id: `key${i}`, section: "play", icon: "door", label: `Key ${i}`, hotbar: true, act });
  for (let i = 0; i < 14; i++) {
    controls.addSection({ id: `tab${i}`, label: `Another tab ${i}` });
    controls.add({ id: `in${i}`, section: `tab${i}`, label: "Something", act });
  }
  const con = createConsole(controls, { renderer, rig, ...own });
  scene.add(con.group);
  const panels = createPanels({ scene, camera });
  const crossing = createCrossing({ scene, camera, accent: "#ffb65c", motion: () => false, style, keep: [rig, con.group] });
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
  const aim = createMenuAim(scene, { console: con, panels, crossing, tick: (hand) => void ticks.push(hand) });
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
    for (const k of r.aim.boards().flatMap((q) => q.boxes)) if (["sheet:act:gone", "sheet:act:key0", "bar:act:key0"].includes(k.id)) expect(k.careful, k.id).toBe(true);
    // Its tabs, Close and a bar that is moved along need nothing said.
    for (const k of r.aim.boards().flatMap((q) => q.boxes)) if (/^sheet:(tab:|close$|act:loud$)/.test(k.id)) expect(k.careful, k.id).toBeUndefined();
  });

  it("beside the microphone, a tip or a world's own row does nothing; beside a harmless one of the kit's it counts", async () => {
    // Each alone on a tab, so no other row is as near.
    for (const [row, counts] of [[{ id: "room-mic", label: "Turn microphone on" }, false], [{ id: "person-tip-21", label: "21 sats to Ada" }, false], [{ id: "map", label: "Show the map" }, false], [{ id: "map", label: "Show the map", careful: false }, true], [{ id: "sound-hum", label: "The room's hum: on" }, true], [{ id: "person-ab54e8d3e1a7", label: "Stop" }, true]] as const) {
      const r = room();
      r.controls.addSection({ id: "alone", label: "Alone" });
      r.controls.add({ ...row, section: "alone", act: () => void r.pressed.push(row.id) });
      r.con.setOpen(true);
      r.controls.signal("show:alone");
      r.frames();
      const { b, box } = middleOf(r, `sheet:act:${row.id}`);
      const press = async (y: number) => {
        const ray = rayTo(boardPoint(b, box.x + box.w / 2, y, new THREE.Vector3()));
        const on = r.aim.pick(ray);
        if (on) r.aim.press(on);
        await Promise.resolve();
        return r.pressed.splice(0);
      };
      expect(await press(box.y - 2), `beside ${row.label}`).toEqual(counts ? [row.id] : []);
      expect(await press(box.y + box.h / 2), `on ${row.label}`).toEqual([row.id]);
    }
  });
});

describe("a sheet a page draws itself (BitPortal's BitAgents tab)", () => {
  /** One button in the middle of an otherwise empty sheet, and a ray 1 degree over its top edge, or on it. */
  const drawn = (button: { label?: string; careful?: boolean; off?: boolean }) => {
    const pressed: string[] = [];
    const localPanel = (section: string) =>
      section === "play"
        ? { key: JSON.stringify(button), width: 1000, height: 600, press: (id: string) => void pressed.push(id), scroll: act, draw: () => ({ fixed: [{ id: "local:1", x: 400, y: 280, w: 200, h: 60, ...button }], rows: [], viewport: { y: 48, h: 552 }, content: 552 }) }
        : undefined;
    const r = room({ localPanel });
    up["the menu, its bar and its tabs"]!(r);
    r.frames();
    const { b, box } = middleOf(r, "sheet:local:1");
    const middle = rayTo(boardPoint(b, box.x + box.w / 2, box.y + box.h / 2, new THREE.Vector3()));
    const over = rayTo(boardPoint(b, box.x + box.w / 2, box.y, new THREE.Vector3()));
    turned(over, 1);
    const press = (ray: THREE.Raycaster) => {
      const on = r.aim.pick(ray);
      if (on) r.aim.press(on);
      return pressed.splice(0);
    };
    return { r, b, box, middle, over, press };
  };

  it("beside a button that says it is harmless, the press is that button's", () => {
    const d = drawn({ label: "Show more", careful: false });
    expect(d.r.aim.pick(d.over)).toEqual({ of: "menu", id: "sheet:local:1", button: true });
    expect(d.press(d.over)).toEqual(["local:1"]);
  });

  it("beside any other, whatever it is called, it is nobody's; on it, it is", () => {
    for (const button of [{ label: "Allow" }, { label: "Sign it" }, { label: "Show more" }, { label: "Run it", careful: true }, {}]) {
      const d = drawn(button);
      expect(d.box.careful, JSON.stringify(button)).toBe(true);
      expect(d.r.aim.pick(d.over)?.button ?? false, JSON.stringify(button)).toBe(false);
      expect(d.press(d.over), JSON.stringify(button)).toEqual([]);
      expect(d.press(d.middle), JSON.stringify(button)).toEqual(["local:1"]);
    }
    expect(drawn({ label: "Send", careful: false }).box.careful).toBeUndefined();
  });

  it("one that does nothing now takes no press, beside it or on it", () => {
    const d = drawn({ label: "Show more", off: true });
    expect(d.box.off).toBe(true);
    expect(d.r.aim.pick(d.middle)).toEqual({ of: "menu", id: "sheet:local:1", button: false });
    expect(d.press(d.over)).toEqual([]);
    expect(d.press(d.middle)).toEqual([]);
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

  it("lights the lead's, and the other's where the lead is on nothing, which then keeps it; the world is asked only off the menus", () => {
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
    const door = { world: () => ({ what: "door", hit: { point: new THREE.Vector3(0, 1, -2), facing: new THREE.Vector3(0, 0, 1) } }) };
    expect(d.go([away, two], door)).toMatchObject({ hand: 1, on: { id: "sheet:act:row1" } });
    expect(d.go([away, away], door)).toMatchObject({ on: null, what: "door", says: "button" });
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

  it("its picture fills it, whatever else the look it is given says", async () => {
    const scales: number[] = [];
    const paper: object = new Proxy(function () {}, { get: (_t, key) => (key === "measureText" ? (s: string) => ({ width: String(s).length * 8 }) : key === "setTransform" ? (k: number) => void scales.push(k) : () => paper), set: () => true, apply: () => paper });
    const canvases: { width: number }[] = [];
    g.document = { createElement: () => { const c = { width: 0, height: 0, style: {}, getContext: () => paper }; canvases.push(c); return c; } };
    const [scene, camera] = [new THREE.Scene(), new THREE.PerspectiveCamera()];
    scene.add(camera);
    // The menu's whole theme, as a page gives it: its text's scale is not the card's.
    const crossing = createCrossing({ scene, camera, accent: "#ffb65c", motion: () => false, look: () => ({ ...createControls({ title: "The Gallery" }).theme, scale: 1.5 }) });
    void crossing.ask({ title: "The Gallery", address: "gallery.test", buttons: [{ id: "go", label: "Go" }] });
    crossing.update(1, 0.05);
    const wide = Math.max(...canvases.map((c) => c.width));
    expect(scales).toEqual([wide / CARD.width]);
    crossing.dispose();
  });

  /** What is painted, first to last, as three sorts what is see-through: by the group's order, then the thing's own. */
  const painted = (roots: THREE.Object3D[]) => {
    const all: { name: string; order: number; group: number }[] = [];
    const walk = (at: THREE.Object3D, group: number) => {
      if (!at.visible) return;
      const now = (at as THREE.Group).isGroup ? at.renderOrder : group;
      if ((at as THREE.Mesh).isMesh && ((at as THREE.Mesh).material as THREE.Material).transparent) all.push({ name: at.name, order: at.renderOrder, group: now });
      for (const child of at.children) walk(child, now);
    };
    for (const root of roots) walk(root, 0);
    return all.sort((x, y) => x.group - y.group || x.order - y.order).map((x) => x.name);
  };

  it.each(["wormhole", "chamber"] as const)("in the %s, the hands and the dot are painted over the card", (style) => {
    const r = room({}, style);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial());
    hand.name = "hand";
    drawnLast(hand);
    r.grips[1]!.add(hand);
    r.con.setOpen(true);
    up["the crossing's card"]!(r);
    r.frames();
    const go = middleOf(r, "card:button:go");
    const frame = (): void => {
      r.aim.update(0.05, r.camera, [{ hand: 0, down: false }], { ray: () => rayTo(go.at) });
      r.scene.updateMatrixWorld(true);
    };
    for (let i = 0; i < 20; i++) frame();
    let drawn: string[] = [];
    if (style === "wormhole") {
      const renderer = { autoClear: true, shadowMap: { enabled: true }, xr: { isPresenting: true }, getClearColor: (c: THREE.Color) => c, getClearAlpha: () => 1, getScissorTest: () => false, setClearColor: act, clear: act, render: (s: THREE.Scene) => void (drawn = painted([...s.children])) };
      r.crossing.renderFrame(renderer as unknown as THREE.WebGLRenderer, () => { throw new Error("the world isn't drawn under a card"); });
    } else drawn = painted([r.scene]);
    const card = drawn.indexOf("nswp-crossing-card");
    expect(card).toBeGreaterThan(-1);
    expect(drawn.indexOf("nswp-press-dot")).toBeGreaterThan(card);
    expect(drawn.filter((n) => n === "nswp-press-dot")).toHaveLength(1);
    expect(drawn.indexOf("hand")).toBeGreaterThan(card);
    // Only the card can be pressed now, so in the wormhole it covers an open menu, as it did.
    if (style === "wormhole") r.con.group.traverseVisible((m) => void ((m as THREE.Mesh).isMesh && expect(m.renderOrder, m.name).toBeLessThan(WORMHOLE_CARD_ORDER)));
    // Gone, everything has its usual turn again.
    r.crossing.dismiss();
    r.frames(80);
    expect(r.aim.pointer.group.getObjectByName("nswp-press-dot")!.renderOrder).toBe(40);
  });
});

describe("a page's own panel that names its buttons", () => {
  const hung = (r: Room) => {
    const at: [number, number][] = [];
    let list = [{ id: "day", x: 0.1, y: 0.7, w: 0.2, h: 0.2 }, { id: "week", x: 0.6, y: 0.7, w: 0.2, h: 0.2, careful: false }];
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

  it("hears the press where it was, and just beside one that says it is harmless as on it, beside any other not", () => {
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
    // The other says nothing of itself: only a press on it is one.
    expect(r.aim.pick(rayTo(boardPoint(b, 0.305, 0.8, new THREE.Vector3())))?.button ?? false).toBe(false);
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

describe("one hand points, and the other hangs", () => {
  /** The left hangs by the hip and points at the floor ahead; the right points at `at`. Both as hands are: never still. */
  const HIP = new THREE.Vector3(-0.28, 0.85, -0.05);
  const wander = (t: number, k: number) => 0.6 * Math.sin(2 * Math.PI * 0.45 * t + k) + 0.4 * Math.sin(2 * Math.PI * 1.1 * t + 2.3 * k);
  const swaying = (from: THREE.Vector3, at: THREE.Vector3, degrees: number, t: number, k: number) => {
    const d = at.clone().sub(from).normalize();
    d.applyAxisAngle(new THREE.Vector3(1, 0, 0), degrees * wander(t, k) * DEG).applyAxisAngle(new THREE.Vector3(0, 1, 0), degrees * wander(t, k + 1) * DEG);
    return new THREE.Raycaster(from.clone().add(new THREE.Vector3(wander(t, k + 2), wander(t, k + 3), wander(t, k + 4)).multiplyScalar(0.003 * degrees)), d);
  };
  const HAND_AT = new THREE.Vector3(0.18, 1.4, -0.3);
  /** Twenty seconds at 72 frames, with the page's own rule for who leads and what a world answers, as our worlds' page has them. */
  const watch = (r: Room, right: THREE.Vector3, o: { sways: [number, number]; left?: THREE.Vector3; sign?: THREE.Object3D; menuUp?: boolean; rig?: (t: number) => void; seconds?: number }) => {
    const lead = createLeadHand();
    const rays: THREE.Raycaster[] = [];
    let [off, changes, frames, was] = [0, 0, 0, ""];
    for (let t = 0; t < (o.seconds ?? 20); t += 1 / 72) {
      rays[0] = swaying(HIP, o.left ?? new THREE.Vector3(-0.3, 0, -0.9), o.sways[0], t, 1);
      rays[1] = swaying(HAND_AT, right, o.sways[1], t, 5);
      const order = lead.order(rays.map((k) => ({ at: k.ray.origin.toArray(), toward: k.ray.direction.toArray() })), t);
      const seen = r.aim.update(1 / 72, r.camera, order.map((hand) => ({ hand, down: false })), {
        ray: (hand) => rays[hand]!,
        world: (hand) => {
          const met = o.sign && rays[hand]!.intersectObject(o.sign, false)[0];
          if (met) return { what: "mean", hit: { point: met.point, facing: new THREE.Vector3(0, 0, 1) } };
          return rays[hand]!.ray.direction.y < 0 && !o.menuUp ? { what: "floor" } : null;
        },
      });
      // The first half second is an arm coming up.
      if (t < 0.5) continue;
      frames++;
      if (seen.says !== "button" || (!o.left && seen.hand !== 1)) off++;
      const now = `${seen.hand}`;
      if (was && now !== was) changes++;
      was = now;
    }
    return { gone: Math.round((off / frames) * 100), changes };
  };
  /** Something to point at, large enough that a hand's own sway stays on it. */
  const places: Record<string, (r: Room) => { at: THREE.Vector3; sign?: THREE.Object3D; menuUp?: boolean }> = {
    "the menu": (r) => (r.con.setOpen(true), r.controls.signal("show:play"), r.frames(), { at: middleOf(r, "sheet:act:row0").at, menuUp: true }),
    "a panel that hangs, the menu closed": (r) => {
      const id = r.panels.open({ kind: "custom", title: "A board", texture: new THREE.Texture(), aspect: 1.5, onPress: act } as never);
      r.frames();
      const b = r.aim.boards()[0]!;
      const box = b.boxes.find((x) => /:body$/.test(x.id)) ?? b.boxes[0]!;
      void id;
      return { at: boardPoint(b, box.x + box.w / 2, box.y + box.h / 2, new THREE.Vector3()) };
    },
    "the crossing's card": (r) => (up["the crossing's card"]!(r), r.frames(), { at: middleOf(r, "card:button:go").at }),
    "a world's sign, the menu closed": (r) => {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.6));
      sign.position.set(0.3, 1.5, -2);
      r.scene.add(sign);
      r.scene.updateMatrixWorld(true);
      return { at: sign.position.clone(), sign };
    },
  };
  for (const [name, of] of Object.entries(places))
    for (const sways of [[3, 0], [3, 0.4]] as [number, number][])
      it(`${name}: the line stays, the other swaying ${sways[0]} degrees and this one ${sways[1]}`, () => {
        const r = room();
        const { at, ...o } = of(r);
        expect(watch(r, at, { sways, ...o })).toEqual({ gone: 0, changes: 0 });
      });

  /** A board of the page's own a metre off, with one button on it, and each hand turned to a height on it (0 to 100 from the top). */
  const small = () => {
    // No menus of the kit's in it: a hundred of these are made in one test.
    const [scene, camera] = [new THREE.Scene(), new THREE.PerspectiveCamera(90, 1, 0.05, 100)];
    camera.position.set(0, 1.6, 0);
    scene.add(camera);
    const surface = new THREE.Mesh(new THREE.PlaneGeometry(1, 1));
    surface.position.set(0, 1.6, -1);
    scene.add(surface);
    scene.updateMatrixWorld(true);
    const button = { id: "open", x: 10, y: 40, w: 30, h: 20 };
    const own = {
      pick: (k: THREE.Raycaster) => {
        const uv = k.intersectObject(surface, false)[0]?.uv;
        if (!uv) return null;
        const [x, y] = [uv.x * 100, (1 - uv.y) * 100];
        return x >= button.x && x <= button.x + button.w && y >= button.y && y <= button.y + button.h ? button.id : "pane";
      },
      aim: act,
      press: act,
      boards: () => [{ surface, width: 100, height: 100, boxes: [button], menu: true }],
    };
    const aim = createMenuAim(scene, { own: () => [own] });
    const from = [new THREE.Vector3(-0.2, 1.6, 0), new THREE.Vector3(0.2, 1.6, 0)];
    return (heights: [number, number], down: number | null = null, dt = 1 / 72) => {
      const rays = heights.map((y, i) => rayTo(new THREE.Vector3(-0.25, 1.6 + 0.5 - y / 100, -1), from[i]));
      return aim.update(dt, camera, [0, 1].map((hand) => ({ hand, down: hand === down })), { ray: (hand) => rays[hand]!, world: () => ({ what: "floor" }) }).hand;
    };
  };

  it("both hands swaying on and off a menu's button: the line stays with the one that has it, and a press takes it at once", () => {
    // The left's and the right's sway, in radians a second: a quick one, and an arm's slow one, 2.2 s there and back.
    for (const [hz, l, k] of [[7, 5, 4], [72, 5, 4], [72, 2.4, 2.8]] as const)
      for (const [left, right] of [[50, 40], [40, 40], [45, 60], [60, 40], [50, 60]] as const) {
        const at = small();
        // Three degrees each way, a metre off: over the button's edge and back.
        const heights = (t: number): [number, number] => [left + 5.2 * Math.sin(l * t), right + 5.2 * Math.sin(k * t)];
        at(heights(0), 1, 1 / hz);
        const had: (number | null)[] = [];
        for (let t = 0; t < 20; t += 1 / hz) {
          const hand = at(heights(t), null, 1 / hz);
          if (had.at(-1) !== hand) had.push(hand);
        }
        expect({ hz, left, right, had }).toEqual({ hz, left, right, had: [1] });
        expect(at(heights(20), 0, 1 / hz)).toBe(0);
      }
  });

  /** Placings of the two hands over the button and off it, the right pressed first and then both at rest for a while: who has it then. */
  const placings = (ways: readonly (readonly [hz: number, rest: number])[], go: (at: ReturnType<typeof small>, left: number, right: number, hz: number, has: number | null) => void) => {
    for (const [hz, rest] of ways)
      for (let left = 32; left <= 68; left += 6)
        for (let right = 32; right <= 68; right += 3) {
          const at = small();
          at([left, right], 1, 1 / hz);
          let has: number | null = null;
          for (let t = 0; t < rest; t += 1 / hz) has = at([left, right], null, 1 / hz);
          go(at, left, right, hz, has);
        }
  };

  it("whichever hand has it, the lead or the one it was lent to, keeps it while both sway", () => {
    const hopped: object[] = [];
    // Seven frames a second is a busy machine's made-up headset; a Quest's 72 for fewer seconds, as there are ten times as many.
    placings([[7, 0.3], [10, 0.7], [10, 2], [72, 0.3]], (at, left, right, hz, has) => {
      let [was, changes] = [has, 0];
      for (let t = 0; t < (hz > 7 ? 4 : 20); t += 1 / hz) {
        const hand = at([left + 5.2 * Math.sin(5 * t), right + 5.2 * Math.sin(4 * t)], null, 1 / hz);
        if (hand !== was) changes++;
        was = hand;
      }
      if (changes) hopped.push({ hz, left, right, changes });
    });
    expect(hopped).toEqual([]);
  });

  it("one clear movement of the other hand onto the button takes the line over once, from wherever it began", () => {
    const wrong: object[] = [];
    for (const hz of [7, 10, 72])
      for (const takes of [0.3, 0.6])
        // From above the menu, from an empty place of it, and from the floor, twenty degrees and more; a little past the
        // button's middle and back.
        for (const from of [-30, 10, 90, 130, 400])
          for (const rests of [50, 58, 66]) {
            const at = small();
            at([from, rests], 1, 1 / hz);
            // The right has just been on the button: it has the line, and sways where it rests.
            const right = (t: number) => (t < 0.5 ? 50 : rests + 5.2 * Math.sin(4 * t));
            for (let t = 0; t < 1; t += 1 / hz) at([from, right(t)], null, 1 / hz);
            const had: (number | null)[] = [];
            for (let t = 0; t < 3; t += 1 / hz) {
              const k = Math.min(1, t / takes);
              const past = 3 * Math.sin(Math.min(1, Math.max(0, t - takes) / 0.3) * Math.PI);
              const hand = at([from + (50 - from) * k + past, right(1 + t)], null, 1 / hz);
              if (had.at(-1) !== hand) had.push(hand);
            }
            if (`${had}` !== "1,0" && `${had}` !== "0") wrong.push({ hz, takes, from, rests, had });
          }
    expect(wrong).toEqual([]);
  });

  it("the hand that has the line, swung off the menu and back, has it again; the other has it meanwhile", () => {
    const wrong: object[] = [];
    placings([[7, 0.3], [7, 1.2], [20, 1.2], [72, 1.2]], (at, left, right, hz, has) => {
      if (has !== 1) return;
      for (const up of [1, -1]) {
        const had: (number | null)[] = [has];
        for (let t = 0; t < 1.3; t += 1 / hz) {
          const swung = up * 40 * Math.sin(Math.min(1, t / 0.8) * Math.PI) * DEG;
          const hand = at([left, 50 - 100 * Math.tan(swung + Math.atan((50 - right) / 100))], null, 1 / hz);
          if (had.at(-1) !== hand) had.push(hand);
        }
        if (`${had}` !== "1,0,1") wrong.push({ hz, left, right, up, had });
        // At rest again, on an empty place it would give the line up by itself.
        if (Math.abs(right - 50) > 10) return;
        for (let t = 0; t < 1.5; t += 1 / hz) at([left, right], null, 1 / hz);
      }
    });
    expect(wrong).toEqual([]);
  });

  it("a hand swung over the menu's edge and back takes the line once, and has it afterwards", () => {
    const wrong: object[] = [];
    placings([[7, 0.3], [7, 1.5], [20, 1.5], [72, 1.5], [72, 3]], (at, left, right, hz, has) => {
      const had = [has];
      for (let t = 0; t < 1.6; t += 1 / hz) {
        const swung = 25 * Math.sin(Math.min(1, t / 0.8) * Math.PI) * DEG;
        const hand = at([50 - 100 * Math.tan(swung + Math.atan((50 - left) / 100)), right], null, 1 / hz);
        if (had.at(-1) !== hand) had.push(hand);
      }
      // Its own already, the other has it only while this one is off the menu.
      if (!(has === 1 ? ["1,0"] : ["0", "0,1,0"]).includes(`${had}`)) wrong.push({ hz, left, right, had });
    });
    expect(wrong).toEqual([]);
  });

  it("while one holds its trigger the other's arm takes nothing, however it is moved; its press does", () => {
    const at = small();
    at([50, 50], 1);
    const had = new Set<number | null>();
    for (let t = 0; t < 3; t += 1 / 72) had.add(at([50 + 30 * Math.sin(6 * t), 50 + 20 * Math.min(1, t)], 1));
    expect([...had]).toEqual([1]);
    expect(at([50, 70], 0)).toBe(0);
  });

  it("a hand that comes to rest on an empty place gives the line to the other, on a button, after `keepsS`", () => {
    const at = small();
    at([50, 50], 1);
    for (let t = 0; t < 1; t += 1 / 72) at([50, 50]);
    const given = (() => {
      for (let n = 1; n < 400; n++) if (at([50, 66]) === 0) return n / 72;
      return Infinity;
    })();
    expect(given).toBeGreaterThan(MENU_AIM.keepsS - 0.05);
    expect(given).toBeLessThan(MENU_AIM.keepsS + 0.1);
  });

  /** Two signs, one for each hand, and what the page says of them: the world's own things, with the menu closed. */
  const twoSigns = () => {
    const r = room();
    const signs = [-0.9, 0.9].map((x) => {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4));
      sign.position.set(x, 1.4, -2);
      r.scene.add(sign);
      return sign;
    });
    r.scene.updateMatrixWorld(true);
    const rays: THREE.Raycaster[] = [];
    const world = (hand: number) => {
      const met = rays[hand]!.intersectObjects(signs, false)[0];
      return met ? { what: "mean", hit: { point: met.point, facing: new THREE.Vector3(0, 0, 1) } } : { what: "floor" };
    };
    let t = 0;
    const lead = createLeadHand();
    /** Which hands had it, one after the other, over some seconds. */
    const go = (seconds: number, at: (t: number) => [THREE.Vector3, THREE.Vector3], o: { sways?: number; down?: number; carried?: (t: number) => unknown } = {}) => {
      const had: (number | null)[] = [];
      for (const end = t + seconds; t < end; t += 1 / 72) {
        const [left, right] = at(t);
        // As the body holds them, and then where the rig has carried them.
        o.carried?.(t);
        r.camera.parent!.updateMatrixWorld(true);
        rays[0] = swaying(HIP, left, o.sways ?? 0.4, t, 1);
        rays[1] = swaying(HAND_AT, right, o.sways ?? 0.4, t, 5);
        if (o.carried) for (const k of rays) k.ray.applyMatrix4(r.camera.parent!.matrixWorld);
        const { hand } = r.aim.update(1 / 72, r.camera, lead.order(rays.map((k) => ({ at: k.ray.origin.toArray(), toward: k.ray.direction.toArray() })), t).map((h) => ({ hand: h, down: o.down === h })), { ray: (h) => rays[h]!, world: o.carried ? () => ({ what: "mean", hit: { point: new THREE.Vector3(), facing: new THREE.Vector3(0, 0, 1) } }) : world });
        if (had.at(-1) !== hand) had.push(hand);
      }
      return had;
    };
    return { go, rig: r.camera.parent!, L: signs[0]!.position, R: signs[1]!.position, floor: new THREE.Vector3(-0.3, 0, -0.9) };
  };

  it("with both on something it stays with the one that has it, however both sway", () => {
    const { go, L, R } = twoSigns();
    go(1, () => [L, R]);
    expect(go(20, () => [L, R], { sways: 3 })).toHaveLength(1);
  });

  it("goes to the other by a press, or as that one is clearly brought there; and to whichever is left on something at once", () => {
    const { go, L, R, floor } = twoSigns();
    expect(go(1, () => [floor, R]).at(-1)).toBe(1);
    // The left is brought up from the floor in a third of a second: it has it, and keeps it while it stays.
    const from = 1;
    expect(go(1.5, (t) => [floor.clone().lerp(L, Math.min(1, (t - from) / 0.33)), R])).toEqual([1, 0]);
    expect(go(3, () => [L, R], { sways: 3 })).toEqual([0]);
    // The right presses, held still: it has it.
    expect(go(0.2, () => [L, R], { down: 1 })).toEqual([1]);
    expect(go(1, () => [L, R])).toEqual([1]);
    // Held down, it keeps it though the left is moved about; the left's own press takes it.
    expect(go(2, (t) => [L.clone().add(new THREE.Vector3(0.6 * Math.sin(6 * t), 0, 0)), R], { down: 1 })).toEqual([1]);
    expect(go(0.2, () => [L, R], { down: 0 })).toEqual([0]);
    expect(go(0.2, () => [L, R], { down: 1 })).toEqual([1]);
    // It sinks to the floor: the left has it, still on its own.
    expect(go(1, () => [L, floor]).at(-1)).toBe(0);
    // Both brought up from the floor, the right 0.3 s after the left: the later one has it.
    go(1, () => [floor, floor]);
    expect(go(0.3, () => [L, floor]).at(-1)).toBe(0);
    expect(go(0.4, () => [L, R]).at(-1)).toBe(1);
  });

  it("walked or turned with a stick, neither hand has moved: it stays", () => {
    const { go, L, R, rig } = twoSigns();
    // Three metres a second, and a turn of 30 degrees at once every second.
    const carried = (t: number) => (rig.position.set(0, 0, -3 * t), rig.rotation.set(0, Math.floor(t) * 30 * DEG, 0));
    go(1, () => [L, R], { carried });
    expect(go(6, () => [L, R], { carried })).toHaveLength(1);
  });
});

describe("the word More on a line just said gives way to what is behind it", () => {
  const said = () => {
    const r = room();
    r.controls.say("You are in the room.", "Others here can see you, and your microphone is off.");
    r.frames(2);
    const more = middleOf(r, "said-more").at;
    const ray = rayTo(more);
    const behind = more.clone().addScaledVector(ray.ray.direction, 0.7);
    const look = (world?: MenuAimFrame["world"]) => r.aim.update(0.02, r.camera, [{ hand: 0, down: false }], { ray: () => rayTo(more), ...(world ? { world } : {}) });
    return { r, more, ray, behind, look, door: () => ({ what: "door", hit: { point: behind, facing: new THREE.Vector3(0, 0, 1) } }) };
  };

  it("a door behind it is what the hand is on, and what a press takes", () => {
    const { ray, behind, look, door, r } = said();
    const seen = look(door);
    expect(seen).toMatchObject({ on: null, what: "door", says: "button", hand: 0 });
    expect(r.aim.pick(ray)).toBeNull();
    expect(behind.distanceTo(ray.ray.origin)).toBeGreaterThan(0.7);
    // The other hand, on More itself with nothing behind, still presses it.
    expect(r.aim.pick(rayTo(middleOf(r, "said-more").at, new THREE.Vector3(-0.3, 1.4, -0.2)))?.id).toBe("said-more");
  });

  it("a door too far to light goes first too, and the floor doesn't", () => {
    const { ray, look, r } = said();
    expect(look(() => ({ what: "door" }))).toMatchObject({ on: null, what: "door", says: null });
    expect(look(() => ({ what: "floor" }))).toMatchObject({ on: { id: "said-more" }, says: "button" });
    expect(r.aim.pick(ray)?.id).toBe("said-more");
    expect(look()).toMatchObject({ on: { id: "said-more" }, says: "button" });
  });

  it("only the word itself: neither the words before it nor a place just beside it", () => {
    const { r } = said();
    const { b, box } = middleOf(r, "said-more");
    expect(box.careful).toBe(true);
    const y = box.y + box.h / 2;
    for (const x of [box.x - 0.02, box.x - 0.2, box.x + box.w + 0.02, 0.01, 0.99]) {
      expect(r.aim.pick(rayTo(boardPoint(b, x, y, new THREE.Vector3()))), `at ${x}`).toBeNull();
    }
  });

  it("while a tool has the hands, what is behind it isn't lit through it", () => {
    const { ray, look, door, r } = said();
    holdHands(createMenuAim(r.scene, {}));
    try {
      expect(look(door)).toMatchObject({ on: { id: "said-more" }, what: null });
      expect(r.aim.pick(ray)?.id).toBe("said-more");
    } finally {
      holdHands(null);
    }
    expect(look(door).what).toBe("door");
  });

  it("the door gone, More is there again", () => {
    const { ray, look, door, r } = said();
    look(door);
    look(() => null);
    expect(r.aim.pick(ray)?.id).toBe("said-more");
  });

  it("a button on a panel that hangs behind it goes first", () => {
    const { r, more, ray, behind } = said();
    const panel = r.panels.open({ kind: "custom", title: "A board", texture: new THREE.Texture(), aspect: 1.5, onPress: act }, { keep: false, place: { position: behind.toArray(), yaw: 0, pitch: 0, width: 0.6 } } as never);
    r.frames(2);
    expect(panel).toBeTruthy();
    const on = r.aim.pick(ray);
    expect(on?.of).toBe("panel");
    expect(on?.button).toBe(true);
    expect(r.aim.update(0.02, r.camera, [{ hand: 0, down: false }], { ray: () => rayTo(more) }).on?.of).toBe("panel");
  });
});

describe("a tool that has the hands", () => {
  it("rests every other aim until it gives them back, except on the menu: the way to it is never the tool's to take", () => {
    const r = room();
    r.con.setOpen(true);
    r.controls.signal("show:play");
    r.frames();
    const { at } = middleOf(r, "sheet:act:row0");
    const hands = [{ hand: 0, down: false }];
    const menu: MenuAimFrame = { ray: () => rayTo(at) };
    // Behind them, on a thing of the world's.
    const away = HAND.clone().multiplyScalar(2).sub(at);
    const world: MenuAimFrame = { ray: () => rayTo(away), world: () => ({ what: "door" }) };
    expect(r.aim.update(0.05, r.camera, hands, world).what).toBe("door");
    holdHands(createMenuAim(r.scene, {}));
    try {
      expect(r.aim.update(0.05, r.camera, hands, world)).toMatchObject({ hand: null, on: null, what: null });
      expect(r.aim.update(0.05, r.camera, hands, menu).says).toBe("button");
    } finally {
      holdHands(null);
    }
    expect(r.aim.update(0.05, r.camera, hands, world).what).toBe("door");
  });

  it("closes the menu by its signal, and never opens it", () => {
    const r = room();
    r.controls.signal("closeMenu");
    expect(r.con.open).toBe(false);
    r.con.setOpen(true);
    r.controls.signal("closeMenu");
    expect(r.con.open).toBe(false);
  });
});
