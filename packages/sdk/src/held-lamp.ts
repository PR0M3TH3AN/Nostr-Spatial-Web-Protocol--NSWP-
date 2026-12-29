/**
 * The lamp and the laser on a thing in someone's hand: which held things have one, whether it is on, and where it is and
 * which way it points in each picture. Nothing here lights or draws anything: whoever makes the light (a world, the
 * Forge) reads it from here, and the laser's dot and beam are the kit's own.
 *
 *   for (const lamp of lamps.lamps) if (lamp.on) shine(lamp.at, lamp.way);   // each picture, after the kit's update
 *
 * **What makes a lamp a lamp** is the name of a part of the item's own model, so nothing has to be said beside it: a
 * node named `flashlight` or `laser`, its origin in the middle of its lens and its front (−z, as a model's is) the way
 * it shines. A node beside it named `flashlight-lit` or `laser-lit` is the lens as it glows: its maker makes it no size
 * at all, so that a kit that knows nothing of this shows the lens dark, and it is shown while the thing is on.
 *
 * **A lamp counts only where something makes its light.** A list made without `lights` has no lamps in it, so nobody is
 * offered a flashlight that lights nothing: its key, its row and its buttons are as with a thing that has none. The
 * laser is always there.
 *
 * The list is the same one all the time, and so are the things in it: nothing is made for a picture. `at` and `way` are
 * written over each time; keep a copy if you keep them.
 */
import type { Lit } from "@nswp/core";
import * as THREE from "three";

export type { Lit };

/** The parts of a model this looks for, by name. */
export const LAMP_PARTS = { lamp: "flashlight", laser: "laser", lit: "-lit" } as const;

/** The keys of the two at a desk, while the thing in hand has one; F goes on using things with anything else in hand, and E does with a lamp. */
export const LAMP_KEYS = { lamp: "KeyF", laser: "KeyT" } as const;
/** What the one button for them says: "Light: on", "Laser: on", "Both: on", and with nothing on the first it would turn on, "Light: off". */
export const litWords = (lit: Lit, has: Lit): string =>
  lit.lamp || lit.laser ? `${lit.lamp && lit.laser ? "Both" : lit.lamp ? "Light" : "Laser"}: on` : `${has.lamp ? "Light" : "Laser"}: off`;

/** One lamp, or one laser, on something held. */
export interface HeldLamp {
  /** Who holds it: "" for this visitor, someone's key, or the id of a world's own body. */
  readonly who: string;
  /** This visitor's own. */
  readonly own: boolean;
  readonly on: boolean;
  /** The middle of its lens, in the world, in metres. */
  readonly at: THREE.Vector3;
  /** The way it shines, in the world: one metre long. */
  readonly way: THREE.Vector3;
  /**
   * How far a moment of the model's own (a reload) has turned its lens inside the model, from where it is at rest, in the
   * model's own space: no turn at all while nothing plays.
   */
  readonly turned: THREE.Quaternion;
  /** What is drawn of the thing it is on: not for its own light to fall on, nor to throw a shadow in it. */
  readonly model: THREE.Object3D;
}
/** What the front hand's trigger and a phone's one button go round: the lamp, the laser, both, off. */
export function nextLit(now: Lit, has: Lit): Lit {
  const round = [
    { lamp: true, laser: false },
    { lamp: false, laser: true },
    { lamp: true, laser: true },
    { lamp: false, laser: false },
  ].filter((lit) => (has.lamp || !lit.lamp) && (has.laser || !lit.laser));
  return round[(round.findIndex((lit) => lit.lamp === now.lamp && lit.laser === now.laser) + 1) % round.length]!;
}
export interface HeldLamps {
  /** Every lamp in a hand here, on or off; this visitor's own first. The same list each time. */
  readonly lamps: readonly HeldLamp[];
  /** Every laser, as the lamps. */
  readonly lasers: readonly HeldLamp[];
  /** What a person's thing has: what a button may offer them. */
  has(who: string): Lit;
  /** What of it is on. */
  lit(who: string): Lit;
  /** Someone has this in hand now, by what is drawn of it; null, nothing. What was on for them is forgotten with it. */
  hold(who: string, model: THREE.Object3D | null): void;
  /** Turn them on or off. What the thing hasn't got stays off. */
  set(who: string, lit: Partial<Lit>): void;
  /** Where each is now: once a picture, when everything held has its place. */
  update(): void;
  /**
   * Whether this visitor's lamp shows its light the moment it is turned on. Making a light ready takes a moment (lit-ready.ts), and whoever
   * makes it says here how far that is; until then a press leaves the lamp on, and its light comes by itself.
   */
  ready: boolean;
  /** A thing lies here for the taking, as it is drawn there, or no longer does: where it has a lamp, its light can be made ready beforehand. */
  awaits(model: THREE.Object3D, there: boolean): void;
  /** Whether one of those is a few steps from here. */
  nearby(from: THREE.Vector3): boolean;
  /** Told when one is taken, put away, turned on or turned off: to make a light ready, or to put it away. */
  onChange(fn: () => void): () => void;
}

