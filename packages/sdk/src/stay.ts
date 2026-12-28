/**
 * Staying put through a refresh.
 *
 * Someone building a world refreshes it all day. Being sent back to the
 * entrance each time, facing the wrong way, makes every change feel like
 * starting again. This remembers where a visitor stood and which way they
 * faced, for this tab only, and gives it back when the page comes up again
 * because it was refreshed. Arriving any other way is an arrival: through a
 * door, by a link, in a new tab.
 *
 *   const stay = createStay();
 *   const stood = arrivedThroughADoor ? null : stay.before;
 *   if (stood) { rig.position.set(stood.x, stood.y ?? 0, stood.z); rig.rotation.y = stood.yaw * Math.PI / 180; }
 *   // now and then, and as the page goes:  stay.keep({ x, y: floor, z, yaw, headset })
 *
 * `y` is the height of the floor they stood on: the rig's, without a jump, a crouch or a seat on top. Their head is
 * that floor and their own height above it (in a headset, as it reads them), so keeping the floor keeps the head.
 * An entrance may be higher or lower than the main one, and a reload must not drop them to its height.
 *
 * A refresh always ends a headset session: that is the browser's rule, not
 * ours. `headset` says they were in one, so the way back in can be offered
 * first and alone.
 *
 * Coming back from their own room is the other time they are put back where they stood: the menu's BitAgents row
 * (ui/agents-row.ts), "Who you are" and "Change how you look" (ui/identity.ts) mark this tab before they leave (`markComingBack`), and the arrival that brings them back finds
 * the mark (`cameBack`). The page puts them back even though they arrived: `context && !stay.cameBack ? null :
 * stay.before`. The mark is the world's own, in this tab, and lasts `STAY_BACK_SEC`: a link can't write it.
 */

import { reloadedFromAround } from "./reloaded.js";
import type { StayedWhy } from "./why-stayed.js";

export interface Stood {
  x: number;
  /** The height of the floor they stood on, in metres. Left out by a page that doesn't say: the world's own then. */
  y?: number;
  z: number;
  /** Which way they faced, in degrees round the vertical. */
  yaw: number;
  /** Whether they were in a headset session when the page went. */
  headset: boolean;
  /** Seconds since 1970. */
  at: number;
}

const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

/** Read what was kept, or null for anything that isn't a place someone could have stood. */
export function cleanStood(input: unknown, now: number, maxAgeSec = 12 * 3600): Stood | null {
  if (!input || typeof input !== "object") return null;
  const s = input as Partial<Stood>;
  if (!finite(s.x) || !finite(s.z) || !finite(s.yaw) || !finite(s.at)) return null;
  if (Math.abs(s.x) > 10000 || Math.abs(s.z) > 10000) return null;
  if (s.at > now + 60 || now - s.at > maxAgeSec) return null;
  // A floor's height only where it is one someone could stand on: anything else is left out, not refused.
  const y = finite(s.y) && Math.abs(s.y) <= 1000 ? { y: s.y } : {};
  return { x: s.x, ...y, z: s.z, yaw: ((s.yaw % 360) + 360) % 360, headset: s.headset === true, at: s.at };
}

/** How long a mark to come back where they stood lasts: their agents may keep them a while. */
export const STAY_BACK_SEC = 30 * 60;

type Kept = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const pathNow = () => (typeof location === "undefined" ? "" : location.pathname);
const sessionOrNull = (): Kept | null => {
  try {
    return sessionStorage;
  } catch {
    return null;
  }
};

/**
 * Mark this tab: the visitor is leaving for their own room and coming back, so the next arrival here puts them where
 * they stood (`Stay.cameBack`). Called just before they go; what `keep` last kept is where they stood.
 */
export function markComingBack(o: { name?: string; storage?: Kept | null; now?: () => number } = {}): void {
  const storage = o.storage === undefined ? sessionOrNull() : o.storage;
  try {
    storage?.setItem(`nswp:stood-back:${o.name ?? pathNow()}`, String((o.now ?? (() => Math.floor(Date.now() / 1000)))()));
  } catch {
    /* they arrive at the entrance */
  }
}

