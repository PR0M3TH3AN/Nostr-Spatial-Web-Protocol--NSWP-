/**
 * Items in play before the part that runs them has come (play.ts): what a page makes at its start, small, with every
 * call of `Play`'s. Things that shoot and act, with their bullets, marks, sounds and lasers, are a file of their own,
 * fetched the moment there is a sign of any: this page read the note of a thing that acts (in the Bag, laid here, in
 * somebody's hand), anything is taken in hand, somebody's laser is on, a member said something of one, or items are the
 * game here (`play`). So it is asked for before anyone can press, and a first visit with none of that carries none of it.
 *
 * Nothing is lost meanwhile: who holds what, what a world gives and what was just said are kept and handed on in their
 * order. A thing that acts goes into the hand once it can act (`ready`, as it waits for its own files); where that
 * takes too long, or the file doesn't come, it is in hand as a shape, says so, and one press on it is kept for a moment.
 */
import { cleanItemsRule, HEALTH, parseHit, parseState, type Item } from "@nswp/core";
import type * as THREE from "three";
import { shortTitle } from "./hold.js";
import { showsItems } from "./item-store.js";
import { askAgain } from "./late.js";
import type { Landed, Play, PlayBody, PlayOptions } from "./play.js";

export const PLAY_LATE = {
  /** A thing taken in hand waits this long for it at the most, and is then in hand without. In ms. */
  waitMs: 6000,
  /** Longer than this, and it is said that it takes a moment. In ms. */
  slowMs: 600,
  /** One press made before it came is carried out if it comes within this long, and never later: a shot long after the press is nobody's. In ms. */
  keptMs: 3000,
  /** What a member said is handed on if it is no older than this (a thing sent out still flies then). In ms. */
  heardMs: 2000,
  /** How many of those are kept at once. */
  heardMost: 64,
  /** After a failure it is asked for again by itself: after this long, then twice that, up to the most. In ms. */
  againMs: 4000,
  againMostMs: 60_000,
  coming: (title: string): string => `${shortTitle(title)} isn't ready yet. One moment…`,
  failed: (title: string): string => `What ${shortTitle(title)} does didn't load. Press again, or refresh the page.`,
} as const;

let playSays: ((line: string) => void) | null = null;
/** The page's own line, for what a thing in hand has to say before it can act (item-controls.ts). Returns how to take it back. */
export function setPlaySaysOfPage(say: (line: string) => void): () => void {
  playSays = say;
  return () => void (playSays === say && (playSays = null));
}

/** Whether a thing does anything when pressed, sends anything out, or runs its maker's code. */
export const itemActs = (item: Pick<Item, "does" | "sends" | "script">): boolean => !!(item.does?.use || item.does?.second || item.sends?.length || item.script);

type Hand = { item: Item; model: THREE.Object3D };
type Supply = { name: string; body: string | undefined; given: { carried: number; most: number } };

