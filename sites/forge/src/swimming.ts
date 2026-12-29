// When a visitor swims. On land, and in water one can stand in, they walk, jump and take steps as ever. Swimming only takes
// over in deep water. In a headset it never answers a real step or a lean: only the stick, a press, a teleport or a fall.
import { SWIM_DEEP, SWIM_SHALLOW, type Motion } from "./motion.js";

type Spot = { x: number; z: number };
/** How far over the water a shore, a step or a jetty may stand for a swimmer to come out onto it, in metres. */
const CLIMB = 0.6;
/** The same at a desk with Space held at its edge: as high as a jump with a crouch takes them on land. */
const CLIMB_HELD = 1.4;
/** Deeper than this under the surface one is diving, and passes below a jetty. */
const DIVING = 1.6;
const key = "forge-swim-told";

export class Swimming {
  on = false;
  /** The still water's level where the visitor is, in metres. Waves don't count. */
  level = -Infinity;
  /** Whether the world moved the visitor since the last frame, rather than their own head. */
  carried = false;
  private rig?: Spot;
  private head?: Spot;
  private high = -Infinity;
  /** Where the water's level was last read. */
  private wet?: Spot;
  /** The level of the water they swim in, also once they are over its edge. */
  private brim = -Infinity;
  /** Space is held at the edge of something to climb out onto, or they are on the way up it. */
  edge = false;
  private climbing = false;

  /** Each frame. `rig` is where the headset's floor stands: turning moves it round the head, and that isn't travel. */
  look(head: Spot, rig: Spot | undefined, level: number, feet: number, resting: boolean, xr = false) {
    const far = (a?: Spot, b?: Spot, by = 0.001) => !!a && !!b && Math.hypot(a.x - b.x, a.z - b.z) > by;
    // Put somewhere else in the water: that edge is behind them.
    if (far(this.head, head, 0.5)) this.edge = this.climbing = false;
    this.carried = far(this.rig, rig) && far(this.head, head);
    this.rig = rig && { x: rig.x, z: rig.z };
    this.head = { x: head.x, z: head.z };
    // Leaning out over the shore in a headset, one is still in the water one leaned from.
    if (!(xr && this.on && level === -Infinity && !this.carried && far(this.wet, head))) {
      this.level = level;
      this.wet = this.head;
    }
    if (level > -Infinity) this.brim = level;
    this.high = resting ? feet : Math.max(this.high, feet);
  }

  /** Whether deep water takes them now. `open` asks if nothing lies between them and its surface: a cellar isn't a lake. */
  enters(m: Motion, feet: number, xr: boolean, press: boolean, open: () => boolean) {
    if (!m.swim || !m.ground || m.gravity !== 100 || !(this.level - feet >= SWIM_DEEP)) return false;
    const fell = this.high - feet > 0.3;
    return (!xr || this.carried || fell || press) && open();
  }

  /** How far over their feet they can step up: out of the water onto a shore, a step or a jetty. */
  reach(feet: number, step: number) {
    return this.on && feet > this.brim - DIVING ? Math.max(step, this.brim + (this.edge || this.climbing ? CLIMB_HELD : CLIMB) - feet) : step;
  }
  /** The highest floor Space lifts them onto. */
  get highest() { return this.brim + CLIMB_HELD; }
  /** On the way up to this floor. Once it has begun, it goes on without Space. */
  climbs(floor: number) { this.climbing = floor > this.brim + CLIMB; }

  /** Whether they can stand on this floor, or the water has gone. */
  leaves(floor: number | null) {
    return this.level === -Infinity || (floor !== null && floor > this.level - SWIM_SHALLOW);
  }

  stop() { this.on = this.edge = this.climbing = false; this.high = -Infinity; }
}

/** How to go up and down, in the words of what they hold. Said on the first swim on this device. */
export function swimWords(form: "headset" | "touch" | "desk") {
  return form === "headset" ? "You're swimming. Press X to go up. Squeeze the left grip to go down."
    : form === "touch" ? "You're swimming. Tap Rise to go up and Descend to go down."
      : "You're swimming. Hold Space to go up and C or Q to go down.";
}
let told = false;
export function firstSwim(say: (words: string) => void, form: Parameters<typeof swimWords>[0]) {
  if (told) return;
  told = true;
  try {
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, "1");
  } catch { /* Said once in this visit, then. */ }
  say(swimWords(form));
}

/** Said to somebody who stands in deep water while they edit, where one walks on the bed. */
export const bedWords = "You're editing, so you walk on the bed. Choose Explore to swim.";
const bedKey = "forge-bed-told";
/** How long they stand there first, and how long the line has to stay up to count as said, in milliseconds. */
const BED_WAITS = 1000, BED_READ = 2500;
type Says = { say(words: string): void; onSay?(fn: (words: string) => void): () => void };

/** Says `bedWords` once on this device. A line that another one took the place of doesn't count: it comes again on the next visit to deep water. */
export class BedLine {
  private told?: boolean;
  private next = 0;
  /** Since when they stand in deep water. */
  private since?: number;
  /** When the line came up, and whether it was put away or out of sight before it could be read. */
  private up?: number;
  private lost = false;
  /** Said once in this stay in the water already. */
  private here = false;
  private stop?: () => void;

  /** Each frame on foot. `deep` and `seen`, whether a line would show, are only asked while it is still to be said. */
  look(now: number, controls: Says, deep: () => boolean, seen: () => boolean) {
    if (this.told ??= bedTold()) return;
    if (this.up !== undefined) {
      if (!seen()) this.lost = true;
      if (!this.lost && now - this.up < BED_READ) return;
      this.stop?.();
      this.up = this.stop = undefined;
      if (!this.lost) {
        this.told = true;
        try { localStorage.setItem(bedKey, "1"); } catch { /* Said once in this visit, then. */ }
        return;
      }
    }
    if (now < this.next) return;
    this.next = now + 250;
    if (!seen() || !deep()) { this.since = undefined; this.here = false; return; }
    if (this.here) return;
    this.since ??= now;
    if (now - this.since < BED_WAITS) return;
    this.here = true;
    this.lost = false;
    this.up = now;
    controls.say(bedWords);
    this.stop = controls.onSay?.(words => { if (words !== bedWords) this.lost = true; });
  }
}
function bedTold() {
  try { return !!localStorage.getItem(bedKey); } catch { return false; }
}
