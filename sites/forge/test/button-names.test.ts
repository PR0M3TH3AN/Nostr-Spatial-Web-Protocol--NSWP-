import { expect, it } from "vitest";
import * as THREE from "three";
import { layered, letter, line, parts, standing, type ButtonTable } from "../src/button-names.js";
import { buttonTable, shortWord, toolWord, type Situation } from "../src/hand-buttons.js";
import { HandNames, NAMES, NAMES_START, placeNames, stepNames } from "../src/hand-names.js";
import type { Forge } from "../src/forge.js";

const at = (more: Partial<Situation> = {}): Situation => ({
  blocked: false, playing: false, table: false, studio: false, comment: false, tool: "", brush: false, undo: false, vertical: false, use: "", useOn: "", keepsA: false, leftHeld: "", rightHeld: "", ...more,
});
const words = (t: ButtonTable) => Object.fromEntries((["left", "right"] as const).map((h) => [h, parts.map((p) => t[h][p]?.word ?? "-").join(" | ")]));

it("names what each button does while building", () => {
  expect(words(buttonTable(at({ tool: "Raise", brush: true, undo: true, table: true })))).toEqual({
    left: "Raise | Move map | - | Smaller | Undo", right: "Raise | Move map | - | Bigger | Undo",
  });
  expect(words(buttonTable(at({ tool: "Draw", comment: true, undo: true })))).toEqual({ left: "Draw | - | - | Hold to speak | Undo", right: "Draw | - | - | Hold to speak | Finish" });
  expect(buttonTable(at({ tool: "Draw", comment: true, send: true })).right.upper?.word).toBe("Send to agent");
  expect(words(buttonTable(at({ tool: "Select", studio: true })))).toEqual({ left: "Select | Hold part | - | Hold to add | -", right: "Select | Hold part | - | Hold to add | -" });
  // Undo needs no tool in hand, and a thing held in a hand keeps that hand's button for itself.
  expect(words(buttonTable(at({ tool: "Select", studio: true, undo: true }))).left).toBe("Select | Hold part | - | Hold to add | Undo");
  expect(words(buttonTable(at({ undo: true, rightHeld: "Reload" })))).toEqual({ left: "- | - | - | - | Undo", right: "- | - | - | - | Reload" });
  expect(buttonTable(at({ undo: true, rightHeld: "Reload" })).right.upper?.does).not.toBe("undo");
  expect(words(buttonTable(at({ playing: true, undo: true })))).toEqual({ left: "- | - | - | - | -", right: "- | - | - | - | -" });
  expect(words(buttonTable(at({ blocked: true, tool: "Raise", undo: true })))).toEqual({ left: "- | - | - | - | -", right: "- | - | - | - | -" });
});

it("lets the kit's own lines stand where the Forge has no say, and only there", () => {
  const kit = (o = {}) => standing({ moveHand: "left", steps: false, both: true, still: false, jump: true, ...o });
  expect(words(layered(kit(), buttonTable(at({ playing: true }))))).toEqual({ left: "- | - | Walk | Jump | -", right: "- | - | Turn | Jump | -" });
  // Nobody jumps while building: null takes the kit's line away.
  expect(words(layered(kit(), buttonTable(at({ tool: "Dig" })))).left).toBe("Dig | - | Walk | - | -");
  expect(words(layered(kit({ moveHand: "right", steps: true }), buttonTable(at({ playing: true }))))).toEqual({ left: "- | - | Turn | Jump | -", right: "- | - | Step | Jump | -" });
  expect(words(layered(kit({ both: false, still: false }), {})).right).toBe("- | - | Walk, turn | Jump | -");
  expect(words(layered(kit({ still: true, jump: false }), buttonTable(at({ table: true, tool: "Dig" })))).left).toBe("Dig | Move map | - | - | -");
  const swim = layered(kit({ jump: false }), buttonTable(at({ playing: true, vertical: true, use: "Open gate", useOn: "A", keepsA: true })));
  expect(words(swim)).toEqual({ left: "- | Down | Walk | Up | -", right: "- | - | Turn | Open gate | -" });
  // A world that keeps A never jumps with it, also with no switch in front.
  expect(words(layered(kit(), buttonTable(at({ playing: true, keepsA: true })))).right).toBe("- | - | Turn | - | -");
});

it("has a word for every tool, short enough for a label", () => {
  const forge = (o: Record<string, unknown> = {}, b: Record<string, unknown> = {}) => ({
    view: {}, elevation: {}, pen: {}, fx: { current: { kind: "Fire" } }, editing: true, mode: "off", ...o, blockout: { ...b },
  }) as unknown as Forge;
  const seen = [
    ...["wall", "room", "floor", "path", "light", "sign", "decal", "zone", "spawn", "water", "select", "effect", "plant", "land"].map((tool) => toolWord(forge({}, { tool }))),
    ...["add", "dig", "erode", "smooth"].map((mode) => toolWord(forge({ mode }))),
    ...["river", "forest", "pond"].map((layer) => toolWord(forge({}, { tool: "land", layer }))),
    toolWord(forge({}, { tool: "select", selectedBlock: {} })), toolWord(forge({ bench: { active: true } })), toolWord(forge({ bench: { active: true, moving: true } })),
    toolWord(forge({ pen: { enabled: true } })), toolWord(forge({ view: { landing: true }, editing: false })),
  ];
  for (const w of seen) { expect(w).not.toBe(""); expect(w.length).toBeLessThanOrEqual(16); expect(w.split(" ").length).toBeLessThanOrEqual(2); }
  expect(toolWord(forge({ editing: false }))).toBe("");
  expect([shortWord("Open gate"), shortWord("Turn valve · Flood the lower tunnel"), shortWord("")]).toEqual(["Open gate", "Use", "Use"]);
});