/** `load` is for tests: the file that runs them. */
export function latePlay(o: PlayOptions, load: () => Promise<Pick<typeof import("./play.js"), "createPlay">> = askAgain(() => import("./play.js"), import.meta.url)): Play {
  let real: Play | null = null;
  let gone = false;
  /** There was a sign of something that acts: it is fetched as soon as items are drawn here at all. */
  let wanted = false;
  let coming: Promise<void> | null = null;
  /** Until when what is taken in hand waits for it: from the moment that was asked, however long it was on its way by then. */
  let waits: { item: string; until: number } | null = null;
  let failures = 0;
  let nextAt = 0;

  let hand: Hand | null = null;
  /** Resolves once what was in hand as it came can act. */
  let handing: Promise<void> = Promise.resolve();
  /** What is in hand is there without what it does, and that was said. */
  let without = false;
  let pressed: { what: "use" | "second"; toward: THREE.Vector3 | undefined; at: number } | null = null;
  const landedFns = new Set<(landed: Landed) => void>();
  const seenItems = new Map<string, Item>();
  const bodies = new Map<string, { body: PlayBody; item: Item }>();
  const supplies = new Map<string, Supply>();
  let heard: { from: string; said: string; at: number }[] = [];

  const now = (): number => performance.now();
  const active = (): boolean => cleanItemsRule(o.rule()) !== "none" && showsItems();
  const words = (item: Item): string => (coming ? PLAY_LATE.coming(item.title) : PLAY_LATE.failed(item.title));
  const supplyKey = (name: string, body?: string): string => JSON.stringify([body ?? null, name]);

  const make = (createPlay: (o: PlayOptions) => Play): void => {
    const play = createPlay(o);
    real = play;
    play.on("landed", (landed) => {
      for (const fn of [...landedFns]) fn(landed);
    });
    for (const s of supplies.values()) play.supply(s.name, s.given, s.body);
    for (const b of bodies.values()) play.bodyHolds(b.body, b.item);
    for (const item of seenItems.values()) play.seen(item);
    const mine = hand;
    const press = pressed && now() - pressed.at <= PLAY_LATE.keptMs ? pressed : null;
    pressed = null;
    without = false;
    if (mine) {
      handing = play.held(mine.item, mine.model).then(() => {
        if (!press || hand !== mine) return;
        if (press.what === "use") play.use(press.toward);
        else play.second();
      });
    }
    // The last each person said of how they are, however long ago; anything else only while it still means something. That
    // a thing reached them is not handed on: it is only now sent on its way here.
    const states = new Map<string, string>();
    for (const h of heard) if (parseState(h.said)) states.set(`${h.from}:${parseState(h.said)!.name}`, h.said);
    for (const [key, said] of states) play.heard(key.slice(0, key.indexOf(":")), said);
    for (const h of heard) if (!parseState(h.said) && !parseHit(h.said) && now() - h.at <= PLAY_LATE.heardMs) play.heard(h.from, h.said);
    heard = [];
    seenItems.clear();
    bodies.clear();
    supplies.clear();
    // What the page draws anew for it is drawn in a turn of its own too.
    setTimeout(() => void (gone || o.onChange?.()));
  };
  /** Fetch it, where it isn't here or on its way. `asked`: somebody is waiting, so not held back by a failure just now. */
  const come = (asked = false): void => {
    wanted = true;
    if (real || coming || gone || !active() || (!asked && now() < nextAt)) return;
    coming = load()
      // Made in a turn of its own, after the one its code ran in: a picture may be drawn between the two.
      .then((file) => new Promise<typeof file>((ok) => setTimeout(() => ok(file))))
      .then(({ createPlay }) => {
        coming = null;
        if (!gone) make(createPlay);
      })
      .catch((error: unknown) => {
        coming = null;
        if (real) return void console.error("[nswp] items in play:", error);
        nextAt = now() + Math.min(PLAY_LATE.againMostMs, PLAY_LATE.againMs * 2 ** failures++);
        if (without && hand && !gone) playSays?.(words(hand.item));
      });
  };
  const ready = async (item?: Item): Promise<boolean> => {
    come(true);
    const until = now() + PLAY_LATE.waitMs;
    if (item) waits = { item: item.id, until };
    return wait(until, item);
  };
  const wait = async (until: number, item?: Item): Promise<boolean> => {
    if (real || !coming) return !!real;
    const slow = item && setTimeout(() => playSays?.(PLAY_LATE.coming(item.title)), PLAY_LATE.slowMs);
    let late: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([coming, new Promise<void>((ok) => (late = setTimeout(ok, Math.max(0, until - now()))))]);
    clearTimeout(slow);
    clearTimeout(late);
    return !!real;
  };
  const press = (what: "use" | "second", toward?: THREE.Vector3): void => {
    if (!hand || !active() || !itemActs(hand.item)) return;
    pressed = { what, toward: toward?.clone(), at: now() };
    come(true);
    playSays?.(words(hand.item));
  };
  const stopReading = o.items.onRead?.((item) => void (itemActs(item) && come()));

  return {
    ready,
    get notReady() {
      return without && hand ? words(hand.item) : null;
    },
    async held(item, model) {
      const mine = (hand = item && model ? { item, model } : null);
      pressed = null;
      without = false;
      if (real) return real.held(item, model);
      if (!mine) return;
      // A thing that does nothing is in hand at once: only its sounds and the like wait.
      if (!itemActs(mine.item)) return come(true);
      come(true);
      // Waited for already on its way into the hand (`ready`): what is left of that, and not once more.
      const waited = waits;
      waits = null;
      if (await wait(waited?.item === mine.item.id ? waited.until : now() + PLAY_LATE.waitMs)) return handing;
      if (hand !== mine || real || !active()) return;
      without = true;
      playSays?.(words(mine.item));
      o.onChange?.();
    },
    use: (toward) => (real ? real.use(toward) : press("use", toward)),
    second: () => (real ? real.second() : press("second")),
    get does() {
      if (real) return real.does;
      // In hand without it: its presses are offered all the same, so that one asks again and is answered.
      const does = without && active() ? hand?.item.does : null;
      return does && (does.use || does.second) ? { use: does.use ?? "", second: does.second ?? "" } : null;
    },
    get words() {
      return real?.words ?? "";
    },
    get health() {
      return real?.health ?? { value: HEALTH.full, full: HEALTH.full };
    },
    heard(from, said) {
      if (real) return real.heard(from, said);
      if (!active()) return;
      heard.push({ from, said, at: now() });
      if (heard.length > PLAY_LATE.heardMost) heard.shift();
      come();
    },
    left(pubkey) {
      if (real) return real.left(pubkey);
      heard = heard.filter((h) => h.from !== pubkey);
    },
    update(dt) {
      if (real) return real.update(dt);
      if (wanted || cleanItemsRule(o.rule()) === "play" || o.lamps?.lasers.some((x) => x.on)) come();
    },
    on(_event, fn) {
      landedFns.add(fn);
      return () => void landedFns.delete(fn);
    },
    seen(item) {
      if (real) return real.seen(item);
      if (!itemActs(item)) return;
      seenItems.set(item.id, item);
      come();
    },
    bodyHolds(body, item) {
      if (real) return real.bodyHolds(body, item);
      if (!item) return void bodies.delete(body.id);
      bodies.set(body.id, { body, item });
      come();
    },
    sendFor: (id, to) => real?.sendFor(id, to) ?? false,
    supply(name, given, body) {
      if (real) return real.supply(name, given, body);
      if (given) supplies.set(supplyKey(name, body), { name, body, given: { ...given } });
      else supplies.delete(supplyKey(name, body));
    },
    refill(name, n, body) {
      if (real) return real.refill(name, n, body);
      const given = supplies.get(supplyKey(name, body))?.given;
      if (given && n > 0) given.carried = Math.min(given.most, given.carried + Math.floor(n));
    },
    clicked(what) {
      if (real) real.clicked(what);
      else come();
    },
    get laserDotSeen() {
      return !!real?.laserDotSeen;
    },
    sentBy: (pubkey) => real?.sentBy(pubkey) ?? 0,
    strike(from, to) {
      if (real) return real.strike(from, to);
      come(true);
      return null;
    },
    info: () =>
      real?.info() ?? {
        flying: 0,
        stuck: 0,
        falling: 0,
        things: [],
        sent: 0,
        landed: 0,
        taken: 0,
        health: { value: HEALTH.full, full: HEALTH.full },
        words: "",
        script: "none",
        stoppedBecause: "",
        marked: false,
        bars: {},
        landings: [],
        supply: Object.fromEntries([...supplies.values()].filter((s) => s.body === undefined).map((s) => [s.name, { ...s.given }])),
        bodies: [],
        hits: { kept: 0, dropped: 0, late: 0, again: 0, away: 0, muted: 0, unknown: 0 },
        strikes: null,
        lasers: [],
        lasersTake: { usual: 0, most: 0 },
        heard: [],
      },
    snapshot: () => real?.snapshot() ?? { things: [], trails: [], own: { cross: false, mark: false, health: { value: HEALTH.full, full: HEALTH.full, growing: 0, down: false, shown: 0 }, red: 0, glitch: false, words: "" }, clips: [] },
    met: (key, step, fraction, point, ref) => real?.met(key, step, fraction, point, ref),
    floored: (key, y) => real?.floored(key, y),
    dispose() {
      gone = true;
      stopReading?.();
      landedFns.clear();
      heard = [];
      real?.dispose();
    },
  };
}
