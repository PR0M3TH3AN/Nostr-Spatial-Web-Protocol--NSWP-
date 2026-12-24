/**
 * A page taking a hall of doors' doorways as they come and go (the hall of doors, step 3; the orchestrator's names of
 * 2026-12-02). One kit piece for every page: our worlds', the template's, BitPortal's. The page keeps its own list of
 * doors, for walking into one and aiming at one, and its own way through the visitor's Airlock; this tells it what
 * came and what went (before the hall disposes it), and lists the hall's standing doors in a section of the menu.
 *
 *   const followed = followHall(hall, { add: (g) => doors.add(g), drop: (g) => doors.delete(g), travel: (g) => go(g), controls });
 *
 * **A feeder may not make the kit's claims.** A hall can be fed by any world's code. A feeder's own words (a door's
 * `label` and `why`) are drawn as the world's. What is said about another world is drawn only from what the kit itself
 * checked:
 * - **its announcement** (`HallDoor.announcement`): signed, and naming where the door leads; then the tiles beside it,
 *   what kind of place it is and what it does with items, from that announcement;
 * - **a list naming it** (`HallDoor.listedBy`): signed, and naming its world; then "Listed by …";
 * - **whether its site vouches for it:** never from a feeder. Its card says "Not checked", with "Check this site",
 *   which asks that site for its manifest at the visitor's own press (their address goes to that site only when they
 *   ask), and keeps the answer a day;
 * - **what people thought of it:** the kit's own tally (`createDoorRatings`), asked once for each page of doors.
 */
import { mayFetchUnasked } from "./unasked.js";
import { decodeNaddr, LIMITS, parseListEvent, parseManifest, parseWorldEvent, shortNpub, verifyEvent, verifyOrigin, wellKnownUrl, worldOffers, WORLD_KIND, type NostrEvent, type Offer, type World, queryRelays } from "@nswp/core";
import { addDoorControls, type MenuDoor } from "./door-controls.js";
import type { DoorHall, HallDoor } from "./door-hall.js";
import { HALL_WORDS } from "./door-hall.js";
import { createDoorRatings, type DoorRatings } from "./door-ratings.js";
import type { PortalGate } from "./home.js";
import type { Controls } from "./ui/model.js";

/** The menu's section for a hall's doors, where a page names none. */
export const HALL_SECTION = "Doors here";
/** How long the answer to "Check this site" is kept, in milliseconds: a day. */
export const SITE_CHECK_KEPT_MS = 24 * 60 * 60 * 1000;

export interface HallPageHooks {
  /** A doorway came: put it in the page's own list (for walking into it, aiming at it). */
  add(gate: PortalGate): void;
  /** A doorway went: take it out. Told before the hall disposes it. */
  drop(gate: PortalGate): void;
  /** Take this door: the page's own way, through the visitor's Airlock. */
  travel(gate: PortalGate): void;
  /** Show what this door's world says of itself (door-details.ts): the menu's "More about this world". Left out, no such row. */
  about?(gate: PortalGate): void;
  controls: Controls;
  /** The menu section's name. Left out, `HALL_SECTION`. */
  section?: string;
  /** For what people thought of each place: the visitor's key here, and the people they follow where they have let this page see who that is. Left out, no ratings. */
  ratings?: { me(): string | null; counted(): readonly string[] | null; relays?: string[]; query?: typeof queryRelays };
  /** How a site's manifest is fetched. Left out, the page's own `fetch`. */
  fetch?: typeof fetch;
  /** Where "Check this site"'s answers are kept. Left out, the page's own `localStorage`. */
  storage?: Pick<Storage, "getItem" | "setItem"> | null;
  now?: () => number;
}

/** What the kit checked of one door: never more than it could check. */
export interface HallChecked {
  /** Its own announcement, where one came, was signed and names where the door leads. */
  world: World | null;
  /** The place, by its coordinate, where the kit knows it. */
  coordinate: string | null;
  /** What it offers, from that announcement only. */
  offers: Offer[] | null;
  /** Whose signed list names it, as a short npub, once checked. */
  listedBy: string | null;
  /** Its site's own word, where the visitor asked for it: true or false; null where nobody asked. */
  vouched: boolean | null;
}

export interface FollowedHall {
  /** What the kit checked of the door a doorway is. */
  checked(gate: PortalGate): HallChecked | null;
  /** "Check this site": ask that door's site whether it vouches for its announcement. Null where there is nothing to ask with. */
  checkSite(gate: PortalGate): Promise<boolean | null>;
  /** Stop: the page is told nothing more, and the section is emptied. */
  stop(): void;
}

