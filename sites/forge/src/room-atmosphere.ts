// The guard room's evening: a failing lamp, a dusty spotlight behind leaves, and light falling in through the window.
// A demonstration in one tour stop (quest-stops.ts), to be looked at and timed. Each part has a switch, a cheaper version and off.
import * as T from "three";
import type { Blockout } from "./blockout.js";
import type { Workshop } from "./fx.js";
import { bareBulb, type BareBulb } from "./bare-bulb.js";
import { Beam, BeamLight, LIGHT_LAYER, type Quality } from "./beam.js";
import { boxTriangles, LightPool, type Triangles } from "./light-pool.js";
import { flickerLevel, LampLevels, sharedClock, type Comfort, type Flicker } from "./flicker.js";
import { maskTexture, type Mask } from "./light-masks.js";

export type Setup = { lamps: "evening" | "built"; flicker: Flicker; typed: string; comfort: Comfort; spot: Quality; mask: Mask; window: Quality; dust: Quality };
export const evening: Readonly<Setup> = { lamps: "evening", flicker: "tube", typed: "mmamammmmammamamaaamammma", comfort: "gentle", spot: "full", mask: "leaves", window: "full", dust: "full" };
/** The room as it is built, with none of this. */
export const plain: Readonly<Setup> = { ...evening, lamps: "built", flicker: "steady", spot: "off", window: "off", dust: "off" };

/** Where things are in the guard room, metres. Its inside runs from the floor to the lining under the roof. */
const ROOM = new T.Box3(new T.Vector3(2.8, .003, 4.3), new T.Vector3(7.2, 2.698, 7.7));
/** The lamp in the middle of the room, by where it hangs: the one that fails. The room shows nothing there, so it gets a bare bulb on its cord. */
const BULB_AT = new T.Vector3(4, 2.25, 6);
/** Half the spotlight's angle, radians. */
const SPOT = .42;
/** How much of their built brightness the room's lamps keep in the evening: the failing one, and the others. */
const MAIN = .55, DIM = .05;
/** And how much light the failing one throws back from the walls. That part can't flicker yet, so there is little of it. */
const FILL = .14;

/** The room's own shapes near a beam: fixed walls and furniture at rest. */
export function surfaces(b: Pick<Blockout, "roomGeometry">, models: { facets: (add: Parameters<Triangles>[0], physics?: boolean, area?: T.Box3) => void } | undefined, area: T.Box3): Triangles {
  return (add) => {
    const { parts, plans } = b.roomGeometry, at = new T.Box3();
    for (const p of parts) {
      if (p.sliding) continue;
      const m = plans[p.index]!.matrix;
      if (at.copy(p.box).applyMatrix4(m).intersectsBox(area)) boxTriangles(add, p.box, m);
    }
    models?.facets(add, false, area);
  };
}

