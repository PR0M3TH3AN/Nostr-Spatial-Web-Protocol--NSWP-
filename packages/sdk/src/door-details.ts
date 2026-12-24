/**
 * "More about this world": a door's world shown in the details panel (world-details-panel.ts), from the door's title
 * or from the menu, in every world the same (docs/plans/door-title-and-world-details.md).
 *
 *   const details = createDoorDetails({ panels, camera, flat: () => !renderer.xr.isPresenting, say: controls.say });
 *   details.about({ title, url, coordinate, enter: () => go(door) });   // at the press, and only then
 *   details.update(headAt);                                            // each frame: put away once they walk off
 *
 * What it shows is the world's own signed announcement (kind 37300) and nothing else. A door that came with its
 * announcement (a hall's) shows it at once; for any other, relays are asked for that one note at the press, never
 * before. An announcement that names another address than the door's is not shown: the panel would say one thing and
 * Enter do another. **Enter is the door**: the page's own way through it, with every check a door goes through.
 *
 * Nothing is bought here: `buy` is left out until selling opens, and with it the panel's Buy.
 */
import { DEFAULT_RELAYS, normalizeUrl, parseWorldEvent, verifyEvent, WORLD_KIND, worldDetails, type NostrEvent, type queryRelays, type World } from "@nswp/core";
import { askSoon } from "./relay-book.js";
import { createDetailsPanel, type DetailsHandle, type DetailsPanelOptions } from "./world-details-panel.js";

/** One door, as the panel needs it. */
export interface DoorAbout {
  /** What its sign says. */
  title: string;
  /** Where it leads, where the page knows. */
  url?: string | null;
  /** Its world's coordinate, `37300:<key>:<d>`, where the page knows it: what relays are asked for. */
  coordinate?: string | null;
  /** Its announcement as read, where the door came with it, signed and checked. */
  world?: World | null;
  /** Whether its own site vouches for the key that announced it, where that is known. */
  verified?: boolean | null;
  /** Ask its site now, where nothing says yet (follow-hall.ts, `checkSite`). */
  check?(): Promise<boolean | null>;
  /** Through this door: the page's own way. */
  enter(): void;
}

export interface DoorDetailsOptions extends DetailsPanelOptions {
  relays?: readonly string[];
  query?: typeof queryRelays;
  /** Say a line to the visitor: why it couldn't open. */
  say?(line: string): void;
  now?: () => number;
}

export interface DoorDetails {
  about(door: DoorAbout): DetailsHandle | null;
  /** Where the visitor's head is, each frame: a panel they walked away from is put away. */
  update(head: { x: number; y: number; z: number }): void;
  close(): void;
  readonly current: DetailsHandle | null;
}

/** What the panel says while there is nothing to show yet, and where there won't be. */
export const DOOR_DETAILS_SAY = {
  reading: "Reading what its maker says about it…",
  none: "What its maker says about it couldn't be read just now. Close this and press the title again to try once more.",
  unsaid: "Its maker has said nothing about it that can be shown here.",
  elsewhere: "What was announced for it names another address, so it isn't shown.",
  full: "Close a panel first, then open this one.",
} as const;

/** An announcement is asked for again after this long. */
const DOOR_DETAILS_FRESH_MS = 5 * 60_000;
/** Further than this from the panel, in metres, and it is put away. */
export const DOOR_DETAILS_LEFT = 5;

const nothingRead = (door: DoorAbout): World => ({
  d: "",
  title: door.title,
  url: door.url ?? "",
  description: "",
  previews: [],
  modes: [],
  capabilities: [],
  comfort: {},
  inputs: [],
  topics: [],
  languages: [],
  status: "live",
  coCreators: [],
  createdAt: 0,
}) as unknown as World;

