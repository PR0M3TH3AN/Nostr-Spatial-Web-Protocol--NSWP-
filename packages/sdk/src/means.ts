/**
 * What a player means, said by a world and heard from every way of playing (`controls.means`;
 * docs/plans/intent-in-every-mode.md, step 2). A world says which meanings apply now (in a place, in a round), each in
 * words of its own, and hears them: from the keys the one table gives (core `MEANING_TABLE`), on an intense desk and
 * a casual one; and from its own code or an agent's (`mean`), through the same call. It never names a key.
 *
 *   const means = controls.means([{ meaning: "fire", says: "Fire" }, { meaning: "crouch", says: "Crouch" }]);
 *   means.on("fire", (on) => …);   // a hold: true down, false up
 *   means.is("crouch");            // a hold's state now
 *   means.mean("fire", true);      // the same as the press, said by code: an agent's, a world's
 *   means.done();                  // put away as the place is left
 *
 *   // On a casual desk and a phone a click or a tap on a thing means it, on that thing (`things`): far off, the
 *   // visitor walks there first. A world says which things; the kit tells it which one.
 *   controls.means([{ meaning: "take", says: "Take the ball", things: [ball] }]).on("take", (_, thing) => …);
 *
 * Keys are heard only while a meaning that takes them is meant, never while the visitor writes or their menu is up,
 * and Escape is never one. The number row is the bar's (1 to 6) unless `choose` is meant; then it chooses, and the
 * bar's keys wait until it isn't.
 */
import { CHOOSE_KEYS, isMeaning, MEANINGS, meaningsOfKey, type Meaning, type PlayingWay, PRESS } from "@nswp/core";

/** What a meaning is told: a press, `true`; a hold, `true` down and `false` up; an amount, its number; a choice, its number. */
export type MeantValue = boolean | number;

/** A meaning a world says applies, with its own words for it ("Fire", "Take the ball"). */
export interface MeaningSaid {
  meaning: Meaning;
  says?: string;
  /**
   * The things in the world it is meant on, where a click or a tap is how it is given (a casual desk, a phone): a
   * press on one of them means it, and its listener is told which. A world's own objects; the kit only compares them.
   * At most `MEANT_THINGS_MOST` for each meaning said: past it, the rest give nothing, and the console says so once.
   */
  things?: readonly unknown[];
}

/** The meanings given by a click or a tap on a thing (the table's "Click" on a casual desk, "Tap" on a phone). */
export const CLICKED_MEANINGS: readonly Meaning[] = ["use", "interact", "take", "let-go", "fire", "strike", "choose"];

/**
 * How near a thing must be, in metres along the floor, for a click or a tap on it to mean it at once: further off,
 * the visitor walks there first (a step or two short of it), and it is meant if they got there. `fire` reaches
 * anything in view.
 */
export const MEAN_REACH = PRESS.meanReach;

/**
 * The most things one meaning may be said of (`MeaningSaid.things`). Every pointer move over the place looks at each
 * of them: a few hundred is a lot, and a world with more names them a room at a time, with a `means` for each.
 */
export const MEANT_THINGS_MOST = 200;

// ---- Crouch held on Ctrl (docs/plans/keys-held-while-playing.md, section 4): while it is, Ctrl is crouch and not a
// shortcut, so the kit's other keys count as themselves (Space jumps, F uses, R reloads, M is the menu), as they do
// crouched on C. Across the page: whichever hub heard the Ctrl key.
const ctrlCrouching = new Set<object>();
// Alt held as the slow walk of a brisk world (brisk.ts): the keys pressed with it are the keys they are.
const altWalking = new Set<object>();
/** Say that Alt is held to walk slowly with, or no longer. */
export const walkOnAlt = (who: object, on: boolean): void => void (on ? altWalking.add(who) : altWalking.delete(who));
/** Whether a press is plain for a held thing's keys: as `plainPress`, and Alt held to walk slowly with stops nothing. */
export const plainAtAnyPace = (e: Pick<KeyboardEvent, "ctrlKey" | "metaKey" | "altKey">): boolean =>
  plainPress(altWalking.size ? { ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: false } : e);
// E uses things too: in a brisk world, and in any while the thing in hand has F for its flashlight (item-controls.ts,
// which keeps F from everyone else then). It is told of here so that E does all that F does: the kit's own use (fps.ts)
// and every meaning F gives below.
const usingOnE = new Set<object>();
/** Say that E uses things as F does, or no longer. */
export const useOnE = (who: object, on: boolean): void => void (on ? usingOnE.add(who) : usingOnE.delete(who));
/** Whether this key uses things now, moving the intense way. */
export const usesThings = (code: string): boolean => code === "KeyF" || (code === "KeyE" && usingOnE.size > 0);
const isCtrl = (code: string): boolean => code === "ControlLeft" || code === "ControlRight";
/** Whether crouch is held on a Ctrl key just now, somewhere on this page. */
export const crouchOnCtrl = (): boolean => ctrlCrouching.size > 0;
/**
 * Whether a key press is plain for the kit's own keys: no Alt or Meta, and no Ctrl unless the Ctrl held is crouch.
 * Every key of the kit's that refused Ctrl asks this instead, so crouched on Ctrl a player does what they could
 * crouched on C.
 */
