/**
 * A place offers more than walking about, and the visitor takes it or not (`controls.offer`;
 * docs/plans/intent-in-every-mode.md, section 6): a stick and buttons on a touch screen (`pad`), the intense way at a
 * casual desk (`intense`). The orchestrator's answer A, 2026-12-01, with its three conditions:
 *
 * - **The world gives one line, said once a visit** (`says`). Every word of the rows is the kit's own.
 * - **A row in Moving, with "Not now" beside it.** In the kit's own menu, where a world stands alone, the same row
 *   leads the bar too. Under a client (menu-above.ts), only the rows go up: the bar's is never said upward.
 * - **Nothing in a headset:** the hands are already the controls. The world is told `taken: false` at once.
 *
 * And the order: the kit's own questions first (how they move, BitLogin's asks): an offer waits while one is up or
 * due, and is never drawn over one. One offer at a time: the next waits for the first to be taken, turned down or put
 * away. Turned down, it isn't put to them again in that visit, but its row stays in Moving, for them to ask for it.
 *
 *   const offered = controls.offer({ pad: true, intense: true, says: "This room is played with a stick and buttons." });
 *   offered.onAnswer((taken) => …);   // taken: true, or false (Not now, a headset, or put away)
 *   offered.done();                    // as they leave the place: everything as before
 */
import type { ControlsMoving, UiAction } from "./ui/model.js";

/** What a place offers: a stick and buttons on a touch screen, the intense way at a casual desk, and its one line. */
export interface PlaceOffer {
  pad?: boolean;
  intense?: boolean;
  /** The world's own line, said once a visit when the offer comes up ("This room is played with a stick and buttons."). */
  says: string;
}

/** An offer made: what the visitor said, if they have, and how to be told. */
export interface PlaceOffered {
  /** True taken, false not (turned down, a headset, put away), null not answered yet. */
  readonly taken: boolean | null;
  /** Be told the answer, and any later one (asked for again from the row in Moving). Returns how to stop. */
  onAnswer(fn: (taken: boolean) => void): () => void;
  /** The place is left: its rows go, and if it wasn't answered, it is told `taken: false`. */
  done(): void;
}

/** The kit's own words for an offer's rows: never a world's. */
export const OFFER_WORDS = { pad: "Show them", intense: "Play the intense way", notNow: "Not now" } as const;
/** Every row an offer adds has an id that starts so: whoever describes a world upward knows them by it. */
export const OFFER_ROW = "offer-";
/** How long after the page is up an offer waits at the least: the kit's own question comes a moment after (1.2 s). */
export const OFFER_WAITS_MS = 2000;
/** The tabs of the kit's own questions: an offer waits while one is up. */
export const OFFER_AFTER_TABS: readonly string[] = ["how-you-move-desk", "how-you-move", "bl-asks"];

/** What an offer needs of the controls. */
export interface OfferHost {
  add(...actions: UiAction[]): void;
  remove(id: string): void;
  say(text: string): void;
  run(id: string): boolean;
  moving(): ControlsMoving;
  /** The tabs showing now, by id. */
  showing(): string[];
  /** Be told when the controls change. Returns how to stop. */
  subscribe(fn: () => void): () => void;
}

interface Entry {
  n: number;
  o: PlaceOffer;
  kind: "pad" | "intense" | null;
  taken: boolean | null;
  up: boolean;
  gone: boolean;
  fns: Set<(taken: boolean) => void>;
}