/** The newest of these that is `coordinate`'s own announcement, signed and readable; same second, the lower id. */
export function newestAnnouncement(events: readonly NostrEvent[], coordinate: string): World | null {
  let best: { e: NostrEvent; world: World } | null = null;
  for (const e of events) {
    if (e.kind !== WORLD_KIND || !coordinate.startsWith(`${WORLD_KIND}:${e.pubkey}:`)) continue;
    if (best && (e.created_at < best.e.created_at || (e.created_at === best.e.created_at && e.id >= best.e.id))) continue;
    if (!verifyEvent(e)) continue;
    const read = parseWorldEvent(e);
    if (read.ok && read.value.coordinate === coordinate) best = { e, world: read.value };
  }
  return best?.world ?? null;
}

export function createDoorDetails(o: DoorDetailsOptions): DoorDetails {
  const { relays, query, say, now: nowFn, ...panelOptions } = o;
  const now = nowFn ?? (() => Date.now());
  const panel = createDetailsPanel(panelOptions);
  const read = new Map<string, { world: World; at: number }>();
  /** Which opening this is: an answer for one put away, or another door's, is not for it. */
  let opening = 0;

  const ask = (coordinate: string, use: (world: World | null, whole: boolean) => void): void => {
    const [, author, ...d] = coordinate.split(":");
    void askSoon(
      { kinds: [WORLD_KIND], authors: [author!], "#d": [d.join(":")], limit: 4 },
      { own: [], usual: [...(relays?.length ? relays : DEFAULT_RELAYS)], ...(query ? { query } : {}), timeoutMs: 4000, now },
      (got, whole) => use(newestAnnouncement(got?.events ?? [], coordinate), whole),
    );
  };

  return {
    about(door) {
      const mine = ++opening;
      const kept = door.coordinate ? read.get(door.coordinate) : undefined;
      let world = door.world ?? (kept && now() - kept.at < DOOR_DETAILS_FRESH_MS ? kept.world : null);
      let verified = door.verified ?? null;
      const elsewhere = (w: World) => !!door.url && normalizeUrl(w.url) !== normalizeUrl(door.url);
      const asks = !world && !!door.coordinate;
      /** What the panel is to show now, and what it says where that is nothing. */
      const shows = (whole: boolean): [ReturnType<typeof worldDetails>, string | undefined] => {
        const none = { ...worldDetails(nothingRead(door)), whose: door.url ? worldDetails(nothingRead(door)).host : "A world on Nostr" };
        if (!world) return [none, whole ? (door.coordinate ? DOOR_DETAILS_SAY.none : DOOR_DETAILS_SAY.unsaid) : DOOR_DETAILS_SAY.reading];
        if (elsewhere(world)) return [none, DOOR_DETAILS_SAY.elsewhere];
        return [worldDetails(world, { verified: verified === true }), undefined];
      };
      const [first, standing] = shows(!asks);
      let handle: DetailsHandle;
      try {
        handle = panel.open(first, {
          onEnter() {
            handle.close();
            door.enter();
          },
          onClose() {
            if (mine === opening) opening++;
          },
          ...(standing ? { standing } : {}),
        });
      } catch {
        // The visitor's own panels fill the place: none of theirs is thrown away for this one.
        say?.(DOOR_DETAILS_SAY.full);
        return null;
      }
      const again = (whole: boolean) => {
        if (mine === opening) handle.update(...shows(whole));
      };
      const vouch = () => {
        if (!world || verified !== null || !door.check) return;
        verified = false;
        void door.check().then(
          (yes) => {
            verified = yes === true;
            if (verified) again(true);
          },
          () => {},
        );
      };
      vouch();
      if (asks)
        ask(door.coordinate!, (found, whole) => {
          if (found && !(world && world.createdAt >= found.createdAt)) {
            world = found;
            read.set(door.coordinate!, { world: found, at: now() });
          } else if (!whole || world) return;
          again(whole);
          vouch();
        });
      return handle;
    },
    update(head) {
      const at = panel.current?.panel.group.position;
      if (at && Math.hypot(at.x - head.x, at.z - head.z) > DOOR_DETAILS_LEFT) panel.current!.close();
    },
    close() {
      panel.current?.close();
    },
    get current() {
      return panel.current;
    },
  };
}
