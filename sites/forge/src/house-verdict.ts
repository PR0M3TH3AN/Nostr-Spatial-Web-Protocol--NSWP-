/** The pictures of one kind of turn, all its turns together: `late` ones took more than three and a half refreshes, `longest` in ms. */
export type Minute = { frames: number; fps: number; late: number; longest: number };
export type Verdict = { answer: "none" | "no" | "yes" | "nearly"; line: string };

/** Fixed before the first run in a headset. "More" is with building less without. */
export const limits = {
  /** An answer needs so many pictures of each kind, and turns without building that weren't disturbed themselves. */
  pictures: 1200, calmLate: 20, calmMs: 150,
  /** It holds up to these, all three. */
  holdsLate: 6, holdsMs: 100, holdsRate: 0.95,
  /** It doesn't hold from so many more late pictures, or with a longer wait than this. */
  failsLate: 11, failsMs: 300,
} as const;

const ms = (v: number) => (Math.ceil(v * 10) / 10).toLocaleString("en") + " ms", count = (n: number) => n.toLocaleString("en");
const none = (why: string): Verdict => ({ answer: "none", line: "No answer: " + why });

/** Whether a house can go up beside somebody without a stall, in one plain line. `hz` is null where the refresh rate isn't known. */
export function houseVerdict(without: Minute, building: Minute, hz: number | null): Verdict {
  const l = limits, more = building.late - without.late, rate = building.fps / without.fps;
  for (const [name, m] of [["without building", without], ["with a house going up", building]] as const)
    if (m.frames < l.pictures) return none(`only ${count(m.frames)} pictures ${name}, and it takes ${count(l.pictures)}.`);
  if (!hz) return none("the refresh rate isn't known.");
  if (without.late > l.calmLate) return none(`${without.late} pictures were late with nothing being built. Something else disturbed them.`);
  if (without.longest > l.calmMs) return none(`one picture took ${ms(without.longest)} with nothing being built. Something else disturbed it.`);
  const late = `${more} more late ${more === 1 ? "picture" : "pictures"} with a house going up`, long = `the longest wait was ${ms(building.longest)}`;
  if (more >= l.failsLate) return { answer: "no", line: `It doesn't hold: ${late}.` };
  if (building.longest > l.failsMs) return { answer: "no", line: `It doesn't hold: ${long} with a house going up.` };
  const short = rate < l.holdsRate, stalls = [...(more > l.holdsLate ? [late] : []), ...(building.longest > l.holdsMs ? [long] : [])];
  if (!stalls.length && !short) return { answer: "yes", line: "It holds: the house goes up without a stall." };
  if (!stalls.length) return { answer: "nearly", line: "Nearly: fewer pictures; the house itself has to be drawn too." };
  return { answer: "nearly", line: `Nearly: ${[...stalls, ...(short ? ["fewer pictures"] : [])].join(", ")}.` };
}