export function createOffers(host: OfferHost, now: () => number = () => Date.now()): (o: PlaceOffer) => PlaceOffered {
  const startedAt = now();
  const queue: Entry[] = [];
  /** Lines said this visit, by kind and words: an offer is said once a visit. */
  const said = new Set<string>();
  let next = 1;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stopWatching: (() => void) | null = null;

  const ids = (e: Entry) => ({ show: `${OFFER_ROW}${e.n}-show`, notNow: `${OFFER_ROW}${e.n}-not-now` });
  const answer = (e: Entry, taken: boolean) => {
    e.taken = taken;
    for (const fn of [...e.fns]) {
      try {
        fn(taken);
      } catch {
        /* a world's mistake is its own */
      }
    }
  };
  const take = (e: Entry) => {
    // At a casual desk, the intense way: the same switch as their own row in Moving.
    if (e.kind === "intense" && host.moving() === "casual" && !host.run("fps")) return;
    const id = ids(e);
    host.remove(id.show);
    host.remove(id.notNow);
    answer(e, true);
    settle(e);
  };
  /** Turned down: told no, and its row stays in Moving, plain, for them to ask for it again. */
  const decline = (e: Entry) => {
    const id = ids(e);
    host.remove(id.notNow);
    host.add({ id: id.show, section: "moving", icon: "play", label: OFFER_WORDS[e.kind ?? "pad"], act: () => take(e) });
    answer(e, false);
    settle(e);
  };
  /** Answered or put away: the next offer may come up. */
  const settle = (e: Entry) => {
    const i = queue.indexOf(e);
    if (i >= 0 && (e.gone || e.taken !== null)) queue.splice(i, 1);
    tend();
  };
  const show = (e: Entry) => {
    e.up = true;
    const id = ids(e);
    const words = OFFER_WORDS[e.kind!];
    host.add(
      // In Moving, and leading the bar where the kit draws the menu (menu-above.ts never says it upward as the bar's).
      { id: id.show, section: "moving", icon: "play", tone: "primary", hotbar: true, lead: true, label: words, short: words, act: () => take(e) },
      { id: id.notNow, section: "moving", icon: "close", label: OFFER_WORDS.notNow, act: () => decline(e) },
    );
    const key = `${e.kind}\n${e.o.says}`;
    if (!said.has(key)) {
      said.add(key);
      host.say(e.o.says);
    }
  };
  /** Whether the kit has a question up, or one due: an offer waits. */
  const askingFirst = () => now() - startedAt < OFFER_WAITS_MS || host.showing().some((t) => OFFER_AFTER_TABS.includes(t));
  const tend = () => {
    const first = queue[0];
    if (first && !first.up && !askingFirst()) show(first);
    const waiting = queue.length > 0 && !queue[0]!.up;
    if (waiting && !stopWatching) stopWatching = host.subscribe(() => tend());
    if (!waiting && stopWatching) {
      stopWatching();
      stopWatching = null;
    }
    // The least wait is a time, not a change: looked at again once it has passed.
    if (waiting && !timer && now() - startedAt < OFFER_WAITS_MS) {
      timer = setTimeout(() => {
        timer = null;
        tend();
      }, OFFER_WAITS_MS - (now() - startedAt) + 10);
    }
  };

  return (o) => {
    const e: Entry = { n: next++, o: { ...o, says: String(o?.says ?? "").slice(0, 200) }, kind: null, taken: null, up: false, gone: false, fns: new Set() };
    const way = host.moving();
    e.kind = way === "touch" && o?.pad ? "pad" : way === "casual" && o?.intense ? "intense" : null;
    const made: PlaceOffered = {
      get taken() {
        return e.taken;
      },
      onAnswer(fn) {
        e.fns.add(fn);
        return () => void e.fns.delete(fn);
      },
      done() {
        if (e.gone) return;
        e.gone = true;
        const id = ids(e);
        host.remove(id.show);
        host.remove(id.notNow);
        if (e.taken === null) answer(e, false);
        settle(e);
      },
    };
    if (!e.kind) {
      // Nothing to offer this way: in a headset the hands are already the controls; already intense, it is taken.
      const taken = way === "intense" && !!o?.intense;
      queueMicrotask(() => !e.gone && answer(e, taken));
      e.taken = taken;
      return made;
    }
    queue.push(e);
    tend();
    return made;
  };
}
