/**
 * A hall of doors (docs/backlog/a-feed-of-doors.md, "A first reading"; the orchestrator's names of 2026-12-02): a
 * corridor lined on both sides with doorways, the kit's own gates at their least distance apart (`DOOR_SPACING`),
 * that takes its doors from whatever feeds it, a page at a time. It builds the next stretch as the visitor nears the
 * end and takes away what is far behind, so it costs the same however far they walk. It knows nothing of feeds,
 * search or ranking: any world can line a hall with its own doors.
 *
 *   const hall = createDoorHall({ feed: async (cursor) => ({ doors, next }), device: () => "desk" });
 *   scene.add(hall.group);
 *   // each frame: hall.update(dt, head, camera); and the page's own canStand asks hall.canStand(x, z)
 *   hall.onGates(() => …);   // doors come and go: the page takes them for walking into, aiming and its door list
 *
 * Pictures: only a few doors show where they lead (`HALL_PICTURES_MOST`), those in sight first (`HALL_SIGHT`), and a door whose picture its feeder
 * hasn't cleared to load (`pictureNow` false: a stranger's server would see the visitor's address) shows none until
 * the visitor asks for that one (`seeWhereItLeads`). Its sign says so, in the kit's own words (`HALL_WORDS`).
 *
 * A page that is slow never leaves a blank wall: the corridor goes on as unlit arches under a sign saying more doors
 * are on their way, a page that failed is asked again with growing gaps, and a feed that has no more ends the hall
 * in a lit arch, facing back the way they came.
 *
 * Every doorway is a window from its first frame (docs/plans/doors-come-to-be-seen.md, "Every door is water at once"):
 * the door's own colour, and its picture fading up when it comes. Clear glass since 2026-12-16 (the owner: "I decided
 * that i no longer like that shader over the door images"; docs/backlog/doors-clear-again.md): the soft picture a
 * stand-in, the full ones of the nearest doors in sight in its place (`sharpen`).
 *
 * Arriving (`arriving: true`, §5a): a page's doors appear nearest first, each drawing in and settling a little after
 * the one before, and the end arch travels back to its new end over the same time; a door can be pressed (it is among
 * `gates()`) once it has settled. `again()` starts over in the same hall: what stands leaves, the arch comes back
 * toward the mouth, and the first page is asked for again. Where motion is turned down, all of it is in place at once.
 */
import * as THREE from "three";
import { checkPreviewBytes, doorGlowOf, findable, hasEventShape, LED_THROUGH, pictureSize, PREVIEW_LIMITS, type FoundThrough, type NostrEvent, type PortalDestination } from "@nswp/core";
import { mayFetchUnasked } from "./unasked.js";
import { DOOR_SPACING, PORTAL_HEIGHT, PORTAL_WIDTH } from "./gate-size.js";
import { createFarNames, type FarNames } from "./far-names.js";
import { createPortalGate, DOOR_GLOW_FADE_S, wireFrameGeometry, type PortalGate } from "./home.js";
import { textSprite } from "./presence.js";
import { createGlowWalls, GLOW_WALL_COLOR, type GlowWalls, type GlowWallsOptions } from "./glow-walls.js";
import { decodePanorama, pictureAverage, PORTAL_PICTURE_FADE_S, setPortalPicture } from "./three.js";
import { holdUntilWarm, WARM } from "./warm.js";

/** One door a feeder hands the hall. The words on its sign beyond `label` and `why` are the kit's. */
export interface HallDoor {
  /** Where it leads, as a gate takes it. The hall never opens it: a door goes through the page's own way. */
  destination: PortalDestination;
  /** What the door is called, on its sign. Plain text, cut to 60 characters. */
  label: string;
  /** Why it is here ("Here because …"), a line under it. Plain text, cut to 80. */
  why?: string;
  /** The place's 360° picture, checked against its hash before it is shown. */
  picture?: { url: string; sha256: string };
  /**
   * The place's small, soft copy of it (`pano-soft`, protocol/04-previews.md: at most 256x128 and 16 KB), checked
   * against its own hash: shown on every doorway standing before (or instead of) the full one. It
   * loads by the same rule as `picture` (`pictureNow`, or the visitor's own press).
   */
  soft?: { url: string; sha256: string };
  /**
   * Whether its picture may load as the visitor nears it. False for a stranger's (their server would see the visitor's
   * address): then it loads only at the visitor's own press on that door (`seeWhereItLeads`).
   */
  pictureNow: boolean;
  /**
   * The place's own signed announcement, where the feeder has it. The kit checks it (signed, and naming where the door
   * leads) before it draws anything from it: the tiles beside the door, what kind of place it is. Nothing else a
   * feeder says about another world is drawn as the kit's.
   */
  announcement?: NostrEvent;
  /** A signed list of worlds that names this door's place, where the feeder has one: "Listed by …", once checked. */
  listedBy?: NostrEvent;
}

/** A page of doors, and how to ask for the next: its cursor, or null where there are no more. */
export interface HallPage {
  doors: HallDoor[];
  next: string | null;
}

/** How the visitor plays, for how much is drawn at once. */
export type HallDevice = "desk" | "phone" | "headset";

/** The most doorways standing at once, for how the visitor plays. Measured on the phone and headset sizes in trials/door-hall.mjs. */
export const HALL_DOORS_MOST: Readonly<Record<HallDevice, number>> = { desk: 24, phone: 16, headset: 16 };
/** The most doorways showing where they lead at once (the window's water is the heavy part). */
export const HALL_PICTURES_MOST: Readonly<Record<HallDevice, number>> = { desk: 8, phone: 4, headset: 4 };

/**
 * A hall window's picture, whatever size its file is: a doorway a few metres off shows no more than this, and it is a
 * quarter of the upload of a 2048x1024 panorama. Decoded to this size off the page's thread (`decodePanorama`).
 */
export const HALL_PICTURE_SIZE: Readonly<{ width: number; height: number }> = { width: 1024, height: 512 };
/**
 * Idle pictures kept by hash across all halls on the page, least recently shown evicted first. While pictures are
 * in use, idle ones can also fill unused desktop picture slots. Giving back the last active one restores this limit.
 */
export const HALL_PICTURES_KEPT = 8;
/**
 * Doorways taken away behind the visitor, kept as they were (sign, tiles, frame) to be stood again if they turn back,
 * rather than built afresh. The longest ago goes first, and is disposed then.
 */
export const HALL_GATES_KEPT = 8;

/** The kit's own words in a hall. A feeder gives only a door's `label` and `why`. */
export const HALL_WORDS = {
  see: "See where it leads",
  coming: "More doors are on their way",
  retrying: "Couldn't load more. Trying again.",
  end: "That's all for now",
} as const;