/** How near, in metres, a lamp that lies for the taking is made ready. */
const LAMP_NEAR = 8;
interface OneLamp extends HeldLamp {
  on: boolean;
  part: THREE.Object3D;
  glow: THREE.Object3D | null;
  /** The other way round of how its lens is turned in the model at rest. */
  rest: THREE.Quaternion;
}

/** How a part is turned inside its model now. */
const lampTurnIn = (part: THREE.Object3D, model: THREE.Object3D, out: THREE.Quaternion): THREE.Quaternion => {
  out.identity();
  for (let o: THREE.Object3D | null = part; o && o !== model; o = o.parent) out.premultiply(o.quaternion);
  return out;
};
/** How each lens is turned at rest: as its model came to hand first, before anything of it had moved. */
const lampRests = new WeakMap<THREE.Object3D, THREE.Quaternion>();

/** Whether a model has a lamp or a laser of its own. */
export function lampsOn(model: THREE.Object3D | null): Lit {
  return { lamp: !!model?.getObjectByName(LAMP_PARTS.lamp), laser: !!model?.getObjectByName(LAMP_PARTS.laser) };
}

/** `lights`: this world, or something in it, makes the lamps' light. Left out, none of them is offered or turned on. */
export function createHeldLamps({ lights = false }: { lights?: boolean } = {}): HeldLamps {
  const lamps: OneLamp[] = [];
  const lasers: OneLamp[] = [];
  const told = new Set<() => void>();
  const lying = new Set<THREE.Object3D>();
  const where = new THREE.Vector3();
  const changed = () => told.forEach((fn) => fn());
  const of = (list: OneLamp[], who: string) => list.find((one) => one.who === who);
  const place = (one: OneLamp): void => {
    one.part.updateWorldMatrix(true, false);
    const m = one.part.matrixWorld.elements;
    one.at.set(m[12]!, m[13]!, m[14]!);
    one.way.set(-m[8]!, -m[9]!, -m[10]!).normalize();
    lampTurnIn(one.part, one.model, one.turned).multiply(one.rest);
  };
  const turn = (one: OneLamp | undefined, on: boolean | undefined): boolean => {
    if (!one || on === undefined || one.on === on) return false;
    one.on = on;
    if (one.glow) one.glow.scale.setScalar((one.glow.visible = on) ? 1 : 0);
    return true;
  };
  const drop = (list: OneLamp[], who: string): boolean => {
    const at = list.findIndex((one) => one.who === who);
    if (at < 0) return false;
    // The model may be drawn again for somebody else: it is left as its maker made it.
    turn(list[at], false);
    list.splice(at, 1);
    return true;
  };
  const take = (list: OneLamp[], who: string, model: THREE.Object3D, name: string): boolean => {
    const part = model.getObjectByName(name);
    if (!part) return false;
    const glow = model.getObjectByName(name + LAMP_PARTS.lit) ?? null;
    if (glow) (glow.visible = false), glow.scale.setScalar(0);
    let rest = lampRests.get(part);
    if (!rest) lampRests.set(part, (rest = lampTurnIn(part, model, new THREE.Quaternion()).invert()));
    const one: OneLamp = { who, own: who === "", on: false, at: new THREE.Vector3(), way: new THREE.Vector3(0, 0, -1), turned: new THREE.Quaternion(), model, part, glow, rest };
    if (one.own) list.unshift(one);
    else list.push(one);
    place(one);
    return true;
  };
  return {
    lamps,
    lasers,
    ready: true,
    awaits(model, there) {
      if (there && lights && lampsOn(model).lamp) lying.add(model);
      else lying.delete(model);
    },
    nearby(from) {
      for (const model of lying) if (where.setFromMatrixPosition(model.matrixWorld).distanceTo(from) < LAMP_NEAR) return true;
      return false;
    },
    has: (who) => ({ lamp: !!of(lamps, who), laser: !!of(lasers, who) }),
    lit: (who) => ({ lamp: !!of(lamps, who)?.on, laser: !!of(lasers, who)?.on }),
    hold(who, model) {
      const had = [lamps, lasers].map((list) => drop(list, who)).some(Boolean);
      const has = !!model && [lights && take(lamps, who, model, LAMP_PARTS.lamp), take(lasers, who, model, LAMP_PARTS.laser)].some(Boolean);
      if (had || has) changed();
    },
    set(who, lit) {
      if ([turn(of(lamps, who), lit.lamp), turn(of(lasers, who), lit.laser)].some(Boolean)) changed();
    },
    update() {
      for (const one of lamps) place(one);
      for (const one of lasers) place(one);
    },
    onChange(fn) {
      told.add(fn);
      return () => void told.delete(fn);
    },
  };
}
