import { expect, it, vi } from "vitest";
import { Euler, Group, type PlaneGeometry, Quaternion, Vector3, Raycaster } from "three";
import { createControls } from "../src/ui/model.js";
import { boardPoint } from "../src/menu-aim.js";
import { createSaidLine, SAID_LINE } from "../src/said-line.js";

it("keeps a terrain warning readable and its More target aligned across wrist and table scales", () => {
  const controls = createControls({ title: "Forge" });
  const context = new Proxy({ measureText: (s: string) => ({ width: s.length * 8 }) }, {
    get: (target, key) => Reflect.get(target, key) ?? (() => {}),
  });
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => context }) });
  try {
    const line = createSaidLine(controls);
    const table = new Group(), menu = new Group();
    table.add(menu);
    menu.add(line.object);
    const head = new Vector3(1, 1.6, 2), look = new Vector3(0, 0, -1);
    controls.say("Ground unchanged.", "Try a narrower stroke.");
    for (const s of [1, .017, .0017, 2, 1]) {
      table.scale.setScalar(s);
      table.position.set(-1, .2, .3);
      table.rotation.y = .7;
      menu.scale.setScalar(.45);
      for (const open of [false, true]) {
        const reach = open ? .48 : SAID_LINE.ahead;
        const at = head.clone().addScaledVector(look, reach);
        at.y -= SAID_LINE.below;
        line.update(.02, head, look, menu, true, open ? { at, up: false } : null);
        expect(line.object.getWorldScale(new Vector3()).x).toBeCloseTo(reach / SAID_LINE.ahead);
        const board = line.board()!, more = board.boxes[0]!;
        const to = (x: number, y: number) => new Raycaster(head, boardPoint(board, x, y, new Vector3()).sub(head).normalize());
        const [x, y] = [more.x + more.w / 2, more.y + more.h / 2];
        expect(line.hit(to(x, y))).toBe(true);
        // The rest of the line and the clear air beside it let the ray through.
        expect(line.hit(to(more.x - .03, y))).toBe(false);
        expect(line.hit(to(.02, y))).toBe(false);
        expect(line.hit(to(.98, y))).toBe(false);
      }
    }
  } finally { vi.unstubAllGlobals(); }
});

it("lies along a menu on the arm, below its lower edge, and stands upright under one that floats", () => {
  const controls = createControls({ title: "Grove" });
  const context = new Proxy({ measureText: (s: string) => ({ width: s.length * 8 }) }, {
    get: (target, key) => Reflect.get(target, key) ?? (() => {}),
  });
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => context }) });
  try {
    const line = createSaidLine(controls);
    const menu = new Group();
    menu.scale.setScalar(.45);
    menu.add(line.object);
    const head = new Vector3(0, 1.6, 0), look = new Vector3(0, 0, -1), at = new Vector3(-.2, 1.2, -.25);
    const lies = new Quaternion().setFromEuler(new Euler(-1.2, .3, .1));
    menu.quaternion.copy(lies);
    controls.say("No pictures are fetched or shown.");
    line.update(.02, head, look, menu, true, { at, up: false, lies });
    line.object.updateWorldMatrix(true, false);
    expect(Math.abs(line.object.getWorldQuaternion(new Quaternion()).dot(lies))).toBeCloseTo(1);
    // Its middle is straight down the menu from the edge it hangs from: none of it is over the menu.
    const down = line.object.getWorldPosition(new Vector3()).sub(at).applyQuaternion(lies.clone().invert());
    expect(down.x).toBeCloseTo(0);
    expect(down.z).toBeCloseTo(0);
    expect(down.y).toBeLessThan(0);
    line.update(.02, head, look, menu, true, { at, up: false, lies: null });
    line.object.updateWorldMatrix(true, false);
    expect(new Vector3(0, 1, 0).applyQuaternion(line.object.getWorldQuaternion(new Quaternion())).y).toBeCloseTo(1);
  } finally { vi.unstubAllGlobals(); }
});

it("a line longer than three rows ends in a More of its own, which shows it whole; one that fits has none", () => {
  const controls = createControls({ title: "Grove" });
  const rows: string[] = [];
  const context = new Proxy({ measureText: (s: string) => ({ width: s.length * 7.2 }), clearRect: () => void (rows.length = 0), fillText: (t: string) => void rows.push(t) }, {
    get: (target, key) => Reflect.get(target, key) ?? (() => {}),
  });
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => context }) });
  try {
    const line = createSaidLine(controls);
    const menu = new Group();
    menu.add(line.object);
    const head = new Vector3(0, 1.6, 0), look = new Vector3(0, 0, -1);
    const shown = () => rows.join(" ").replace(/\s+/g, " ");
    const long = "What you paid stays counted and is finished under Purchases on BitLogin's own page. This costs 2,500 sats, and in VR a purchase can be up to 1,000 sats. Raise your limit there, or finish it there.";
    controls.say(long);
    line.update(.02, head, look, menu, true, null);
    expect(shown()).toMatch(/… More$/);
    expect(line.pressable).toBe(true);
    // Pressed on that word, as a More with something behind it is, and nowhere else.
    const { x, y, w, h } = line.board()!.boxes[0]!;
    line.object.updateWorldMatrix(true, false);
    const at = (u: number, v: number) => {
      const { width, height } = (line.object.geometry as PlaneGeometry).parameters;
      const to = line.object.localToWorld(new Vector3((u - .5) * width, (.5 - v) * height, 0));
      return line.hit(new Raycaster(head, to.sub(head).normalize()));
    };
    expect(at(x + w / 2, y + h / 2)).toBe(true);
    expect(at(.5, .03)).toBe(false);
    controls.signal("said:more");
    expect(shown()).toBe(long);
    expect(line.pressable).toBe(false);
    expect(line.board()).toBe(null);
    controls.say("Refresh now? This leaves VR and loads the world again. Press again to go on, or do nothing to stay.");
    line.update(.02, head, look, menu, true, null);
    expect(shown()).toMatch(/or do nothing to stay\.$/);
    expect(line.pressable).toBe(false);
  } finally { vi.unstubAllGlobals(); }
});

it("a line too long for its rows still ends in the word to press", () => {
  const controls = createControls({ title: "Grove" });
  const written: string[] = [];
  const context = new Proxy({ measureText: (s: string) => ({ width: s.length * 8 }), fillText: (s: string) => void written.push(s) }, {
    get: (target, key) => Reflect.get(target, key) ?? (() => {}),
  });
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => context }) });
  try {
    const line = createSaidLine(controls);
    controls.say("Many words of it ".repeat(20), "And the rest.");
    expect(written).toHaveLength(SAID_LINE.rows + 1);
    expect(written.at(-1)).toBe("More");
    expect(written.at(-2)).toMatch(/… $/);
    line.update(.02, new Vector3(0, 1.6, 0), new Vector3(0, 0, -1), new Group(), true, null);
    const { x, w, y, h } = line.board()!.boxes[0]!;
    expect(x + w).toBeLessThanOrEqual(1);
    expect(y + h).toBeLessThan(1);
  } finally { vi.unstubAllGlobals(); }
});