it("comes with a look, goes with a pull, and stays away until one looks away", () => {
  const look = { dt: 0.05, setting: "look" as const, degrees: 10, holding: false, newcomer: false, any: true };
  let s = NAMES_START;
  for (let i = 0; i < 5; i++) s = stepNames(s, look);
  expect(s.k).toBe(1);
  // A little wider to stay than to come.
  expect(stepNames(s, { ...look, degrees: 25 }).k).toBe(1);
  expect(stepNames(NAMES_START, { ...look, degrees: 25 }).k).toBe(0);
  expect(stepNames(NAMES_START, { ...look, degrees: 25, newcomer: true }).k).toBeGreaterThan(0);
  for (let i = 0; i < 5; i++) s = stepNames(s, { ...look, holding: true });
  for (let i = 0; i < 5; i++) s = stepNames(s, look);
  expect(s.k).toBe(0);
  s = stepNames(s, { ...look, degrees: 60 });
  for (let i = 0; i < 5; i++) s = stepNames(s, look);
  expect(s.k).toBe(1);
  expect(stepNames(NAMES_START, { ...look, setting: "off" }).k).toBe(0);
  expect(stepNames(NAMES_START, { ...look, setting: "always", degrees: 90 }).k).toBeGreaterThan(0);
  expect(stepNames(s, { ...look, dt: NaN }).k).toBe(1);
});

it("puts the labels beside the hand, none on another and no line across another", () => {
  const spots = [{ part: "trigger", x: 0.01, y: 0.03 }, { part: "upper", x: -0.01, y: 0.012 }, { part: "stick", x: 0.012, y: 0.01 }, { part: "lower", x: -0.004, y: 0.004 }, { part: "grip", x: 0.015, y: -0.03 }] as const;
  for (const hand of ["left", "right"] as const) {
    const placed = placeNames([...spots], hand);
    for (let i = 1; i < placed.length; i++) {
      expect(placed[i - 1].atY - placed[i].atY).toBeGreaterThanOrEqual(NAMES.row);
      expect(placed[i - 1].y).toBeGreaterThanOrEqual(placed[i].y - 0.004);
    }
    for (const p of placed) expect(Math.abs(p.atX)).toBeGreaterThanOrEqual(NAMES.aside);
    expect(Math.sign(placed[0].atX)).toBe(hand === "right" ? 1 : -1);
  }
  // A hand held still never shuffles its names: a hair's difference keeps the order, a clear one changes it.
  const pair = (y: number) => placeNames([{ part: "lower", x: 0, y: 0 }, { part: "grip", x: 0, y }], "left").map((p) => p.part);
  expect([pair(0.003), pair(0.006)]).toEqual([["lower", "grip"], ["grip", "lower"]]);
  expect([letter("right", "lower"), letter("left", "upper"), letter("left", "grip")]).toEqual(["A", "Y", ""]);
});

it("follows a hand upright to the eyes, and is gone with the hand", () => {
  const held = new THREE.Group(), names = new HandNames("right"), camera = new THREE.PerspectiveCamera();
  for (const [name, x, y] of [["trigger", 0, 0.03], ["a_button", 0.01, 0.01]] as const) { const o = new THREE.Object3D(); o.name = name; o.position.set(x, y, 0); held.add(o);
    // Drawn away from where it hangs, as the kit's controller files have it.
    const drawn = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01).translate(0, name === "trigger" ? 0.02 : -0.02, 0)); o.add(drawn); }
  held.position.set(0, 0, -0.5); held.updateMatrixWorld(true); camera.updateMatrixWorld(true);
  const o = { held, camera, lines: { trigger: line("tool", "Raise"), lower: line("grow", "Bigger"), grip: null }, setting: "look" as const, holding: false, newcomer: false };
  for (let i = 0; i < 4; i++) names.update(0.05, o);
  expect(names.group.visible).toBe(true);
  expect(names.group.position.distanceTo(held.position)).toBeLessThan(1e-6);
  expect(new THREE.Vector3(0, 0, 1).applyQuaternion(names.group.quaternion).z).toBeCloseTo(1);
  // A line ends on what is drawn, 5 cm over the hand's middle for the trigger.
  const at = (names.group.children[0] as THREE.Mesh).geometry.getAttribute("position");
  expect(at.getY(5)).toBeCloseTo(0.05, 2);
  names.update(0.05, { ...o, lines: {} });
  expect(names.group.visible).toBe(false);
  names.update(0.05, { ...o, held: null });
  expect(names.group.visible).toBe(false);
});