export const plainPress = (e: Pick<KeyboardEvent, "ctrlKey" | "metaKey" | "altKey">): boolean => !e.metaKey && !e.altKey && (!e.ctrlKey || crouchOnCtrl());

/** A thing a click or a tap means something on, now: the first meaning said for it, in the world's order. */
export interface MeantThing {
  meaning: Meaning;
  says?: string;
  thing: unknown;
}

/** The meanings a world said, while they apply. */
export interface Means {
  /** Be told of a meaning: what it is told (`MeantValue`). Returns how to stop. */
  on(meaning: Meaning, fn: (value: MeantValue, thing?: unknown) => void): () => void;
  /** A hold's state now (pressed down and not let up), or an amount's being other than nought. */
  is(meaning: Meaning): boolean;
  /** Mean it from code, as a press does: a world's own, an agent's. A hold is `true` then `false`. */
  mean(meaning: Meaning, value?: MeantValue): void;
  /** These meanings no longer apply: nothing more is heard, and anything held is let go. */
  done(): void;
  /** What was said, and in what words. */
  readonly said: readonly MeaningSaid[];
}

interface Hub {
  means(list: readonly MeaningSaid[]): Means;
  /** Every meaning meant now, by any world's means. */
  meant(): Meaning[];
  /** Every thing a click or a tap means something on now, each once. */
  things(): MeantThing[];
  /** A click or a tap on a thing: its meaning is told to whoever said it of that thing, with the thing. */
  meanOn(meaning: Meaning, thing: unknown): void;
  /** A meaning given by a way of playing's own input that isn't a key (a touch pad's button): as a key gives it. */
  give(meaning: Meaning, value: MeantValue): void;
  /** Whether a hold is held now, for any world that means it: by a key, a pad's button or a world's own code. */
  held(meaning: Meaning): boolean;
}

/**
 * The controls' one keeper of meanings. `way` is how the visitor plays now; `pauseBar` stops and starts the bar's
 * number keys; `quiet` is whether keys are to be left alone now (writing, their menu up).
 */