export interface DoorHallOptions {
  /** Pages of doors: asked with null first, then with each page's `next` until it is null. */
  feed(cursor: string | null): Promise<HallPage>;
  /** How the visitor plays now. Left out, a desk. */
  device?: () => HallDevice;
  /** `"neon"` draws the doorways as lit edges (`frame: "wire"`); `"plain"`, the polished arch. Left out, plain. */
  look?: "plain" | "neon";
  /** The doorways' colour. */
  color?: THREE.ColorRepresentation;
  textColor?: string;
  /** Whether things may move for this visitor (their Motion): off, a door's water is still. */
  motion?: () => boolean;
  /** How a picture is fetched. Left out, the page's own `fetch`, with no credentials and no referrer. */
  fetch?: typeof fetch;
  /** The time now, in milliseconds. For tests. */
  now?: () => number;
  /**
   * Doors appear as they come (§5a of docs/plans/doors-come-to-be-seen.md): a page's doors nearest first, each
   * drawing in and settling `HALL_ARRIVING.gapS` after the one before, the end arch travelling back to its new end over
   * the same time. Left out (false), a page's doors stand at once, as they always did. Under `motion()` false, in
   * place at once either way.
   */
  arriving?: boolean;
  /**
   * The words over the end arch, by how many doors the hall holds: the page's own ("Search above" over a search hall
   * nobody has searched yet), or null for no sign at all. `undefined` gives the kit's own (`HALL_WORDS.end`). Left
   * out, always the kit's. Kept to the arch's width.
   */
  endWords?: (doors: number) => string | null | undefined;
  /**
   * Whether a door's full picture comes as the visitor nears it (`"near"`, the default: it takes the soft one's place on
   * the nearest few, `HALL_PICTURES_MOST`, the soft one only a stand-in while it loads), or never (`"never"`: every door
   * stays its soft picture, and nothing large is fetched). A door with no soft picture shows its full one on the nearest
   * few either way. "near" since the doors went back to clear glass (the owner, 2026-12-16; docs/backlog/
   * doors-clear-again.md): a soft picture seen clearly is a blur, which the water was there to hide.
   */
  sharpen?: "near" | "never";
  /**
   * How many of the nearest doorways have moving water; those further off are still (their swell stopped, the
   * cheapest form of the same window). Left out, `HALL_WATER_MOST` for how the visitor plays.
   */
  waterMost?: number;
  /**
   * The light each door gives off (the glow round its arch and the pool in front of it): `"picture"`, the default, its
   * own picture's colour, lifted (`doorGlowOf`), from its soft picture as it comes, eased in over `DOOR_GLOW_FADE_S`
   * (at once under reduced motion); a door with no picture, or before it comes, in the hall's colour. `"accent"`: every
   * door in the hall's colour. The frames, the signs and the tiles are the hall's colour either way.
   */
  glow?: "picture" | "accent";
  /**
   * Glowing walls behind its doors (glow-walls.ts): `true`, or their look (`color`, `height`, `density`, `fade`,
   * `motes`). They stand `HALL_WALL_X` out from its middle, behind both rows of doors and past where a visitor walks,
   * from its origin to `HALL_WALLS_PAST_END` beyond its end arch, and follow the arch as it travels. Their colour, left
   * out, is the hall's `color`, or the kit's blue where it has none. Light only: they tint the doors seen through them
   * at an angle, never cover them. Left out, none.
   */
  walls?: boolean | Pick<GlowWallsOptions, "color" | "height" | "density" | "fade" | "motes" | "moteColor">;
  /**
   * Whether the nearest of its far doors show their name alone, large enough to read from where the visitor stands
   * (far-names.ts). On, unless `false`.
   */
  farNames?: boolean;
  /**
   * What feeds it, where it gathers worlds (`FoundThrough`, @nswp/core's discovery.ts): `"search"`, `"feed"`,
   * `"ranked"`, `"starter"`, `"shop"` or `{ list: <its signer> }`. A door whose own announcement says it is found only
   * through doors (`["discovery", "doors"]`) is then left out (`hallMayShow`). Left out, a hall of the world's own doors,
   * or of the visitor's Saved Doors or history, which shows every door it is handed; a door that came through a list
   * signed by another key (its `listedBy`) is still left out there.
   */
  through?: FoundThrough;
}

/**
 * Whether a hall shows a door a feeder handed it, found the way the hall's are (protocol/01-worlds.md, "Found only
 * through doors"). Read from the door's own announcement, where it came with one: a world found only through doors is
 * left out of a hall that gathers worlds (`through` a search, a feed, ranking, a starter set, a shop, or a list by
 * another key), and out of any hall where it came only through a list another key signed (`listedBy`), unless that
 * hall is of doors that name it, Saved Doors, history or addresses given. A door with no announcement is shown:
 * nothing says it is found only through doors.
 */
export function hallMayShow(door: Pick<HallDoor, "announcement" | "listedBy">, through?: FoundThrough): boolean {
  const world = hasEventShape(door.announcement) ? door.announcement : null;
  if (!world) return true;
  if (through !== undefined && !findable(world, through)) return false;
  const led = typeof through === "string" && (LED_THROUGH as readonly string[]).includes(through);
  return led || !hasEventShape(door.listedBy) || findable(world, { list: door.listedBy.pubkey });
}

/** How far out from a hall's middle its glowing walls stand (`walls`): behind its doors (2.2 m), past where a visitor walks (2.05 m). */
export const HALL_WALL_X = 2.75;
/** How far past a hall's end arch its glowing walls run, so the arch never stands at a wall's raw edge. */
export const HALL_WALLS_PAST_END = 2.5;

/**
 * How many of the nearest doorways have moving water, for how the visitor plays: the rest are still. Every doorway
 * standing, as things are: trials/hall-frame-times.mjs (2026-12-04, made-up graphics on a phone-sized view) found 16
 * windows of water within a few per cent of the 4 a hall drew before, and still water no cheaper than moving, so
 * nothing is stilled by default. A world may still ask for fewer (`waterMost`).
 */
export const HALL_WATER_MOST: Readonly<Record<HallDevice, number>> = { desk: 24, phone: 16, headset: 16 };
/** A soft picture's size, as its window reads it (`pano-soft`'s own). */
export const HALL_SOFT_SIZE: Readonly<{ width: number; height: number }> = { width: 256, height: 128 };
/** Soft pictures kept by their hash beyond those shown, every hall on the page sharing them: they are small (128 KB each on the graphics card). */
export const HALL_SOFTS_KEPT = 48;
/**
 * A slow connection (docs/plans/doors-come-to-be-seen.md §7a): soft pictures fetched at most `softs` at a time,
 * nearest first, each given up on after `softS` seconds for this visit; full ones only once every standing door's soft
 * one has come or been given up on, at most `full` at a time, each given up on after `fullS`, and dropped the moment
 * no doorway wants it. A door never waits for any of it.
 */
export const HALL_FETCHING = { softs: 3, softS: 8, full: 2, fullS: 20 } as const;
/** A full picture shown stays until its door is this much further off than the nearest few's furthest: a step back and forth changes nothing. */
export const HALL_PICTURE_HOLD_M = 2;
/**
 * The few full pictures go to the doors somebody can see, nearest first, and then to the nearest of the others: doors stand
 * at the sides, and on an upright phone the nearest few are all out of sight. A door counts as in or out of sight once it
 * has been so for `steadyS`, so that a quick turn of the head fetches nothing; `unseenM` is how much further off one that is out of sight counts.
 */