const placeOf = (door: HallDoor): string | null => {
  try {
    if (door.destination.naddr) {
      const a = decodeNaddr(door.destination.naddr);
      return a.kind === WORLD_KIND ? `${WORLD_KIND}:${a.pubkey}:${a.identifier}` : null;
    }
  } catch {
    /* not one */
  }
  return null;
};
const sameUrl = (a: string, b: string): boolean => {
  try {
    return new URL(a).href === new URL(b).href;
  } catch {
    return false;
  }
};

/** Check what a feeder handed of a door: only what is signed and names where the door leads is kept. */
export function checkHallDoor(door: HallDoor): Omit<HallChecked, "vouched"> {
  let world: World | null = null;
  if (door.announcement && verifyEvent(door.announcement)) {
    const read = parseWorldEvent(door.announcement);
    const named = placeOf(door);
    // Where the door leads, by its address or by its coordinate, is the announcement's own.
    if (read.ok && ((door.destination.url && sameUrl(door.destination.url, read.value.url)) || (named && named === read.value.coordinate))) world = read.value;
  }
  const coordinate = world?.coordinate ?? placeOf(door);
  let listedBy: string | null = null;
  if (coordinate && door.listedBy && verifyEvent(door.listedBy)) {
    const list = parseListEvent(door.listedBy, { requireSigned: true });
    if (list.ok && list.value.worlds.includes(coordinate)) listedBy = shortNpub(door.listedBy.pubkey);
  }
  const offers = world ? worldOffers({ modes: world.modes, capabilities: world.capabilities, ...(world.items ? { items: world.items } : {}), ...(world.access?.length ? { access: world.access } : {}) }) : null;
  return { world, coordinate, offers, listedBy };
}

