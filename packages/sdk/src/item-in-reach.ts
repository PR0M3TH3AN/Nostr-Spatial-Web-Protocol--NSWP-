/**
 * One item a visitor followed a link to see, stood near where they arrive (protocol/02-doors.md, "A door to one thing";
 * `Arrival.item`): on a plinth of the kit's, a step ahead and to one side, with a card that says what its own signed note
 * says. It is drawn for this visitor alone, and for this arrival. Anyone can write such a link, so standing it does
 * nothing else: nothing is bought, signed, equipped, held or bagged, and no script of the item's runs. What happens on a
 * press is the page's to say, and is the visitor's own doing.
 *
 *   const shown = await itemInReach({ item: arrival.item, items, takes, blocked, at, yaw, canStand, canSee, accent, … });
 *   if (shown.ok) scene.add(shown.group); else controls.say(shown.said);
 *
 * Where the place doesn't take it, the visitor has items off, they blocked its maker, no note of it is found, its model
 * can't be drawn or there is no clear floor for it, there is one quiet line and the visit is as any other.
 */
import { itemCoordinate, type Item, type PlayingWay } from "@nswp/core";
import * as THREE from "three";
import { showsItems } from "./item-store.js";
import type { Items } from "./items.js";
import { MeshBuilder } from "./mesh.js";
import { addPlinth } from "./models.js";
import type { Footprint } from "./solids.js";

/** How it is taken, as each way of playing presses it. */
export const TAKE_IT: Readonly<Record<PlayingWay, string>> = {
  headset: "Point at it and pull the trigger to take it.",
  intense: "Click it to take it.",
  casual: "Click it to take it.",
  touch: "Tap it to take it.",
};

/** The one line for an item that isn't shown, whatever the reason: it says nothing of whose choice that was. */
export const NOT_SHOWN = "The item you came to see isn't shown here.";

/**
 * Where it may stand: degrees to the left of the way they face as they arrive, and metres ahead. A step or two away and
 * to a side, the right first (a welcome hangs ahead and a little to the left), never across the way straight ahead.
 */
export const REACH_SPOTS: readonly (readonly [degrees: number, metres: number])[] = [
  [-28, 1.9],
  [28, 1.9],
  [-40, 1.9],
  [40, 1.9],
  [-28, 2.5],
  [28, 2.5],
  [-52, 1.8],
  [52, 1.8],
  [-24, 3.2],
  [24, 3.2],
  // For a view this narrow and no wider: a phone held upright sees about 18 degrees to each side.
  [-12, 3.2],
  [12, 3.2],
  [-11, 3.8],
  [11, 3.8],
];

/** How wide what stands there is, from its middle, in metres: a plinth and what is on it, all of which is to be in view. */
const REACH_HALF_WIDE = 0.3;

/** The floor its plinth needs clear round its middle, and the room it keeps from the doors, in metres. */
export const REACH_ROOM = { floor: 0.55, fromDoors: 1.8 } as const;

/** An item taller or wider than this stands on the floor, not on a plinth. */
const ON_A_PLINTH = 0.9;
/** The plinth's top. */
const PLINTH_TOP = 1;
const RAD = Math.PI / 180;

export interface ReachSpotOptions {
  /** Where they arrive, on the floor (x, z), and the way they face, in degrees (an entry point's `yaw`). */
  at: readonly [number, number];
  yaw: number;
  canStand(x: number, z: number): boolean;
  /** Whether the view across (x, z) is open (the main door's `canSee`). Left out, `canStand`. */
  canSee?(x: number, z: number): boolean;
  /** Where the doors stand (x, z). */
  doors?: readonly (readonly [number, number])[];
  /** How far to a side their view reaches as they arrive, in degrees (`halfViewOf`). Spots in it are tried before any that isn't. */
  halfView?: number;
}

/** How far to a side a camera sees, in degrees: from its up-and-down field and the shape of the screen. */
export const halfViewOf = (camera: { fov: number; aspect: number }): number => Math.atan(Math.tan((camera.fov * RAD) / 2) * camera.aspect) / RAD;

/** What a card keeps from the edge of the view, in metres where it hangs. */
const CARD_FROM_EDGE = 0.06;

/**
 * How far towards the middle of the view a card `wide` metres across is moved to be all in view as they arrive, in
 * metres; 0 where it is already. It hangs over a thing `far` metres off and `deg` degrees to a side, and stays over it:
 * in a view too narrow for both, its outer edge stops just past the thing.
 */
export function cardInward(deg: number, far: number, wide: number, halfView: number): number {
  const [a, t] = [Math.abs(deg) * RAD, Math.tan(halfView * RAD)];
  const room = (far * (t * Math.cos(a) - Math.sin(a)) - CARD_FROM_EDGE - wide / 2) / (Math.cos(a) + t * Math.sin(a));
  return Math.min(Math.max(0, -room), Math.max(0, wide / 2 - 0.1));
}

/** The first spot clear all round and on the way to it, of those in view as they arrive before the rest, or null. */
export function reachSpot(o: ReachSpotOptions): { x: number; z: number } | null {
  const sees = o.canSee ?? o.canStand;
  const inView = ([deg, far]: readonly [number, number]) => Math.abs(deg) + Math.atan(REACH_HALF_WIDE / far) / RAD <= (o.halfView ?? 45);
  for (const [deg, far] of [...REACH_SPOTS.filter(inView), ...REACH_SPOTS.filter((s) => !inView(s))]) {
    const a = (o.yaw + deg) * RAD;
    const x = o.at[0] - Math.sin(a) * far;
    const z = o.at[1] - Math.cos(a) * far;
    if ((o.doors ?? []).some(([dx, dz]) => Math.hypot(dx - x, dz - z) < REACH_ROOM.fromDoors)) continue;
    const round = [[0, 0], ...Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4) * REACH_ROOM.floor, Math.sin((i * Math.PI) / 4) * REACH_ROOM.floor])] as [number, number][];
    if (!round.every(([dx, dz]) => o.canStand(x + dx, z + dz) && sees(x + dx, z + dz))) continue;
    const steps = Math.ceil(far / 0.25);
    if (Array.from({ length: steps - 1 }, (_, i) => (i + 1) / steps).every((k) => sees(o.at[0] + (x - o.at[0]) * k, o.at[1] + (z - o.at[1]) * k))) return { x, z };
  }
  return null;
}