export const HALL_SIGHT = { steadyS: 0.3, unseenM: 1000 } as const;

/** How doors arrive in a hall that says `arriving` (§5a): the gap between one door and the next, how long one takes to settle, how far above it starts. */
export const HALL_ARRIVING = { gapS: 0.15, settleS: 0.6, rise: 0.25, riseHeadset: 0.08 } as const;

export interface DoorHall {
  /** Place and turn this: the corridor runs from its origin along its local −Z. */
  group: THREE.Group;
  /** May a visitor stand at (x, z), in the world's coordinates: inside the corridor, short of where it ends for now. */
  canStand(x: number, z: number): boolean;
  /** For continuous travel only. Also allows the sill of a visible, settled doorway. */
  canStandThrough(x: number, z: number): boolean;
  /**
   * The frame's step, with where the visitor's head is in the world, and the camera they look through (the page's own, in a
   * headset too): the doors in sight get the full pictures first. Without a camera, the nearest do.
   */
  update(dt: number, head: THREE.Vector3, camera?: THREE.Camera): void;
  /** The doorways standing now. */
  gates(): PortalGate[];
  /**
   * Be told when doorways come or go: told before one that goes is disposed, so a page drops it first. Returns how to
   * stop.
   */
  onGates(fn: () => void): () => void;
  /** Be told of each page of doors as it comes, as the feeder gave it (cleaned): for one question about all of them. */
  onPage(fn: (doors: readonly HallDoor[]) => void): () => void;
  /** What a doorway is: the door its feeder gave. */
  doorOf(gate: PortalGate): HallDoor | null;
  /** The visitor's own press on a door whose picture was held: it loads, for that door. */
  seeWhereItLeads(gate: PortalGate): void;
  /**
   * Start over in this hall, without making a new one: what stands leaves (backwards under motion, at once without),
   * its pages are forgotten, the end arch comes back toward the mouth, and the feeder is asked for its first page
   * again. Pictures already kept stay kept.
   */
  again(): void;
  /**
   * How it stands, for a page's tests and trials. `arriving`: doors still drawing in or settling. `end`: where the end
   * arch stands now and where it is going, in metres along the hall. `settled`: nothing arriving, the arch where it is
   * going, a page answered since it began (or since `again()`), and none being asked for: what a trial waits for.
   */
  info(): {
    doors: number;
    gates: number;
    /** Full pictures showing. */
    pictures: number;
    /** Soft pictures showing. */
    softs: number;
    /** Doorways standing whose water is still (past the nearest `waterMost`). */
    still: number;
    asking: boolean;
    state: "more" | "asking" | "retrying" | "done";
    says: string | null;
    to: number;
    arriving: number;
    end: { at: number; to: number };
    /** Its glowing walls (`walls`), or null where it has none. */
    walls: ReturnType<GlowWalls["info"]> | null;
    /** Its far doors that show their name alone, or nothing (`farNames`). */
    names: ReturnType<FarNames["info"]>;
    settled: boolean;
    /** The hall's own clock, in seconds: what its arriving is timed by, whatever the page's frame rate. For trials. */
    time: number;
  };
  /** Take it all away. */
  dispose(): void;
}

/** Where the first row of doors stands, along the corridor, in metres. */
const FIRST = 3;
/** Each side's doorway stands this far out from the middle; the corridor's floor is a little narrower. */
const SIDE = 2.2;
const FLOOR_HALF = 2.05;
/** Rows of doors still to walk before the next page is asked for. */
const LEAD_ROWS = 8;
/** Unlit arches shown past the last door while more are on their way. */
const PLACEHOLDER_ROWS = 2;
/** The most doors kept from one page. */
const PAGE_MOST = 60;

const hex = (bytes: ArrayBuffer): string => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");

/**
 * The pictures every hall on the page has of one kind (full or soft), by their hash: how many doorways show each, and
 * those none does, the least recently shown first. One fetch, check and decode for each hash, however many doors show
 * it; a fetch no doorway wants any more is dropped, and one that takes too long is given up on.
 */
function pictureStore(o: { keptMost: number; size: { width: number; height: number }; type: "pano" | "pano-soft" }) {
  const kept = new Map<string, { texture: THREE.Texture; users: number }>();
  const coming = new Map<string, { promise: Promise<THREE.Texture | null>; wanted: number; stop: AbortController; answered: boolean }>();
  const take = (sha: string): THREE.Texture | null => {
    const k = kept.get(sha);
    if (!k) return null;
    kept.delete(sha); // to the end: the most recently shown
    k.users++;
    kept.set(sha, k);
    return k.texture;
  };
  const give = (sha: string) => {
    const k = kept.get(sha);
    if (!k) return;
    k.users = Math.max(0, k.users - 1);
    let idle = 0;
    for (const v of kept.values()) if (v.users === 0) idle++;
    // Four pictures show on phones and headsets. Reuse the rest of the desktop budget for the return walk.
    // Count distinct hashes across halls, including pictures still fading. Soft pictures have their own limit.
    const active = kept.size - idle;
    const spare = o.type === "pano" && active > 0 ? Math.max(0, HALL_PICTURES_MOST.desk - active) : 0;
    for (const [key, v] of kept) {
      if (idle <= o.keptMost + spare) break;
      if (v.users > 0) continue;
      kept.delete(key);
      v.texture.dispose();
      idle--;
    }
  };
  /** A picture's bytes against its hash and its kind's ceiling: by the browser's own hashing where it has it, which keeps the page's thread free. */
  const matches = async (url: string, sha: string, bytes: Uint8Array): Promise<boolean> => {
    if (bytes.length > PREVIEW_LIMITS[o.type].bytes) return false;
    const size = pictureSize(bytes);
    if (!size || size[0] > PREVIEW_LIMITS[o.type].width || size[1] > PREVIEW_LIMITS[o.type].height) return false;
    const subtle = globalThis.crypto?.subtle;
    if (subtle) return hex(await subtle.digest("SHA-256", bytes as Uint8Array<ArrayBuffer>)) === sha.toLowerCase();
    return checkPreviewBytes({ url, type: o.type, sha256: sha }, bytes).ok;
  };
  /**
   * Fetch, check and decode a picture once, however many doorways ask for it meanwhile; null when it can't be had,
   * took longer than `giveUpS`, or every doorway that wanted it let go before it was answered (`release`).
   */
  const fetchOne = (picture: { url: string; sha256: string }, fetchFn: typeof fetch, giveUpS: number): Promise<THREE.Texture | null> => {
    // An address an announcement wrote, fetched as the visitor walks: a public name, and no redirect followed. Told
    // before anything is on its way, so nothing is kept coming for it.
    if (!mayFetchUnasked(picture.url)) return Promise.resolve(null);
    const sha = picture.sha256.toLowerCase();
    const was = coming.get(sha);
    if (was) {
      was.wanted++;
      return was.promise;
    }
    const stop = new AbortController();
    const late = setTimeout(() => stop.abort(), giveUpS * 1000);
    const on = { promise: null as unknown as Promise<THREE.Texture | null>, wanted: 1, stop, answered: false };
    const promise = (async () => {
      try {
        const res = await fetchFn(picture.url, { credentials: "omit", referrerPolicy: "no-referrer", redirect: "error", signal: stop.signal });
        if (!res.ok) return null;
        // Answered: its bytes are on their way, and are had, checked and kept whoever still wants them (`release`).
        on.answered = true;
        const bytes = new Uint8Array(await res.arrayBuffer());
        if (!(await matches(picture.url, sha, bytes))) return null;
        const texture = await decodePanorama(bytes, o.size);
        // Its light's colour, worked out once as it is decoded and kept with it (docs/plans/door-glow-from-its-picture.md).
        const average = pictureAverage(texture.image as CanvasImageSource);
        const glow = average ? doorGlowOf(average) : null;
        if (glow) texture.userData.glow = glow;
        if (kept.has(sha)) {
          texture.dispose();
          return kept.get(sha)!.texture;
        }
        // Kept from the start with no one showing it: whoever asked takes it, and it waits its turn to go if no one does.
        kept.set(sha, { texture, users: 1 });
        give(sha);
        return texture;
      } catch {
        return null;
      } finally {
        clearTimeout(late);
        coming.delete(sha);
      }
    })();
    on.promise = promise;
    coming.set(sha, on);
    return promise;
  };
  /**
   * A doorway no longer wants a picture still on its way: dropped once nobody does, unless it has been answered. Its
   * bytes are then coming already, and are finished, checked and kept for the next doorway that shows it: a walk past
   * a door never wastes a download (Worlds, 2026-12-11: a door walked past as its bytes came had them thrown away,
   * and the next door with that picture fetched it again). A picture too slow to come is still given up on (`late`).
   */
  const release = (sha: string) => {
    const c = coming.get(sha.toLowerCase());
    if (!c) return;
    c.wanted--;
    if (c.wanted <= 0 && !c.answered) c.stop.abort();
  };
  return { kept, coming, take, give, fetchOne, release };
}
const full = pictureStore({ keptMost: HALL_PICTURES_KEPT, size: HALL_PICTURE_SIZE, type: "pano" });
const softs = pictureStore({ keptMost: HALL_SOFTS_KEPT, size: HALL_SOFT_SIZE, type: "pano-soft" });

