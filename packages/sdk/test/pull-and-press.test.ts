/**
 * A pull of the trigger (or a pinch) presses what stood there when it began: never a menu that came up, or a page that
 * came in its place, before it was let go (menu-aim.ts, `down` and `up`). The whole console, without a browser.
 */
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createConsole } from "../src/console.js";
import { boardPoint, createMenuAim, type Aimable } from "../src/menu-aim.js";
import { createControls } from "../src/ui/model.js";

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

function room(own: () => readonly Aimable[] = () => []) {
  const scene = new THREE.Scene();
  const rig = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(90, 1, 0.05, 100);
  camera.position.set(0, 1.6, 0);
  rig.add(camera);
  scene.add(rig);
  const grips = [new THREE.Group(), new THREE.Group()];
  rig.add(...grips);
  const renderer = { xr: { isPresenting: true, getControllerGrip: (i: number) => grips[i], getSession: () => ({ inputSources: [] }) } } as unknown as THREE.WebGLRenderer;
  const controls = createControls({ title: "A game" });
  const pressed: string[] = [];
  let tank = 100;
  controls.addSection({ id: "game", label: "Game" });
  controls.add({ id: "tank", section: "game", label: () => `Tank · ${tank}%`, act: () => pressed.push("tank") });
  for (const id of ["journal", "inventory", "map"]) controls.add({ id, section: "game", label: id, act: () => pressed.push(id) });
  controls.addSection({ id: "other", label: "Other" });
  controls.add({ id: "leave", section: "other", label: "Something else", act: () => pressed.push("leave") });
  const con = createConsole(controls, { renderer, rig });
  scene.add(con.group);
  const aim = createMenuAim(scene, { console: con, own });
  const frames = (n = 40) => {
    for (let i = 0; i < n; i++) {
      scene.updateMatrixWorld(true);
      con.update(1 / 72, camera, true);
    }
    scene.updateMatrixWorld(true);
  };
  /** From a hand's breadth in front of a row: a ray straight at its middle. */
  const at = (id: string) => {
    const b = aim.boards().find((k) => k.boxes.some((x) => x.id === id))!;
    const box = b.boxes.find((x) => x.id === id)!;
    const to = boardPoint(b, box.x + box.w / 2, box.y + box.h / 2, new THREE.Vector3());
    const face = new THREE.Vector3(0, 0, 1).transformDirection(b.surface.matrixWorld);
    return new THREE.Raycaster(to.addScaledVector(face, 0.004), face.negate());
  };
  const away = () => new THREE.Raycaster(new THREE.Vector3(0, 1.6, 0), new THREE.Vector3(0, 0, 1));
  /** Let go here, as a page takes a `select`, and then the `selectend`. */
  const release = async (ray: THREE.Raycaster, hand = 1) => {
    if (!aim.up(ray, hand)) {
      const on = aim.pick(ray);
      if (on) aim.press(on);
    }
    aim.drop(hand);
    await new Promise((done) => setTimeout(done)); // a row's own work begins a moment after its press
  };
  const open = (section = "game") => (controls.signal(`show:${section}`), frames());
  frames(4);
  return { controls, con, aim, frames, at, away, release, open, pressed, drain: () => (tank -= 1) };
}

describe("a pull that began before", () => {
  it("the menu was up presses nothing on it", async () => {
    const r = room();
    r.aim.down(r.away(), 1);
    r.open();
    await r.release(r.at("sheet:act:inventory"));
    expect(r.pressed).toEqual([]);
    // And the next one counts.
    r.aim.down(r.at("sheet:act:inventory"), 1);
    await r.release(r.at("sheet:act:inventory"));
    expect(r.pressed).toEqual(["inventory"]);
  });

  it("another page of the menu came presses nothing on that page, nor on a tab both have", async () => {
    const r = room();
    r.open();
    r.aim.down(r.at("sheet:act:inventory"), 1);
    r.open("other");
    await r.release(r.at("sheet:act:leave"));
    expect(r.pressed).toEqual([]);
    r.open();
    r.aim.down(r.at("sheet:act:inventory"), 1);
    r.open("other");
    await r.release(r.at("sheet:tab:game"));
    expect(r.con.section).toBe("other");
  });

  it("a world put a list of its own in the page's place presses nothing on the list", async () => {
    const r = room();
    r.open();
    r.aim.down(r.at("sheet:act:inventory"), 1);
    r.controls.add({ id: "drop-sword", section: "game", label: "Drop the sword", act: () => r.pressed.push("drop-sword") });
    for (const id of ["tank", "journal", "inventory", "map"]) r.controls.remove(id);
    r.frames();
    await r.release(r.at("sheet:act:drop-sword"));
    expect(r.pressed).toEqual([]);
  });

  it("a panel of the page's own came up presses nothing on it", async () => {
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(1, 1));
    plate.position.set(0, 1.6, -3);
    plate.updateMatrixWorld(true);
    let up = false;
    const pressed: string[] = [];
    const panel: Aimable = {
      pick: (ray) => (up && ray.intersectObject(plate, false).length ? "sell" : null),
      aim() {},
      press: (id) => pressed.push(id),
      boards: () => (up ? [{ surface: plate, width: 1, height: 1, boxes: [{ id: "sell", x: 0, y: 0, w: 1, h: 1 }], menu: false }] : []),
    };
    const r = room(() => [panel]);
    const ray = () => new THREE.Raycaster(new THREE.Vector3(0, 1.6, -1), new THREE.Vector3(0, 0, -1));
    r.aim.down(ray(), 0);
    up = true;
    await r.release(ray(), 0);
    expect(pressed).toEqual([]);
    r.aim.down(ray(), 0);
    await r.release(ray(), 0);
    expect(pressed).toEqual(["sell"]);
  });
});

