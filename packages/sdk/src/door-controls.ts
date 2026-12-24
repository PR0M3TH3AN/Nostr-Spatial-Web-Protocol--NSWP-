/**
 * A door's details in the menu, as an item's are: choose a door from the
 * list, and its card says what it is, the lines under it say what its world
 * offers, and one button takes it. The owner, 2026-11-21: "in the menus
 * doors need a details section like the items with this same info and a
 * travel here button." (NSWP `docs/backlog/doors-03-details-and-travel.md`.)
 *
 * The same in every world's Travel tab and wherever a client lists doors, so
 * a door reads the same in a list as it does standing in front of it: the
 * same list of what it offers, in the same words, as the tiles beside it.
 *
 * **"Travel here" is taking the door.** This never sends anyone anywhere
 * itself: it calls the page's own `travel`, which is whatever pointing at
 * that door and pressing it does, through the visitor's Airlock and every
 * check a door goes through.
 */
import type { Offer } from "@nswp/core";
import { OFFER_LINE_ICONS } from "./offer-icons.js";
import type { Controls, UiAction, UiCard, UiSection } from "./ui/model.js";

/** What opens a door's world's details, over its door and in the menu: one wording everywhere. */
export const DOOR_ABOUT = "More about this world";

/** One door, as a list shows it. */
export interface MenuDoor {
  /** Unique among the doors listed: a coordinate, a name, an index. */
  id: string;
  /** What its sign says. */
  title: string;
  /** Where it leads, shown in full. */
  url: string;
  /**
   * Whether the place's own site vouches for the key that announced it, as the page last checked: `verified`,
   * `listed` (on a list, not vouched for), or `unknown` (nobody looked: a door in a world doesn't ask). Only a page
   * that checked may say either of the first two.
   */
  vouched: "verified" | "listed" | "unknown" | "unchecked" | "not-verified";
  /** Whose list it is on, for a door `listed`. */
  listedBy?: string | null;
  /** What it offers (the core's `worldOffers`), or null where its maker has said nothing for themselves. */
  offers: readonly Offer[] | null;
}

export interface DoorControlsOptions {
  /** Which section of the menu the doors are listed in: the kit's Travel by default. A section of the page's own is added first, or named with `label`. */
  section?: string;
  /** The section's name, for a section of the page's own that hasn't been added yet. */
  label?: string;
  doors(): readonly MenuDoor[];
  /** Take this door: the page's own way, through the visitor's Airlock. */
  travel(door: MenuDoor): void;
  /** Show what the chosen door's world says of itself (door-details.ts): "More about this world", under "Travel here". Left out, no such row. */
  about?(door: MenuDoor): void;
  /** What else this page offers for a chosen door (saving it, say), as the menu's own actions. Shown after "Travel here". */
  also?(door: MenuDoor): UiAction[];
}

export interface DoorControls {
  /** Draw the list again: the doors changed, or what is known of one did. */
  refresh(): void;
  /** Show one door's details, or the list again with null. */
  choose(id: string | null): void;
  /** The door whose details are shown, or null. */
  chosen(): MenuDoor | null;
}

/** What is known of whether a door's site vouches for it, in the Airlock's own words: one fact, one sentence, everywhere. */
export function vouchedWords(door: Pick<MenuDoor, "vouched" | "listedBy">): string {
  if (door.vouched === "verified") return "Verified for this site";
  if (door.vouched === "listed") return door.listedBy ? `Listed by ${door.listedBy}, not verified` : "Listed, not verified";
  // A hall's door, which nothing has checked until the visitor asks (follow-hall.ts, "Check this site").
  if (door.vouched === "unchecked") return "Not checked";
  if (door.vouched === "not-verified") return "Not verified for this site";
  return "";
}

export function addDoorControls(controls: Controls, opts: DoorControlsOptions): DoorControls {
  const section = opts.section ?? "travel";
  let shown: string[] = [];
  let chosenId: string | null = null;
  const find = () => (chosenId ? (opts.doors().find((d) => d.id === chosenId) ?? null) : null);

  const card = (door: MenuDoor): UiCard => ({
    title: door.title,
    tag: vouchedWords(door),
    proven: door.vouched === "verified",
    sub: door.url,
    copy: "",
    text: door.offers ? "" : "Its maker hasn't said anything about it themselves, so nothing is said here about what it offers.",
    picture: "",
    // No face: a door isn't a person. A renderer draws the first letter of its name in the colour of a door.
    color: "",
    now: [],
  });

  /** The rows to show now: the list, or the chosen door's details. */
  const rows = (): UiAction[] => {
    const door = find();
    if (chosenId && !door) chosenId = null;
    if (!door) {
      // The list: one row for each door. Choosing one shows its details; it doesn't take it.
      return opts.doors().map((d, i): UiAction => ({ id: `door-detail:${i}`, icon: "door", label: d.title, short: "Door", act: () => choose(d.id) }));
    }
    return [
      { id: "door-travel", icon: "door", label: "Travel here", tone: "primary", act: () => opts.travel(door) },
      ...(opts.about ? [{ id: "door-about", icon: "note", label: DOOR_ABOUT, act: () => opts.about!(door) } satisfies UiAction] : []),
      ...(opts.also?.(door) ?? []),
      { id: "door-back", icon: "list", label: "Back to every door", act: () => choose(null) },
      // What it offers: read, never pressed. The same words as the tiles beside the door.
      ...(door.offers ?? []).map(
        (o): UiAction => ({ id: `door-offer:${o.id}`, kind: "line", icon: OFFER_LINE_ICONS[o.id], label: o.words, on: () => o.on, act: () => {} }),
      ),
    ];
  };

  // Drawn again by changing only what changed: the rows that went are taken out, and the rest put in at once (a row
  // already there is replaced where it stands). Each change to the controls draws the menu again, and a hall's doors
  // are refreshed each time one comes or goes as the visitor walks: taking every row out and putting each back drew
  // the whole menu twice for each door, every time (BitPortal's Cyberspace soak, 2026-12-11).
  const refresh = () => {
    const next = rows().map((a) => ({ section, ...a }));
    const ids = next.map((a) => a.id);
    const keep = new Set(ids);
    for (const id of shown) if (!keep.has(id)) controls.remove(id);
    // Rows kept stay where they are and new ones go after them: where that would put them out of order (a new row
    // before a kept one), every row is taken out first, so they are drawn in this order.
    const kept = shown.filter((id) => keep.has(id));
    const inOrder = kept.every((id, i) => id === ids[i]);
    if (!inOrder) for (const id of kept) controls.remove(id);
    shown = ids;
    if (next.length) controls.add(...next);
  };

  const choose = (id: string | null) => {
    chosenId = id;
    refresh();
  };

  // The section's card is this door's while one is chosen, and none while the list is shown.
  // Added to whatever the section already is: its name, icon and note stay its own.
  const given: Partial<UiSection> = {
    id: section,
    ...(opts.label ? { label: opts.label } : {}),
    card: () => {
      const door = find();
      return door ? card(door) : null;
    },
  };
  controls.addSection(given as UiSection);
  refresh();
  return { refresh, choose, chosen: find };
}
