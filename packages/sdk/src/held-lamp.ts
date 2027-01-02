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
 * **What somebody else holds can't be a nuisance.** Their light, their laser and the glow of both lenses change together at
 * most twice in any second, and the last thing said wins (`heard`): a light that flashes fast can harm. A lens has to
 * lie on its thing, and what glows may be no larger than it (`LENS_ROOM`): otherwise that lamp isn't there.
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
  /** World-owned prop carried by the viewer. Its key stays separate from the Bag. */
  readonly firstPerson?: boolean;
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
  hold(who: string, model: THREE.Object3D | null, options?: { firstPerson?: boolean }): void;
  /** Turn them on or off, at once: this visitor's own press, or a world for a body of its own. What the thing hasn't got stays off. */
  set(who: string, lit: Partial<Lit>): void;
  /** Somebody else said what is on of theirs. It shows at once, or as soon as `FLASH_MS` lets it (`update`), and then as they said it last. */
  heard(who: string, lit: Lit): void;
  /** Nothing of theirs shines or glows for this visitor, until it is taken back: then it is as they have it by now. */
  quiet(who: string, on: boolean): void;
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
/**
 * How long after any change of somebody else's lamps something of theirs may shine again, in milliseconds. Going dark is never
 * put off: so a change to something lit has a dark one after it at most, and no second holds more than two.
 */
export const FLASH_MS = 1000;
/** How far off its thing a lens, or its glow, may lie, in metres. */
export const LENS_ROOM = 0.05;
/** What somebody else said last, whether this visitor muted it, and when something of theirs last changed. */
interface TheirLamps {
  wish: Lit;
  quiet: boolean;
  changed: number;
}
interface OneLamp extends HeldLamp {
  on: boolean;
  part: THREE.Object3D;
  glow: THREE.Object3D | null;
  /** The other way round of how its lens is turned in the model at rest. */
  rest: THREE.Quaternion;
  /** Where in the model's own space the lens may be while something of the model moves it: a reload turns the thing, and no further than it is long. */
  room: THREE.Box3;
}

/** How a part is turned inside its model now. */
const lampTurnIn = (part: THREE.Object3D, model: THREE.Object3D, out: THREE.Quaternion): THREE.Quaternion => {
  out.identity();
  for (let o: THREE.Object3D | null = part; o && o !== model; o = o.parent) out.premultiply(o.quaternion);
  return out;
};
/** How each lens is turned at rest: as its model came to hand first, before anything of it had moved. */
const lampRests = new WeakMap<THREE.Object3D, THREE.Quaternion>();

/** The box of what is drawn of a thing, or of one part of it, in the model's own space. */
const lampBox = (model: THREE.Object3D, part: THREE.Object3D, leave: (o: THREE.Object3D) => boolean): THREE.Box3 => {
  const out = new THREE.Box3(), one = new THREE.Box3(), size = new THREE.Vector3(), back = model.matrixWorld.clone().invert(), at = new THREE.Matrix4();
  const look = (o: THREE.Object3D): void => {
    if (leave(o)) return;
    const { isMesh, geometry } = o as THREE.Mesh;
    if (isMesh && geometry?.attributes.position) {
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      one.copy(geometry.boundingBox!).applyMatrix4(at.multiplyMatrices(back, o.matrixWorld));
      // What has no size isn't seen, so it makes the thing no larger.
      if (one.getSize(size).length() > 1e-6) out.union(one);
    }
    for (const c of o.children) look(c);
  };
  look(part);
  return out;
};
/** A lens and its glow where they belong, or null: on the thing, and no larger. `room` is where a moment of the model's own may take the lens. */
const lensOn = (model: THREE.Object3D, name: string): { part: THREE.Object3D; glow: THREE.Object3D | null; room: THREE.Box3 } | null => {
  const part = model.getObjectByName(name);
  if (!part) return null;
  const glow = model.getObjectByName(name + LAMP_PARTS.lit) ?? null;
  const was = glow?.scale.clone();
  // As large as it is once it glows: its maker leaves it no size.
  glow?.scale.setScalar(1);
  model.updateWorldMatrix(true, true);
  const lit = [LAMP_PARTS.lamp, LAMP_PARTS.laser].map((n) => n + LAMP_PARTS.lit);
  const box = lampBox(model, model, (o) => lit.includes(o.name)), glows = glow ? lampBox(model, glow, () => false) : new THREE.Box3();
  // Nothing of it is drawn: its lens belongs where it is held.
  if (box.isEmpty()) box.expandByPoint(new THREE.Vector3());
  const long = Math.max(...box.getSize(new THREE.Vector3()).toArray());
  box.expandByScalar(LENS_ROOM);
  const at = model.worldToLocal(part.getWorldPosition(new THREE.Vector3())), m = part.matrixWorld.elements;
  const fits = box.containsPoint(at) && (glows.isEmpty() || box.containsBox(glows)) && Math.hypot(m[8]!, m[9]!, m[10]!) > 0;
  if (was) glow!.scale.copy(was), glow!.updateWorldMatrix(false, true);
  return fits ? { part, glow, room: box.expandByScalar(long) } : null;
};