describe("a panel of the page's own", () => {
  const panel = (id: string, up: () => boolean, pressed: string[], page?: () => string): Aimable => {
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(1, 1));
    plate.position.set(0, 1.6, -3);
    plate.updateMatrixWorld(true);
    return {
      pick: (ray) => (up() && ray.intersectObject(plate, false).length ? "ok" : null),
      aim() {},
      press: () => pressed.push(id),
      boards: () => (up() ? [{ surface: plate, width: 1, height: 1, boxes: [{ id: "ok", x: 0, y: 0, w: 1, h: 1 }], menu: false }] : []),
      get onPage() {
        return page?.();
      },
    };
  };
  const ray = () => new THREE.Raycaster(new THREE.Vector3(0, 1.6, -1), new THREE.Vector3(0, 0, -1));

  it("that says it is on another page takes nothing from a pull on the page before", async () => {
    let page = "wares";
    const pressed: string[] = [];
    const mine = panel("mine", () => true, pressed, () => page);
    const r = room(() => [mine]);
    r.aim.down(ray(), 0);
    page = "till";
    await r.release(ray(), 0);
    expect(pressed).toEqual([]);
    r.aim.down(ray(), 0);
    await r.release(ray(), 0);
    expect(pressed).toEqual(["mine"]);
  });

  it("in another's place takes nothing from a pull on that one, though their buttons are called alike", async () => {
    let first = true;
    const pressed: string[] = [];
    const [one, two] = [panel("one", () => first, pressed), panel("two", () => !first, pressed)];
    const r = room(() => [one, two]);
    r.aim.down(ray(), 0);
    first = false;
    await r.release(ray(), 0);
    expect(pressed).toEqual([]);
    r.aim.down(ray(), 0);
    await r.release(ray(), 0);
    expect(pressed).toEqual(["two"]);
  });
});

describe("a menu just opened", () => {
  it("takes no ray before it has its place, and every one from its first frame on", async () => {
    const r = room();
    r.controls.signal("show:game");
    expect(r.con.open).toBe(true);
    expect(r.aim.boards().filter((b) => b.menu)).toEqual([]);
    r.frames(1);
    r.aim.down(r.at("sheet:act:map"), 1);
    await r.release(r.at("sheet:act:map"));
    expect(r.pressed).toEqual(["map"]);
  });
});

describe("a pull on an open menu always counts", () => {
  it("one right after the other, with no frame between", async () => {
    const r = room();
    r.open();
    for (const id of ["map", "journal", "map"]) {
      r.aim.down(r.at(`sheet:act:${id}`), 1);
      await r.release(r.at(`sheet:act:${id}`));
    }
    expect(r.pressed).toEqual(["map", "journal", "map"]);
  });

  it("while the rows' words change, and while other rows come and go", async () => {
    const r = room();
    r.open();
    r.aim.down(r.at("sheet:act:tank"), 1);
    r.drain();
    r.controls.add({ id: "new", section: "game", label: "New", act() {} });
    r.controls.remove("map");
    r.frames();
    await r.release(r.at("sheet:act:tank"));
    expect(r.pressed).toEqual(["tank"]);
  });

  it("begun beside the menu, or on another row, and let go on this one", async () => {
    const r = room();
    r.open();
    r.aim.down(r.away(), 1);
    await r.release(r.at("sheet:act:map"));
    r.aim.down(r.at("sheet:act:journal"), 1);
    await r.release(r.at("sheet:act:map"));
    expect(r.pressed).toEqual(["map", "map"]);
  });

  it("on the page the press before it brought", async () => {
    const r = room();
    r.open();
    r.aim.down(r.at("sheet:tab:other"), 1);
    await r.release(r.at("sheet:tab:other"));
    r.frames(1);
    r.aim.down(r.at("sheet:act:leave"), 1);
    await r.release(r.at("sheet:act:leave"));
    expect(r.pressed).toEqual(["leave"]);
  });

  it("each hand's own, whatever the other's did", async () => {
    const r = room();
    r.aim.down(r.away(), 0);
    r.open();
    r.aim.down(r.at("sheet:act:map"), 1);
    await r.release(r.at("sheet:act:inventory"), 0);
    await r.release(r.at("sheet:act:map"), 1);
    expect(r.pressed).toEqual(["map"]);
  });

  it("on a page that never says when a trigger goes down, as before", async () => {
    const r = room();
    r.open();
    await r.release(r.at("sheet:act:map"));
    expect(r.pressed).toEqual(["map"]);
  });
});

describe("a row whose words change while the trigger is held", () => {
  const pressing = async (from: string, to: string, held = true) => {
    const r = room();
    const done: string[] = [];
    const says = (label: string) => r.controls.add({ id: "turns", section: "game", label, act: () => done.push(label) });
    says(from);
    r.open();
    if (!held) says(to), r.frames();
    r.aim.down(r.at("sheet:act:turns"), 1);
    if (held) says(to), r.frames();
    await r.release(r.at("sheet:act:turns"));
    return done;
  };
  it("to the opposite isn't pressed, and the next pull on it is", async () => {
    expect(await pressing("Join them", "Leave now")).toEqual([]);
    expect(await pressing("Join them", "Leave now", false)).toEqual(["Leave now"]);
  });
  it("in a count only is pressed", async () => {
    expect(await pressing("Notes: 2 new", "Notes: 3 new")).toEqual(["Notes: 3 new"]);
  });
  it("in a sum isn't", async () => {
    expect(await pressing("Send 20 sats", "Send 200 sats")).toEqual([]);
  });
});
