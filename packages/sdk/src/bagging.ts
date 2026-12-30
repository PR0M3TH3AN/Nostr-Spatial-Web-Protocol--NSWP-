/**
 * "Bag", in the menu every world has: the items a visitor has, taking one in hand, and putting it away
 * (protocol/17-items.md).
 *
 * The same tab in a world and at the visitor's home, on a phone, at a desk and on a headset's wrist. In a place
 * that draws nothing carried, the bag can still be looked through, and says that nothing in it works there.
 *
 * It also has the visitor's one switch for all items: off, nothing of anyone's is fetched, drawn or run.
 *
 * How it is laid out, and why. What they have is shown as the things themselves, side by side, each drawn from
 * its own model (item-preview.ts). Choosing one puts it at the head of the tab, large and turning, with the one
 * thing most people came to do, taking it in hand, as the first button under it: before this, that button was
 * the third row of a list, under two rows of housekeeping, and on a phone it was out of sight. Where a thing
 * can't be held, the tab says so in that button's place and says why. Housekeeping is last.
 */
import { canBeWorn, cleanSettings, decodeNaddr, ITEM_KIND, isTryingItem, itemAllowed, itemCoordinate, ITEM_REFUSED_WORDS, PINNED_ITEMS_MOST, type ItemLists, TINT_PALETTE, type HeldThrough, type WornThrough } from "@nswp/core";
import type { Bag } from "./bag.js";
import { fileFaultLine, ownHostsOnly, setOwnHostsOnly } from "./file-hosts.js";
import { copiedRefused } from "./client-frame.js";
import type { ItemKeep } from "./item-keep.js";
import type { ItemPreviews } from "./item-preview.js";
import { keptStills } from "./kept-stills.js";
import { CHECKING_PAID, NOT_PAID, NOT_PAID_SOON } from "./pay-answer.js";
import { BUY_TOO_OFTEN } from "./refused.js";
import { createSelling, NOT_SOLD_HERE, SALE_WAITS, salePrice, type Buying, type SaleAnswer, type Selling } from "./selling.js";
import { onItemsChange, setShowsItems, showsItems, type ItemStore } from "./item-store.js";
import { setShowsBought, showsBought } from "./shows-bought.js";
import type { Items } from "./items.js";
import type { Keyboard } from "./keyboard.js";
import { allowScript, HOLD_AGAIN, scriptAllowed } from "./hold.js";
import { arrivedSettings, reportSettings } from "./settings.js";
import type { Controls, UiAction } from "./ui/model.js";
import { rowHere } from "./ui/row-here.js";
import { askedName } from "./ui/row-now.js";
import { worldSigner } from "./ui/identity.js";

export interface BaggingOptions {
  bag: Bag;
  /**
   * Things for sale through a platform (selling.ts; docs/plans/selling-a-paid-item-and-skin.md): what each is to this
   * visitor (free, theirs, for sale, not known yet), and buying one. A paid thing that isn't theirs is shown with its
   * price and "Buy", and can't be held or worn. Left out, nothing is sold here, and a thing whose note says it is for
   * sale is shown and neither held nor worn.
   */
  selling?: Selling;
  /**
   * What looks items up. Their descriptions are all that is needed; where it can also give a model (items.ts),
   * each thing is shown as itself, drawn from that model. Without, each is shown by its first letter.
   */
  items: Pick<ItemStore, "known" | "describe"> & Partial<Pick<ItemStore, "onChange" | "thumb" | "trying" | "lookAgain" | "note">> & Partial<Pick<Items, "model" | "elsewhere" | "fault">>;
  /**
   * What draws each thing's picture. Left out or `null`, each is shown by its first letter, and the Bag works the
   * same. Drawing a thing from its model needs the renderer, which this file doesn't load: a world gets its
   * pictures made for it by `addBagControls` from `nswp-sdk/three` (bag-pictures.ts), and a page without the
   * renderer passes its own here if it wants them.
   */
  previews?: ItemPreviews | null;
  /**
   * What the device keeps of the pictures, by each model's hash and its tints (kept-stills.ts): a kept one is shown
   * before anything is fetched or drawn. Left out, the page's own; null keeps nothing.
   */
  keep?: ItemKeep | null;
  /** Whether things may move for this visitor: off, the chosen thing is shown still. Left out, as the menu's own setting says. */
  motion?: () => boolean;
  /** What this place is called, for saying where a thing can't be held. */
  place?: () => string;
  /** The visitor's key here, or null: a guest carries nothing, and has no tab. */
  me(): string | null;
  /** What this place does with items: "none", "allowed" or "play". */
  rule(): string;
  /**
   * This place's own lists of the items it takes (protocol/17-items.md, "A world's lists"). A thing in the bag that
   * they refuse is dimmed and says "Not allowed here" on it, and stays in the bag. Left out, every item the rule allows.
   */
  itemLists?: () => ItemLists;
  /** What they hold now, by its coordinate, or "". */
  holding(): string;
  /** Take one in hand, in the colours they chose for it, or put it away with "". */
  hold(item: string, tints?: Record<string, string>): Promise<{ ok: boolean; said: string }>;
  /** What they wear on their head now, by its coordinate, or "". Left out with `wear`, where hats aren't worn. */
  wearing?(): string;
  /**
   * Put a hat on, in the colours they chose for it, or take it off with "" (protocol/17-items.md, "Worn things").
   * Where it is given, a thing that is wearable and fits the head is worn by its one press, not held.
   */
  wear?(item: string, tints?: Record<string, string>): Promise<{ ok: boolean; said: string }>;
  /** They chose a colour for one of their things: where it is the one in their hand or on their head, it is recoloured now. */
  tinted?: (item: string, tints: Record<string, string>) => void;
  /** Where this place hasn't yet been let change the bag: have the visitor asked, from a press. */
  ask?: (then: () => void) => string;
  /** Whether a change can be signed now. */
  allowed?: () => boolean;
  keyboard?: () => Keyboard | null;
  presenting?: () => boolean;
  /**
   * A few items offered here, by coordinate, for someone to put in their bag with one press: a client's starter
   * items. Shown only where the bag can be changed, and only the ones not already in it. Twelve at most.
   */
  offered?: () => string[];
  /** Read what the visitor copied. For tests; left out, the browser's own. */
  copied?: () => Promise<string>;
}