/** Whether a model has a lamp or a laser of its own. */
export function lampsOn(model: THREE.Object3D | null): Lit {
  return { lamp: !!model && !!lensOn(model, LAMP_PARTS.lamp), laser: !!model && !!lensOn(model, LAMP_PARTS.laser) };
}

/** `lights`: this world, or something in it, makes the lamps' light. Left out, none of them is offered or turned on. */
export function createHeldLamps({ lights = false }: { lights?: boolean } = {}): HeldLamps {
  const lamps: OneLamp[] = [];
  const lasers: OneLamp[] = [];
  const told = new Set<() => void>();
  const lying = new Set<THREE.Object3D>();
  const where = new THREE.Vector3();
  const theirs = new Map<string, TheirLamps>();
  const changed = () => told.forEach((fn) => fn());
  const of = (list: OneLamp[], who: string) => list.find((one) => one.who === who);
  const place = (one: OneLamp): void => {
    one.part.updateWorldMatrix(true, false);
    const m = one.part.matrixWorld.elements;
    one.at.set(m[12]!, m[13]!, m[14]!);
    one.model.worldToLocal(where.copy(one.at));
    if (!one.room.containsPoint(where)) one.at.copy(one.model.localToWorld(one.room.clampPoint(where, where)));
    // No clip of the item's own makes its glow larger, nor lets it flash.
    if (one.glow) one.glow.scale.setScalar(one.on ? 1 : 0);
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
  const take = (list: OneLamp[], who: string, model: THREE.Object3D, name: string, firstPerson?: boolean): boolean => {
    const lens = lensOn(model, name);
    if (!lens) {
      // Not offered, and dark: what glows of it would be drawn all the same if its maker left it a size.
      model.getObjectByName(name + LAMP_PARTS.lit)?.scale.setScalar(0);
      return false;
    }
    const { part, glow, room } = lens;
    if (glow) (glow.visible = false), glow.scale.setScalar(0);
    let rest = lampRests.get(part);
    if (!rest) lampRests.set(part, (rest = lampTurnIn(part, model, new THREE.Quaternion()).invert()));
    const one: OneLamp = { who, own: who === "", firstPerson, on: false, at: new THREE.Vector3(), way: new THREE.Vector3(0, 0, -1), turned: new THREE.Quaternion(), model, part, glow, rest, room };
    if (one.own) list.unshift(one);
    else list.push(one);
    place(one);
    return true;
  };
  const litOf = (who: string): Lit => ({ lamp: !!of(lamps, who)?.on, laser: !!of(lasers, who)?.on });
  const ofTheirs = (who: string): TheirLamps => {
    let one = theirs.get(who);
    if (!one) theirs.set(who, (one = { wish: { lamp: false, laser: false }, quiet: false, changed: -Infinity }));
    return one;
  };
  /** Theirs as they said it last, if it may change now. */
  const catchUp = (who: string, one: TheirLamps): void => {
    const now = performance.now(), is = litOf(who);
    const lamp = !one.quiet && one.wish.lamp && !!of(lamps, who), laser = !one.quiet && one.wish.laser && !!of(lasers, who);
    if ((lamp === is.lamp && laser === is.laser) || ((lamp || laser) && now - one.changed < FLASH_MS)) return;
    turn(of(lamps, who), lamp);
    turn(of(lasers, who), laser);
    one.changed = now;
    changed();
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
    lit: litOf,
    hold(who, model, options) {
      // Taken out of their hand while it shone is a change as well: taken up again at once, it would flash.
      const said = theirs.get(who), was = litOf(who);
      if (said) said.wish = { lamp: false, laser: false };
      if (said && (was.lamp || was.laser)) said.changed = performance.now();
      const had = [lamps, lasers].map((list) => drop(list, who)).some(Boolean);
      const has = !!model && [lights && take(lamps, who, model, LAMP_PARTS.lamp, options?.firstPerson), take(lasers, who, model, LAMP_PARTS.laser, options?.firstPerson)].some(Boolean);
      if (had || has) changed();
    },
    set(who, lit) {
      if ([turn(of(lamps, who), lit.lamp), turn(of(lasers, who), lit.laser)].some(Boolean)) changed();
    },
    heard(who, lit) {
      const one = ofTheirs(who);
      one.wish = { lamp: !!lit.lamp, laser: !!lit.laser };
      catchUp(who, one);
    },
    quiet(who, on) {
      if ((theirs.get(who)?.quiet ?? false) === on) return;
      const one = ofTheirs(who);
      one.quiet = on;
      catchUp(who, one);
    },
    update() {
      for (const [who, one] of theirs) {
        catchUp(who, one);
        if (!one.quiet && !of(lamps, who) && !of(lasers, who) && performance.now() - one.changed > FLASH_MS) theirs.delete(who);
      }
      for (const one of lamps) place(one);
      for (const one of lasers) place(one);
    },
    onChange(fn) {
      told.add(fn);
      return () => void told.delete(fn);
    },
  };
}
