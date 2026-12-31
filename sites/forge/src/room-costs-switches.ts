declare const __x10Try: boolean;
// The guard room's switches for "What this room costs": each takes one part of the full room away and puts it back exactly.
// Shapes are hidden by their layers, which changes no shader and nothing about the rest. The effects go through their own
// stops, as their rows do. What stands for good in one draw with the room itself (the bunker's other rooms) can't go alone.
import * as T from "three";
import { Box3, Color, InstancedMesh, Matrix4, Object3D, Vector3, type Scene } from "three";
import { guardMap, type CostSpot } from "./x10-spots.js";
import type { Forge } from "./forge.js";
import { closeNone, type CloseSetup, type CloseStop } from "./close-room-stop.js";
import type { Setup } from "./room-atmosphere.js";
import type { AtmosphereStop } from "./room-atmosphere-stop.js";
import { type Away, type Part } from "./room-costs-plan.js";
import type { RoomOpening, Taken } from "./room-opening.js";
import { drawnLight, type LampLight } from "./room-shadow-test.js";
import { TerrainMesh } from "./visibility.js";

/** What a tour stop gives to be measured. Another stop brings its own. */
export interface CostRoom {
  /** The stop's own id, as BitPulse knows it. */ map: "guard" | "x10-desk" | "cabin" | "lantern";
  /** The parts that stand here now and can be taken away. */ parts(): Part[];
  /** Takes one part away, and puts back all that was away before. */ away(what: Away): void;
  /** Nothing is on its way any more. Cheap enough for every frame. */ ready(): boolean;
  /** Local explanation for a long wait. */ readonly waitingFor?: string;
  /** Everything stands as `away` left it, also what was built since. */ inPlace(): boolean;
  /** Whether all of it could be made here, and what is measured in one word. */ whole(): boolean; choices(): string;
  lamps(): LampLight;
  /** Which parts stand otherwise than in the room as it opens, each once. Missing where a stop can't tell. */ changed?(): Part[];
  /** Whether everything a row can change is as the test wants it. Missing where a stop can't tell. */ settings?(): Taken;
  /** On: the room as it opens, which is what all of the above speaks of, and nobody changes it by its rows. Off: as the visitor had it. */ lend(on: boolean): void;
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

export class GuardCosts implements CostRoom {
  readonly map = guardMap;
  declare private picture?:BarePicture;
  private now: Away = "full";
  private readonly masks = new Map<Object3D, number>();
  private shade: number | undefined;
  spot?: CostSpot;
  private mirror?: number;
  private heldMirror?: boolean;
  /** Behind nothing at all the sky's own color would fill both eyes, and the evening's is bright. */
  private readonly dark = new Color(0);
  private sky?: { was: Scene["background"] };
  private furniture = new Set<string>();
  /** The run on its way began without the wall damage, or without the walls' own detail. */
  private without = false;
  constructor(private readonly forge: Pick<Forge, "group" | "blockout"> & Partial<Pick<Forge, "surroundings" | "settling" | "roomView">>, private readonly scene: Scene, private readonly mood: AtmosphereStop, private readonly close: CloseStop, private readonly opening: Pick<RoomOpening, "lend" | "stands" | "word">) {}
  /** The wall damage belongs here and couldn't be made: without it the walls are another picture. */
  private get lost() { const { room, comes } = this.close; return comes.damage !== "off" && !!room?.why && !room.damage; }
  /** The same for the fine grain, the holes and their shade. */
  private get bare() { return !!this.close.room?.bare; }
  choices() { return JSON.stringify([this.mood.comes, this.close.comes, ...(this.lost ? ["no damage"] : []), ...(this.bare ? ["no fine grain"] : [])]); }
  whole() { return !this.lost && !this.bare; }
  /** A run always begins with the room as it opens. What is left is what this device couldn't make. */
  changed(): Part[] { return [...(this.bare ? (["grain", "joints", "relief"] as const) : []), ...(this.lost ? (["damage"] as const) : [])]; }
  settings() { return this.opening.word; }
  lamps() { return drawnLight(this.forge.blockout.coatings.shade.rooms); }
  lend(on: boolean) {
    if (typeof __x10Try !== "undefined" && __x10Try && !on) { this.picture?.dispose(); this.picture=undefined; }
    this.opening.lend(on);
    this.mood.lent = on;
    this.without = on && !this.whole();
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
      case "water": return named(o, "forge-water", "forge-sea", "forge-ocean");
      case "plants": return o.userData.formKey !== undefined;
      case "land": return o instanceof TerrainMesh || o.name.startsWith("chunk ") || o.name.startsWith("forge-terrain");
      case "outside": return isOutside(o);
      default: return false;
    }
  }
  parts(): Part[] {
    const m = this.mood.comes, c = this.close.comes;
    const spot = this.spot;
    // These change the renderer and have no matching object layers.
    if (typeof __x10Try !== "undefined" && __x10Try && spot?.id==="control" && spot.parts[0]==="plain") return [...spot.parts];
    const here = spot && spot.id !== "desk" && spot.parts.includes("furniture")
      ? new Box3().setFromCenterAndSize(new Vector3(spot.x, spot.y + 1.4, spot.z), new Vector3(7, 3, 7)) : INSIDE;
    this.furniture = insideOnly(this.forge.group, here);
    const stands = (what: Part) => { let any = false; this.each((o) => { any ||= o.visible && this.hides(what, o); }); return any; };
    if (spot) return spot.parts.filter(p => {
      if (p === "reflections") return stands("water") && this.forge.blockout.water.reflectionAmount > 0;
      return p === "close-up" || p === "evening" || stands(p);
    });
    return [
      ...([!this.bare && c.grain && "grain", !this.bare && c.depth && "joints", !this.bare && c.relief && "relief", c.damage !== "off" && !this.lost && "damage", c.mirror !== "off" && "reflections"] as const),
      ...([m.window !== "off" && "window-light", m.tube !== "off" && "tube-light", m.spot !== "off" && "spotlight", m.dust !== "off" && [m.window, m.tube, m.spot].some((q) => q !== "off") && "dust"] as const),
      ...(["marks", "contact-shadows", "furniture", "small-pieces", "outside"] as const).filter(stands),
      "close-up" as const, "evening" as const, "nothing" as const,
    ].filter((p) => p !== false);
  }
  private closeFor(what: Away): CloseSetup | undefined {
    const s = this.close.setup;
    if (what === "grain") return { ...s, grain: false };
    if (what === "joints") return { ...s, depth: false };
    if (what === "relief") return { ...s, relief: false };
    if (what === "damage") return { ...s, damage: "off" };
    if (what === "reflections" && !this.spot) return { ...s, mirror: "off" };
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
    if (typeof __x10Try !== "undefined" && __x10Try) {
      if(this.spot?.id==="control" && (this.spot.parts[0]==="plain" || what==="plain" || what==="side-pictures"))
        this.picture??=new BarePicture(this.forge as Forge,this.scene);
      this.picture?.away(what);
    }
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
    const water = this.forge.blockout.water, bank = this.forge.surroundings;
    if (bank && this.heldMirror !== undefined) { bank.holdMirror = this.heldMirror; this.heldMirror = undefined; }
    if (bank && this.spot && (what === "water" || what === "reflections" || what === "outside" || what === "nothing")) {
      this.heldMirror = bank.holdMirror;
      bank.holdMirror = true;
    }
    if (this.mirror !== undefined) { water.reflectionAmount = this.mirror; this.mirror = undefined; }
    if (this.spot && what === "reflections") { this.mirror = water.reflectionAmount; water.reflectionAmount = 0; }
    if (this.shade !== undefined) { contacts.amount.value = this.shade; this.shade = undefined; }
    if (this.sky) { if (this.scene.background === this.dark) this.scene.background = this.sky.was; this.sky = undefined; }
    if (what === "full") return;
    if (what === "nothing") { this.sky = { was: this.scene.background }; this.scene.background = this.dark; }
    this.each((o) => { if (this.hides(what, o)) { this.masks.set(o, o.layers.mask); o.layers.mask = 0; } });
    // The soft shade in corners belongs to it: a sum in the walls' own shader that a number switches off.
    if (what === "contact-shadows") { this.shade = contacts.amount.value; contacts.amount.value = 0; }
  }
  ready() { return !this.waitingFor; }
  get waitingFor(): string {
    const { close, mood } = this, wanted = close.held ?? (close.on ? close.setup : closeNone);
    // It failed on the way: its turn would show a whole wall, and call that free.
    if ((this.lost || this.bare) && !this.without) return "wall detail was unavailable";
    if (this.spot) {
      const { blockout: b, settling, surroundings } = this.forge, { shade, fine } = b.coatings;
      if (!close.room || !shade.rooms.place.ready || shade.rooms.place.risen() < 1) return "the room light wasn't ready";
      if (settling || b.settling) return "land or walls were changing";
      // The first compact water mesh draws once to warm its buffers, even in
      // a dry room. Finish preparing it before the bare comparison counts.
      if (typeof __x10Try !== "undefined" && __x10Try && this.now === "walls-once" &&
          this.forge.roomView?.preparing) return "water geometry was still loading";
      if (fine?.preparing || shade.programs.preparing) return "surface detail was loading";
      if (b.planting.changing) return "plants were changing";
      if (surroundings?.showing && surroundings.busy) return "an outdoor reflection was loading";
      if (surroundings?.showing && this.spot.id === "flooded" && !surroundings.holdMirror && !surroundings.mirrorReady)
        return "waiting for the water reflection";
    }
    if (close.room && !close.room.ready(wanted)) return "room detail or reflections weren't ready";
    return mood.inPlace ? "" : "the lighting was changing";
  }
  inPlace() {
    if (this.mirror !== undefined && this.forge.blockout.water.reflectionAmount !== 0) return false;
    let all = this.opening.stands() && (this.now === "nothing") === (this.scene.background === this.dark);
    this.each((o) => { if (this.hides(this.now, o) !== (this.masks.has(o) && o.layers.mask === 0)) all = false; });
    return all;
  }
}