/** Where a site keeps what its visitor last held there. */
export const HELD_KEY = "nswp:holding";
/** What they last held here, read back through the check everything said of a held thing goes through. */
function keptHolding(): HeldThrough | "" | undefined {
  try {
    const kept = globalThis.localStorage?.getItem(HELD_KEY);
    return kept ? cleanSettings({ holding: JSON.parse(kept) as unknown }).holding : undefined;
  } catch {
    return undefined;
  }
}
/** Where a site keeps what its visitor last wore there. */
export const WORN_KEY = "nswp:wearing";
function keptWearing(): WornThrough | "" | undefined {
  try {
    const kept = globalThis.localStorage?.getItem(WORN_KEY);
    return kept ? cleanSettings({ wearing: JSON.parse(kept) as unknown }).wearing : undefined;
  } catch {
    return undefined;
  }
}
function keepWearing(worn: WornThrough | ""): void {
  try {
    globalThis.localStorage?.setItem(WORN_KEY, JSON.stringify(worn));
  } catch {
    /* a private window: for this visit only */
  }
}
/** Where a site keeps the things its visitor keeps on their bar (`pinnedItems`). */
const PINNED_KEY = "nswp:bag:pinned";
function keptPinned(): string[] | null {
  try {
    const kept = globalThis.localStorage?.getItem(PINNED_KEY);
    return kept ? (cleanSettings({ pinnedItems: JSON.parse(kept) as unknown }).pinnedItems ?? null) : null;
  } catch {
    return null;
  }
}
function keepPinned(list: string[]): void {
  try {
    globalThis.localStorage?.setItem(PINNED_KEY, JSON.stringify(list));
  } catch {
    /* a private window: for this visit only */
  }
}
function keepHolding(held: HeldThrough | ""): void {
  try {
    globalThis.localStorage?.setItem(HELD_KEY, JSON.stringify(held));
  } catch {
    /* a private window: for this visit only */
  }
}

export interface Bagging {
  refresh(): void;
  /**
   * What stays here when they go through a door: the thing in their hand where it isn't in their bag, which the
   * next world wouldn't take up (a link is anyone's to write, so a world takes up only a thing in the visitor's own
   * bag: protocol/17-items.md). A line to say as they go, or null where nothing is left behind.
   */
  leftBehind(): string | null;
  /**
   * One press on a thing, as on its tile: the thing held is put away, a thing in their bag is held, a thing offered
   * here is held and put in their bag in the same press where this page can. For a thing in the world a scene offers
   * (`kit.offerItem`). `again` is how that press is made once more, for a thing that asks first whether its code may run:
   * "Press it again to take it." where left out.
   */
  press(item: string, again?: string): Promise<void>;
  /**
   * The hats in their bag that can be put on here, in the bag's order, by coordinate and name: for "Your look"'s Hat
   * row (`addLookEditor`, `hats`). Empty where hats aren't worn here (no `wear`), for a guest, or with nothing that fits
   * the head. A thing not yet described is asked for, and counted once it is.
   */
  hats(): { item: string; title: string; price?: string; bought?: true; elsewhere?: true }[];
  /**
   * Of these hats offered to everyone (a client's own, by coordinate: ours from `sites/items/hats.json`), the ones that
   * can be worn here and aren't in their bag yet, by coordinate and name: for "Your look"'s Hat row (`LookHats.offered`),
   * never the Bag tab. A thing not yet described is asked for, and counted once it is.
   */
  hatsOffered(items: readonly string[]): { item: string; title: string; price?: string; bought?: true; elsewhere?: true }[];
  /**
   * Buy a thing for sale (selling.ts), on the visitor's sign-in address's own panel: what to say. Where this page sells
   * nothing (the kit's SELLING_OPEN false), it buys nothing and says so.
   */
  buy(item: string): Promise<{ ok: boolean; said: string }>;
  /**
   * Put a hat on, as its Wear in the bag does (in the colours they chose for it, switching their items on where they
   * were off), or take the one worn off with "". One not in their bag yet is put in it in the same press, where this
   * page can (adding only), and where it can't the line says so plainly. Returns what to say.
   */
  wear(item: string): Promise<{ ok: boolean; said: string }>;
}

const PAGE = 24;

/** What a tried item says of itself in the Bag (`createItems({ trying })`): plainly, that nobody else sees it. */
export const TRYING_WORDS = "Not published: seen only by you, on this machine.";

/** An item in what someone typed or pasted: its coordinate, or its `naddr`. "" for anything else. */
export function itemIn(text: unknown): string {
  if (typeof text !== "string") return "";
  const plain = itemCoordinate(/37303:[0-9a-f]{64}:[a-z0-9][a-z0-9-]{0,63}/.exec(text)?.[0]);
  if (plain) return plain;
  const address = /naddr1[02-9ac-hj-np-z]{20,400}/.exec(text)?.[0];
  if (!address) return "";
  try {
    const to = decodeNaddr(address);
    return to.kind === ITEM_KIND ? itemCoordinate(`${ITEM_KIND}:${to.pubkey}:${to.identifier}`) : "";
  } catch {
    return "";
  }
}

/** The words on a paid thing that isn't theirs: its price, plainly. */
/** A thing's words for sale on its tile. One that is theirs where they don't show what they bought: seen by them alone. */
const forSaleWords = (sale: SaleAnswer): string =>
  sale.is === "not-here" ? ": for sale, not here yet" : sale.is === "for-sale" || sale.is === "not-known" ? `: for sale, ${salePrice(sale.thing)}` : sale.is === "yours" ? (showsBought() ? ", yours" : ", yours, only you see it") : "";