export class RoomAtmosphere {
  setup: Setup = { ...evening };
  readonly spot: Beam;
  readonly window: Beam;
  readonly leaves: LightPool;
  readonly patch: LightPool;
  readonly bulb: BareBulb;
  private readonly root = new T.Group();
  private readonly levels = new LampLevels();
  private readonly lamp?: T.SpotLight;
  private asBuilt?: [angle: number, penumbra: number];
  /** How bright the failing lamp is now, 1 as built. */
  level = 1;
  constructor(private readonly group: T.Object3D, private readonly b: Blockout, fx: Workshop) {
    this.root.name = "forge-atmosphere";
    // The Forge's own spotlight over the desk, which already has a shadow: what is new is what one sees of it in the air.
    this.lamp = fx.root.children.find((o): o is T.SpotLight => o instanceof T.SpotLight);
    const from = this.lamp?.position.clone() ?? new T.Vector3(6.02, 2.65, 6.26);
    if (this.lamp) this.asBuilt = [this.lamp.angle, this.lamp.penumbra];
    const spot = new BeamLight({ kind: "cone", from, along: new T.Vector3(0, -1, 0), lens: .07, angle: SPOT, length: 2.75 },
      { color: 0xffe2b0, air: 5, dust: 1.5, soft: .7, mask: "leaves" }, ROOM);
    // Evening light from the yard, in over the sill and down to the middle of the floor.
    const shaft = new BeamLight({ kind: "shaft", from: new T.Vector3(5, 1.45, 7.69), along: new T.Vector3(-.2, -.6, -.78), across: new T.Vector3(.78, 0, 0), up: new T.Vector3(0, .24, 0), length: 3.4 },
      { color: 0xffc6a0, air: 3, dust: 1.3, soft: .3, mask: "bars" }, ROOM);
    this.spot = new Beam(spot);
    this.window = new Beam(shaft);
    const all = surfaces(b, fx.models, ROOM);
    this.leaves = new LightPool(spot, "mask", .72, all);
    this.patch = new LightPool(shaft, "brighten", .62, all);
    this.bulb = bareBulb(BULB_AT, ROOM.max.y, 0xffe2b0);
    this.root.add(this.bulb.group, this.spot.group, this.window.group, this.leaves.mesh, this.patch.mesh);
    group.add(this.root);
  }
  private readonly built = new Map<{ power: number }, number>();
  /**
   * The evening turns the room's lamps down in the drawing itself, so that the light they throw back from the walls goes
   * down with them. That is worked out once, beside the page. Flicker is quicker than that, and only touches the lamps.
   */
  private dim(evening: boolean) {
    this.b.roomPoints.forEach((p, i) => {
      const l = this.b.roomFixtures[i]!;
      if (!ROOM.containsPoint(p.position)) return;
      if (!this.built.has(l)) this.built.set(l, l.power);
      l.power = this.built.get(l)! * (evening ? (p.position.distanceTo(BULB_AT) < .3 ? FILL : DIM) : 1);
    });
  }
  /** The light on the desk is as wide as the beam one sees above it. */
  private narrow(on: boolean) {
    const lamp = this.lamp, built = this.asBuilt;
    if (!lamp || !built) return;
    const [angle, penumbra] = on ? [SPOT, .7] : built;
    if (lamp.angle === angle) return;
    lamp.angle = angle; lamp.penumbra = penumbra; lamp.shadow.needsUpdate = true;
  }
  private dimmed?: boolean;
  /** Once a frame, after the Forge has set its lamps and before the picture. `still`: the visitor wants no motion. */
  frame(eye: T.Vector3, still = false, seconds = sharedClock()) {
    const s = this.setup, evening = s.lamps === "evening";
    if (this.dimmed !== evening) this.dim((this.dimmed = evening));
    this.narrow(s.spot !== "off");
    // From another room there is nothing of this to see, and nothing to pay.
    this.root.visible = ROOM.distanceToPoint(eye) < 9;
    this.level = still ? 1 : flickerLevel(s.flicker, seconds, s.comfort, s.typed);
    this.b.roomLamps.forEach((lamp, i) => {
      if (this.b.roomOwners[i]! >= 0 && lamp.position.distanceTo(BULB_AT) < .3) this.levels.set(lamp, this.level * (evening ? MAIN / FILL : 1));
    });
    this.bulb.group.visible = evening || s.flicker !== "steady";
    this.bulb.set(this.level * (evening ? 1 : 1.3));
    this.spot.set(s.spot, s.spot === "off" ? "off" : s.dust);
    this.window.set(s.window, s.window === "off" ? "off" : s.dust);
    this.leaves.mesh.visible = s.spot !== "off" && s.mask !== "none" && this.leaves.triangles > 0;
    this.patch.mesh.visible = s.window !== "off" && this.patch.triangles > 0;
    const clock = still ? 0 : seconds % 3600;
    this.spot.light.uniforms.beamMask!.value = maskTexture(s.mask);
    this.spot.light.uniforms.beamSway!.value.set(still ? 0 : .012 * Math.sin(clock * .7) + .008 * Math.sin(clock * 1.9), still ? 0 : .01 * Math.sin(clock * .53));
    this.spot.frame(eye, this.lamp?.intensity === 0 ? 0 : 1, clock);
    this.window.frame(eye, 1, clock);
  }
  /** The camera has to see the layer that beams are on. */
  static show(camera: T.Camera) { camera.layers.enable(LIGHT_LAYER); }
  dispose() {
    this.dim(false);
    this.narrow(false);
    this.spot.dispose(); this.window.dispose(); this.leaves.dispose(); this.patch.dispose(); this.bulb.dispose();
    this.root.removeFromParent();
  }
}
