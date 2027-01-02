// The Forge's own lines for the controllers. The presses in forge.ts run what a line's `does` says, and the names beside the hands show
// its `word`, so a name can't promise something its button doesn't do.
import * as THREE from "three";
import { heldModelOn, type Comfort } from "nswp-sdk/three";
import type { WorldKit } from "../../shared/world.js";
import { layered, line, parts, standing, type ButtonTable, type ControllerPart, type Hand } from "./button-names.js";
import type { Forge } from "./forge.js";
import { HandNames, type NamesSetting } from "./hand-names.js";

const hands = ["left", "right"] as const;

/** All that decides what a button does in the Forge. */
export interface Situation {
  /** Something else is in front (a menu, a door, a change under way): the world hears no button. */
  blocked: boolean;
  playing: boolean;
  /** The map lies on the table. */
  table: boolean;
  /** Making a mesh in Studio. */
  studio: boolean;
  /** Writing a comment in the world. */
  comment: boolean;
  /** A finished comment is shown that can go to an agent. */
  send?: boolean;
  /** What the trigger does with the tool in hand; "" with none. */
  tool: string;
  /** The tool has a brush whose size can change. */
  brush: boolean;
  undo: boolean;
  /** What a thing held in that hand does at B or Y, which is its press then; "" with none. */
  leftHeld: string;
  rightHeld: string;
  /** Free flight, or water one swims in: up and down are presses. */
  vertical: boolean;
  /** What a world's own switch in front of the player says, and the button it is on; "" with none. */
  use: string;
  useOn: "A" | "B" | "Y" | "Trigger" | "";
  /** This world keeps A for its switches: it never jumps. */
  keepsA: boolean;
}

/** The Forge's lines, over the kit's. */
export function buttonTable(s: Situation): ButtonTable {
  const t: ButtonTable = { left: {}, right: {} };
  if (s.blocked) {
    for (const hand of hands) for (const part of parts) t[hand][part] = null;
    return t;
  }
  if (s.playing) {
    if (s.vertical) {
      t.left.lower = t.right.lower = line("up", "Up");
      t.left.grip = line("down", "Down");
    }
    if (s.keepsA) t.right.lower = null;
    if (s.use) {
      const use = line("use", s.use);
      if (s.useOn === "Trigger") t.right.trigger = use;
      else if (s.useOn === "A") t.right.lower = use;
      else if (s.useOn === "B") t.right.upper = use;
      else if (s.useOn === "Y") t.left.upper = use;
    }
    return t;
  }
  for (const hand of hands) {
    const h = t[hand];
    // Nobody jumps while building, so the lower button is the tool's or nobody's.
    h.lower = null;
    if (s.studio) {
      h.grip = line("part", "Hold part");
      h.lower = line("add", "Hold to add");
    } else {
      if (s.table) h.grip = line("map", "Move map");
      if (s.brush) h.lower = hand === "right" ? line("grow", "Bigger") : line("shrink", "Smaller");
    }
    if (s.tool) h.trigger = line("tool", s.tool);
    if (s.comment) h.lower = line("speak", "Hold to speak");
    const held = hand === "left" ? s.leftHeld : s.rightHeld;
    if (held) h.upper = line("held", shortWord(held));
    else if (s.comment && hand === "right") h.upper = line("finish", s.send ? "Send to agent" : "Finish");
    else if (s.undo) h.upper = line("undo", "Undo");
  }
  return t;
}

const TOOLS: Record<string, string> = {
  add: "Raise", dig: "Dig", erode: "Erode", smooth: "Smooth", wall: "Build wall", room: "Build room", floor: "Build floor", path: "Draw path",
  light: "Place light", sign: "Place sign", decal: "Stamp", zone: "Draw box", spawn: "Place start", water: "Choose water",
};
/** What a pull of the trigger does with the tool in hand, in a word or two: the same cases as the help line under the page (toolbar.ts). */
export function toolWord(f: Forge): string {
  const b = f.blockout;
  if (f.view.landing) return "Stand here";
  if (f.bench?.active) return f.bench.stamp ? "Stamp" : f.bench.moving ? "Drag part" : "Select";
  if (!f.editing) return "";
  if (f.placing) return "Place";
  if (f.elevation.paintingRegion) return "Paint";
  if (f.pen.enabled) return "Draw";
  const tool = b.tool ?? f.mode;
  if (tool === "select") return b.selectedBlock || b.selectedLight || b.selectedCopy ? "Move" : "Select";
  if (tool === "effect") return f.fx.testing ? "Test" : f.fx.current.kind === "Paint" ? "Paint" : "Place";
  if (tool === "plant") return b.pickPlant ? "Choose plant" : b.seed === "erase" ? "Erase plants" : "Plant";
  if (tool === "land") return b.roadActive ? "Draw road" : b.layer === "river" ? (b.riverMode === "rock" ? "Move rock" : "Draw river") : b.layer === "forest" ? "Plant forest" : "Paint";
  if (tool === "add" && !f.spherical && f.curve === "level") return "Level";
  return TOOLS[tool] ?? "";
}

/** A switch's own words where they fit beside a hand, and "Use" where they don't. */
export const shortWord = (words: string) => (words.length > 0 && words.length <= 16 ? words : "Use");

