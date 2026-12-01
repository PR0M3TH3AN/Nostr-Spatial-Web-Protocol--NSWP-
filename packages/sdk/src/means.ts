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
 * Keys are heard only while a meaning that takes them is meant, never while the visitor writes or their menu is up,
 * and Escape is never one. The number row is the bar's (1 to 6) unless `choose` is meant; then it chooses, and the
 * bar's keys wait until it isn't.
 */
import { CHOOSE_KEYS, isMeaning, MEANINGS, meaningsOfKey, type Meaning, type PlayingWay } from "@nswp/core";

/** What a meaning is told: a press, `true`; a hold, `true` down and `false` up; an amount, its number; a choice, its number. */
export type MeantValue = boolean | number;

/** A meaning a world says applies, with its own words for it ("Fire", "Take the ball"). */
export interface MeaningSaid {
  meaning: Meaning;
  says?: string;
}

/** The meanings a world said, while they apply. */
export interface Means {
  /** Be told of a meaning: what it is told (`MeantValue`). Returns how to stop. */
  on(meaning: Meaning, fn: (value: MeantValue) => void): () => void;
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
}

/**
 * The controls' one keeper of meanings. `way` is how the visitor plays now; `pauseBar` stops and starts the bar's
 * number keys; `quiet` is whether keys are to be left alone now (writing, their menu up).
 */
export function createMeansHub(o: { way(): PlayingWay; pauseBar(paused: boolean): void; quiet(e?: KeyboardEvent): boolean }): Hub {
  const sets = new Set<{ said: MeaningSaid[]; fns: Map<Meaning, Set<(v: MeantValue) => void>>; held: Map<Meaning, MeantValue> }>();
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
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.code === "Escape" || o.quiet(e)) return;
    const way = keyWay();
    if (!way) return;
    const gives = meaningsOfKey(e.code, way, meant());
    if (!gives.length) return;
    down.set(e.code, gives);
    for (const m of gives) {
      if (m === "choose") tell(m, (CHOOSE_KEYS as readonly string[]).indexOf(e.code) + 1);
      else tell(m, true);
    }
  };
  const onUp = (e: KeyboardEvent) => {
    const gave = down.get(e.code);
    if (!gave) return;
    down.delete(e.code);
    for (const m of gave) if (MEANINGS[m] === "hold" || MEANINGS[m] === "release") tell(m, false);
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

  return {
    meant,
    means(list) {
      const said = (Array.isArray(list) ? list : []).filter((m) => m && isMeaning(m.meaning)).map((m) => ({ meaning: m.meaning, ...(typeof m.says === "string" && m.says ? { says: m.says.slice(0, 60) } : {}) }));
      const set = { said, fns: new Map<Meaning, Set<(v: MeantValue) => void>>(), held: new Map<Meaning, MeantValue>() };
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
