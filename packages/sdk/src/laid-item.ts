/**
 * An item lying in a world for its visitors to pick up (`kit.layItem(place, item)`): a rifle on a desk, a lantern on a
 * shelf. The scene says where, and this does the rest: the item is drawn there as itself, from its own checked file; a
 * press on it, or a hand that takes it in a headset, holds it as its tile in the Bag does, in the hand that took it; and
 * while this visitor has it in hand its place is empty. Put away, it lies there again.
 *
 *   const laid = kit.layItem(place, "rifle", { drawn: () => (standIn.visible = false) });
 *   if (laid) …; // null: this world doesn't offer it, and the scene is as it was
 *
 * It is each visitor's own: nobody else's is taken when one is picked up. Only an item this world's own file offers
 * (`items_offered`) is laid, named by its coordinate or by its own name alone (its `d`); for any other this returns null and says nothing, so a scene may ask for one that isn't
 * published yet. Until its files have come and been checked nothing is drawn, so a scene may keep something of its own in
 * its place meanwhile (`drawn`).
 */
import { itemCoordinate, offeredCoordinate, type Item } from "@nswp/core";
import * as THREE from "three";
import type { GrabOptions } from "./input.js";
import { onItemsChange } from "./item-store.js";
import type { Items } from "./items.js";

export interface LaidItem {
  /** The item it lays, by its coordinate. */
  readonly item: string;
  /** Whether it is drawn there now: its files have come, and this visitor hasn't got it in hand. */
  readonly there: boolean;
  /** Taken out of the scene for good, as the scene leaves the room it lay in. */
  remove(): void;
}
export interface LayItemOptions {
  /** Told once, when the item itself is drawn there: a scene puts away what stood in for it. */
  drawn?: (item: Item) => void;
}
export interface ItemLayer {
  /** Lay an item in `place`, an object of the scene's: stood on the middle of its base there, its front toward -z. */
  lay(place: THREE.Object3D, item: string, opts?: LayItemOptions): LaidItem | null;
  /** Once a frame. */
  update(): void;
}
export interface ItemLayerOptions {
  items: Pick<Items, "describe" | "model">;
  /** Told of each item as it is drawn where it lies: what it needs once it is taken can be made ready (`play.seen`). */
  seen?: (item: Item) => void;
  /** Told what is drawn of an item that lies there for the taking, and when it no longer does for good: not when it is only in hand. */
  lies?: (thing: THREE.Object3D, there: boolean) => void;
  /** What this world offers (its `items_offered`). */
  offered: () => readonly string[];
  /** What this visitor holds now, by its coordinate, or "". */
  holding: () => string;
  /** The one press on a thing offered here (`bagging.press`). `again`: how a hand takes it once more, where it is asked first whether its code may run. */
  press: (item: string, again?: string) => Promise<void>;
  /** The page's own `kit.offerItem`, `kit.grabbable` and `kit.letGo`. */
  offerItem: (thing: unknown, item: string) => boolean;
  grabbable: (object: THREE.Object3D, options?: GrabOptions) => () => void;
  letGo: (object: THREE.Object3D) => boolean;
  /** The hand the item is held in, which hand a controller is, and the press that takes it into the other. */
  hands: { side: () => "left" | "right"; of: (slot: number) => "left" | "right" | null; swap: () => void; /** Tracked fingers, no controller. */ bare?: (slot: number) => boolean };
}

/** Only a frame came: the item's model couldn't be had, or failed a check. */
const laidIsMarker = (object: THREE.Object3D): boolean => {
  let solid = false;
  object.traverse((part) => {
    const mesh = part as THREE.Mesh;
    if (mesh.isMesh && ![mesh.material].flat().every((m) => (m as THREE.MeshBasicMaterial).wireframe === true)) solid = true;
  });
  return !solid;
};

export function createItemLayer(o: ItemLayerOptions): ItemLayer {
  const laidHere = new Set<{ update(): void; look(): void }>();
  // Items turned off: their files aren't fetched, and nothing is drawn. Turned on again, each is looked for again.
  onItemsChange(() => laidHere.forEach((one) => one.look()));
  return {
    lay(place, named, opts = {}) {
      const asked = itemCoordinate(named) || offeredCoordinate(named);
      const item = o.offered().map((e) => offeredCoordinate(e)).find((e) => e !== "" && (asked ? e === asked : e.split(":")[2] === named));
      if (!item) return null;
      const thing = new THREE.Group();
      thing.name = `nswp-laid-${item.split(":")[2]}`;
      let [ready, looking, there, gone] = [false, false, false, false];
      let takeBack: (() => void) | null = null;
      const take = (slot: number): void => {
        // It never goes along in the hand that reached for it: it is held as every item is, and its place is empty then.
        o.letGo(thing);
        void o.press(item, o.hands.bare?.(slot) ? "Pinch it again to take it." : "Squeeze the grip again to take it.").then(() => {
          const side = o.hands.of(slot);
          if (side && o.holding() === item && o.hands.side() !== side) o.hands.swap();
        });
      };
      const show = (on: boolean): void => {
        if (on === there) return;
        there = on;
        if (on) {
          place.add(thing);
          o.offerItem(thing, item);
          takeBack = o.grabbable(thing, { attach: false, onGrab: take });
        } else {
          o.offerItem(thing, "");
          takeBack?.();
          takeBack = null;
          thing.removeFromParent();
        }
      };
      const one = {
        update: () => show(ready && !gone && o.holding() !== item),
        look: () => {
          if (ready || looking || gone) return;
          looking = true;
          void (async () => {
            const note = await o.items.describe(item);
            const model = note && !gone ? await o.items.model(note) : null;
            if (!note || !model || gone || laidIsMarker(model)) return;
            thing.add(model);
            ready = true;
            one.update();
            o.lies?.(thing, true);
            o.seen?.(note);
            opts.drawn?.(note);
          })()
            .catch(() => {
              /* it isn't laid: the scene is as it was */
            })
            .finally(() => (looking = false));
        },
      };
      laidHere.add(one);
      one.look();
      return {
        item,
        get there() {
          return there;
        },
        remove() {
          gone = true;
          show(false);
          o.lies?.(thing, false);
          laidHere.delete(one);
        },
      };
    },
    update: () => laidHere.forEach((one) => one.update()),
  };
}
