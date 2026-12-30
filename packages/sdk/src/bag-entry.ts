/**
 * `nswp-sdk/bag`: the visitor's Bag for a page with no renderer, such as a client's page that draws the visitor's
 * menu above a world (protocol/02-doors.md, "The client has the menu").
 *
 *   import { addBagControls, createBag, createItemStore, mayHold, scriptAllowed } from "nswp-sdk/bag";
 *   const bag = createBag({ ... });
 *   const items = createItemStore();
 *   addBagControls(controls, { bag, items, me, rule, holding, hold, ... });
 *
 * `createItemStore` is what looks a thing up: its description from relays, really signed by its maker, and its
 * files checked against their hashes. It draws nothing, so it is enough for the Bag here by itself.
 *
 * Nothing here loads Three.js (a test checks that nothing this entry reaches names it). So the Bag's things are
 * shown by their first letters unless the page passes `previews` of its own making. A world, which has the
 * renderer, takes `addBagControls` from `nswp-sdk/three` and gets each thing drawn as itself.
 *
 * Whatever draws the pictures, the Bag shows a still kept on the device first, by its model's hash and its tints, and
 * asks for it to be drawn only where none is kept (kept-stills.ts). The store is the page's own (`pageItemKeep`):
 * IndexedDB at the page's origin, `nswp-items`.
 */
export { ADD_REFUSED, createBag, type Bag, type BagHand, type BagOptions, type BagResult } from "./bag.js";
export { addBagControls, itemIn, TRYING_WORDS, type Bagging, type BaggingOptions } from "./bagging.js";
export { createSelling, salePrice, type Buying, type SaleAnswer, type Selling, type SellingOptions, type SellingSigner, type SellingWho } from "./selling.js";
export { forgetReceipts } from "./receipts-kept.js";
export { createCancelled, fetchCancelled, CANCELLED_FRESH_SECONDS, CANCELLED_RETRY_SEC, type CancelledKeeper, type CancelledOptions, type CancelledRelays, type CancelledSource } from "./cancelled.js";
export { createPaidShown, type PaidShown, type PaidShownOptions, type Shower } from "./paid-shown.js";
export { showsBought, setShowsBought, onBoughtChange } from "./shows-bought.js";
export { allowScript, mayHold, mayWear, scriptAllowed } from "./hold.js";
export { createItemKeep, ITEM_KEEP_LIMITS, type ItemKeep, type ItemKeepOptions } from "./item-keep.js";
export { createItemStore, pageItemKeep, type ItemStore, type ItemStoreOptions } from "./item-store.js";
export { keptStills, type KeptStillsOptions } from "./kept-stills.js";
export type { ItemPreviews } from "./item-preview.js";
