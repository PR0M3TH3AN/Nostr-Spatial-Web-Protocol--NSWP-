/**
 * A world with no client putting one thing it offers in its visitor's bag (BitLogin's `bagAdd`, its docs/bag-add.md):
 * what a world's page hands its Bag (`worldBagAdd`), and a scene naming a thing in the world as one it offers
 * (`kit.offerItem`, `offerItemFor`). Under a client that writes the bag (BitPortal's shell) none of this is used: the
 * client writes it, as before.
 *
 *   const adding = worldBagAdd(controls, { presenting: () => renderer.xr.isPresenting, mayAdd: () => !above.has });
 *   const bag = createBag({ me, addOne: adding.addOne, mayAdd: adding.mayAdd });
 *   const bagging = addBagControls(controls, { bag, …, offered: () => offered, allowed: adding.allowed, ask: adding.ask });
 *   const offerItem = offerItemFor(controls, { offered: () => offered, press: (item) => bagging.press(item) });
 */
import { itemCoordinate, offeredCoordinate, type NostrEvent } from "@nswp/core";
import type { BagAdded } from "./signer.js";
import { askWorldSigner } from "./signer-ask.js";
import { signerNamed, worldSigner } from "./ui/identity.js";
import type { Controls } from "./ui/model.js";

export interface WorldBagAdd {
  /** Asks the visitor's signer to add one thing (`signer.bagAdd`), handing over the bag this page found. */
  addOne(item: string, bag: NostrEvent | null): Promise<BagAdded>;
  /** Whether adding may be used now: a signer is named here and no client above writes the bag. */
  mayAdd(): boolean;
  /** Whether this world may add now: a guest, or an account that let it `items`. */
  allowed(): boolean;
  /** Ask an account once to let this world put things it offers in their bag, and add when they say yes. */
  ask(then: () => void): string;
}

/** What a world's page hands its Bag, for adding one thing it offers through the visitor's signer. */
export function worldBagAdd(controls: Controls, o: { presenting: () => boolean; mayAdd?: () => boolean }): WorldBagAdd {
  const asking = askWorldSigner(controls, { presenting: o.presenting });
  return {
    addOne: (item, bag) => (signerNamed() ? worldSigner().bagAdd(item, bag) : Promise.resolve({ refused: null })),
    mayAdd: () => signerNamed() && (o.mayAdd?.() ?? true),
    allowed: () => signerNamed() && (worldSigner().guest === true || worldSigner().more.includes("items")),
    ask: (then) => asking("items", "put things it offers in your bag", then),
  };
}

/**
 * A scene's way to name a thing in the world as one it offers (`kit.offerItem(thing, item)`): a click or a tap on it
 * is the one press its tile in the Bag is, held and bagged at once. Only for an item this world's own file offers
 * (`items_offered`); anything else is refused, with one console line. True where it is offered now.
 */
export function offerItemFor(controls: Controls, o: { offered: () => readonly string[]; press: (item: string) => Promise<void> }): (thing: unknown, item: string) => boolean {
  const warned = new Set<string>();
  return (thing, item) => {
    const asked = itemCoordinate(item) || (typeof item === "string" ? offeredCoordinate(item) : "");
    const listed = !!asked && o.offered().some((e) => offeredCoordinate(e) === asked);
    if (!listed || thing == null) {
      const said = String(item).slice(0, 120);
      if (!warned.has(said)) {
        warned.add(said);
        console.warn(`[nswp] offerItem: ${said} isn't in this world's items_offered, so a press on it does nothing.`);
      }
      return false;
    }
    // A click or a tap on this thing means `take`, on it alone; a key's `take` names no thing and is not this.
    controls.means([{ meaning: "take", says: "Take it", things: [thing] }]).on("take", (on, which) => {
      if (on && which === thing) void o.press(asked);
    });
    return true;
  };
}
