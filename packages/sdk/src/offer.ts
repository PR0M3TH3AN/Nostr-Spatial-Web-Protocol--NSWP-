/**
 * A place offers more than walking about, and the visitor takes it or not (`controls.offer`;
 * docs/plans/intent-in-every-mode.md, section 6): a stick and buttons on a touch screen (`pad`), the intense way at a
 * casual desk (`intense`). The orchestrator's answer A, 2026-12-01, with its three conditions:
 *
 * - **The world gives one line, said once a visit** (`says`). Every word of the rows is the kit's own.
 * - **A row in Moving, with "Not now" beside it.** In the kit's own menu, where a world stands alone, the same row
 *   leads the bar too. Under a client (menu-above.ts), only the rows go up: the bar's is never said upward.
 * - **Nothing in a headset:** the hands are already the controls. The world is told `taken: false` at once.
 * - **Taken on a touch screen,** the kit's own stick and buttons come up (`setPad`, touch-pad.ts) until the place is
 *   left; at a casual desk, the intense way.
 *
 * And the order: the kit's own questions first (how they move, BitLogin's asks): an offer waits while one is up or
 * due, and is never drawn over one. One offer at a time: the next waits for the first to be taken, turned down or put
 * away. Turned down, it is turned down for the visit, by its kind and not by the offer: a later offer of the same
 * kind in that visit (whatever its words) comes up already turned down: its row in Moving only, nothing on the bar,
 * nothing said, and the world told `taken: false` at once. The row is there for the visitor to ask for it; asked for,
 * it is taken, and that kind is no longer turned down.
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
export const OFFER_WORDS = { pad: "Show game controls", padShort: "Controls", intense: "Play the intense way", notNow: "Not now" } as const;
/** The words for an offer of a kind, in a row and on the bar. */
const wordsOf = (kind: "pad" | "intense") => (kind === "pad" ? { label: OFFER_WORDS.pad, short: OFFER_WORDS.padShort } : { label: OFFER_WORDS.intense, short: OFFER_WORDS.intense });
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
  /** The kit's own stick and buttons up on a touch screen, or put away (touch-pad.ts). */
  setPad?(on: boolean): void;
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
  /** The kinds turned down this visit: a later offer of one comes up already turned down. */
  const declined = new Set<"pad" | "intense">();
  let next = 1;
  /** The pad offers taken and not yet put away: the kit's stick and buttons are up while there is one. */
  const padsTaken = new Set<number>();
  const tellPad = () => host.setPad?.(padsTaken.size > 0);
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
    // Asked for: that kind is theirs again for the visit.
    if (e.kind) declined.delete(e.kind);
    // Taken on a touch screen: the kit's own stick and buttons come up, until the place is left.
    if (e.kind === "pad") {
      padsTaken.add(e.n);
      tellPad();
    }
    answer(e, true);
    settle(e);
  };
  /** Its row in Moving only, plain: for them to ask for it. */
  const askRow = (e: Entry) => host.add({ id: ids(e).show, section: "moving", icon: "play", label: wordsOf(e.kind ?? "pad").label, act: () => take(e) });
  /** Turned down: told no, and its row stays in Moving, plain, for them to ask for it again. */
  const decline = (e: Entry) => {
    host.remove(ids(e).notNow);
    askRow(e);
    if (e.kind) declined.add(e.kind);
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
    const words = wordsOf(e.kind!);
    host.add(
      // In Moving, and leading the bar where the kit draws the menu (menu-above.ts never says it upward as the bar's).
      { id: id.show, section: "moving", icon: "play", tone: "primary", hotbar: true, lead: true, label: words.label, short: words.short, act: () => take(e) },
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
        if (padsTaken.delete(e.n)) tellPad();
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
    if (declined.has(e.kind)) {
      // Turned down already this visit: its row in Moving only, nothing on the bar, nothing said, told no at once.
      askRow(e);
      e.taken = false;
      queueMicrotask(() => !e.gone && answer(e, false));
      return made;
    }
    queue.push(e);
    tend();
    return made;
  };
}