export interface ItemInReachOptions extends ReachSpotOptions {
  /** The item's coordinate, as the arrival says it. */
  item: string;
  items: Pick<Items, "describe" | "model">;
  /** Whether this place takes it, now: its rule and its lists (`itemAllowed`). */
  takes(item: string): boolean;
  /** The keys of people this visitor has blocked. */
  blocked?: readonly string[];
  /** The floor's height where they arrive. */
  floor?: number;
  /** What its plinth is made of: the place's own metal. */
  material: THREE.Material;
  /** How the visitor plays now (`controls.moving()`), for the card's last line. Left out, "Press it to take it." */
  way?: PlayingWay;
  /** Its card: a sprite with these words, made as the place makes its signs (its `scale.x` is its width). Left out, no card. */
  card?(heading: string, words: string): THREE.Object3D;
}

export type ItemInReach =
  | {
      ok: true;
      item: Item;
      /** Its plinth, the item and its card, placed: add it to the scene. */
      group: THREE.Group;
      /** What a press on it lands on: the item and its plinth. */
      thing: THREE.Object3D;
      /** What nobody walks through. */
      footprint: Footprint;
      /** The card's words for another way of playing: for a page that draws it again as they put a headset on. */
      words(way?: PlayingWay): string;
    }
  | { ok: false; said: string; why: "no item" | "items off" | "not taken here" | "blocked" | "no note" | "no model" | "no floor" };

/** Only a marker came: the item's model couldn't be had, or failed a check. */
const onlyMarker = (object: THREE.Object3D): boolean => {
  let drawn = false;
  object.traverse((part) => {
    const mesh = part as THREE.Mesh;
    if (mesh.isMesh && ![mesh.material].flat().every((m) => (m as THREE.MeshBasicMaterial).wireframe === true)) drawn = true;
  });
  return !drawn;
};

/** Look the item up, check it, and make what stands. Rejects never: whatever fails is a line to say. */
export async function itemInReach(o: ItemInReachOptions): Promise<ItemInReach> {
  const no = (why: Extract<ItemInReach, { ok: false }>["why"]): ItemInReach => ({ ok: false, said: NOT_SHOWN, why });
  const item = itemCoordinate(o.item);
  if (!item) return no("no item");
  // Before anything is fetched: a fetch tells the file's keeper where the visitor is.
  if (!showsItems()) return no("items off");
  if (!o.takes(item)) return no("not taken here");
  const maker = item.split(":")[1]!;
  if (o.blocked?.includes(maker)) return no("blocked");
  try {
    const spot = reachSpot(o);
    if (!spot) return no("no floor");
    const note = await o.items.describe(item);
    if (!note) return no("no note");
    const model = await o.items.model(note);
    if (onlyMarker(model)) return no("no model");
    // Asked again: they may have turned items off while it came.
    if (!showsItems()) return no("items off");
    const group = new THREE.Group();
    group.name = "nswp-item-in-reach";
    group.position.set(spot.x, o.floor ?? 0, spot.z);
    group.rotation.y = Math.atan2(o.at[0] - spot.x, o.at[1] - spot.z);
    const thing = new THREE.Group();
    thing.name = "nswp-item-in-reach-thing";
    const [w, h, d] = note.size;
    const small = Math.max(w, h, d) <= ON_A_PLINTH;
    const facing = group.rotation.y / RAD;
    let footprint: Footprint = { at: [spot.x, spot.z], w, d, facing, height: h };
    if (small) {
      const plinth = new MeshBuilder();
      const made = addPlinth(plinth.at());
      footprint = { ...made.footprint, at: [spot.x, spot.z], facing };
      thing.add(plinth.build(o.material));
    }
    model.position.y += small ? PLINTH_TOP : 0;
    // Three quarters on, as a thing on a shelf is seen; what is worn faces away from its wearer, so it is turned about.
    model.rotation.y += note.fits.includes("head") ? Math.PI - 0.5 : -0.5;
    thing.add(model);
    group.add(thing);
    const words = (way?: PlayingWay) => `${note.summary ? `${note.summary}\n` : ""}Made by ${maker.slice(0, 8)}…\n${way ? TAKE_IT[way] : "Press it to take it."}`;
    const card = o.card?.(note.title, words(o.way));
    if (card) {
      // To the right of the way they face, or the left: the card moves back towards the middle of a narrow view.
      const [dx, dz, yaw] = [spot.x - o.at[0], spot.z - o.at[1], o.yaw * RAD];
      const [aside, ahead] = [dx * Math.cos(yaw) - dz * Math.sin(yaw), -dx * Math.sin(yaw) - dz * Math.cos(yaw)];
      const inward = o.halfView === undefined ? 0 : cardInward(Math.atan2(aside, ahead) / RAD, Math.hypot(dx, dz), card.scale.x, o.halfView);
      card.position.set(-Math.sign(aside) * inward, (small ? PLINTH_TOP : 0) + h + 0.42, 0);
      group.add(card);
    }
    return { ok: true, item: note, group, thing, footprint, words };
  } catch {
    return no("no model");
  }
}
