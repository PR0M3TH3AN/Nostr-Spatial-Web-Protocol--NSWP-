// What a player means, said by a world and heard from the one table (`controls.means`;
// docs/plans/intent-in-every-mode.md, step 2). The page's key events are stand-ins.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MEANT_THINGS_MOST } from "../src/means.js";
import { createControls, padMeanings } from "../src/ui/model.js";

const handlers = new Map<string, Set<(e: unknown) => void>>();
const g = globalThis as unknown as { addEventListener?: unknown; removeEventListener?: unknown };
beforeEach(() => {
  handlers.clear();
  g.addEventListener = (type: string, fn: (e: unknown) => void) => void (handlers.get(type) ?? handlers.set(type, new Set()).get(type)!).add(fn);
  g.removeEventListener = (type: string, fn: (e: unknown) => void) => void handlers.get(type)?.delete(fn);
});
afterEach(() => {
  delete g.addEventListener;
  delete g.removeEventListener;
});
const key = (type: "keydown" | "keyup", code: string, o: { repeat?: boolean; target?: unknown; ctrlKey?: boolean } = {}) => {
  for (const fn of [...(handlers.get(type) ?? [])]) fn({ code, repeat: !!o.repeat, ctrlKey: !!o.ctrlKey, metaKey: false, altKey: false, target: o.target ?? null });
};

