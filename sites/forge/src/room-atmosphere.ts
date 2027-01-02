// The guard room's evening: a failing bulb, a tube light over the desk, a spotlight behind leaves, and light falling in
// through the window, with dust in all of it. A demonstration in one tour stop (quest-stops.ts), to be looked at and
// timed. Each part has a switch, a cheaper version and off.
import * as T from "three";
import type { Blockout } from "./blockout.js";
import type { Workshop } from "./fx.js";
import { roomBeams, Beam, BeamLight, LIGHT_LAYER, type Quality } from "./beam.js";
import { boxTriangles, LightPool, type Triangles } from "./light-pool.js";
import { flickerLevel, LampLevels, sharedClock, type Comfort, type Flicker } from "./flicker.js";
import { maskTexture, type Mask } from "./light-masks.js";
import { bareBulb, spotCan } from "./small-lamps.js";

export type Setup = { lamps: "evening" | "built"; flicker: Flicker; typed: string; comfort: Comfort; tube: Quality; spot: Quality; mask: Mask; window: Quality; dust: Quality; /** How much one sees of the shafts in the air, percent. What they light and their dust stay as they are. */ shafts: number; /** Keeps the desk's own lamp lit while the tube's shine is off. For timing: a lamp that is turned up or down takes a second to settle, and costs the same either way. */ deskLamp: boolean };
export const evening: Readonly<Setup> = { lamps: "evening", flicker: "tube", typed: "mmamammmmammamamaaamammma", comfort: "gentle", tube: "full", spot: "full", mask: "leaves", window: "full", dust: "full", shafts: 25, deskLamp: false };
/** All of it in its cheaper kind: what a headset opens the room with. */
export const eveningCheaper: Readonly<Setup> = { ...evening, tube: "light", spot: "light", window: "light", dust: "light" };
/** The room as it is built, with none of this. */
export const plain: Readonly<Setup> = { ...evening, lamps: "built", flicker: "steady", tube: "off", spot: "off", window: "off", dust: "off" };

/** The inside of the guard room, metres. */
const ROOM = new T.Box3(new T.Vector3(2.8, .003, 4.3), new T.Vector3(7.2, 2.797, 7.7));
/** The lamp in the middle of the room, by where it hangs: the one that fails. The room shows nothing there, so it gets a bare bulb on its cord. */
const BULB_AT = new T.Vector3(4, 2.25, 6);
/** The long lamp over the desk: its middle, and from there to one end. */
const TUBE_AT = new T.Vector3(6.24, 2.735, 6.07), TUBE_HALF = new T.Vector3(0, 0, .55);
const SPOT_AT = new T.Vector3(4.75, 2.6, 6.75), SPOT_TO = new T.Vector3(5.8, 1.35, 4.3);
/** How much of their built brightness the room's lamps keep in the evening: the failing one, and the others. */
const MAIN = .3, DIM = .05;
/** With live shadows, how much light the failing one throws back from the walls. That part can't flicker there, so there is little of it. */
const FILL = .1;
/** With the new shadows the room's own lamp over the desk is the tube: a long bulb, with the desk and all else in its way. */
const TUBE = .28;
/** The failing lamp with them. Its light comes back from the walls in full there, so it needs less of its own. */
const BAKED = .15;
/** What the window throws on the floor. The new shadows leave the floor brighter, and twice as much on top would burn out. */
const PATCH = 2.6, PATCH_BAKED = 1.5;

/** The room's own shapes near a beam: fixed walls and furniture at rest. */
export function surfaces(b: Pick<Blockout, "roomGeometry">, models: { facets: (add: Parameters<Triangles>[0], physics?: boolean, area?: T.Box3) => void } | undefined, area: T.Box3): Triangles {
  return (add) => {
    const { parts, plans } = b.roomGeometry, at = new T.Box3();
    for (const p of parts) {
      if (p.sliding) continue;
      const m = plans[p.index]!.matrix;
      if (at.copy(p.box).applyMatrix4(m).intersectsBox(area)) boxTriangles(add, p.box, m);
    }
    const spot = [new T.Vector3(), new T.Vector3(), new T.Vector3()] as const;
    for (const { shapes, matrix } of plans) for (const { shape: { sides } } of shapes ?? []) for (const { rim } of sides) for (let i = 2; i < rim.length; i++) {
      [rim[0]!, rim[i - 1]!, rim[i]!].forEach((p, k) => spot[k]!.set(...p).applyMatrix4(matrix));
      add(...spot);
    }
    models?.facets(add, false, area);
  };
}