// Only the X10 build uses these temporary switches. Keep the scene graph,
// render lists, material callbacks, layers and all simulation clocks intact.
class BarePicture {
  private gray?: T.MeshBasicMaterial;
  private undo: (() => void)[] = [];
  constructor(private readonly forge: Forge, private readonly scene: T.Scene) {}

  private replace<O extends object,K extends keyof O>(owner:O, key:K, value:O[K]){
    const old=Object.getOwnPropertyDescriptor(owner,key);
    owner[key]=value;
    this.undo.push(()=>{ if(old)Object.defineProperty(owner,key,old); else delete owner[key]; });
  }
  private restore(){
    while(this.undo.length)this.undo.pop()!();
  }
  dispose(){
    this.restore();
    this.gray?.dispose();
    this.gray=undefined;
  }
  away(name:Away){
    this.restore();
    const f=this.forge, r=f["renderer"];
    try{
      if(f.roomView)this.replace(f.roomView,"wallsOnce",name==="walls-once");
      if(name!=="plain" && name!=="side-pictures")return;
      if(!r)throw Error("The room has no renderer.");
      if(name==="plain"){
        // Change only the final eye submission. Scene.overrideMaterial would
        // also replace glass, shadows and the materials used to trim geometry.
        const gray=this.gray??=new T.MeshBasicMaterial({color:0x888888,fog:false,toneMapped:false});
        const direct=r.renderBufferDirect;
        this.replace(r,"renderBufferDirect",(camera,scene,g,m,o,group)=>{
          const main=r.xr.isPresenting ? r.xr.enabled && r.xr.getCamera().cameras.some(eye=>eye===camera) : !r.getRenderTarget();
          if(main && scene===this.scene && o instanceof T.Mesh && !m.transparent && m.colorWrite && !(m instanceof T.ShadowMaterial)){
            gray.side=m.side;
            gray.depthTest=m.depthTest;
            gray.depthWrite=m.depthWrite;
            gray.depthFunc=m.depthFunc;
            gray.polygonOffset=m.polygonOffset;
            gray.polygonOffsetFactor=m.polygonOffsetFactor;
            gray.polygonOffsetUnits=m.polygonOffsetUnits;
            m=gray;
          }
          return direct.call(r,camera,scene,g,m,o,group);
        });
        return;
      }
      // Stop producers before they advance their target, clear it, swap
      // buffers or consume a dirty flag. Eye draws still read the last map.
      const b=f.blockout, shade=b.coatings.shade, sky=b.atmosphere;
      const sheet=sky["clouds"]?.air["sheet"];
      if(sheet)this.replace(sheet,"step",()=>sheet["read"].texture);
      this.replace(sky.rain,"update",()=>{});
      if(b.water.ripples)this.replace(b.water.ripples,"frame",()=>{});
      this.replace(shade.rooms,"sharpen",()=>{});
      this.replace(shade.probes,"render",()=>{});
      this.replace(f.fx,"roomCapture",()=>{});
      this.replace(f.fx.probe,"step",()=>{});
      if(f.surroundings)this.replace(f.surroundings,"step",()=>{});
      this.replace(r.shadowMap,"render",()=>{});
    }catch(e){this.restore();throw e;}
  }
}