export function followHall(hall: DoorHall, page: HallPageHooks): FollowedHall {
  const now = page.now ?? (() => Date.now());
  const fetchFn = page.fetch ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  const store = (() => {
    if (page.storage !== undefined) return page.storage;
    try {
      return globalThis.localStorage ?? null;
    } catch {
      return null;
    }
  })();
  const followed = new Set<PortalGate>();
  const checks = new WeakMap<HallDoor, Omit<HallChecked, "vouched">>();
  const ratingsOf = new WeakMap<HallDoor, DoorRatings>();
  const ids = new WeakMap<PortalGate, string>();
  let nextId = 0;
  let stopped = false;

  const checkOf = (door: HallDoor) => {
    let c = checks.get(door);
    if (!c) checks.set(door, (c = checkHallDoor(door)));
    return c;
  };
  const siteKey = (world: World) => `nswp:site-vouched:${world.coordinate ?? world.url}`;
  const keptAnswer = (world: World): boolean | null => {
    try {
      const kept = JSON.parse(store?.getItem(siteKey(world)) ?? "null") as { verified?: unknown; at?: unknown } | null;
      return kept && typeof kept.verified === "boolean" && typeof kept.at === "number" && now() - kept.at < SITE_CHECK_KEPT_MS ? kept.verified : null;
    } catch {
      return null;
    }
  };
  const doorOf = (gate: PortalGate) => hall.doorOf(gate);
  /** What a doorway shows that the kit checked: its tiles, its kind, its items rule, and the counted people's mark. */
  const dress = (gate: PortalGate) => {
    const door = doorOf(gate);
    if (!door) return;
    const c = checkOf(door);
    if (c.offers) gate.setOffers(c.offers);
    if (c.world?.category) gate.setCategory(c.world.category);
    // Its rule and its own lists, from the announcement the kit checked: "Only some items here" where it has lists.
    if (c.world) gate.setItems(c.world);
    const ratings = ratingsOf.get(door);
    if (ratings && c.coordinate) gate.setRating(ratings.mark(c.coordinate));
  };

  // ---- Doorways coming and going: told to the page, the gone ones before the hall disposes them.
  const sync = () => {
    if (stopped) return;
    const standing = new Set(hall.gates());
    for (const gate of [...followed]) {
      if (standing.has(gate)) continue;
      followed.delete(gate);
      page.drop(gate);
    }
    for (const gate of standing) {
      if (followed.has(gate)) continue;
      followed.add(gate);
      ids.set(gate, `hall-${++nextId}`);
      dress(gate);
      page.add(gate);
    }
    menu.refresh();
  };

  // ---- What people thought: one question for each page of doors, of the places the kit knows.
  const onPage = (doors: readonly HallDoor[]) => {
    if (!page.ratings || stopped) return;
    const known = doors.map((d) => ({ door: d, c: checkOf(d) })).filter((d) => d.c.coordinate);
    if (!known.length) return;
    const ratings = createDoorRatings({
      doors: known.map((d) => ({ world: d.c.coordinate!, url: d.c.world?.url ?? d.door.destination.url ?? "" })),
      me: page.ratings.me,
      counted: page.ratings.counted,
      ...(page.ratings.relays ? { relays: page.ratings.relays } : {}),
      ...(page.ratings.query ? { query: page.ratings.query } : {}),
    });
    for (const d of known) ratingsOf.set(d.door, ratings);
    ratings.onChange(() => {
      for (const gate of followed) if (known.some((d) => d.door === doorOf(gate))) dress(gate);
    });
    void ratings.load();
  };

  // ---- The menu: the hall's standing doors in a section of their own.
  const asked = new WeakSet<HallDoor>();
  const checking = new WeakSet<HallDoor>();
  const answers = new WeakMap<HallDoor, boolean>();
  const vouchedOf = (door: HallDoor): MenuDoor["vouched"] => {
    const c = checkOf(door);
    const answer = answers.get(door) ?? (c.world ? keptAnswer(c.world) : null);
    if (answer === true) return "verified";
    if (c.listedBy) return "listed";
    return answer === false ? "not-verified" : "unchecked";
  };
  const gateById = (id: string) => [...followed].find((g) => ids.get(g) === id) ?? null;
  const menu = addDoorControls(page.controls, {
    section: "hall-doors",
    label: page.section ?? HALL_SECTION,
    doors: () =>
      [...followed].flatMap((gate) => {
        const door = doorOf(gate);
        if (!door) return [];
        const c = checkOf(door);
        return [{ id: ids.get(gate)!, title: door.label, url: c.world?.url ?? door.destination.url ?? "A world on Nostr", vouched: vouchedOf(door), listedBy: c.listedBy, offers: c.offers } satisfies MenuDoor];
      }),
    travel: (d) => {
      const gate = gateById(d.id);
      if (gate) page.travel(gate);
    },
    ...(page.about
      ? {
          about: (d: MenuDoor) => {
            const gate = gateById(d.id);
            if (gate) page.about!(gate);
          },
        }
      : {}),
    also: (d) => {
      const gate = gateById(d.id);
      const door = gate ? doorOf(gate) : null;
      if (!gate || !door) return [];
      const c = checkOf(door);
      const out = [];
      if (door.picture && !door.pictureNow && !asked.has(door))
        out.push({ id: `hall-see-${d.id}`, icon: "turn" as const, label: HALL_WORDS.see, act: () => (asked.add(door), hall.seeWhereItLeads(gate), menu.refresh()) });
      if (c.world && answers.get(door) === undefined && keptAnswer(c.world) === null)
        out.push({ id: `hall-check-${d.id}`, icon: "check" as const, label: checking.has(door) ? "Checking this site…" : "Check this site", act: () => void checkSite(gate) });
      return out;
    },
  });

  const checkSite = async (gate: PortalGate): Promise<boolean | null> => {
    const door = doorOf(gate);
    const world = door ? checkOf(door).world : null;
    if (!door || !world || checking.has(door)) return null;
    const kept = keptAnswer(world);
    if (kept !== null) return kept;
    checking.add(door);
    menu.refresh();
    let verified = false;
    try {
      const at = wellKnownUrl(world.url);
      // A site an announcement names: asked only on a public name (`mayFetchUnasked`), with no redirect followed.
      if (!mayFetchUnasked(at)) throw new Error("not a public site");
      // Asked at the visitor's own press only: their address goes to that site because they asked.
      const res = await fetchFn(at, { credentials: "omit", referrerPolicy: "no-referrer", redirect: "error" });
      if (res.ok) {
        const text = await res.text();
        const bytes = new TextEncoder().encode(text).length;
        if (bytes <= LIMITS.manifestBytes) {
          const manifest = parseManifest(JSON.parse(text), { byteLength: bytes });
          verified = manifest.ok && verifyOrigin(world, manifest.value, at).verified;
        }
      }
    } catch {
      verified = false;
    }
    checking.delete(door);
    answers.set(door, verified);
    try {
      store?.setItem(siteKey(world), JSON.stringify({ verified, at: now() }));
    } catch {
      /* kept for this visit only */
    }
    menu.refresh();
    return verified;
  };

  const stopGates = hall.onGates(sync);
  const stopPages = hall.onPage(onPage);
  sync();
  return {
    checked(gate) {
      const door = doorOf(gate);
      if (!door) return null;
      const c = checkOf(door);
      return { ...c, vouched: answers.get(door) ?? (c.world ? keptAnswer(c.world) : null) };
    },
    checkSite,
    stop() {
      if (stopped) return;
      stopped = true;
      stopGates();
      stopPages();
      for (const gate of [...followed]) page.drop(gate);
      followed.clear();
      menu.refresh();
    },
  };
}