export function createMeansHub(o: { way(): PlayingWay; pauseBar(paused: boolean): void; quiet(e?: KeyboardEvent): boolean }): Hub {
  const sets = new Set<{ said: MeaningSaid[]; fns: Map<Meaning, Set<(v: MeantValue, thing?: unknown) => void>>; held: Map<Meaning, MeantValue> }>();
  const meant = (): Meaning[] => [...new Set([...sets].flatMap((s) => s.said.map((m) => m.meaning)))];
  const tell = (meaning: Meaning, value: MeantValue) => {
    for (const s of [...sets]) {
      if (!s.said.some((m) => m.meaning === meaning)) continue;
      const kind = MEANINGS[meaning];
      if (kind === "hold" || kind === "amount") {
        if (s.held.get(meaning) === value || (!s.held.has(meaning) && (value === false || value === 0))) continue;
        if (value === false || value === 0) s.held.delete(meaning);
        else s.held.set(meaning, value);
      }
      for (const fn of [...(s.fns.get(meaning) ?? [])]) {
        try {
          fn(value);
        } catch {
          /* one world's mistake is not another's */
        }
      }
    }
  };

  // ---- Keys, from the one table, on a desk: listened to only while something is meant.
  let listening = false;
  let barPaused = false;
  /** Keys down now, with the meanings each gave, so each is let up as it was pressed. */
  const down = new Map<string, Meaning[]>();
  const keyWay = (): PlayingWay | null => {
    const way = o.way();
    return way === "intense" || way === "casual" ? way : null;
  };
  const onDown = (e: KeyboardEvent) => {
    // A Ctrl key itself is a meaning's key (crouch). A key pressed with Ctrl held is the browser's or the page's,
    // unless that Ctrl is crouch: then it is the key it is.
    if (e.repeat || (e.ctrlKey && !isCtrl(e.code) && !crouchOnCtrl()) || e.metaKey || (e.altKey && !altWalking.size) || e.code === "Escape" || o.quiet(e)) return;
    const way = keyWay();
    if (!way) return;
    const gives = meaningsOfKey(usesThings(e.code) ? "KeyF" : e.code, way, meant());
    if (!gives.length) return;
    down.set(e.code, gives);
    if (isCtrl(e.code) && gives.includes("crouch")) ctrlCrouching.add(down);
    for (const m of gives) {
      if (m === "choose") tell(m, (CHOOSE_KEYS as readonly string[]).indexOf(e.code) + 1);
      else tell(m, true);
    }
  };
  const onUp = (e: KeyboardEvent) => {
    const gave = down.get(e.code);
    if (!gave) return;
    down.delete(e.code);
    if (![...down].some(([code, ms]) => isCtrl(code) && ms.includes("crouch"))) ctrlCrouching.delete(down);
    // A meaning held by two keys at once (Ctrl and C) is let up with the last of them.
    const still = new Set([...down.values()].flat());
    for (const m of gave) if ((MEANINGS[m] === "hold" || MEANINGS[m] === "release") && !still.has(m)) tell(m, false);
  };
  // Away from the page, nothing stays held.
  const letAllUp = () => {
    for (const [code] of down) onUp({ code } as KeyboardEvent);
  };
  const tend = () => {
    const want = sets.size > 0 && typeof addEventListener === "function";
    if (want && !listening) {
      addEventListener("keydown", onDown);
      addEventListener("keyup", onUp);
      addEventListener("blur", letAllUp);
      listening = true;
    } else if (!want && listening) {
      letAllUp();
      removeEventListener("keydown", onDown);
      removeEventListener("keyup", onUp);
      removeEventListener("blur", letAllUp);
      listening = false;
    }
    // The number row: the bar's, unless a place means `choose`.
    const choosing = meant().includes("choose");
    if (choosing !== barPaused) {
      barPaused = choosing;
      o.pauseBar(choosing);
    }
  };

  /** A meaning's things, the first `MEANT_THINGS_MOST` of them; past it, said once in the console. */
  let saidTooMany = false;
  const thingsOf = (m: MeaningSaid): unknown[] => {
    const all = [...(m.things ?? [])];
    if (all.length > MEANT_THINGS_MOST && !saidTooMany) {
      saidTooMany = true;
      console.warn(`[nswp] means: "${m.meaning}" was said of ${all.length} things; the first ${MEANT_THINGS_MOST} are taken, and a click on the rest gives nothing.`);
    }
    return all.slice(0, MEANT_THINGS_MOST);
  };
  return {
    meant,
    held(meaning) {
      for (const s of sets) {
        const v = s.held.get(meaning);
        if (v !== undefined && v !== false && v !== 0) return true;
      }
      return false;
    },
    things() {
      const out: MeantThing[] = [];
      const seen = new Set<unknown>();
      for (const s of sets)
        for (const m of s.said) {
          if (!m.things || !CLICKED_MEANINGS.includes(m.meaning)) continue;
          for (const thing of m.things) {
            if (thing == null || seen.has(thing)) continue;
            seen.add(thing);
            out.push({ meaning: m.meaning, ...(m.says ? { says: m.says } : {}), thing });
          }
        }
      return out;
    },
    give(meaning, value) {
      if (!isMeaning(meaning) || (typeof value !== "boolean" && !Number.isFinite(value))) return;
      tell(meaning, value);
    },
    meanOn(meaning, thing) {
      if (!isMeaning(meaning) || !CLICKED_MEANINGS.includes(meaning)) return;
      for (const s of [...sets]) {
        if (!s.said.some((m) => m.meaning === meaning && m.things?.includes(thing))) continue;
        // A press, or a hold given and let go at once: a click is both.
        const values: MeantValue[] = MEANINGS[meaning] === "hold" ? [true, false] : [true];
        for (const value of values)
          for (const fn of [...(s.fns.get(meaning) ?? [])]) {
            try {
              fn(value, thing);
            } catch {
              /* one world's mistake is not another's */
            }
          }
      }
    },
    means(list) {
      const said = (Array.isArray(list) ? list : [])
        .filter((m) => m && isMeaning(m.meaning))
        .map((m) => ({ meaning: m.meaning, ...(typeof m.says === "string" && m.says ? { says: m.says.slice(0, 60) } : {}), ...(Array.isArray(m.things) && m.things.length ? { things: thingsOf(m) } : {}) }));
      const set = { said, fns: new Map<Meaning, Set<(v: MeantValue, thing?: unknown) => void>>(), held: new Map<Meaning, MeantValue>() };
      sets.add(set);
      tend();
      let gone = false;
      return {
        said,
        on(meaning, fn) {
          if (!isMeaning(meaning) || gone) return () => {};
          let fns = set.fns.get(meaning);
          if (!fns) set.fns.set(meaning, (fns = new Set()));
          fns.add(fn);
          return () => void fns!.delete(fn);
        },
        is(meaning) {
          return set.held.has(meaning);
        },
        mean(meaning, value = true) {
          if (gone || !isMeaning(meaning) || (typeof value !== "boolean" && !Number.isFinite(value))) return;
          tell(meaning, value);
        },
        done() {
          if (gone) return;
          // Anything held is let go first, so a world never keeps firing after its place is left.
          for (const [m] of set.held) for (const fn of [...(set.fns.get(m) ?? [])]) fn(MEANINGS[m] === "amount" ? 0 : false);
          gone = true;
          sets.delete(set);
          tend();
        },
      };
    },
  };
}
