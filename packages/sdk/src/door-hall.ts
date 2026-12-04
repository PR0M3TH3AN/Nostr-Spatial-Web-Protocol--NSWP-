/**
 * A hall of doors (docs/backlog/a-feed-of-doors.md, "A first reading"; the orchestrator's names of 2026-12-02): a
 * corridor lined on both sides with doorways, the kit's own gates at their least distance apart (`DOOR_SPACING`),
 * that takes its doors from whatever feeds it, a page at a time. It builds the next stretch as the visitor nears the
 * end and takes away what is far behind, so it costs the same however far they walk. It knows nothing of feeds,
 * search or ranking: any world can line a hall with its own doors.
 *
 *   const hall = createDoorHall({ feed: async (cursor) => ({ doors, next }), device: () => "desk" });
 *   scene.add(hall.group);
 *   // each frame: hall.update(dt, head); and the page's own canStand asks hall.canStand(x, z)
 *   hall.onGates(() => …);   // doors come and go: the page takes them for walking into, aiming and its door list
 *
 * Pictures: only the nearest doors show where they lead (`HALL_PICTURES_MOST`), and a door whose picture its feeder
 * hasn't cleared to load (`pictureNow` false: a stranger's server would see the visitor's address) shows none until
 * the visitor asks for that one (`seeWhereItLeads`). Its sign says so, in the kit's own words (`HALL_WORDS`).
 *
 * A page that is slow never leaves a blank wall: the corridor goes on as unlit arches under a sign saying more doors
 * are on their way, a page that failed is asked again with growing gaps, and a feed that has no more ends the hall
 * in a lit arch, facing back the way they came.
 */
import * as THREE from "three";
import { checkPreviewBytes, hasEventShape, PREVIEW_LIMITS, type NostrEvent, type PortalDestination } from "@nswp/core";
import { mayFetchUnasked } from "./unasked.js";
import { DOOR_SPACING, PORTAL_HEIGHT } from "./gate-size.js";
import { createPortalGate, wireFrameGeometry, type PortalGate } from "./home.js";
import { textSprite } from "./presence.js";
import { decodePanorama } from "./three.js";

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
 * Pictures no doorway shows any more, kept by their hash to be shown again without fetching, checking, decoding or
 * uploading them again, beyond those shown (`HALL_PICTURES_MOST`): walking back and forth costs nothing. Every hall on
 * the page shares them. The least recently shown goes first.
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
}