const same = (a: Situation, b: Situation) => {
  for (const k in a) if (a[k as keyof Situation] !== b[k as keyof Situation]) return false;
  return true;
};

const SETTING = "forge.buttonNames", TIME = "forge.buttonNames.time";
/** For how many seconds in a headset somebody is new here: the names then come when a hand is only near the middle of the view. */
const NEW_FOR = 300;
const settings: readonly NamesSetting[] = ["look", "always", "off"];
const said: Record<NamesSetting, string> = { look: "When I look at my hands", always: "Always", off: "Off" };
const kept = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const keep = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* session only */ } };

/** One frame of a hand, as forge.ts hears it: its buttons, and the grip the kit's controller hangs on. */
export interface HandNow { grip: THREE.Object3D | null; buttons?: readonly ({ pressed: boolean; touched?: boolean } | undefined)[]; onMenu: boolean }

export class HandButtons {
  setting: NamesSetting = settings.find((s) => s === kept(SETTING)) ?? "look";
  /** Made when somebody first enters a headset. */
  names?: Record<Hand, HandNames>;
  private was?: Situation;
  private now: ButtonTable = { left: {}, right: {} };
  private under?: ButtonTable;
  private underKey = "";
  private shown: Record<Hand, ButtonTable[Hand]> = { left: {}, right: {} };
  private shownFrom?: ButtonTable;
  private time = Number(kept(TIME)) || 0;
  private saved = this.time;
  private arch?: THREE.Object3D;
  private readonly a = new THREE.Vector3(); private readonly b = new THREE.Vector3();
  constructor(private readonly kit: WorldKit) {}
  /** The Forge's lines now. The same table comes back until something that decides them changes. */
  table(s: Situation): ButtonTable {
    if (!this.was || !same(s, this.was)) { this.was = s; this.now = buttonTable(s); }
    return this.now;
  }
  row() {
    return {
      id: "fg-access-button-names", label: () => "Button names · " + said[this.setting],
      act: () => { this.setting = settings[(settings.indexOf(this.setting) + 1) % settings.length]; keep(SETTING, this.setting); },
    };
  }
  /** The hand whose arm shows the menu's tiles, or none: its labels would lie over them. */
  private wears(left: THREE.Object3D | null, right: THREE.Object3D | null): Hand | null {
    this.arch ??= this.kit.scene.getObjectByName("nswp-arch");
    for (let o: THREE.Object3D | null | undefined = this.arch; o; o = o.parent) if (!o.visible) return null;
    if (!this.arch) return null;
    this.arch.getWorldPosition(this.a);
    const l = left ? left.getWorldPosition(this.b).distanceTo(this.a) : Infinity, r = right ? right.getWorldPosition(this.b).distanceTo(this.a) : Infinity;
    return Math.min(l, r) > 0.45 ? null : l < r ? "left" : "right";
  }
  /** After the presses of the frame, in a headset. `jump`: the kit's jump is free here. */
  frame(dt: number, o: Record<Hand, HandNow>, comfort: Comfort | undefined, still: boolean, jump: boolean, camera: THREE.Camera): void {
    if (this.setting === "off") return this.hide();
    if (!this.names) {
      this.names = { left: new HandNames("left"), right: new HandNames("right") };
      this.kit.scene.add(this.names.left.group, this.names.right.group);
    }
    const both = !!o.left.grip && !!o.right.grip, moveHand = comfort?.moveHand ?? "left", steps = comfort?.move === "steps";
    const key = moveHand + steps + both + still + jump;
    if (key !== this.underKey) { this.underKey = key; this.under = standing({ moveHand, steps, both, still, jump }); this.shownFrom = undefined; }
    if (this.shownFrom !== this.now) { this.shownFrom = this.now; this.shown = layered(this.under!, this.now); }
    if (this.time < NEW_FOR) {
      this.time += Math.min(dt, 0.1);
      if (this.time - this.saved > 15) keep(TIME, String(Math.round(this.saved = this.time)));
    }
    const wears = this.wears(o.left.grip, o.right.grip);
    for (const hand of hands) {
      const now = o[hand], model = now.grip ? heldModelOn(now.grip as never) : null, down = now.buttons;
      const on = (i: number) => !!down?.[i]?.touched || !!down?.[i]?.pressed;
      const thumb: ControllerPart | undefined = on(4) ? "lower" : on(5) ? "upper" : on(3) ? "stick" : undefined;
      // Show the existing dispatch table only on a readable controller.
      // A hidden or occupied guide must never leave an orphan set of labels.
      const guide = this.kit.playerHands;
      if (guide?.enabled && !guide.labels(hand)) {
        this.names[hand].hide();
        continue;
      }
      this.names[hand].update(dt, {
        held: model && !model.closed && wears !== hand ? model.group : null, camera, thumb,
        lines: now.onMenu ? NONE : this.shown[hand], setting: guide?.enabled ? "always" : this.setting, newcomer: this.time < NEW_FOR,
        holding: !!down?.[0]?.pressed || !!down?.[1]?.pressed,
      });
    }
  }
  hide(): void { if (this.names) for (const hand of hands) this.names[hand].hide(); }
}
/** A hand that points at the open menu presses what is lit there: names beside it would only cover the menu. */
const NONE: ButtonTable[Hand] = {};
