import { expect, it, vi } from "vitest";
import { Euler, Group, Quaternion, Vector3, Raycaster } from "three";
import { createControls } from "../src/ui/model.js";
import { boardPoint } from "../src/menu-aim.js";
import { BUY_CARD } from "../src/buy-card.js";
import { createSaidLine, SAID_LARGE, SAID_LINE } from "../src/said-line.js";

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

it("a line said large has letters no smaller to the eye than a card's smallest, on all its rows", () => {
  const controls = createControls({ title: "Grove" });
  const at: number[] = [];
  const canvases: { height: number }[] = [];
  const context = new Proxy({ font: "", measureText: (s: string) => ({ width: s.length * 11 }), fillText: (_s: string, _x: number, y: number) => void at.push(y) } as Record<string | symbol, unknown>, {
    get: (target, key) => (key in target ? target[key] : () => {}),
  });
  vi.stubGlobal("document", { createElement: () => (canvases.push({ height: 0 }), Object.assign(canvases.at(-1)!, { getContext: () => context })) });
  try {
    createSaidLine(controls);
    controls.say("Paper lantern is yours. It's on its stand, and in the menu, under Bought here, for as long as you are here.", undefined, { large: true });
    expect(at.length).toBeGreaterThan(1);
    expect(at.at(-1)! + SAID_LARGE / 2).toBeLessThan(canvases[0]!.height / 2);
    // Of the card at the thing (buy-card.ts) and of the line, as seen from where each is.
    const line = (SAID_LARGE / SAID_LINE.px) * (SAID_LINE.wide / SAID_LINE.ahead);
    expect(line).toBeGreaterThanOrEqual((BUY_CARD.size.small / BUY_CARD.width) * (BUY_CARD.metres / Math.hypot(BUY_CARD.ahead, BUY_CARD.aside, BUY_CARD.under)));
  } finally { vi.unstubAllGlobals(); }
});