export interface DoorHall {
  /** Place and turn this: the corridor runs from its origin along its local −Z. */
  group: THREE.Group;
  /** May a visitor stand at (x, z), in the world's coordinates: inside the corridor, short of where it ends for now. */
  canStand(x: number, z: number): boolean;
  /** The frame's step, with where the visitor's head is in the world. */
  update(dt: number, head: THREE.Vector3): void;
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
  /** How it stands, for a page's tests and trials. */
  info(): { doors: number; gates: number; pictures: number; asking: boolean; state: "more" | "asking" | "retrying" | "done"; says: string | null; to: number };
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

/**
 * The pictures every hall on the page has, by their hash: how many doorways show each, and those none does, the least
 * recently shown first. One fetch, check and decode for each hash, however many doors show it.
 */
const kept = new Map<string, { texture: THREE.Texture; users: number }>();
const coming = new Map<string, Promise<THREE.Texture | null>>();
/**
 * How the hall's pictures stand, for tests and trials: kept, kept with no doorway showing them (`idle`), and on their
 * way now (`coming`: being fetched, checked and decoded), so that a test can wait for them rather than for a while.
 */
export function hallPicturesInfo(): { kept: number; idle: number; coming: number } {
  return { kept: kept.size, idle: [...kept.values()].filter((k) => k.users === 0).length, coming: coming.size };
}
const takePicture = (sha: string): THREE.Texture | null => {
  const k = kept.get(sha);
  if (!k) return null;
  kept.delete(sha); // to the end: the most recently shown
  k.users++;
  kept.set(sha, k);
  return k.texture;
};
const givePicture = (sha: string) => {
  const k = kept.get(sha);
  if (!k) return;
  k.users = Math.max(0, k.users - 1);
  let idle = 0;
  for (const v of kept.values()) if (v.users === 0) idle++;
  for (const [key, v] of kept) {
    if (idle <= HALL_PICTURES_KEPT) break;
    if (v.users > 0) continue;
    kept.delete(key);
    v.texture.dispose();
    idle--;
  }
};
const hex = (bytes: ArrayBuffer): string => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
/** A picture's bytes against its hash: by the browser's own hashing where it has it, which keeps the page's thread free. */
const matches = async (url: string, sha: string, bytes: Uint8Array): Promise<boolean> => {
  if (bytes.length > PREVIEW_LIMITS.pano.bytes) return false;
  const subtle = globalThis.crypto?.subtle;
  if (subtle) return hex(await subtle.digest("SHA-256", bytes as Uint8Array<ArrayBuffer>)) === sha.toLowerCase();
  return checkPreviewBytes({ url, type: "pano", sha256: sha }, bytes).ok;
};
/** Fetch, check and decode a picture once, however many doorways ask for it meanwhile; null when it can't be had. */
const fetchPicture = (picture: { url: string; sha256: string }, fetchFn: typeof fetch): Promise<THREE.Texture | null> => {
  // An address an announcement wrote, fetched as the visitor walks: a public name, and no redirect followed. Told
  // before anything is on its way, so nothing is kept coming for it.
  if (!mayFetchUnasked(picture.url)) return Promise.resolve(null);
  const sha = picture.sha256.toLowerCase();
  let p = coming.get(sha);
  if (!p) {
    p = (async () => {
      try {
        const res = await fetchFn(picture.url, { credentials: "omit", referrerPolicy: "no-referrer", redirect: "error" });
        if (!res.ok) return null;
        const bytes = new Uint8Array(await res.arrayBuffer());
        if (!(await matches(picture.url, sha, bytes))) return null;
        const texture = await decodePanorama(bytes, HALL_PICTURE_SIZE);
        if (kept.has(sha)) {
          texture.dispose();
          return kept.get(sha)!.texture;
        }
        // Kept from the start with no one showing it: whoever asked takes it, and it waits its turn to go if no one does.
        kept.set(sha, { texture, users: 1 });
        givePicture(sha);
        return texture;
      } catch {
        return null;
      } finally {
        coming.delete(sha);
      }
    })();
    coming.set(sha, p);
  }
  return p;
};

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
  /** Each standing doorway's picture: loading, or its window. */
  const pictures = new Map<number, { window: THREE.Mesh | null; sha: string | null; loading: boolean }>();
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
  let beyondAt = -1;
  const dim = new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(0.22), toneMapped: false });
  const lit = new THREE.MeshBasicMaterial({ color, toneMapped: false });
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
  const drawBeyond = (shows: "coming" | "retrying" | "end", fromRow: number) => {
    if (shows === beyondShows && fromRow === beyondAt) return;
    clearBeyond();
    beyondShows = shows;
    beyondAt = fromRow;
    const words = shows === "end" ? HALL_WORDS.end : shows === "retrying" ? HALL_WORDS.retrying : HALL_WORDS.coming;
    if (shows === "end") {
      // A lit arch across the corridor's end, facing back the way they came.
      const arch = new THREE.Mesh(wireFrameGeometry(), lit);
      arch.position.set(0, 0, rowZ(fromRow) + DOOR_SPACING / 2);
      beyond.add(arch);
    } else {
      for (let r = 0; r < PLACEHOLDER_ROWS; r++)
        for (const side of [-1, 1]) {
          const arch = new THREE.Mesh(wireFrameGeometry(), dim);
          arch.position.set(side * SIDE, 0, rowZ(fromRow + r));
          arch.rotation.y = (-side * Math.PI) / 2;
          beyond.add(arch);
        }
    }
    const sign = textSprite(words, textColor, 2.6);
    sign.userData.words = words;
    sign.position.set(0, PORTAL_HEIGHT + 0.4, rowZ(fromRow) + (shows === "end" ? DOOR_SPACING / 2 : 0));
    beyond.add(sign);
  };

  // ---- Pages.
  const ask = () => {
    if (asking || done || disposed) return;
    asking = true;
    const at = cursor;
    void Promise.resolve()
      .then(() => o.feed(at))
      .then(
        (page) => {
          asking = false;
          if (disposed) return;
          failures = 0;
          const before = doors.length;
          for (const d of (Array.isArray(page?.doors) ? page.doors : []).slice(0, PAGE_MOST)) {
            const destination = d?.destination;
            if (!destination || (typeof destination.url !== "string" && typeof destination.naddr !== "string")) continue;
            doors.push({
              destination,
              label: clean(d.label, 60) || "A door",
              ...(clean(d.why, 80) ? { why: clean(d.why, 80) } : {}),
              ...(d.picture && typeof d.picture.url === "string" && typeof d.picture.sha256 === "string" ? { picture: { url: d.picture.url, sha256: d.picture.sha256 } } : {}),
              pictureNow: d.pictureNow === true,
              ...(hasEventShape(d.announcement) ? { announcement: d.announcement } : {}),
              ...(hasEventShape(d.listedBy) ? { listedBy: d.listedBy } : {}),
            });
          }
          const came = doors.slice(before);
          if (came.length) for (const fn of [...pageWatchers]) fn(came);
          const next = typeof page?.next === "string" && page.next ? page.next : null;
          cursor = next;
          if (next === null) done = true;
          drawEnd();
        },
        () => {
          asking = false;
          failures++;
          // Asked again with growing gaps: a second, two, four, at most half a minute.
          retryAt = now() + Math.min(30_000, 1000 * 2 ** (failures - 1));
          drawEnd();
        },
      );
  };

  // ---- Pictures.
  const loadPicture = async (index: number) => {
    const door = doors[index];
    const slot = pictures.get(index);
    if (!door?.picture || !slot || slot.loading || slot.window) return;
    const sha = door.picture.sha256.toLowerCase();
    const show = () => {
      const gate = standing.get(index);
      // Gone, or no longer among the nearest, meanwhile: not shown.
      if (!gate || pictures.get(index) !== slot || disposed) return;
      const texture = takePicture(sha);
      if (!texture) return;
      slot.sha = sha;
      slot.window = gate.showThrough(texture, { motion: () => o.motion?.() ?? true, keepPicture: true });
    };
    // Kept already (this hall's or another's): shown at once, with nothing fetched.
    if (kept.has(sha)) return show();
    slot.loading = true;
    try {
      if (await fetchPicture(door.picture, fetchFn)) show();
    } finally {
      slot.loading = false;
    }
  };
  const dropPicture = (index: number) => {
    const slot = pictures.get(index);
    if (!slot) return;
    pictures.delete(index);
    if (slot.window) {
      slot.window.removeFromParent();
      (slot.window.material as THREE.Material).dispose();
    }
    // The picture itself is kept by its hash, for the next doorway that shows it.
    if (slot.sha) givePicture(slot.sha);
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
    standing.set(index, gate);
    doorAt.set(gate, index);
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
    standing.delete(index);
    if (!keep) doorAt.delete(gate);
    goneNow.push({ gate, index, keep });
  };
  /** After the page was told: the doorways taken away kept, out of the hall, or disposed; those kept longest past `HALL_GATES_KEPT` disposed. */
  const putAway = () => {
    for (const { gate, index, keep } of goneNow.splice(0)) {
      if (!keep) {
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
      gate.dispose();
    }
  };

  let t = 0;
  let lastRow = 0;
  /**
   * Past the last door the feed has given: the end, or arches while more come. Drawn each step, and the moment a page
   * comes or fails, so the end says it is the end at once, even where nothing steps the hall until the visitor moves.
   */
  const drawEnd = () => {
    if (disposed) return;
    lastRow = Math.ceil(doors.length / 2);
    if (done) drawBeyond("end", lastRow);
    else drawBeyond(failures > 0 ? "retrying" : "coming", lastRow);
  };
  const local = new THREE.Vector3();
  const update = (dt: number, head: THREE.Vector3) => {
    if (disposed) return;
    t += Math.max(0, Number.isFinite(dt) ? dt : 0);
    group.updateWorldMatrix(true, false);
    local.copy(head);
    group.worldToLocal(local);
    const along = Math.max(0, -local.z);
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
    // Pictures: on the nearest doorways whose picture may load now, or was asked for. A door the visitor asked to see
    // shows first, however many cleared ones stand nearer, for as long as it stands.
    const most = HALL_PICTURES_MOST[device()];
    const near = [...standing.entries()]
      .filter(([index]) => !!doors[index]!.picture && (doors[index]!.pictureNow || asked.has(index)))
      .map(([index, gate]) => ({ index, far: (asked.has(index) ? -1e6 : 0) + gate.group.getWorldPosition(new THREE.Vector3()).distanceTo(head) }))
      .sort((a, b) => a.far - b.far)
      .slice(0, most)
      .map((n) => n.index);
    for (const index of [...pictures.keys()]) if (!near.includes(index)) dropPicture(index);
    for (const index of near)
      if (!pictures.has(index)) {
        pictures.set(index, { window: null, sha: null, loading: false });
        void loadPicture(index);
      }
    for (const gate of standing.values()) gate.update(t, dt);
    if (moved) changed();
    putAway();
  };

  return {
    group,
    canStand(x, z) {
      if (disposed) return false;
      group.updateWorldMatrix(true, false);
      const p = group.worldToLocal(new THREE.Vector3(x, 0, z));
      // From the entrance, along the corridor, short of the end arch or the last of the arches still to come.
      const end = done ? rowZ(lastRow) + DOOR_SPACING / 2 + 0.6 : rowZ(lastRow + PLACEHOLDER_ROWS - 1) - 0.4;
      return Math.abs(p.x) < FLOOR_HALF && p.z <= FIRST && p.z >= end;
    },
    update,
    gates: () => [...standing.values()],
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
      // The door's own press: its picture loads now, among the nearest.
      if (!pictures.has(index)) {
        pictures.set(index, { window: null, sha: null, loading: false });
        void loadPicture(index);
      }
    },
    info: () => ({
      doors: doors.length,
      gates: standing.size,
      pictures: [...pictures.values()].filter((p) => !!p.window).length,
      asking,
      state: done ? "done" : asking ? "asking" : failures > 0 ? "retrying" : "more",
      says: beyondShows === "end" ? HALL_WORDS.end : beyondShows === "retrying" ? HALL_WORDS.retrying : beyondShows === "coming" ? HALL_WORDS.coming : null,
      to: lastRow,
    }),
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const index of [...standing.keys()]) takeAway(index, false);
      changed();
      putAway();
      for (const gate of keptGates.values()) gate.dispose();
      keptGates.clear();
      doorAt.clear();
      clearBeyond();
      dim.dispose();
      lit.dispose();
      group.removeFromParent();
      watchers.clear();
      pageWatchers.clear();
    },
  };
}