/** How long before the page goes its mark is made, at most: the way back's door is looked up, and the crossing shown. */
const JUST_MARKED_SEC = 20;

/**
 * Whether the visitor is leaving for their own room just now, to come back here (`markComingBack`): for a page that keeps
 * more than where they stood, asked as it goes (`pagehide`). False when they leave any other way.
 */
export function goingToComeBack(o: { name?: string; storage?: Kept | null; now?: () => number } = {}): boolean {
  const storage = o.storage === undefined ? sessionOrNull() : o.storage;
  try {
    const marked = Number(storage?.getItem(`nswp:stood-back:${o.name ?? pathNow()}`) ?? NaN);
    return Math.abs((o.now ?? (() => Math.floor(Date.now() / 1000)))() - marked) <= JUST_MARKED_SEC;
  } catch {
    return false;
  }
}

/**
 * They stayed after all: the mark goes, so arriving here some other way later is an arrival. Not where the page they
 * leave for only hasn't answered yet: it may still come. The kit's own.
 */
export function stayedAfterAll(why: StayedWhy): void {
  if (why === "unanswered") return;
  try {
    sessionOrNull()?.removeItem(`nswp:stood-back:${pathNow()}`);
  } catch {
    /* it runs out by itself */
  }
}

/** Whether this page came up because it was refreshed: itself, or the page around it (`markReloaded`, reloaded.ts). */
export function wasRefreshed(): boolean {
  if (reloadedFromAround) return true;
  try {
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    return nav?.type === "reload";
  } catch {
    return false;
  }
}

export interface Stay {
  /** Where they stood before a refresh brought this page up, or before they left for their own room and came back; null on any other kind of arrival. */
  readonly before: Stood | null;
  /** They are coming back from their own room (`markComingBack`, within `STAY_BACK_SEC`): put them where they stood, though they arrived. Read once. */
  readonly cameBack: boolean;
  keep(now: { x: number; y?: number; z: number; yaw: number; headset: boolean }): void;
  /** Forget it: they left on purpose. */
  clear(): void;
}

export function createStay(o: { name?: string; refreshed?: boolean; storage?: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null; now?: () => number } = {}): Stay {
  const now = o.now ?? (() => Math.floor(Date.now() / 1000));
  let storage: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null = null;
  try {
    storage = o.storage === undefined ? sessionStorage : o.storage;
  } catch {
    /* a browser that won't keep anything: every load is an arrival */
  }
  const key = `nswp:stood:${o.name ?? pathNow()}`;
  const backKey = `nswp:stood-back:${o.name ?? pathNow()}`;
  let cameBack = false;
  try {
    const marked = Number(storage?.getItem(backKey));
    if (storage?.getItem(backKey) != null) storage.removeItem(backKey);
    cameBack = Number.isFinite(marked) && marked > 0 && marked <= now() + 60 && now() - marked <= STAY_BACK_SEC;
  } catch {
    /* not coming back */
  }
  let before: Stood | null = null;
  if (cameBack || (o.refreshed ?? wasRefreshed())) {
    try {
      before = cleanStood(JSON.parse(storage?.getItem(key) ?? "null"), now());
    } catch {
      /* nothing kept */
    }
  }
  // Coming back with nowhere kept is no coming back: they arrive as anyone does.
  if (!before) cameBack = false;
  return {
    before,
    cameBack,
    keep(s) {
      const stood = cleanStood({ ...s, at: now() }, now());
      if (!stood) return;
      try {
        storage?.setItem(key, JSON.stringify(stood));
      } catch {
        /* not kept this time */
      }
    },
    clear() {
      try {
        storage?.removeItem(key);
      } catch {
        /* nothing to forget */
      }
    },
  };
}
