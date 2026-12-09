/**
 * THE CAST: the places a choir built for a work holds, and whether another work fits them. One rule, the kit's:
 * `Choir.perform` (nswp-sdk/music) refuses a work that breaks it, and `nswp music check` refuses a world's served work
 * that breaks it against the first work's cast, so a work can't drop out of a jukebox unseen.
 *
 * A singer's place is one voice of a part; a player's is a part's one player, at its instrument. A work fits a cast
 * where every part it has finds as many places of its kind and id (a part's singers; one player), and each player's
 * place has its instrument. A place it has nothing for stands and waits through it.
 */
import type { Performance, PerformancePart } from "./performance.js";

export interface CastPlace {
  kind: "singer" | "player";
  /** The part's id ("S", "organ"). */
  part: string;
  /** A player's instrument, as `instrumentOf` names it. */
  instrument?: string;
}

/** What an instrument part's sound is played on. Left out: the sound's own name (the kit names each so). */
export type InstrumentOf = (sound: string) => string;

const own: InstrumentOf = (sound) => sound;
const kindOf = (p: PerformancePart): CastPlace["kind"] => (p.kind === "instrument" ? "player" : "singer");

/**
 * The places a choir built with these parts holds: a singer for each of a singing part's performers, and one player
 * for an instrument part with any.
 */
export function castOf(parts: readonly PerformancePart[], instrumentOf: InstrumentOf = own): CastPlace[] {
  return parts.flatMap((p): CastPlace[] =>
    p.kind === "instrument" ? (p.performers[0] ? [{ kind: "player", part: p.id, instrument: instrumentOf(p.sound) }] : []) : p.performers.map(() => ({ kind: "singer", part: p.id })),
  );
}

/**
 * What of `next` a cast has no place for, each said by its part's name; empty, it fits. (A part it wasn't built with,
 * more singers in a part than it has, or another instrument in a player's place.)
 */
export function castMisfits(places: readonly CastPlace[], next: Performance, instrumentOf: InstrumentOf = own): string[] {
  const held = new Map<string, CastPlace[]>();
  for (const s of places) held.set(`${s.kind}:${s.part}`, [...(held.get(`${s.kind}:${s.part}`) ?? []), s]);
  const said: string[] = [];
  for (const p of next.parts) {
    const kind = kindOf(p);
    const have = held.get(`${kind}:${p.id}`) ?? [];
    const want = kind === "player" ? Math.min(1, p.performers.length) : p.performers.length;
    if (want > have.length) said.push(`${p.label} (${p.id}) has ${want} ${kind === "player" ? "player" : want === 1 ? "singer" : "singers"} in ${next.work.title}, and this choir has ${have.length === 0 ? "no place" : `places for ${have.length}`}`);
    else if (kind === "player" && want && have[0]!.instrument !== instrumentOf(p.sound)) said.push(`${p.label} (${p.id}) plays ${instrumentOf(p.sound)} in ${next.work.title}, and this choir's ${p.id} is a ${have[0]!.instrument}`);
  }
  return said;
}
