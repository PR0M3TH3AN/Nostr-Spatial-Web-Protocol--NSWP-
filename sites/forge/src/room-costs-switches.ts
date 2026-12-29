// The guard room's switches for "What this room costs": each takes one part of the full room away and puts it back exactly.
// Shapes are hidden by their layers, which changes no shader and nothing about the rest. The effects go through their own
// stops, as their rows do. What stands for good in one draw with the room itself (the bunker's other rooms) can't go alone.
import { Box3, Color, InstancedMesh, Matrix4, Object3D, Vector3, type Scene } from "three";
import type { Forge } from "./forge.js";
import { closeNone, type CloseSetup, type CloseStop } from "./close-room-stop.js";
import type { Setup } from "./room-atmosphere.js";
import { besideOf } from "./room-timings.js";
import type { AtmosphereStop } from "./room-atmosphere-stop.js";
import { parts as names, type Away, type Part } from "./room-costs-plan.js";
import { drawnLight, type LampLight } from "./room-shadow-test.js";
import { TerrainMesh } from "./visibility.js";

/** What a tour stop gives to be measured. Another stop brings its own. */
export interface CostRoom {
  /** The stop's own id, as BitPulse knows it. */ map: "guard" | "cabin" | "lantern";
  /** The parts that stand here now and can be taken away. */ parts(): Part[];
  /** Takes one part away, and puts back all that was away before. */ away(what: Away): void;
  /** Nothing is on its way any more. Cheap enough for every frame. */ ready(): boolean;
  /** Everything stands as `away` left it, also what was built since. */ inPlace(): boolean;
  /** Whether it is as it opens, and the visitor's choices in one word. */ whole(): boolean; choices(): string;
  lamps(): LampLight;
  /** Which parts stand otherwise than in the room as it opens, each once. Missing where a stop can't tell. */ changed?(): Part[];
  /** A run begins with the room as it opens and gives the visitor's own choices back. All of the above then speaks of that room. */ asOpens?: boolean;
  /** Whether the visitor has choices of their own here. */ own?(): boolean;
  /** Nobody changes the room by its rows while it is measured. */ lend(on: boolean): void;
}

type Drawable = Object3D & { material?: unknown };
/** The inside of the guard room, metres, with its walls. */
const INSIDE = new Box3(new Vector3(2.4, -.2, 3.9), new Vector3(7.6, 3.1, 8.1));
const named = (o: Object3D, ...names: string[]) => names.includes(o.name);
const isObject = (o: Object3D): o is InstancedMesh => o.name.startsWith("forge-object-") && o instanceof InstancedMesh;
const isOutside = (o: Object3D) => o instanceof TerrainMesh || o.name.startsWith("chunk ") || o.userData.formKey !== undefined ||
  /^forge-(terrain|sea$|water$|ocean$|horizon|cover-|crags|chosen-rocks|strand|weather|skybox|daylight)/.test(o.name);

/** Objects of which every copy stands in the room. A lamp that hangs in other rooms too is no furniture of this one. */
export function insideOnly(root: Object3D, room = INSIDE) {
  const at = new Matrix4(), p = new Vector3(), all = new Map<string, boolean>();
  root.traverse((o) => {
    if (!isObject(o)) return;
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, at);
      all.set(o.name, (all.get(o.name) ?? true) && room.containsPoint(p.setFromMatrixPosition(at)));
    }
  });
  return new Set([...all].filter(([, inside]) => inside).map(([name]) => name));
}

/** Where a choice belongs that isn't as the room opens. What is set for all of it at once has the name of all of it. */
const closeParts: Record<keyof CloseSetup, Part> = { grain: "grain", depth: "joints", relief: "relief", damage: "damage", mirror: "reflections", cheaper: "close-up", distance: "close-up" };
const moodParts: Record<keyof Setup, Part> = { window: "window-light", tube: "tube-light", spot: "spotlight", mask: "spotlight", dust: "dust",
  lamps: "evening", flicker: "evening", typed: "evening", comfort: "evening", shafts: "evening", deskLamp: "evening" };
type Chosen<S> = { on: boolean; setup: S };