export function addBagControls(controls: Controls, opts: BaggingOptions): Bagging {
  /** Whether this place takes a thing, by its rule and its own lists; its words where it doesn't. */
  const allowedHere = (item: string) => opts.rule() === "none" || itemAllowed({ items: opts.rule(), ...opts.itemLists?.() }, item);
  const refusedHere = (item: string) => (allowedHere(item) ? "" : `: ${ITEM_REFUSED_WORDS}`);
  const { bag, items } = opts;
  const selling = opts.selling ?? (items.note ? createSelling({ note: (thing) => items.note!(thing), signer: () => null, me: opts.me }) : undefined);
  let shown: string[] = [];
  let chosen: string | null = null;
  let pages = 1;
  let wasMe: string | null = null;
  let looked = false;
  /** A look begun and not yet over: until it is, the bag hasn't failed to be found, it is being looked for. */
  let lookingNow = false;
  /** An item whose own logic they were just asked about: the next press of Hold lets it run. */
  let asking = "";
  /** The thing being taken in hand just now: fetched and checked, which can take a moment. */
  let taking = "";
  const say = (text: string) => controls.say(text);
  /**
   * Things to ask about, marked as rows are built and as "Your look" is drawn: never asked from inside a draw, but
   * once each by one queued task after it. The store answers a thing not found from what it kept for a while
   * (`ITEM_ASK_AGAIN.hold`), so a menu drawn every 400 ms starts no query of its own.
   */
  const wanted = new Set<string>();
  let wantQueued = false;
  const want = (item: string) => {
    if (items.known(item)) return;
    wanted.add(item);
    if (wantQueued) return;
    wantQueued = true;
    queueMicrotask(() => {
      wantQueued = false;
      const now = [...wanted];
      wanted.clear();
      for (const thing of now) void items.describe(thing).then((found) => found && soon());
    });
  };
  // What draws the pictures, with what the device kept of them shown first (kept-stills.ts).
  const previews = opts.previews ? keptStills(opts.previews, { ...(opts.keep !== undefined ? { keep: opts.keep } : {}), ...(items.thumb ? { thumb: (item) => items.thumb!(item) } : {}), ...(items.elsewhere ? { refused: (item) => items.elsewhere!({ model: item.model, script: null }) } : {}) }) : null;
  const still = (item: string) => (): CanvasImageSource | null => {
    const described = items.known(item);
    return described && previews && showsItems() ? previews.still(described, bag.tints(item)) : null;
  };
  const titleOf = (item: string) => items.known(item)?.title ?? item.split(":")[2] ?? "an item";
  /** What is on their head, and whether a thing is a hat this place can put on them. */
  const wearing = () => opts.wearing?.() ?? "";
  const isHat = (item: string): boolean => {
    const described = items.known(item);
    return !!opts.wear && !!described && canBeWorn(described);
  };
  /** In their hand or on their head. */
  const inUse = (item: string) => opts.holding() === item || (!!item && wearing() === item);

  const change = (item: string, adding: boolean) => {
    const now = async () => {
      const done = await (adding ? bag.add(item, titleOf(item)) : bag.remove(item, titleOf(item)));
      say(done.said);
      refresh();
    };
    if (!(adding ? bag.canAdd() : bag.canChange())) return say("Your bag is changed at your home, not from here.");
    if (opts.allowed && !opts.allowed() && opts.ask) return say(opts.ask(() => void now()));
    void now();
  };

  /**
   * Take a thing in hand. Their items switch off: the press to hold a thing is their word that they want items, so
   * it turns them on in the same press, and says so (the owner, 2026-11-30: "too many steps to equip an item").
   * Returns what to say.
   */
  /** What a thing is to this visitor: free where nothing sells it. */
  /** Buy it, and where the receipt is still to come, say later how that went. */
  const buyIt = async (item: string, meanwhile = say): Promise<Buying> => {
    const done = await selling!.buy(item, meanwhile);
    refresh();
    void done.later?.then((words) => {
      if (words) say(words);
      refresh();
    });
    return done;
  };
  const saleOf = (item: string): SaleAnswer => selling?.answer(item) ?? { is: "free" };
  /**
   * A paid thing that isn't theirs: its price, for "Your look"'s Hat row; one that is theirs: `bought`, so it can say
   * where others don't see it; one this page can't sell: `elsewhere`. Nothing where it is free.
   */
  const priced = (item: string): { price?: string; bought?: true; elsewhere?: true } => {
    const sale = saleOf(item);
    if (sale.is === "not-here") return { elsewhere: true };
    if (sale.is === "yours") return { bought: true };
    return sale.is === "for-sale" || sale.is === "not-known" ? { price: salePrice(sale.thing) } : {};
  };
  /** A paid thing that isn't theirs is neither held nor worn, wherever the press comes from. */
  const notTheirs = (item: string): string | null => {
    const sale = saleOf(item);
    if ((sale.is === "not-here" || sale.is === "not-known") && sale.waits) return SALE_WAITS[sale.waits];
    if (sale.is === "not-here") return sale.asking ? "Checking whether you have it already: a moment." : `${titleOf(item)} is for sale, but not here. ${NOT_SOLD_HERE}`;
    return sale.is === "for-sale" || sale.is === "not-known" ? `${sale.thing.name} is for sale, ${salePrice(sale.thing)}. Buy it to hold it or wear it: then it's yours, in every world.` : null;
  };
  /** The same, with the thing's note read first and their sign-in address's answer waited for. Free ones wait for nothing. */
  const maybeSold = (item: string) => !items.known(item) || saleOf(item).is !== "free";
  const lockedNow = async (item: string): Promise<string | null> => {
    if (!items.known(item)) await items.describe(item);
    await selling?.settled(item, true);
    return notTheirs(item);
  };
  const holdIt = async (item: string, again = HOLD_AGAIN): Promise<{ ok: boolean; said: string }> => {
    if (maybeSold(item)) {
      // On its way already, while its note is read and their sign-in address is asked.
      taking = item;
      refresh();
      const locked = await lockedNow(item);
      taking = "";
      if (locked) return { ok: false, said: locked };
    }
    const wasOff = !showsItems();
    if (wasOff) setShowsItems(true);
    taking = item;
    putAway = false;
    refresh();
    let done: { ok: boolean; said: string };
    try {
      done = await opts.hold(item, bag.tints(item));
    } catch {
      done = { ok: false, said: "That couldn't be taken in hand just now." };
    }
    taking = "";
    // An item that does things of its own runs its maker's code, shut away: the second press is their yes.
    asking = !done.ok && done.said.includes(HOLD_AGAIN) ? item : "";
    done = { ok: done.ok, said: done.said.replace(HOLD_AGAIN, again) };
    return { ok: done.ok, said: wasOff ? `Items are on for you again, here and in the next world. ${done.said}` : done.said };
  };
  /**
   * Put a hat on (protocol/17-items.md, "Worn things"): one at a time, in the colours they chose for it. As with
   * holding, the press is their word that they want items. Returns what to say.
   */
  const wearIt = async (item: string): Promise<{ ok: boolean; said: string }> => {
    if (maybeSold(item)) {
      puttingOn = item;
      refresh();
      const locked = await lockedNow(item);
      puttingOn = "";
      if (locked) return { ok: false, said: locked };
    }
    const wasOff = !showsItems();
    if (wasOff) setShowsItems(true);
    puttingOn = item;
    tookOff = false;
    refresh();
    let done: { ok: boolean; said: string };
    try {
      done = await opts.wear!(item, bag.tints(item));
    } catch {
      done = { ok: false, said: "That couldn't be put on just now." };
    }
    puttingOn = "";
    return { ok: done.ok, said: wasOff ? `Items are on for you again, here and in the next world. ${done.said}` : done.said };
  };
  const takeOffNow = async (): Promise<void> => {
    tookOff = true;
    say((await opts.wear!("")).said);
    refresh();
  };
  /**
   * Put a thing offered here in their bag, where this page can write it (a client, which holds the key that signs
   * the bag); what to say of it, or null where it was asked first and is said by the asking. Where no page here
   * can, the bag is unchanged, said in one plain line. A world with no client adds one thing it offers by the
   * visitor's signer (BitLogin's `bagAdd`, `bag.canAdd()`): an account is asked once to let it, a guest isn't.
   */
  /** What a refused press said that the next one answers ("Press it again to take it"): put away once it is held. */
  let askedWords = "";
  /** The things it was said of that they aren't kept: once for each, however often it is taken up. */
  const saidUnkept = new Set<string>();
  /**
   * The same, saying only what went wrong, or the first time that it isn't kept: for a thing whose own line says how it
   * is pressed (item-controls.ts).
   */
  const bagQuietly = async (item: string, me: string | null): Promise<string | null> => {
    if (!me || !bag.canAdd()) return saidUnkept.has(item) ? null : (saidUnkept.add(item), bagIt(item, me));
    // An account that hasn't let the bag be changed yet is asked, as for anything else.
    if (opts.allowed && !opts.allowed() && opts.ask) return bagIt(item, me);
    const done = await bag.add(item, titleOf(item));
    return done.ok ? null : done.said;
  };
  const bagIt = async (item: string, me: string | null): Promise<string | null> => {
    if (!me) return "It isn't kept: no bag is kept on this visit.";
    if (!bag.canAdd()) return "Your bag isn't changed from here: it is kept by your own client.";
    if (opts.allowed && !opts.allowed() && opts.ask) {
      say(opts.ask(() => void bag.add(item, titleOf(item)).then((done) => (say(done.said), refresh()))));
      return null;
    }
    return (await bag.add(item, titleOf(item))).said;
  };
  /**
   * One press on a thing, on its tile (the owner, 2026-11-30: "too many steps to equip an item"): the thing held is
   * put away; a thing in their bag is held; a thing offered here is held, and put in their bag in the same press
   * where this page can. Its card opens with it, with what else there is to do with it.
   */
  const pressThing = (item: string, again = "Press it again to take it.") => async (): Promise<void> => {
    chosen = item;
    if (taking === item || puttingOn === item) return say("It is on its way: its files are being fetched and checked.");
    // A hat: one press puts it on, a press on the one worn takes it off (the owner's hats, docs/backlog/hats.md).
    if (opts.wear && wearing() === item) return takeOffNow();
    if (opts.holding() === item) {
      putAway = true;
      say((await opts.hold("")).said);
      return refresh();
    }
    if (opts.rule() === "none") {
      refresh();
      return say(`Can't be held here: ${opts.place?.() || "this place"} doesn't have items.`);
    }
    // One this place refuses by its own lists: said on it, and it stays in their bag.
    if (!allowedHere(item)) {
      refresh();
      return say(`${titleOf(item)}: ${ITEM_REFUSED_WORDS}.`);
    }
    const me = opts.me();
    const inBag = !!me && (bag.items() ?? []).includes(item);
    if (opts.wear && !items.known(item)) await items.describe(item);
    // An unsigned item tried here is never put in their bag: a bag is signed, and anyone can read it.
    // A thing that does something says how it is pressed once it is in hand (item-controls.ts). That line is the only one,
    // unless something went wrong: what they took up is drawn low in the view, where these lines stand.
    const own = !isHat(item) && !!items.known(item)?.does?.use;
    const [done, bagged] = await Promise.all([isHat(item) ? wearIt(item) : holdIt(item, again), inBag || isTryingItem(item) ? Promise.resolve(null) : own ? bagQuietly(item, me) : bagIt(item, me)]);
    if (askedWords) controls.signal(`hush:${askedWords}`);
    askedWords = "";
    const words = [done.ok && own ? "" : done.said, bagged ?? ""].filter(Boolean).join(" ");
    if (words) say(words);
    if (!done.ok) askedWords = words;
    refresh();
  };

  /** Put in whatever item they copied, or typed on the headset's keyboard. */
  const fromCopy = async () => {
    let text = "";
    const keyboard = opts.presenting?.() ? (opts.keyboard?.() ?? null) : null;
    if (keyboard) text = (await keyboard.ask({ title: "The item's address: naddr1… Paste it, or type it.", fits: "plain", maxLength: 420 }).catch(() => null)) ?? "";
    else {
      try {
        text = await (opts.copied ? opts.copied() : navigator.clipboard.readText());
      } catch {
        return say(copiedRefused("Copy an item's address"));
      }
    }
    const item = itemIn(text);
    if (!item) return say("That isn't an item's address. Copy one from the place that keeps the item, and press again.");
    const described = await items.describe(item);
    if (!described) return say("No description of that item could be found, so it wasn't put in your bag.");
    chosen = item;
    change(item, true);
  };

  /** What there is to do with the thing they chose, by id: drawn inside its card, beside its picture. */
  let cardActs: string[] = [];
  /**
   * The things from their bag they keep on their bar (`pinnedItems`, the owner: "user pinned items traveling across
   * worlds seamlessly"): as a door or their client says, else as this site kept them; null until they pin one.
   */
  let pinned: string[] | null = (() => {
    const came = arrivedSettings().pinnedItems;
    if (came) keepPinned(came);
    return came ? [...came] : keptPinned();
  })();
  const setPinned = (list: string[]) => {
    pinned = list.slice(0, PINNED_ITEMS_MOST);
    keepPinned(pinned);
  };
  reportSettings(
    "pinnedItems",
    () => (pinned ? { pinnedItems: pinned } : {}),
    // Their own client says what they keep there now: taken as their own press would be.
    (said) => {
      if (!said.pinnedItems) return;
      setPinned(said.pinnedItems);
      refresh();
    },
  );
  /** They put what they held away with their own hand, here. */
  let putAway = false;
  /** They took their hat off themselves, here; and the hat being put on just now. */
  let tookOff = false;
  let puttingOn = "";
  /** What they arrived wearing, until it has been put on here or found that it can't be: taken up as a held thing is. */
  let cameWearing = ((): WornThrough | null => {
    const came = arrivedSettings().wearing ?? keptWearing();
    return came && typeof came === "object" ? came : null;
  })();
  const wearOn = async (has: string[]): Promise<void> => {
    const came = cameWearing;
    cameWearing = null;
    if (!came || !opts.wear || wearing() || opts.rule() === "none" || !showsItems() || !has.includes(came.item)) return;
    const described = await items.describe(came.item);
    if (!described || !canBeWorn(described) || wearing()) return;
    // One for sale is still on their head only where they have it. Where they can't be asked yet, it waits.
    if (selling && !(await selling.settled(came.item))) return void (cameWearing ??= came);
    if (notTheirs(came.item) || wearing()) return;
    puttingOn = came.item;
    refresh();
    let done: { ok: boolean; said: string } = { ok: false, said: "" };
    try {
      done = await opts.wear(came.item, came.tints ?? bag.tints(came.item));
    } catch {
      /* it stays in their bag */
    }
    puttingOn = "";
    if (done.ok) say(`${described.title} is still on your head.`);
    refresh();
  };
  /**
   * What they arrived holding, until it has been taken in hand here or found that it can't be. A link says this,
   * and a link can be written by anyone: so it is acted on only for a thing in the visitor's own bag, as they
   * signed it, and its own logic runs unasked only if it is the very script they are said to have let run.
   */
  let cameHolding = ((): HeldThrough | null => {
    // What a door said comes first: it is what they had a moment ago. Where nothing was said (they opened this
    // place by its address, or loaded it again), it is what they last held here, kept by this site.
    const came = arrivedSettings().holding ?? keptHolding();
    return came && typeof came === "object" ? came : null;
  })();
  const carryOn = async (has: string[]): Promise<void> => {
    const came = cameHolding;
    cameHolding = null;
    if (!came || opts.holding() || opts.rule() === "none" || !showsItems() || !has.includes(came.item)) return;
    const described = await items.describe(came.item);
    if (!described || opts.holding()) return;
    if (selling && !(await selling.settled(came.item))) return void (cameHolding ??= came);
    if (notTheirs(came.item) || opts.holding()) return;
    if (described.script && came.script === described.script.sha256) allowScript(described.script.sha256);
    taking = came.item;
    refresh();
    let done: { ok: boolean; said: string } = { ok: false, said: "" };
    try {
      done = await opts.hold(came.item, came.tints ?? bag.tints(came.item));
    } catch {
      /* it stays in their bag */
    }
    taking = "";
    // Said only when it is in their hand: someone who arrives without it has lost nothing, and is told nothing.
    if (done.ok) say(`${items.known(came.item)?.title ?? "What you were holding"} is still in your hand.`);
    refresh();
  };
  /** What was in their hand, and on their head, when the tab was last drawn. */
  let drawnHolding = "";
  let drawnWearing = "";
  const refresh = () => {
    drawnHolding = opts.holding();
    drawnWearing = wearing();
    // Kept by this site too, so it is in their hand when they come back to it or load it again.
    const held = heldNow();
    if (held !== undefined) keepHolding(held);
    const wornThrough = wornNow();
    if (wornThrough !== undefined && opts.wear) keepWearing(wornThrough);
    for (const id of shown) controls.remove(id);
    shown = [];
    const me = opts.me();
    if (me !== wasMe) {
      wasMe = me;
      chosen = null;
      pages = 1;
      looked = false;
    }
    const has = me ? bag.items() : null;
    const rule = opts.rule();
    // Their bag is known: what they arrived holding is taken in hand again, once.
    if (has && cameHolding) void carryOn(has);
    if (has && cameWearing) void wearOn(has);
    /** What is offered here that they don't have, where they could take it. */
    // Shown wherever there are some, a bag that can be written or not: one press holds one anywhere (pressThing).
    const offers = (): string[] => [...new Set((opts.offered?.() ?? []).map((i) => itemCoordinate(i)).filter((i) => i && !(has ?? []).includes(i)))].slice(0, 12);
    const add = (...actions: UiAction[]) => {
      for (const a of actions) shown.push(a.id);
      controls.add(...actions.map((a) => ({ section: "bag", ...a })));
    };
    // The things they keep on their bar: each a key there, its picture its face. One press holds it, as on its tile;
    // on the one in their hand, puts it away. Where things can't be held here, dimmed, and still there.
    for (const item of pinned ?? []) {
      want(item);
      add({
        id: `bag-kept-${item.split(":")[1]!.slice(0, 8)}-${item.split(":")[2]}`.slice(0, 60),
        kept: true,
        icon: "save",
        picture: still(item),
        on: () => inUse(item),
        faint: () => opts.rule() === "none" || !allowedHere(item),
        label: () => `${titleOf(item)}${opts.holding() === item ? ", in your hand: press to put it away" : wearing() === item ? ", on your head: press to take it off" : ""}, kept on your bar${refusedHere(item)}`,
        short: () => titleOf(item),
        act: pressThing(item),
      });
    }
    controls.addSection({
      id: "bag",
      label: "Bag",
      icon: "save",
      note: () => {
        const here = rule === "play" ? "Items are part of play here: what people hold can reach you." : rule === "allowed" ? "Items work here." : "Nothing carried is drawn or works in this place.";
        // No key of theirs here, so no bag: said plainly, never as a reason to sign in.
        if (!me) return "No bag is kept on this visit.";
        if (has === null) {
          // Said once a look is over and found nothing to say: while one goes on, it is being looked for.
          if (looked && !lookingNow) return "Your bag couldn't be looked for just now.";
          // Past the first answers, in waves through the rest of their relays: how far it has got.
          const far = bag.looking();
          if (far) return far.asked < far.of ? `Still looking: ${far.asked} of your ${far.of} relays asked.` : "Still looking: waiting for your slowest relays.";
          return "Looking for your bag.";
        }
        if (!showsItems()) return `Items are off for you, so nothing of anyone's is fetched, drawn or run, and each thing is shown by its first letter.${has.length ? ` ${has.length === 1 ? "1 thing" : `${has.length} things`} in your bag.` : ""}`;
        if (has.length === 0) return `Your bag is empty. ${bag.canChange() ? (offers().length ? "Take one of the things offered here, or put an item in by its address." : "Put an item in by its address: copy it from the place that keeps the item.") : bag.canAdd() && offers().length ? "Take one of the things offered here." : "Things are put in it at your home."} ${here}`;
        return `${has.length === 1 ? "1 thing" : `${has.length} things`} in your bag. Anyone can see what is in it. ${here}`;
      },
      card: () => {
        const item = chosen ? items.known(chosen) : null;
        if (!item) return null;
        const tints = bag.tints(item.id);
        return {
          title: item.title,
          tag: opts.holding() === item.id ? "In your hand" : wearing() === item.id ? "On your head" : !allowedHere(item.id) ? ITEM_REFUSED_WORDS : has?.includes(item.id) ? "In your bag" : isTryingItem(item.id) ? "Trying" : "Offered here",
          proven: false,
          sub: isTryingItem(item.id) ? TRYING_WORDS : `Made by ${item.maker.slice(0, 8)}…`,
          copy: item.id,
          // Drawn as a plain box: why, by its cause (file-hosts.ts, `fileFaultLine`), after what its maker says of it.
          text: ((fault) => (fault ? `${item.summary ? `${item.summary} ` : ""}${fileFaultLine(fault)}` : item.summary))(items.fault?.(item) ?? (items.elsewhere?.(item) ? { cause: "elsewhere" as const, host: "" } : null)),
          picture: "",
          color: "",
          now: [],
          // What to do with it sits in the card with it: what it does while it is in their hand (the kit's own
          // rows for that, item-controls.ts), then holding it or putting it away, its colours, and keeping it.
          acts: [...(opts.holding() === item.id ? ["item-use", "item-second"] : []), ...cardActs],
          // The thing itself, large and turning, in the colours they chose for it.
          ...(previews && showsItems() ? { draw: () => previews.turning(item, tints, opts.motion?.() ?? controls.theme?.motion ?? true) } : {}),
        };
      },
    });
    /**
     * The unsigned items tried on this machine (`createItems({ trying })`, only on a host of the kit's own local
     * serving), as tiles: one press holds one. Never put in their bag, never said to the room, and said so on each.
     */
    const tryTiles = (): void => {
      add(
        ...(items.trying?.() ?? []).map(
          (item): UiAction => ({
            id: `bag-try-${item.d}`.slice(0, 60),
            kind: "tile",
            icon: "save",
            picture: still(item.id),
            on: () => chosen === item.id,
            label: () => `Try: ${item.title}${opts.holding() === item.id ? ", in your hand" : ""}. ${TRYING_WORDS}`,
            short: () => `Try: ${item.title}`,
            act: pressThing(item.id),
          }),
        ),
      );
    };
    /** The things offered here, as tiles: one press holds one (`pressThing`). */
    const offerTiles = (offered: string[]): void => {
      for (const item of offered) want(item);
      add(
        ...offered.map(
          (item): UiAction => ({
            id: `bag-offer-${item.split(":")[1]!.slice(0, 8)}-${item.split(":")[2]}`.slice(0, 60),
            kind: "tile",
            icon: "save",
            picture: still(item),
            on: () => chosen === item,
            // Not theirs yet: greyed, and still theirs to take with a press.
            faint: () => !inUse(item),
            label: () => `${titleOf(item)}${opts.holding() === item ? ", in your hand" : wearing() === item ? ", on your head" : ""}, offered here, not in your bag${showsItems() ? "" : ": shown by its letter while items are off"}`,
            short: () => titleOf(item),
            act: pressThing(item),
          }),
        ),
      );
    };
    // No key of theirs here, so no bag: what is offered can still be held, with one press. With nothing offered the
    // tab has nothing in it, and isn't shown.
    if (!me) {
      cardActs = [];
      offerTiles(offers());
      tryTiles();
      return;
    }
    /** The way back to items, first and plain, while they are off. */
    const itemsOn = (): void =>
      add({
        id: "bag-items-on",
        icon: "check",
        tone: "primary",
        label: "Turn items on",
        act: () => {
          setShowsItems(true);
          say("Items are on: drawn, and working where a place lets them, here and in the next world.");
          refresh();
        },
      });
    const housekeeping = (): void => {
      add({
        id: "bag-items",
        icon: "check",
        on: () => showsItems(),
        label: () => (showsItems() ? "Items: on" : "Items: off. Nothing of anyone's is fetched, drawn or run"),
        short: "Items",
        act: () => {
          setShowsItems(!showsItems());
          if (!showsItems() && opts.holding()) void opts.hold("");
          if (!showsItems() && wearing()) void opts.wear?.("");
          say(showsItems() ? "Items are drawn, here and in the next world that allows them." : "No item is fetched, drawn or run for you, here or in the next world.");
          refresh();
        },
      });
      // Where things are sold here, or they have one that is: whether others see the paid things they hold or wear
      // (decision 14).
      if (selling && (selling.open || (has ?? []).some((i) => selling.answer(i).is === "yours")))
        add({
          id: "bag-shows-bought",
          icon: "check",
          on: () => showsBought(),
          label: () => (showsBought() ? "Show what I bought: on. People see the paid things I hold or wear" : "Show what I bought: off. Nobody sees me holding or wearing a paid thing"),
          short: "Show bought",
          act: () => {
            setShowsBought(!showsBought());
            say(showsBought() ? "People here see the paid things you hold or wear." : "Nobody sees you holding or wearing a paid thing. You still see it.");
            refresh();
          },
        });
    };
    if (has === null) {
      if (!showsItems()) itemsOn();
      housekeeping();
      if (!looked) {
        looked = true;
        lookingNow = true;
        void bag.load().finally(() => {
          lookingNow = false;
          refresh();
        });
      } else
        add({
          id: "bag-again",
          icon: "turn",
          label: "Look again",
          act: () => {
            looked = false;
            refresh();
          },
        });
      return;
    }
    // What is in their hand is what the tab opens on: the thing they are most likely here about.
    if (chosen === null && opts.holding() && has.includes(opts.holding())) chosen = opts.holding();
    const holding = opts.holding();
    const away = (): UiAction => ({
      id: "bag-away",
      icon: "close",
      tone: chosen === holding ? "primary" : "normal",
      label: `Put ${titleOf(holding)} away`,
      short: "Away",
      act: async () => {
        // Their own hand put it away: it isn't taken out again for them in the next world.
        putAway = true;
        say((await opts.hold("")).said);
        // What the tab offers follows what is in their hand: with nothing in it, this is Hold again.
        refresh();
      },
    });
    const worn = wearing();
    const takeOff = (): UiAction => ({
      id: "bag-off",
      icon: "close",
      tone: chosen === worn ? "primary" : "normal",
      label: `Take ${titleOf(worn)} off`,
      short: "Off",
      act: () => takeOffNow(),
    });
    // Items switched off: the first thing in the tab, plain, so it can't be missed (the owner's own switch had been
    // pressed off once and kept, and every tile was a bare letter with nothing to say why). Their choice stays theirs.
    if (!showsItems()) itemsOn();
    // ---- The thing they chose: what to do with it comes first, with its picture.
    const firstOfTheirs = shown.length;
    if (chosen && has.includes(chosen)) {
      const item = chosen;
      const sale = saleOf(item);
      if (sale.is === "yours")
        add({ id: "bag-yours", kind: "line", icon: "check", label: `You have this${sale.until === null ? "" : `, until ${new Date(sale.until * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}`}${showsBought() ? "" : `. Only you see it held or worn: "Show what I bought" is off`}`, act: () => {} });
      if (sale.is === "not-here") {
        // For sale, and this page can't sell it: said where Hold or Wear would be. It can still be looked at.
        const words = sale.waits ? SALE_WAITS[sale.waits] : sale.asking ? "Checking whether you have it already: a moment." : NOT_SOLD_HERE;
        add({ id: "bag-not-sold-here", kind: "line", icon: "save", label: words, act: () => say(words) });
        // No answer came: it is asked again by itself, and now where they press.
        if (sale.waits && sale.waits !== "sign-in" && !sale.asking)
          add({
            id: "bag-check-again",
            icon: "check",
            tone: "primary",
            label: "Check again",
            act: async () => {
              const locked = await lockedNow(item);
              say(locked ?? `${titleOf(item)} is yours.`);
            },
          });
      } else if (sale.is === "for-sale" || sale.is === "not-known") {
        // A paid thing that isn't theirs: its price and "Buy", where Hold or Wear would be. The panel that buys it is
        // their sign-in address's own, which this page can't press.
        // With no answer to whether they have it, Buy is there: their sign-in address looks for what was paid first.
        const buying = sale.is === "not-known" && !sale.waits;
        const unfinished = sale.is === "for-sale" && !!sale.unfinished;
        const unsure = sale.is === "for-sale" ? sale.closed : undefined;
        add({
          id: "bag-buy",
          icon: "save",
          tone: "primary",
          label: buying ? `${sale.thing.name}: for sale, ${salePrice(sale.thing)}. Checking whether you have it…` : unsure === "checking" ? CHECKING_PAID : unsure === "unknown" ? `We don't know yet whether ${sale.thing.name} is paid. Look again` : unsure ? `Buy ${sale.thing.name} again: anything you paid is looked for first` : unfinished ? `Buy ${sale.thing.name} again: what you paid is looked for first` : `Buy ${sale.thing.name} · ${salePrice(sale.thing)}`,
          short: unsure === "checking" ? "Checking…" : unsure === "unknown" ? "Look again" : unfinished ? "Buy again" : "Buy",
          act: async () => {
            if (buying) return say("Checking whether you have it already: a moment.");
            if (unsure === "checking") return say(CHECKING_PAID);
            const priceOf = `${sale.thing.name}: ${salePrice(sale.thing)}`;
            // How it stands is said on the row, for as long as that is about this thing and it isn't theirs.
            const row = rowHere(controls, undefined, () => chosen === item && saleOf(item).is === "for-sale");
            say(unsure === "unknown" ? row.working(`Looking for ${sale.thing.name}…`) : row.working(`Asking ${askedName(worldSigner().host ?? "your sign-in address")}…`, priceOf));
            const { said } = await buyIt(item, (words) => say(row.working(words)));
            const after = saleOf(item);
            if (after.is === "for-sale" && after.closed === "unknown") return say(row.unknown(`Your ${sale.thing.sats.toLocaleString("en-US")} sats may have gone.`, () => void controls.run("bag-buy"), said));
            if (said === BUY_TOO_OFTEN) return say(row.no(NOT_PAID, NOT_PAID_SOON, said));
            if (said === NOT_PAID) return say(row.no(NOT_PAID, priceOf));
            row.clear();
            say(said);
          },
        });
      } else if (puttingOn === item) add({ id: "bag-taking", icon: "check", label: `Putting ${titleOf(item)} on…`, act: () => say("It is on its way: its files are being fetched and checked.") });
      else if (worn === item) add(takeOff());
      else if (isHat(item) && rule !== "none")
        add({
          id: "bag-wear",
          icon: "check",
          tone: "primary",
          label: `Wear ${titleOf(item)}`,
          short: "Wear",
          act: async () => {
            say((await wearIt(item)).said);
            refresh();
          },
        });
      else if (taking === item)
        // Taking a thing in hand fetches it and checks it, which can take a moment. Said, so that a second press
        // isn't made on a button that seems to have done nothing.
        add({ id: "bag-taking", icon: "check", label: `Taking ${titleOf(item)} in hand…`, act: () => say("It is on its way: its files are being fetched and checked.") });
      else if (holding === item) add(away());
      else if (rule === "none") {
        // Said where the button would be, and why: a button that isn't there can't be asked about.
        add({
          id: "bag-nohold",
          icon: "close",
          label: `Can't be held here: ${opts.place?.() || "this place"} doesn't have items`,
          act: () => say("Each place says whether things can be carried in it. Most let them; this one has turned them off."),
        });
      } else {
        add({
          id: "bag-hold",
          icon: "check",
          tone: "primary",
          // An item that does things of its own runs its maker's code, shut away: the second press is their yes.
          label: asking === item ? `Let it run, and hold ${titleOf(item)}` : `Hold ${titleOf(item)}`,
          act: async () => {
            say((await holdIt(item)).said);
            refresh();
          },
        });
      }
      // Its colours, where its maker lets a holder choose any: each press steps to the next.
      for (const tint of items.known(item)?.tints ?? []) {
        const now = bag.tints(item)[tint.slot] ?? tint.color;
        const at = TINT_PALETTE.findIndex((c) => c.color === now);
        add({
          id: `bag-tint-${tint.slot}`,
          kind: "swatch",
          color: now,
          icon: "check",
          label: `${tint.label}: ${TINT_PALETTE[at]?.name ?? "its maker's own"}`,
          short: tint.label,
          act: () => {
            const next = TINT_PALETTE[(at + 1) % TINT_PALETTE.length]!;
            const chosen = { ...bag.tints(item), [tint.slot]: next.color };
            bag.setTints(item, chosen);
            opts.tinted?.(item, chosen);
            say(`${tint.label}: ${next.name}. ${bag.canChange() ? "It goes with it to every world." : "For this place. Choose it at your home to keep it everywhere."}`);
            refresh();
          },
        });
      }
      // Kept on their bar, as a tab can be: one press there holds it, in every world.
      const onBar = (pinned ?? []).includes(item);
      const barFull = !onBar && (pinned ?? []).length >= PINNED_ITEMS_MOST;
      add({
        id: "bag-keep",
        icon: "check",
        on: () => onBar,
        label: onBar ? "On your bar. Take it off" : barFull ? "Your bar is full" : "Keep this on your bar",
        short: "Bar",
        act: () => {
          if (onBar) setPinned((pinned ?? []).filter((i) => i !== item));
          else if (barFull) return say(`Take a thing off your bar to keep ${titleOf(item)} on it: ${PINNED_ITEMS_MOST} at most.`);
          else setPinned([...(pinned ?? []), item]);
          say(onBar ? `${titleOf(item)} is off your bar.` : `${titleOf(item)} is on your bar, in every world: one press there holds it.`);
          refresh();
        },
      });
      if (bag.canChange()) add({ id: "bag-remove", icon: "close", label: `Take ${titleOf(item)} out of my bag`, act: () => change(item, false) });
    } else if (chosen && isTryingItem(chosen) && holding === chosen) {
      add(away());
    } else if (chosen && offers().includes(chosen)) {
      const item = chosen;
      if (holding === item) add(away());
      else if (worn === item) add(takeOff());
      else if (bag.canAdd()) add({ id: "bag-take", icon: "save", tone: "primary", label: `Put ${titleOf(item)} in my bag`, act: () => change(item, true) });
    }
    // Shown as a plain box because the visitor keeps files to the hosts they use: the way to let it come, in its card.
    const known = chosen ? items.known(chosen) : null;
    if (known && ownHostsOnly() && items.fault?.(known)?.cause === "elsewhere") {
      add({
        id: "bag-files-makers",
        icon: "check",
        label: "Load files from where their makers keep them",
        short: "Load it",
        act: () => {
          setOwnHostsOnly(false);
          say(`Things people carry are fetched from where their makers keep them again. Each maker's site learns your address, and when you were near the thing. "Only load files from hosts I use", under People, turns it back.`);
          refresh();
        },
      });
    }
    cardActs = shown.slice(firstOfTheirs);
    // Something else is in their hand than the thing they are looking at: the way to put it away is still here.
    if (holding && holding !== chosen) add(away());
    if (worn && worn !== chosen) add(takeOff());
    // ---- Everything they have, as the things themselves, side by side.
    const listed = has.slice(0, pages * PAGE);
    // What each is called is asked for a page at a time, for the things on show.
    for (const item of listed) want(item);
    add(
      ...listed.map(
        (item): UiAction => ({
          id: `bag-${item.split(":")[1]!.slice(0, 8)}-${item.split(":")[2]}`.slice(0, 60),
          kind: "tile",
          icon: "save",
          picture: still(item),
          on: () => chosen === item,
          // In the bag (and in hand, which is in the bag): the bag in its corner. One this place refuses: dimmed, and said.
          mark: "bag",
          faint: () => !allowedHere(item),
          label: () => `${titleOf(item)}${opts.holding() === item ? ", in your hand" : wearing() === item ? ", on your head" : ""}${forSaleWords(saleOf(item))}${showsItems() ? "" : ": shown by its letter while items are off"}${refusedHere(item)}`,
          short: () => titleOf(item),
          act: pressThing(item),
        }),
      ),
    );
    // What is offered here, after what they have; and what they are trying on this machine, last.
    offerTiles(offers());
    tryTiles();
    if (has.length > listed.length) {
      add({
        id: "bag-more",
        icon: "list",
        label: `Show more (${listed.length} of ${has.length})`,
        act: () => {
          pages++;
          refresh();
        },
      });
    }
    // ---- Housekeeping, last: looked for again when they ask, since something put in at their home a moment ago is there then.
    housekeeping();
    // Looked for again at their press: the bag, and every thing shown in it that wasn't found (the store's hold let go).
    add({ id: "bag-look", icon: "turn", label: "Look again", short: "Look", act: () => (items.lookAgain?.(listed.filter((item) => !items.known(item))), void bag.load(true).then(refresh)) });
    if (bag.canChange()) add({ id: "bag-add", icon: "save", label: () => (opts.presenting?.() && opts.keyboard?.() ? "Put in an item by its address" : "Put in the item I copied"), short: "Add", act: () => void fromCopy() });
  };

  let drawing = false;
  const soon = () => {
    if (drawing) return;
    drawing = true;
    queueMicrotask(() => {
      drawing = false;
      refresh();
    });
  };
  bag.onChange(soon);
  selling?.onChange(soon);
  onItemsChange(soon);
  // A newer note for a thing in the bag, or its maker deleted it: its tile is drawn again from what is known now.
  items.onChange?.(() => soon());
  // A thing's picture is ready: the tiles are drawn again with it.
  previews?.onChange(soon);
  // What is in their hand goes with them through the next door (settings.ts): the thing, its colours, and the mark
  // of its own logic where that is running for them. Nothing in hand says nothing, so what they arrived holding
  // goes on through a place where it couldn't be held: unless they put it away themselves, which is said.
  /** In their hand, and known not to be in their bag: it isn't carried through a door. */
  const notInBag = (item: string): boolean => {
    const has = opts.me() ? bag.items() : null;
    return !opts.me() || (has !== null && !has.includes(item));
  };
  const heldNow = (): HeldThrough | "" | undefined => {
    const item = opts.holding();
    if (!item) return putAway ? "" : undefined;
    // Not carried: the next world wouldn't take it up, and saying it would be saying something untrue.
    if (notInBag(item)) return undefined;
    const script = items.known(item)?.script?.sha256;
    const tints = bag.tints(item);
    return { item, ...(Object.keys(tints).length ? { tints } : {}), ...(script && scriptAllowed(script) ? { script } : {}) };
  };
  /** What is on their head, as it goes through a door: as what is in their hand does, without a script. */
  const wornNow = (): WornThrough | "" | undefined => {
    const item = wearing();
    if (!item) return tookOff ? "" : undefined;
    if (notInBag(item)) return undefined;
    const tints = bag.tints(item);
    return { item, ...(Object.keys(tints).length ? { tints } : {}) };
  };
  if (opts.wear)
    reportSettings(
      "wearing",
      () => {
        const worn = wornNow();
        return worn === undefined ? {} : { wearing: worn };
      },
      // Their own client says what is on their head now: acted on exactly as a link's word is, and no further.
      (said) => {
        const next = said.wearing;
        if (next === undefined) return;
        void (async () => {
          if (next === "") {
            if (!wearing()) return;
            tookOff = true;
            await opts.wear!("").catch(() => {});
            return refresh();
          }
          if (wearing() === next.item) return;
          tookOff = false;
          cameWearing = next;
          refresh();
        })();
      },
    );
  reportSettings(
    "holding",
    () => {
      const held = heldNow();
      return held === undefined ? {} : { holding: held };
    },
    // Their own client says what is in their hand now: they took something up, or put it away, in the menu the
    // client draws above this world, where the Bag is the client's own tab (settings.ts, `changeSettings`). It is
    // acted on exactly as a link's word is, and no further: taken in hand only if it is in their own bag as they
    // signed it, where this place lets things be carried, and with its own logic running unasked only if it is the
    // very script named. Putting away is always done.
    (said) => {
      const next = said.holding;
      if (next === undefined) return;
      void (async () => {
        if (next === "") {
          if (!opts.holding()) return;
          putAway = true;
          await opts.hold("").catch(() => {});
          return refresh();
        }
        if (opts.holding() === next.item) return;
        // One thing in hand at a time: what was there is put away first, as their own press on another does.
        if (opts.holding()) await opts.hold("").catch(() => {});
        putAway = false;
        cameHolding = next;
        refresh();
      })();
    },
  );
  refresh();
  // What is in their hand can change from elsewhere: the bar, a key, a rule of the place, another press still on
  // its way. The tab follows it, so it never offers to put away what isn't held, or to hold what is.
  const watch = setInterval(() => {
    if ((!taking && opts.holding() !== drawnHolding) || (!puttingOn && wearing() !== drawnWearing)) refresh();
  }, 400);
  (watch as { unref?: () => void }).unref?.();
  return {
    refresh,
    press: (item, again) => pressThing(item, again)(),
    hats() {
      if (!opts.wear || !opts.me()) return [];
      const out: { item: string; title: string; price?: string; bought?: true; elsewhere?: true }[] = [];
      for (const item of bag.items() ?? []) {
        if (!items.known(item)) {
          want(item);
          continue;
        }
        if (isHat(item) && allowedHere(item)) out.push({ item, title: titleOf(item), ...priced(item) });
      }
      return out;
    },
    hatsOffered(offered) {
      if (!opts.wear) return [];
      const mine = new Set(opts.me() ? (bag.items() ?? []) : []);
      const out: { item: string; title: string; price?: string; bought?: true; elsewhere?: true }[] = [];
      for (const item of offered) {
        if (mine.has(item) || out.some((o) => o.item === item)) continue;
        if (!items.known(item)) {
          want(item);
          continue;
        }
        if (isHat(item) && allowedHere(item)) out.push({ item, title: titleOf(item), ...priced(item) });
      }
      return out;
    },
    async buy(item) {
      if (!selling) return { ok: false, said: "Nothing is sold here." };
      return buyIt(item);
    },
    async wear(item) {
      if (!opts.wear) return { ok: false, said: "Nothing is worn on the head in this place." };
      if (!item) {
        tookOff = true;
        const done = await opts.wear("");
        refresh();
        return done;
      }
      const me = opts.me();
      const inBag = !!me && (bag.items() ?? []).includes(item);
      // Worn and, where it isn't in their bag yet, put in it in the same press (adding only), as a tile's one press does.
      const [done, bagged] = await Promise.all([wearIt(item), inBag ? Promise.resolve(null) : bagIt(item, me)]);
      refresh();
      return { ok: done.ok, said: bagged ? `${done.said} ${bagged}` : done.said };
    },
    leftBehind() {
      const left = [opts.holding(), wearing()].filter((item) => item && notInBag(item));
      if (!left.length) return null;
      const names = left.map(titleOf).join(" and ");
      return `${names} ${left.length > 1 ? "stay" : "stays"} here: ${left.length > 1 ? "they aren't" : "it isn't"} in your bag, so ${left.length > 1 ? "they aren't" : "it isn't"} carried through a door.`;
    },
  };
}