/**
 * How the hall's pictures stand, for tests and trials: full pictures kept, kept with no doorway showing them
 * (`idle`), and pictures of either kind on their way now (`coming`: being fetched, checked and decoded), so that a test
 * can wait for them rather than for a while; and the soft ones kept.
 */
export function hallPicturesInfo(): { kept: number; idle: number; coming: number; softKept: number } {
  return { kept: full.kept.size, idle: [...full.kept.values()].filter((k) => k.users === 0).length, coming: full.coming.size + softs.coming.size, softKept: softs.kept.size };
}

const clean = (text: unknown, most: number): string => (typeof text === "string" ? [...text.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim()].slice(0, most).join("") : "");
const rowZ = (row: number): number => -(FIRST + row * DOOR_SPACING);

export function createDoorHall(o: DoorHallOptions): DoorHall {
  const group = new THREE.Group();
  group.name = "door-hall";
  const color = new THREE.Color(o.color ?? 0x4cc9f0);
  const textColor = o.textColor ?? "#f2f3f6";
  const frame = o.look === "neon" ? "wire" : "alloy";
  const now = o.now ?? (() => Date.now());
  const fetchFn = o.fetch ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  const device = (): HallDevice => o.device?.() ?? "desk";

  const farNames = o.farNames === false ? null : createFarNames();
  const doors: HallDoor[] = [];
  let cursor: string | null = null;
  let done = false;
  let asking = false;
  let failures = 0;
  let retryAt = 0;
  let disposed = false;

  /** The doorways standing, by the door's place in the list. */
  const standing = new Map<number, PortalGate>();
  const doorAt = new Map<PortalGate, number>();
  /** Doors the visitor asked to see, by their place in the list. */
  const asked = new Set<number>();
  /** Each standing doorway's window: water over the door's colour from its first frame, its picture fading up in it. */
  const windows = new Map<number, THREE.Mesh>();
  /** Each nearest doorway's full picture: loading, or shown (its hash). */
  const pictures = new Map<number, { sha: string | null; loading: boolean; wants: string | null }>();
  /** Each standing doorway's soft picture: loading, or shown (its hash). */
  const softOf = new Map<number, { sha: string | null; loading: boolean; wants: string | null }>();
  /** Soft pictures given up on for this visit (by hash): too slow, or not to be had. Never asked again. */
  const softGivenUp = new Set<string>();
  /** Full pictures fading back down to the soft one, given back once they have (the hall's clock). */
  const fadingOut: { sha: string; at: number }[] = [];
  /** The doorways whose water is still, past the nearest `waterMost`. */
  const stillWater = new Set<number>();
  /** The doorways whose light has taken their picture's colour (`glow`). */
  const glowing = new Set<number>();
  /** A page's doors not yet stood, which arrive as they are (`arriving`): each a little after the one before. */
  const fresh = new Set<number>();
  /** When the next door to arrive may start (the hall's own clock, in seconds). */
  let nextArrival = 0;
  /** Doorways standing that are still drawing in or settling, by the door's place, with when they started. */
  const arriving = new Map<number, number>();
  /** Doorways leaving after `again()`, with when they started: gone, and disposed, once they have. */
  const leaving: { gate: PortalGate; window: THREE.Mesh | null; at: number }[] = [];
  /** Each `again()` begins a new run of pages: a page asked for before it is not taken. */
  let run = 0;
  /** Whether a page has been answered in this run: a hall that hasn't asked yet isn't settled. */
  let answered = false;
  const moving = (): boolean => o.motion?.() ?? true;
  /** Doorways taken away behind the visitor and kept to stand again, by the door's place, the longest ago first. */
  const keptGates = new Map<number, PortalGate>();
  const watchers = new Set<() => void>();
  const pageWatchers = new Set<(doors: readonly HallDoor[]) => void>();
  const changed = () => {
    for (const fn of [...watchers]) fn();
  };

  // ---- What stands past the last door: unlit arches and a sign while more are coming, or the lit end.
  const beyond = new THREE.Group();
  beyond.name = "hall-beyond";
  group.add(beyond);
  let beyondShows: "coming" | "retrying" | "end" | null = null;
  let beyondWords: string | null = null;
  /** Where the end stands, in metres along the hall: now, where it is going, and from where, since when, over how long. */
  const end = { at: FIRST - DOOR_SPACING / 2, to: FIRST - DOOR_SPACING / 2, from: FIRST - DOOR_SPACING / 2, since: 0, s: 0 };
  const dim = new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(0.22), toneMapped: false });
  const lit = new THREE.MeshBasicMaterial({ color, toneMapped: false });
  // Its glowing walls, where it has them: from its origin to a little past where its end arch stands now.
  const wallLook = typeof o.walls === "object" && o.walls ? o.walls : {};
  const walls: GlowWalls | null = o.walls
    ? createGlowWalls({
        ...wallLook,
        color: wallLook.color ?? o.color ?? GLOW_WALL_COLOR,
        runs: [{ at: [0, 0], half: HALL_WALL_X, length: () => end.at + HALL_WALLS_PAST_END }],
        ...(o.motion ? { motion: o.motion } : {}),
      })
    : null;
  if (walls) group.add(walls.group);
  const clearBeyond = () => {
    for (const child of [...beyond.children]) {
      beyond.remove(child);
      const sprite = child as THREE.Sprite;
      if (sprite.isSprite) {
        sprite.material.map?.dispose();
        sprite.material.dispose();
      }
    }
  };
  /** The page's own end words as last given, and as cleaned: asked every frame, cleaned only when they change. */
  let ownWords: unknown = undefined;
  let ownCleaned: string | null = null;
  /** The words over the end: the page's own where it gives them (null for none), else the kit's. */
  const wordsFor = (shows: "coming" | "retrying" | "end"): string | null => {
    if (shows === "retrying") return HALL_WORDS.retrying;
    if (shows === "coming") return HALL_WORDS.coming;
    const own = o.endWords ? o.endWords(doors.length) : undefined;
    if (own === undefined) return HALL_WORDS.end;
    if (own === null) return null;
    if (own !== ownWords) {
      ownWords = own;
      ownCleaned = clean(own, 40) || null;
    }
    return ownCleaned;
  };
  /** What stands past the last door, drawn about the end's own place (`beyond` is moved to where the end is). */
  const drawBeyond = (shows: "coming" | "retrying" | "end") => {
    const words = wordsFor(shows);
    if (shows === beyondShows && words === beyondWords) return;
    clearBeyond();
    beyondShows = shows;
    beyondWords = words;
    if (shows === "end") {
      // A lit arch across the corridor's end, facing back the way they came.
      const arch = new THREE.Mesh(wireFrameGeometry(), lit);
      beyond.add(arch);
    } else {
      for (let r = 0; r < PLACEHOLDER_ROWS; r++)
        for (const side of [-1, 1]) {
          const arch = new THREE.Mesh(wireFrameGeometry(), dim);
          arch.position.set(side * SIDE, 0, -DOOR_SPACING / 2 - r * DOOR_SPACING);
          arch.rotation.y = (-side * Math.PI) / 2;
          beyond.add(arch);
        }
    }
    if (words) {
      const sign = textSprite(words, textColor, 2.6);
      sign.userData.words = words;
      sign.position.set(0, PORTAL_HEIGHT + 0.4, shows === "end" ? 0 : -DOOR_SPACING / 2);
      beyond.add(sign);
    }
  };
  /** Send the end to `to` metres along: at once, or travelling there over `s` seconds. */
  const endTo = (to: number, s: number) => {
    if (Math.abs(to - end.to) < 1e-6 && (s > 0 || end.at === to)) return;
    end.from = end.at;
    end.to = to;
    end.since = t;
    end.s = s;
    if (s <= 0) end.at = to;
  };

  // ---- Pages.
  const ask = () => {
    if (asking || done || disposed) return;
    asking = true;
    const at = cursor;
    const mine = run;
    void Promise.resolve()
      .then(() => o.feed(at))
      .then(
        (page) => {
          // A page asked for before `again()` belongs to no hall now.
          if (mine !== run) return;
          asking = false;
          answered = true;
          if (disposed) return;
          failures = 0;
          const before = doors.length;
          for (const d of (Array.isArray(page?.doors) ? page.doors : []).slice(0, PAGE_MOST)) {
            const destination = d?.destination;
            if (!destination || (typeof destination.url !== "string" && typeof destination.naddr !== "string")) continue;
            // A world found only through doors, where this hall gathers worlds: left out.
            if (!hallMayShow(d, o.through)) continue;
            doors.push({
              destination,
              label: clean(d.label, 60) || "A door",
              ...(clean(d.why, 80) ? { why: clean(d.why, 80) } : {}),
              ...(d.picture && typeof d.picture.url === "string" && typeof d.picture.sha256 === "string" ? { picture: { url: d.picture.url, sha256: d.picture.sha256 } } : {}),
              ...(d.soft && typeof d.soft.url === "string" && typeof d.soft.sha256 === "string" ? { soft: { url: d.soft.url, sha256: d.soft.sha256 } } : {}),
              pictureNow: d.pictureNow === true,
              ...(hasEventShape(d.announcement) ? { announcement: d.announcement } : {}),
              ...(hasEventShape(d.listedBy) ? { listedBy: d.listedBy } : {}),
            });
          }
          const came = doors.slice(before);
          // Arriving: this page's doors, each a little after the one before as it stands, nearest first, from now.
          if (o.arriving && moving()) {
            for (let i = before; i < doors.length; i++) fresh.add(i);
            nextArrival = t;
          }
          if (came.length) for (const fn of [...pageWatchers]) fn(came);
          const next = typeof page?.next === "string" && page.next ? page.next : null;
          cursor = next;
          if (next === null) done = true;
          drawEnd();
        },
        () => {
          if (mine !== run) return;
          asking = false;
          failures++;
          // Asked again with growing gaps: a second, two, four, at most half a minute.
          retryAt = now() + Math.min(30_000, 1000 * 2 ** (failures - 1));
          drawEnd();
        },
      );
  };

  // ---- Pictures.
  /** Load a doorway's full picture (or soft one), into its window, faded up under the water that is already there. */
  const load = async (index: number, kind: "full" | "soft") => {
    const door = doors[index];
    const slots = kind === "soft" ? softOf : pictures;
    const store = kind === "soft" ? softs : full;
    const picture = kind === "soft" ? door?.soft : door?.picture;
    const slot = slots.get(index);
    if (!picture || !slot || slot.loading || slot.sha) return;
    const sha = picture.sha256.toLowerCase();
    const myRun = run;
    const show = () => {
      const window = windows.get(index);
      // Gone, or no longer wanted, or the hall started over, meanwhile: not shown.
      if (!window || slots.get(index) !== slot || disposed || myRun !== run) return;
      const texture = store.take(sha);
      if (!texture) return;
      slot.sha = sha;
      setPortalPicture(window, texture, { fade: PORTAL_PICTURE_FADE_S, layer: kind });
      // Its light in its own picture's colour, from the first picture of it that comes (the soft one, mostly).
      const gate = standing.get(index);
      const glow = texture.userData.glow as string | undefined;
      if (gate && glow && o.glow !== "accent" && !glowing.has(index)) {
        glowing.add(index);
        gate.setGlow(glow, { fade: moving() ? DOOR_GLOW_FADE_S : 0 });
      }
    };
    // Kept already (this hall's or another's): shown at once, with nothing fetched.
    if (store.kept.has(sha)) return show();
    slot.loading = true;
    slot.wants = sha;
    try {
      const got = await store.fetchOne(picture, fetchFn, kind === "soft" ? HALL_FETCHING.softS : HALL_FETCHING.fullS);
      if (got) show();
      // A soft one that couldn't be had (too slow, or wrong) is given up on for this visit: the door stays water.
      else if (kind === "soft" && slots.get(index) === slot) softGivenUp.add(sha);
    } finally {
      slot.loading = false;
      slot.wants = null;
    }
  };
  /** A doorway's full picture taken away: back down to its soft one (or its water), and given back once it has faded. */
  const dropPicture = (index: number, fade = 0) => {
    const slot = pictures.get(index);
    if (!slot) return;
    pictures.delete(index);
    if (slot.wants) full.release(slot.wants);
    const window = windows.get(index);
    if (window && slot.sha) setPortalPicture(window, null, { fade });
    // The picture itself is kept by its hash, for the next doorway: once it no longer shows here.
    if (slot.sha) {
      if (fade > 0) fadingOut.push({ sha: slot.sha, at: t + fade + 0.05 });
      else full.give(slot.sha);
    }
  };
  /** A doorway's soft picture taken away, with the doorway. */
  const dropSoft = (index: number) => {
    const slot = softOf.get(index);
    if (!slot) return;
    softOf.delete(index);
    if (slot.wants) softs.release(slot.wants);
    const window = windows.get(index);
    if (window && slot.sha) setPortalPicture(window, null, { fade: 0, layer: "soft" });
    if (slot.sha) softs.give(slot.sha);
  };
  /** A doorway's window, out of it and given back. */
  const dropWindow = (window: THREE.Mesh | null | undefined) => {
    if (!window) return;
    window.removeFromParent();
    (window.material as THREE.Material).dispose();
  };

  // ---- Doorways.
  const label = (index: number): string => {
    const door = doors[index]!;
    const held = !!door.picture && !door.pictureNow && !asked.has(index);
    return [door.label, door.why, held ? HALL_WORDS.see : ""].filter(Boolean).join("\n");
  };
  const stand = (index: number) => {
    const door = doors[index]!;
    const was = keptGates.get(index);
    keptGates.delete(index);
    const gate = was ?? createPortalGate(door.destination, { label: label(index), color, textColor, frame });
    gate.aimed = 0;
    const side = index % 2 === 0 ? -1 : 1;
    gate.group.position.set(side * SIDE, 0, rowZ(Math.floor(index / 2)));
    gate.group.rotation.y = (-side * Math.PI) / 2;
    group.add(gate.group);
    // A new doorway's programs (its water, its picture) made between frames, not inside the frame that first shows it:
    // never held past WARM.doorsWithinMs, as the hall is what a visitor looks at first.
    if (!was) holdUntilWarm(gate.group, { withinMs: WARM.doorsWithinMs });
    standing.set(index, gate);
    doorAt.set(gate, index);
    // Water from its first frame, over the door's own colour.
    windows.set(index, gate.showThrough(null, { motion: () => moving() && !stillWater.has(index), field: color, keepPicture: true }));
    // Arriving, where a page said so and it hasn't yet: drawn in and settled from when its turn comes.
    if (fresh.has(index) && moving()) {
      const at = Math.max(t, nextArrival);
      nextArrival = at + HALL_ARRIVING.gapS;
      arriving.set(index, at);
      pose(gate, 0);
    } else {
      arriving.delete(index);
      pose(gate, 1);
    }
    fresh.delete(index);
  };
  /**
   * A doorway part way in (0: not yet there, 1: settled): drawn up from the floor and settling from a little above, less
   * in a headset, where nothing near the eyes should move much.
   */
  const pose = (gate: PortalGate, k: number) => {
    const e = k * k * (3 - 2 * k);
    gate.group.visible = k > 0;
    gate.group.scale.set(1, Math.max(0.001, e), 1);
    gate.group.position.y = (1 - e) * (device() === "headset" ? HALL_ARRIVING.riseHeadset : HALL_ARRIVING.rise);
  };
  /**
   * Doorways taken away this step: once the page has been told, so it drops them while they still stand, each is kept
   * to stand again (taken out of the hall) or disposed.
   */
  const goneNow: { gate: PortalGate; index: number; keep: boolean }[] = [];
  const takeAway = (index: number, keep: boolean) => {
    const gate = standing.get(index);
    if (!gate) return;
    dropPicture(index);
    dropSoft(index);
    dropWindow(windows.get(index));
    windows.delete(index);
    arriving.delete(index);
    pose(gate, 1);
    standing.delete(index);
    if (!keep) doorAt.delete(gate);
    goneNow.push({ gate, index, keep });
  };
  /** After the page was told: the doorways taken away kept, out of the hall, or disposed; those kept longest past `HALL_GATES_KEPT` disposed. */
  const putAway = () => {
    for (const { gate, index, keep } of goneNow.splice(0)) {
      if (!keep) {
        glowing.delete(index);
        gate.dispose();
        continue;
      }
      gate.group.removeFromParent();
      keptGates.set(index, gate);
    }
    for (const [index, gate] of keptGates) {
      if (keptGates.size <= HALL_GATES_KEPT) break;
      keptGates.delete(index);
      doorAt.delete(gate);
      glowing.delete(index);
      gate.dispose();
    }
  };

  let t = 0;
  let lastRow = 0;
  /**
   * Past the last door the feed has given: the end, or arches while more come. Drawn each step, and the moment a page
   * comes or fails, so the end says it is the end at once, even where nothing steps the hall until the visitor moves.
   * Arriving, the end travels to its new place over the time the page's doors take to come; else it is there at once.
   */
  const drawEnd = () => {
    if (disposed) return;
    const rows = Math.ceil(doors.length / 2);
    const grew = rows - lastRow;
    lastRow = rows;
    const shows = done ? "end" : failures > 0 ? "retrying" : "coming";
    drawBeyond(shows);
    // In metres along the hall: the lit end half a spacing past the last row; the arches still to come from the next.
    const to = -(rowZ(lastRow) + DOOR_SPACING / 2);
    // Over the time the doors standing take to come: at most as many as stand at once.
    const coming = Math.min(Math.abs(grew) * 2, HALL_DOORS_MOST[device()]);
    const travel = o.arriving && moving() ? Math.min(4, coming * HALL_ARRIVING.gapS + HALL_ARRIVING.settleS) : 0;
    endTo(Math.max(FIRST - DOOR_SPACING / 2, to), travel);
  };
  /**
   * The far end of the floor, in the hall's own z: where the end is going, at once where that is further on; where it is
   * coming back (after `again()`), never past where the visitor stands, so nobody is left standing off the floor.
   */
  let floorEnd = 0;
  const floorTo = (): number => (done ? -end.to + 0.6 : -end.to - DOOR_SPACING / 2 - (PLACEHOLDER_ROWS - 1) * DOOR_SPACING - 0.4);
  const local = new THREE.Vector3();
  /** Whether each doorway standing is in sight, and since when it has been the other way. */
  const sightOf = new Map<number, { is: boolean; since: number | null }>();
  const sightView = new THREE.Frustum();
  const sightThrough = new THREE.Matrix4();
  const sightPoint = new THREE.Vector3();
  /** Whether any of a doorway's opening is in the view: nine points of it, a little in from its edges. */
  const opens = (g: THREE.Object3D): boolean => {
    for (const x of [0, -0.35, 0.35])
      for (const y of [0.5, 0.8, 0.2]) {
        sightPoint.set(x * PORTAL_WIDTH, y * PORTAL_HEIGHT, 0).multiply(g.scale).applyQuaternion(g.quaternion).add(g.position);
        if (sightView.containsPoint(g.parent ? sightPoint.applyMatrix4(g.parent.matrixWorld) : sightPoint)) return true;
      }
    return false;
  };
  const inSight = (index: number, g: THREE.Object3D): boolean => {
    const now = opens(g);
    const was = sightOf.get(index);
    if (!was) return void sightOf.set(index, { is: now, since: null }), now;
    if (now === was.is) was.since = null;
    else if ((was.since ??= t) <= t - HALL_SIGHT.steadyS) (was.is = now), (was.since = null);
    return was.is;
  };
  const update = (dt: number, head: THREE.Vector3, camera?: THREE.Camera) => {
    if (disposed) return;
    t += Math.max(0, Number.isFinite(dt) ? dt : 0);
    walls?.update(dt);
    group.updateWorldMatrix(true, false);
    local.copy(head);
    group.worldToLocal(local);
    const along = Math.max(0, -local.z);
    // The end, travelling or there; and the floor, never shorter than where the visitor stands.
    if (end.at !== end.to) {
      const k = end.s <= 0 ? 1 : Math.min(1, (t - end.since) / end.s);
      const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      end.at = k >= 1 ? end.to : end.from + (end.to - end.from) * e;
    }
    beyond.position.z = -end.at;
    const target = floorTo();
    floorEnd = target <= floorEnd ? target : Math.max(floorEnd, Math.min(target, local.z - 0.6));
    // Doorways arriving: drawn in, and among `gates()` once settled.
    let settledNow = false;
    for (const [index, since] of arriving) {
      const gate = standing.get(index);
      if (!gate) continue;
      const k = moving() ? THREE.MathUtils.clamp((t - since) / HALL_ARRIVING.settleS, 0, 1) : 1;
      pose(gate, k);
      if (k >= 1) {
        arriving.delete(index);
        settledNow = true;
      }
    }
    // Doorways leaving after `again()`: backwards, then gone.
    for (let i = leaving.length - 1; i >= 0; i--) {
      const l = leaving[i]!;
      const k = moving() ? THREE.MathUtils.clamp(1 - (t - l.at) / HALL_ARRIVING.settleS, 0, 1) : 0;
      pose(l.gate, k);
      if (k <= 0) {
        leaving.splice(i, 1);
        dropWindow(l.window);
        l.gate.dispose();
      }
    }
    const rows = Math.max(1, Math.floor(HALL_DOORS_MOST[device()] / 2));
    const behind = Math.max(1, Math.floor(rows / 4));
    const rowNow = Math.max(0, Math.round((along - FIRST) / DOOR_SPACING));
    // Near the last door there is so far, the rows it can't stand ahead stand behind instead: never a bare stretch.
    const rowsThere = Math.ceil(doors.length / 2);
    const from = Math.max(0, Math.min(rowNow - behind, rowsThere - rows));
    const to = from + rows - 1;
    // Asked for before the visitor runs out of doors ahead, and again after a failure's gap.
    if (!asking && !done && failures > 0 && now() >= retryAt) ask();
    else if (!asking && !done && failures === 0 && Math.ceil(doors.length / 2) - rowNow < LEAD_ROWS + rows) ask();
    // What should stand: every door in rows from…to that the feed has given.
    let moved = false;
    for (const index of [...standing.keys()]) {
      const row = Math.floor(index / 2);
      if (row < from || row > to) {
        takeAway(index, true);
        moved = true;
      }
    }
    for (let row = from; row <= to; row++)
      for (const index of [row * 2, row * 2 + 1])
        if (index < doors.length && !standing.has(index)) {
          stand(index);
          moved = true;
        }
    drawEnd();
    // How far each doorway standing is, nearest first; a door the visitor asked to see counts as nearest.
    const where = new THREE.Vector3();
    // A doorway's group is the hall's own child: where it stands from the hall's world matrix, already brought up to
    // date above, rather than each bringing the hall's again (the same sums, the same answer).
    const worldOf = (g: THREE.Object3D) => (g.parent === group ? where.copy(g.position).applyMatrix4(group.matrixWorld) : g.getWorldPosition(where));
    const byNear = [...standing.entries()]
      .map(([index, gate]) => ({ index, far: worldOf(gate.group).distanceTo(head), asked: asked.has(index) }))
      .sort((a, b) => (a.asked === b.asked ? a.far - b.far : a.asked ? -1 : 1));
    // The same doors as their pictures' turn comes: those in sight first, by the camera as it was last drawn through.
    if (camera) sightView.setFromProjectionMatrix(sightThrough.copy(camera.matrixWorld).invert().premultiply(camera.projectionMatrix));
    for (const index of sightOf.keys()) if (!camera || !standing.has(index)) sightOf.delete(index);
    const inTurn = !camera ? byNear : byNear
      .map((n) => (inSight(n.index, standing.get(n.index)!.group) ? n : { ...n, far: n.far + HALL_SIGHT.unseenM }))
      .sort((a, b) => (a.asked === b.asked ? a.far - b.far : a.asked ? -1 : 1));
    // Moving water on the nearest few; still beyond, the cheapest form of the same window.
    const moves = o.waterMost ?? HALL_WATER_MOST[device()];
    stillWater.clear();
    byNear.forEach((n, rank) => rank >= moves && stillWater.add(n.index));
    const mayLoad = (index: number) => doors[index]!.pictureNow || asked.has(index);
    // Soft pictures on every doorway standing whose picture may load, in their turn, a few at a time.
    let softsComing = [...softOf.values()].filter((s) => s.loading).length;
    let softsWaiting = 0;
    for (const { index } of inTurn) {
      const soft = doors[index]!.soft;
      if (!soft || !mayLoad(index) || softGivenUp.has(soft.sha256.toLowerCase())) continue;
      const slot = softOf.get(index);
      if (slot?.sha) continue;
      softsWaiting++;
      if (slot || softsComing >= HALL_FETCHING.softs) continue;
      softOf.set(index, { sha: null, loading: false, wants: null });
      softsComing++;
      void load(index, "soft");
    }
    // Full pictures on the first few: where the hall sharpens, or the door has no soft one. Kept while their door is
    // within `HALL_PICTURE_HOLD_M` of the first few's furthest, so a step back and forth changes nothing.
    const most = HALL_PICTURES_MOST[device()];
    const fullOk = (index: number) => !!doors[index]!.picture && mayLoad(index) && ((o.sharpen ?? "near") === "near" || !doors[index]!.soft || asked.has(index));
    const wanted = inTurn.filter((n) => fullOk(n.index));
    // Those showing one already keep it while they are within the hold (a door the visitor asked about always); the
    // first of the rest fill what is left, never more than `most` at once. The doors in sight (or asked about) choose
    // before any other: a picture held out of sight never keeps a door in sight soft.
    const keep = new Set<number>();
    for (const first of [true, false]) {
      const these = wanted.filter((n) => (n.asked || n.far < HALL_SIGHT.unseenM) === first);
      const room = Math.min(most - keep.size, these.length);
      if (room <= 0) continue;
      const edge = these[room - 1]!.far;
      for (const n of these) if (keep.size < most && pictures.get(n.index)?.sha && (n.asked || n.far <= edge + HALL_PICTURE_HOLD_M)) keep.add(n.index);
      for (const n of these) if (keep.size < most && !keep.has(n.index)) keep.add(n.index);
    }
    const near = wanted.filter((n) => keep.has(n.index));
    for (const index of [...pictures.keys()]) if (!keep.has(index)) dropPicture(index, PORTAL_PICTURE_FADE_S);
    // Only once every soft picture standing has come or been given up on, and a couple at a time: a slow connection
    // fills the hall softly first.
    let fullComing = [...pictures.values()].filter((p) => p.loading).length;
    if (softsWaiting === 0)
      for (const n of near) {
        if (pictures.has(n.index)) continue;
        if (fullComing >= HALL_FETCHING.full) break;
        pictures.set(n.index, { sha: null, loading: false, wants: null });
        fullComing++;
        void load(n.index, "full");
      }
    // Full pictures that have faded back down, given back.
    for (let i = fadingOut.length - 1; i >= 0; i--)
      if (t >= fadingOut[i]!.at) {
        full.give(fadingOut[i]!.sha);
        fadingOut.splice(i, 1);
      }
    for (const gate of standing.values()) gate.update(t, dt);
    farNames?.update(dt, [...standing].filter(([index]) => !arriving.has(index)).map(([, gate]) => gate), head);
    if (moved || settledNow) changed();
    putAway();
  };

  const floorPoint = new THREE.Vector3();
  const onFloor = (x: number, z: number, through: boolean) => {
    if (disposed) return false;
    const p = group.worldToLocal(floorPoint.set(x, 0, z));
    if (!(p.z <= FIRST && p.z >= Math.min(floorEnd, floorTo()))) return false;
    if (Math.abs(p.x) < FLOOR_HALF) return true;
    if (!through || Math.abs(p.x) > SIDE + .1) return false;
    const row = Math.round((-p.z - FIRST) / DOOR_SPACING);
    const index = row*2 + (p.x>0 ? 1 : 0);
    const gate = standing.get(index);
    if (!gate || arriving.has(index) || Math.abs(p.z - rowZ(row)) >= .60) return false;
    for (let o: THREE.Object3D | null = gate.group; o; o=o.parent) if (!o.visible) return false;
    return true;
  };
  return {
    group,
    canStand: (x,z) => onFloor(x,z,false),
    canStandThrough: (x,z) => onFloor(x,z,true),
    update,
    // Only doorways that have settled: one still drawing in can't be pressed or walked into.
    gates: () => [...standing.entries()].filter(([index]) => !arriving.has(index)).map(([, gate]) => gate),
    onGates(fn) {
      watchers.add(fn);
      return () => void watchers.delete(fn);
    },
    onPage(fn) {
      pageWatchers.add(fn);
      return () => void pageWatchers.delete(fn);
    },
    doorOf: (gate) => {
      const index = doorAt.get(gate);
      return index === undefined ? null : (doors[index] ?? null);
    },
    seeWhereItLeads(gate) {
      const index = doorAt.get(gate);
      if (index === undefined || asked.has(index) || !doors[index]?.picture) return;
      asked.add(index);
      gate.setLabel(label(index));
      // The door's own press: its pictures load now, first among the nearest.
      if (!pictures.has(index)) {
        pictures.set(index, { sha: null, loading: false, wants: null });
        void load(index, "full");
      }
      if (doors[index]!.soft && !softOf.has(index)) {
        softOf.set(index, { sha: null, loading: false, wants: null });
        void load(index, "soft");
      }
    },
    again() {
      if (disposed) return;
      run++;
      // What stands leaves: backwards under motion, at once without. Its pictures are kept by their hash.
      for (const index of [...standing.keys()]) {
        const gate = standing.get(index)!;
        dropPicture(index);
        dropSoft(index);
        const window = windows.get(index) ?? null;
        windows.delete(index);
        standing.delete(index);
        doorAt.delete(gate);
        const was = arriving.get(index);
        arriving.delete(index);
        // One still arriving leaves from as far as it had come.
        const k = was === undefined ? 1 : THREE.MathUtils.clamp((t - was) / HALL_ARRIVING.settleS, 0, 1);
        if (moving() && k > 0) leaving.push({ gate, window, at: t - (1 - k) * HALL_ARRIVING.settleS });
        else {
          dropWindow(window);
          gate.dispose();
        }
      }
      for (const gate of keptGates.values()) gate.dispose();
      keptGates.clear();
      doorAt.clear();
      for (const l of leaving) doorAt.delete(l.gate);
      doors.length = 0;
      asked.clear();
      fresh.clear();
      pictures.clear();
      softOf.clear();
      glowing.clear();
      cursor = null;
      done = false;
      asking = false;
      failures = 0;
      retryAt = 0;
      answered = false;
      changed();
      // The arch comes back toward the mouth, and the first page is asked for again.
      drawEnd();
      ask();
    },
    info: () => ({
      doors: doors.length,
      gates: standing.size,
      pictures: [...pictures.values()].filter((p) => !!p.sha).length,
      softs: [...softOf.values()].filter((p) => !!p.sha).length,
      still: [...standing.keys()].filter((index) => stillWater.has(index)).length,
      asking,
      state: done ? "done" : asking ? "asking" : failures > 0 ? "retrying" : "more",
      says: beyondWords,
      to: lastRow,
      arriving: arriving.size,
      end: { at: Math.round(end.at * 1000) / 1000, to: Math.round(end.to * 1000) / 1000 },
      walls: walls ? walls.info() : null,
      names: farNames?.info() ?? [],
      settled: answered && arriving.size === 0 && leaving.length === 0 && end.at === end.to && !asking,
      time: Math.round(t * 1000) / 1000,
    }),
    dispose() {
      if (disposed) return;
      disposed = true;
      farNames?.dispose();
      for (const index of [...standing.keys()]) takeAway(index, false);
      changed();
      putAway();
      for (const l of leaving.splice(0)) {
        dropWindow(l.window);
        l.gate.dispose();
      }
      for (const f of fadingOut.splice(0)) full.give(f.sha);
      for (const gate of keptGates.values()) gate.dispose();
      keptGates.clear();
      doorAt.clear();
      clearBeyond();
      walls?.dispose();
      dim.dispose();
      lit.dispose();
      group.removeFromParent();
      watchers.clear();
      pageWatchers.clear();
    },
  };
}
