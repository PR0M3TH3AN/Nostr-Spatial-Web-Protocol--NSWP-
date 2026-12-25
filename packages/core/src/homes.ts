/**
 * A Home people visit, and the doors in it (protocol/07-homes.md, "A Home people visit"). Its layout says "my worlds",
 * not a list of doors: which of its owner's announced worlds stand in it, and where, is worked out here from what they
 * announced. Nothing here asks a network. Whoever draws the Home finds the announcements and checks each world's site.
 */
import { isHex64 } from "./event.js";
import { FOYER, portalTarget, type Layout } from "./layout.js";
import { normalizeUrl } from "./destination.js";
import type { World } from "./world.js";

const isOwn = (layout: Layout, w: World): boolean => isHex64(layout.pubkey) && w.pubkey === layout.pubkey && !!w.coordinate;

/** An owner's own announcements, the newest of each world. */
function newestOf(layout: Layout, announcements: readonly World[]): Map<string, World> {
  const newest = new Map<string, World>();
  for (const w of announcements) {
    if (!isOwn(layout, w)) continue;
    const had = newest.get(w.coordinate!);
    if (!had || w.createdAt > had.createdAt) newest.set(w.coordinate!, w);
  }
  return newest;
}

/**
 * The owner's worlds that may have a door here, in order: those they put first, then the newest by when each was first
 * announced. Without the Home itself, what they hid and what they retired. A world by invitation, or found only through
 * doors, is in it only where they put it first; so are all of them where the layout says `worlds` `off`. A layout that
 * says nothing of worlds has none.
 */
export function homeWorlds(layout: Layout, announcements: readonly World[]): World[] {
  if (!layout.worlds || layout.status === "retired") return [];
  const worlds = newestOf(layout, announcements);
  for (const [at, w] of worlds) if (w.d === layout.d || w.status === "retired" || layout.hidden?.includes(at)) worlds.delete(at);
  const first = (layout.first ?? []).map((at) => worlds.get(at)).filter((w): w is World => !!w);
  if (layout.worlds === "off") return first;
  const since = (w: World) => w.publishedAt ?? w.createdAt;
  const rest = [...worlds.values()].filter((w) => !first.includes(w) && !w.byInvitation && !w.discovery);
  return [...first, ...rest.sort((a, b) => since(b) - since(a) || (a.d < b.d ? -1 : 1))];
}

/** A door the owner set by hand: which of the layout's `items` it is, where, and to which address or world. */
export interface PlacedDoor {
  item: number;
  position: readonly [number, number, number];
  coordinate?: string;
  url?: string;
}

/** The doors set by hand, without those to a world of the owner's own that they hid or retired. */
export function homePlaced(layout: Layout, announcements: readonly World[]): PlacedDoor[] {
  const own = newestOf(layout, announcements);
  const gone = new Set(layout.hidden ?? []);
  for (const [at, w] of own) if (w.status === "retired") gone.add(at);
  const goneUrls = new Set([...own].filter(([at]) => gone.has(at)).map(([, w]) => normalizeUrl(w.url)));
  return layout.items.flatMap((p, item): PlacedDoor[] => {
    if (p.source !== "builtin" || p.type !== "portal") return [];
    const to = portalTarget(p.args[0]);
    if (!to) return [];
    if ("url" in to) return goneUrls.has(normalizeUrl(to.url)) ? [] : [{ item, position: p.position, url: to.url }];
    return gone.has(to.coordinate) ? [] : [{ item, position: p.position, coordinate: to.coordinate }];
  });
}

export interface HomeDoors<W> {
  /** Which world stands at which place (`FOYER.doors`, from 1). */
  doors: { world: W; place: number }[];
  /** Where the door to all of the owner's worlds stands, or null where every one has a door (or none is wanted). */
  list: number | null;
  /** Doors set by hand where the way back stands: the place each goes to instead, or null where none is left. */
  moved: { item: number; place: number | null }[];
}

/**
 * Which world stands where in a `foyer`. `worlds` in their order (`homeWorlds`), `placed` the doors set by hand
 * (`homePlaced`): one of those keeps its place, and its world gets no second door. The way back's place is never given
 * away. With more worlds than places one of them is the list's, unless `list` is false (a layout with `worlds` `off`).
 */
export function homeDoors<W extends Pick<World, "coordinate" | "url">>(o: { worlds: readonly W[]; placed?: readonly PlacedDoor[]; list?: boolean }): HomeDoors<W> {
  const placed = o.placed ?? [];
  const spot = (n: number) => FOYER.doors[n - 1]!;
  const near = (p: PlacedDoor, n: number) => Math.hypot(p.position[0] - spot(n)[0], p.position[2] - spot(n)[2]) < FOYER.apart - 1e-6;
  const inTheWay = placed.filter((p) => near(p, FOYER.main));
  const standing = placed.filter((p) => !inTheWay.includes(p));
  const free = FOYER.doors.map((_, i) => i + 1).filter((n) => n !== FOYER.main && !standing.some((p) => near(p, n)));
  const moved = inTheWay.map((p) => ({ item: p.item, place: free.shift() ?? null }));
  const has = (w: W) => placed.some((p) => (p.coordinate !== undefined && p.coordinate === w.coordinate) || (p.url !== undefined && normalizeUrl(p.url) === normalizeUrl(w.url)));
  const worlds = o.worlds.filter((w) => !has(w));
  let list: number | null = null;
  if (worlds.length > free.length && o.list !== false && free.length) {
    list = free.includes(FOYER.list) ? FOYER.list : free[free.length - 1]!;
    free.splice(free.indexOf(list), 1);
  }
  return { doors: worlds.slice(0, free.length).map((world, i) => ({ world, place: free[i]! })), list, moved };
}

/**
 * The layout as it is drawn: the doors set by hand that still lead somewhere (`homePlaced`), each where `homeDoors` left
 * it, and everything else untouched. One whose place is the way back's and that found no other isn't drawn.
 */
export function homeToDraw(layout: Layout, placed: readonly PlacedDoor[], moved: HomeDoors<unknown>["moved"] = []): Layout {
  const items = layout.items.flatMap((p, i) => {
    if (p.source !== "builtin" || p.type !== "portal") return [p];
    if (!placed.some((d) => d.item === i)) return [];
    const to = moved.find((m) => m.item === i);
    if (!to) return [p];
    if (to.place === null) return [];
    const [x, y, z, turn] = FOYER.doors[to.place - 1]!;
    return [{ ...p, position: [x, y, z] as [number, number, number], rotation: turn }];
  });
  return { ...layout, items };
}