type Lit = { beam: Beam; pool: LightPool };
export class RoomAtmosphere {
  setup: Setup = { ...evening };
  readonly tube: Lit;
  readonly spot: Lit;
  readonly window: Lit;
  readonly bulb: ReturnType<typeof bareBulb>;
  private readonly can: ReturnType<typeof spotCan>;
  private readonly root = new T.Group();
  private readonly levels = new LampLevels();
  private readonly lamp?: T.SpotLight;
  private readonly rooms: Blockout["coatings"]["shade"]["rooms"];
  private readonly asBuilt?: { at: T.Vector3; to: T.Vector3; angle: number; penumbra: number };
  /** How bright the failing lamp is now, 1 as built. */
  level = 1;
  constructor(private readonly group: T.Object3D, private readonly b: Blockout, fx: Workshop) {
    this.root.name = "forge-atmosphere";
    const { mask } = (this.rooms = b.coatings.shade.rooms), blink = mask.blink;
    // What is baked of the failing lamp follows it too, and the light it throws back. Its own pattern (`rooms.flicker`) goes on top.
    mask.blink = (blocks, bright) => blink.call(mask, blocks, bright * this.level);
    this.unhook = () => { mask.blink = blink; };
    // The Forge's own light over the desk. It has a shadow, but shines from one point.
    this.lamp = fx.root.children.find((o): o is T.SpotLight => o instanceof T.SpotLight);
    if (this.lamp) this.asBuilt = { at: this.lamp.position.clone(), to: this.lamp.target.position.clone(), angle: this.lamp.angle, penumbra: this.lamp.penumbra };
    const all = surfaces(b, fx.models, ROOM.clone().expandByScalar(.02)), make = (light: BeamLight, power: number): Lit => ({ beam: new Beam(light), pool: new LightPool(light, "brighten", power, all) });
    this.tube = make(new BeamLight({ kind: "tube", from: TUBE_AT, along: new T.Vector3(0, -1, 0), half: TUBE_HALF, thick: .05, angle: .62, ends: .16, length: 2.75 },
      { color: 0xffdca6, air: 4.2, dust: 1.9, soft: .3, mask: "grille" }, ROOM), 1.9);
    const way = SPOT_TO.clone().sub(SPOT_AT);
    this.spot = make(new BeamLight({ kind: "cone", from: SPOT_AT, along: way, lens: .05, angle: .235, length: 3.6 },
      { color: 0xffd9a0, air: 3.8, dust: 1.6, soft: .6, mask: "leaves" }, ROOM), 1.9);
    // Evening light from the yard, in over the sill and down to the middle of the floor.
    this.window = make(new BeamLight({ kind: "shaft", from: new T.Vector3(5, 1.45, 7.69), along: new T.Vector3(-.2, -.6, -.78), across: new T.Vector3(.78, 0, 0), up: new T.Vector3(0, .24, 0), length: 3.4 },
      { color: 0xffb878, air: 3.8, dust: 1.6, soft: .3, mask: "bars" }, ROOM), PATCH);
    this.bulb = bareBulb(BULB_AT, ROOM.max.y, 0xffd9a0);
    this.can = spotCan(SPOT_AT, way, ROOM.max.y, 0xffe2b0);
    this.root.add(this.bulb.group, this.can.group);
    for (const { beam, pool } of [this.tube, this.spot, this.window]) this.root.add(beam.group, pool.mesh);
    group.add(this.root);
    roomBeams.set(group,[this.tube.beam,this.spot.beam,this.window.beam]);
  }
  private readonly unhook: () => void;
  private readonly built = new Map<{ power: number }, number>();
  /** Whether the lamps are drawn with the new shadows (room-mask.ts, room-near.ts): then they do more of the work here. */
  get baked() { return this.rooms.place.ready || (this.rooms.sharp && this.rooms.mask.ready); }
  /** False while a lamp was just turned up or down and its light on the walls is being put together again, about a second. */
  get settled() { return this.rooms.place.ready ? this.rooms.place.mood === this.mood : !this.rooms.sharp || this.rooms.mask.lighted; }
  /** Of the two finished pictures of the bunker's light, the one that the switches ask for. */
  private get mood() { return this.setup.lamps === "evening" ? "evening" : "built"; }
  private fetching = false;
  /** With the light finished ahead of time an evening is another picture. The one there is stays until the other has come, and then they change places between two frames. */
  private turn(place: Blockout["coatings"]["shade"]["rooms"]["place"]) {
    const { mood } = this;
    if (place.mood === mood || place.show(mood) || this.fetching) return;
    this.fetching = true;
    void import("./place-load.js").then(l => l.loadPlace("guard", mood)).then(file => { place.add(file); this.fetching = false; }, () => { setTimeout(() => { this.fetching = false; }, 5000); });
  }
  /**
   * The evening turns the room's lamps down in the drawing itself, so that the light they throw back from the walls goes
   * down with them. That is worked out once, beside the page. Flicker is quicker than that, and only touches the lamps.
   */
  private dim(evening: boolean, baked = false, tube = false) {
    this.b.roomPoints.forEach((p, i) => {
      const l = this.b.roomFixtures[i]!;
      if (!ROOM.containsPoint(p.position)) return;
      if (!this.built.has(l)) this.built.set(l, l.power);
      l.power = this.built.get(l)! * (!evening ? 1 : p.position.distanceTo(BULB_AT) < .3 ? (baked ? BAKED : FILL) : baked && tube && Math.hypot(p.position.x - TUBE_AT.x, p.position.z - TUBE_AT.z) < .5 ? TUBE : DIM);
    });
  }
  /** The desk's own light spreads as wide as a tube's does, from the tube's middle. What gives it its length is the tube's patch. */
  private widen(on: boolean) {
    const lamp = this.lamp, was = this.asBuilt;
    if (!lamp || !was) return;
    const angle = on ? 1.1 : was.angle;
    if (lamp.angle === angle) return;
    lamp.angle = angle; lamp.penumbra = on ? 1 : was.penumbra;
    lamp.position.copy(on ? TUBE_AT : was.at);
    lamp.target.position.copy(on ? this.below.set(TUBE_AT.x, 0, TUBE_AT.z) : was.to);
    lamp.shadow.needsUpdate = true;
  }
  private readonly below = new T.Vector3();
  private dimmed = "";
  /** Once a frame, after the Forge has set its lamps and before the picture. `still`: the visitor wants no motion. */
  frame(eye: T.Vector3, still = false, seconds = sharedClock()) {
    const s = this.setup, evening = s.lamps === "evening";
    const baked = this.baked, tube = s.tube !== "off", desk = tube || s.deskLamp, lamps = `${evening} ${baked} ${desk}`;
    const { place } = this.rooms;
    if (place.ready) this.turn(place);
    else if (this.dimmed !== lamps) { this.dimmed = lamps; this.dim(evening, baked, desk); }
    this.widen(tube && !baked);
    // From another room there is nothing of this to see, and nothing to pay.
    this.root.visible = ROOM.distanceToPoint(eye) < 9;
    this.level = still ? 1 : flickerLevel(s.flicker, seconds, s.comfort, s.typed);
    if (place.ready) place.level(BULB_AT, this.level);
    this.b.roomLamps.forEach((lamp, i) => {
      if (this.b.roomOwners[i]! >= 0 && lamp.position.distanceTo(BULB_AT) < .3) this.levels.set(lamp, this.level * (evening && !baked ? MAIN / FILL : 1));
    });
    // It shines from one point, so beside the tube's own soft shadows it would draw a second, hard one.
    if (this.lamp) this.levels.set(this.lamp, !evening ? 1 : baked ? 0 : .3);
    this.bulb.group.visible = evening || s.flicker !== "steady";
    this.bulb.set(this.level * (evening ? 1 : 1.3));
    this.can.group.visible = s.spot !== "off";
    const clock = still ? 0 : seconds % 3600, sway = this.spot.beam.light.uniforms.beamSway!.value as T.Vector2;
    this.spot.beam.light.uniforms.beamMask!.value = maskTexture(s.mask);
    sway.set(still ? 0 : .012 * Math.sin(clock * .7) + .008 * Math.sin(clock * 1.9), still ? 0 : .01 * Math.sin(clock * .53));
    for (const [{ beam, pool }, how] of [[this.tube, s.tube], [this.spot, s.spot], [this.window, s.window]] as const) {
      beam.set(how, how === "off" ? "off" : s.dust);
      pool.mesh.visible = how !== "off" && pool.triangles > 0 && !(baked && pool === this.tube.pool);
      if (pool === this.window.pool) pool.power = baked ? PATCH_BAKED : PATCH;
      if (how !== "off") beam.frame(eye, 1, clock, s.shafts / 100);
    }
  }
  /** The camera has to see the layer that beams are on. */
  static show(camera: T.Camera) { camera.layers.enable(LIGHT_LAYER); }
  dispose() {
    roomBeams.delete(this.group);
    this.unhook();
    if (this.rooms.place.ready) { this.rooms.place.show("built"); this.rooms.place.level(BULB_AT, 1); }
    else this.dim(false);
    this.widen(false);
    for (const { beam, pool } of [this.tube, this.spot, this.window]) { beam.dispose(); pool.dispose(); }
    this.bulb.dispose(); this.can.dispose();
    this.root.removeFromParent();
  }
}