describe("a world's meanings, heard from the table", () => {
  it("hears an intense desk's keys for what it means, and nothing for what it doesn't", () => {
    const controls = createControls({ title: "The Range" });
    controls.setMoving("intense");
    const means = controls.means([{ meaning: "use", says: "Take it" }, { meaning: "crouch", says: "Crouch" }, { meaning: "reload" }]);
    const heard: [string, unknown][] = [];
    for (const m of ["use", "crouch", "reload", "jump"] as const) means.on(m, (v) => void heard.push([m, v]));
    key("keydown", "KeyF");
    key("keyup", "KeyF");
    key("keydown", "KeyC");
    expect(means.is("crouch")).toBe(true);
    key("keydown", "KeyC", { repeat: true });
    key("keyup", "KeyC");
    expect(means.is("crouch")).toBe(false);
    key("keydown", "KeyR");
    // Space is jump's, which this world didn't say: nothing.
    key("keydown", "Space");
    // Escape is never a meaning.
    key("keydown", "Escape");
    expect(heard).toEqual([
      ["use", true],
      ["crouch", true],
      ["crouch", false],
      ["reload", true],
    ]);
  });

  it("hears crouch on either Ctrl as well as C, at an intense and a casual desk; lets it up with the last key", () => {
    for (const way of ["intense", "casual"] as const) {
      const controls = createControls({ title: "The Range" });
      controls.setMoving(way);
      const means = controls.means([{ meaning: "crouch" }, { meaning: "use" }]);
      const heard: [string, unknown][] = [];
      for (const m of ["crouch", "use"] as const) means.on(m, (v) => void heard.push([m, v]));
      // A Ctrl key's own keydown carries ctrlKey; its keyup doesn't.
      key("keydown", "ControlLeft", { ctrlKey: true });
      expect(means.is("crouch")).toBe(true);
      key("keyup", "ControlLeft");
      key("keydown", "ControlRight", { ctrlKey: true });
      key("keyup", "ControlRight");
      // Held on two keys at once: still down until the last is let go.
      key("keydown", "KeyC");
      key("keydown", "ControlLeft", { ctrlKey: true });
      key("keyup", "KeyC");
      expect(means.is("crouch")).toBe(true);
      key("keyup", "ControlLeft");
      expect(means.is("crouch")).toBe(false);
      // A key pressed with Ctrl held is the browser's or the page's: F is not use, C is not crouch.
      key("keydown", "KeyF", { ctrlKey: true });
      key("keydown", "KeyC", { ctrlKey: true });
      key("keyup", "KeyF");
      key("keyup", "KeyC");
      expect(heard).toEqual([
        ["crouch", true],
        ["crouch", false],
        ["crouch", true],
        ["crouch", false],
        ["crouch", true],
        ["crouch", false],
      ]);
      means.done();
    }
  });

  it("crouched on Ctrl, the other keys count as themselves, as crouched on C; let Ctrl go and they are Ctrl's again", async () => {
    const { plainPress, crouchOnCtrl } = await import("../src/means.js");
    const controls = createControls({ title: "The Range" });
    controls.setMoving("intense");
    const means = controls.means([{ meaning: "crouch" }, { meaning: "use" }, { meaning: "reload" }]);
    const heard: [string, unknown][] = [];
    for (const m of ["crouch", "use", "reload"] as const) means.on(m, (v) => void heard.push([m, v]));
    expect(plainPress({ ctrlKey: true, metaKey: false, altKey: false })).toBe(false);
    key("keydown", "ControlLeft", { ctrlKey: true });
    expect(crouchOnCtrl()).toBe(true);
    expect(plainPress({ ctrlKey: true, metaKey: false, altKey: false })).toBe(true);
    // Never with Alt or Meta besides.
    expect(plainPress({ ctrlKey: true, metaKey: true, altKey: false })).toBe(false);
    key("keydown", "KeyF", { ctrlKey: true });
    key("keydown", "KeyR", { ctrlKey: true });
    key("keyup", "ControlLeft");
    expect(crouchOnCtrl()).toBe(false);
    key("keydown", "KeyF", { ctrlKey: true });
    expect(heard).toEqual([
      ["crouch", true],
      ["use", true],
      ["reload", true],
      ["crouch", false],
    ]);
    means.done();
  });

  it("leaves keys alone while the visitor writes, while their menu is up, in a headset and on a phone", () => {
    const controls = createControls({ title: "The Range" });
    const means = controls.means([{ meaning: "use" }]);
    const heard: unknown[] = [];
    means.on("use", (v) => void heard.push(v));
    controls.setMoving("intense");
    key("keydown", "KeyF", { target: { tagName: "INPUT" } });
    controls.signal("menuOpen");
    key("keydown", "KeyF");
    controls.signal("menuClose");
    for (const way of ["headset", "touch"] as const) {
      controls.setMoving(way);
      key("keydown", "KeyF");
    }
    expect(heard).toEqual([]);
    controls.setMoving("casual");
    // A casual desk's table gives `use` no key: a click is the casual way.
    key("keydown", "KeyF");
    expect(heard).toEqual([]);
  });

  it("takes the number row from the bar only while `choose` is meant, and gives it back as it was", () => {
    const controls = createControls({ title: "The Alley" });
    controls.setMoving("intense");
    expect(controls.view().keys.hotbar).toBe(true);
    const means = controls.means([{ meaning: "choose", says: "Choose a ball" }]);
    const chose: unknown[] = [];
    means.on("choose", (v) => void chose.push(v));
    expect(controls.view().keys.hotbar).toBe(false);
    key("keydown", "Digit3");
    expect(chose).toEqual([3]);
    means.done();
    expect(controls.view().keys.hotbar).toBe(true);
    key("keydown", "Digit2");
    expect(chose).toEqual([3]);
  });

  it("is meant from code the same way, an agent's or a world's; and done lets go of what is held", () => {
    const controls = createControls({ title: "The Range" });
    const means = controls.means([{ meaning: "fire" }, { meaning: "steer" }]);
    const heard: [string, unknown][] = [];
    means.on("fire", (v) => void heard.push(["fire", v]));
    means.on("steer", (v) => void heard.push(["steer", v]));
    means.mean("fire", true);
    means.mean("fire", true);
    expect(means.is("fire")).toBe(true);
    means.mean("steer", -0.5);
    means.mean("steer", Number.NaN);
    means.done();
    expect(heard).toEqual([
      ["fire", true],
      ["steer", -0.5],
      ["fire", false],
      ["steer", 0],
    ]);
    // Done: nothing more.
    means.mean("fire", true);
    expect(heard).toHaveLength(4);
    // Nothing that isn't a meaning is said.
    expect(controls.means([{ meaning: "fly" as never }, { meaning: "use" }]).said.map((m) => m.meaning)).toEqual(["use"]);
  });

  it("tells a click on a thing its meaning, with the thing; once each, the world's first; only clicked meanings", () => {
    const controls = createControls({ title: "The Grove" });
    const ball = { name: "ball" };
    const post = { name: "post" };
    const means = controls.means([
      { meaning: "take", says: "Take the ball", things: [ball] },
      { meaning: "fire", says: "Fire at it", things: [post, ball] },
      { meaning: "crouch", things: [post] },
    ]);
    // Each thing once, by its first meaning; crouch isn't given by a click.
    expect(controls.meantThings()).toEqual([
      { meaning: "take", says: "Take the ball", thing: ball },
      { meaning: "fire", says: "Fire at it", thing: post },
    ]);
    const heard: [string, unknown, unknown][] = [];
    means.on("take", (v, thing) => void heard.push(["take", v, thing]));
    means.on("fire", (v, thing) => void heard.push(["fire", v, thing]));
    controls.meanOn("take", ball);
    // A hold is given and let go: a click is both, and nothing stays held.
    controls.meanOn("fire", post);
    // Not said of that thing, or not a clicked meaning: nothing.
    controls.meanOn("take", post);
    controls.meanOn("crouch", post);
    expect(heard).toEqual([
      ["take", true, ball],
      ["fire", true, post],
      ["fire", false, post],
    ]);
    expect(means.is("fire")).toBe(false);
    means.done();
    expect(controls.meantThings()).toEqual([]);
    controls.meanOn("take", ball);
    expect(heard).toHaveLength(3);
  });

  it("takes at most MEANT_THINGS_MOST things for a meaning: the rest give nothing, and the console says so once", () => {
    const controls = createControls({ title: "The Hall" });
    const warned: unknown[] = [];
    const was = console.warn;
    console.warn = (...a: unknown[]) => void warned.push(a[0]);
    try {
      const many = Array.from({ length: MEANT_THINGS_MOST + 5 }, (_, i) => ({ i }));
      const means = controls.means([{ meaning: "take", things: many }]);
      controls.means([{ meaning: "use", things: many }]);
      const heard: unknown[] = [];
      means.on("take", (_v, thing) => void heard.push(thing));
      expect(controls.meantThings()).toHaveLength(MEANT_THINGS_MOST);
      controls.meanOn("take", many[MEANT_THINGS_MOST - 1]);
      controls.meanOn("take", many[MEANT_THINGS_MOST]);
      expect(heard).toEqual([many[MEANT_THINGS_MOST - 1]]);
      expect(warned).toHaveLength(1);
      expect(String(warned[0])).toMatch(/first 200 are taken/);
    } finally {
      console.warn = was;
    }
  });

  it("hears a touch pad's button as a key is heard: its meaning, held and let go; nothing a world doesn't mean", () => {
    const controls = createControls({ title: "The Range" });
    const means = controls.means([{ meaning: "fire" }, { meaning: "crouch" }]);
    const heard: [string, unknown][] = [];
    means.on("fire", (v) => void heard.push(["fire", v]));
    means.on("crouch", (v) => void heard.push(["crouch", v]));
    const pad = padMeanings(controls);
    expect(pad.meant().sort()).toEqual(["crouch", "fire"]);
    pad.give("fire", true);
    pad.give("fire", false);
    pad.give("crouch", true);
    pad.give("reload", true);
    expect(heard).toEqual([["fire", true], ["fire", false], ["crouch", true]]);
    means.done();
    expect(pad.meant()).toEqual([]);
  });
});