export class GuardCosts implements CostRoom {
  readonly map = "guard" as const;
  asOpens = true;
  /** The visitor's own, while a run has the room as it opens. */
  private kept?: { mood: Chosen<Setup>; close: Chosen<CloseSetup> };
  private now: Away = "full";
  private readonly masks = new Map<Object3D, number>();
  private shade: number | undefined;
  /** Behind nothing at all the sky's own color would fill both eyes, and the evening's is bright. */
  private readonly dark = new Color(0);
  private sky?: { was: Scene["background"] };
  private furniture = new Set<string>();
  /** The run on its way began without the wall damage, or without the walls' own detail. */
  private without = false;
  constructor(private readonly forge: Pick<Forge, "group" | "blockout">, private readonly scene: Scene, private readonly mood: AtmosphereStop, private readonly close: CloseStop) {}
  /** What a run would measure, or is measuring. */
  private get chosen(): { mood: Chosen<Readonly<Setup>>; close: Chosen<Readonly<CloseSetup>> } {
    const { mood, close } = this;
    return this.asOpens && !this.kept ? { mood: { on: true, setup: mood.comes }, close: { on: true, setup: close.comes } } : { mood, close };
  }
  own() { return this.mood.beside !== "whole" || this.close.beside !== "whole"; }
  /** The wall damage belongs here and couldn't be made: without it the walls are another picture. */
  private get lost() { const { room } = this.close, { on, setup } = this.chosen.close; return on && setup.damage !== "off" && !!room?.why && !room.damage; }
  /** The same for the fine grain, the holes and their shade. */
  private get bare() { const { room } = this.close, { on, setup } = this.chosen.close; return on && (setup.grain || setup.depth || setup.relief) && !!room?.bare; }
  choices() { const { mood, close } = this.chosen; return JSON.stringify([mood.on && mood.setup, close.on && close.setup, ...(this.lost ? ["no damage"] : []), ...(this.bare ? ["no fine grain"] : [])]); }
  /** With an effect switched off it isn't the room as it opens, whatever the address says. */
  whole() {
    const { mood, close } = this.chosen;
    return !this.lost && !this.bare && besideOf(mood.on, mood.setup, this.mood.comes) === "whole" && besideOf(close.on, close.setup, this.close.comes) === "whole";
  }
  changed() {
    const { mood, close } = this.chosen, found = new Set<Part>();
    const differs = <S extends object>(of: Record<keyof S, Part>, now: Chosen<Readonly<S>>, comes: Readonly<S>, all: Part) => {
      if (!now.on) return void found.add(all);
      for (const k of Object.keys(of) as (keyof S)[]) if (now.setup[k] !== comes[k]) found.add(of[k]);
    };
    differs(closeParts, close, this.close.comes, "close-up");
    differs(moodParts, mood, this.mood.comes, "evening");
    // Chosen, and not there all the same.
    if (this.lost) found.add("damage");
    if (this.bare) for (const k of ["grain", "depth", "relief"] as const) if (close.setup[k]) found.add(closeParts[k]);
    return (Object.keys(names) as Part[]).filter((name) => found.has(name));
  }
  lamps() { return drawnLight(this.forge.blockout.coatings.shade.rooms); }
  lend(on: boolean) {
    const { mood, close } = this;
    if (on && this.asOpens && !this.kept) {
      this.kept = { mood: { on: mood.on, setup: { ...mood.setup } }, close: { on: close.on, setup: { ...close.setup } } };
      mood.on = close.on = true;
      Object.assign(mood.setup, mood.comes); Object.assign(close.setup, close.comes);
    } else if (!on && this.kept) {
      const { kept } = this;
      this.kept = undefined;
      mood.on = kept.mood.on; close.on = kept.close.on;
      Object.assign(mood.setup, kept.mood.setup); Object.assign(close.setup, kept.close.setup);
    }
    mood.lent = on;
    this.without = on && (this.lost || this.bare);
  }
  /** All that the Forge draws, and nothing of the menu or the hands. */
  private each(f: (o: Drawable) => void) {
    const draws = (o: Drawable) => { if (o.material) f(o); };
    this.forge.group.traverse(draws);
    for (const o of this.scene.children) if (o !== this.forge.group && o.name.startsWith("forge-")) o.traverse(draws);
  }
  private hides(what: Away, o: Object3D) {
    switch (what) {
      case "nothing": return true;
      case "marks": return named(o, "forge-decals", "forge-spray", "forge-ribbons");
      case "contact-shadows": return named(o, "studio-contact");
      case "furniture": return this.furniture.has(o.name);
      case "small-pieces": return named(o, "forge-room-pieces", "forge-cable");
      case "outside": return isOutside(o);
      default: return false;
    }
  }
  parts(): Part[] {
    const { mood, close } = this.chosen, m = mood.setup, c = close.setup;
    this.furniture = insideOnly(this.forge.group);
    const stands = (what: Part) => { let any = false; this.each((o) => { any ||= o.visible && this.hides(what, o); }); return any; };
    return [
      ...(close.on ? ([!this.bare && c.grain && "grain", !this.bare && c.depth && "joints", !this.bare && c.relief && "relief", c.damage !== "off" && !this.lost && "damage", c.mirror !== "off" && "reflections"] as const) : []),
      ...(mood.on ? ([m.window !== "off" && "window-light", m.tube !== "off" && "tube-light", m.spot !== "off" && "spotlight", m.dust !== "off" && [m.window, m.tube, m.spot].some((q) => q !== "off") && "dust"] as const) : []),
      ...(["marks", "contact-shadows", "furniture", "small-pieces", "outside"] as const).filter(stands),
      ...(close.on ? (["close-up"] as const) : []), ...(mood.on ? (["evening"] as const) : []), "nothing" as const,
    ].filter((p): p is Part => !!p);
  }
  private closeFor(what: Away): CloseSetup | undefined {
    const s = this.close.setup;
    if (what === "grain") return { ...s, grain: false };
    if (what === "joints") return { ...s, depth: false };
    if (what === "relief") return { ...s, relief: false };
    if (what === "damage") return { ...s, damage: "off" };
    if (what === "reflections") return { ...s, mirror: "off" };
    return what === "close-up" ? closeNone : undefined;
  }
  /** The room's lamps stay turned down as they are: with them the light on all walls would be another picture, which is no cost of the effects. */
  private moodFor(what: Away): Setup | undefined {
    const s = this.mood.setup;
    if (what === "window-light") return { ...s, window: "off" };
    if (what === "tube-light") return { ...s, tube: "off" };
    if (what === "spotlight") return { ...s, spot: "off" };
    if (what === "dust") return { ...s, dust: "off" };
    return what === "evening" ? { ...s, window: "off", tube: "off", spot: "off", dust: "off", flicker: "steady" } : undefined;
  }
  away(what: Away) {
    const { contacts } = this.forge.blockout.coatings.shade;
    this.now = what;
    this.close.held = this.closeFor(what);
    this.mood.held = this.moodFor(what);
    if (this.masks.size) {
      for (const [o, mask] of this.masks) o.layers.mask = mask;
      this.masks.clear();
      // A shadow drawn in the meantime would lack what was away.
      this.forge.blockout.atmosphere.invalidate();
    }
    if (this.shade !== undefined) { contacts.amount.value = this.shade; this.shade = undefined; }
    if (this.sky) { if (this.scene.background === this.dark) this.scene.background = this.sky.was; this.sky = undefined; }
    if (what === "full") return;
    if (what === "nothing") { this.sky = { was: this.scene.background }; this.scene.background = this.dark; }
    this.each((o) => { if (this.hides(what, o)) { this.masks.set(o, o.layers.mask); o.layers.mask = 0; } });
    // The soft shade in corners belongs to it: a sum in the walls' own shader that a number switches off.
    if (what === "contact-shadows") { this.shade = contacts.amount.value; contacts.amount.value = 0; }
  }
  ready() {
    const { close, mood } = this, wanted = close.held ?? (close.on ? close.setup : closeNone);
    // It failed on the way: its turn would show a whole wall, and call that free.
    if ((this.lost || this.bare) && !this.without) return false;
    return (!close.room || close.room.ready(wanted)) && mood.inPlace;
  }
  inPlace() {
    let all = (this.now === "nothing") === (this.scene.background === this.dark);
    this.each((o) => { if (this.hides(this.now, o) !== (this.masks.has(o) && o.layers.mask === 0)) all = false; });
    return all;
  }
}
