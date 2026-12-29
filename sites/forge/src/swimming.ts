// When a visitor swims. On land, and in water one can stand in, they walk, jump and take steps as ever. Swimming only takes
// over in deep water. In a headset it never answers a real step or a lean: only the stick, a press, a teleport or a fall.
import { SWIM_DEEP, SWIM_SHALLOW, type Motion } from "./motion.js";

type Spot = { x: number; z: number };
/** How far over the water a shore, a step or a jetty may stand for a swimmer to come out onto it, in metres. */
const CLIMB = 0.6;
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

  /** Each frame. `rig` is where the headset's floor stands: turning moves it round the head, and that isn't travel. */
  look(head: Spot, rig: Spot | undefined, level: number, feet: number, resting: boolean, xr = false) {
    const far = (a?: Spot, b?: Spot) => !!a && !!b && Math.hypot(a.x - b.x, a.z - b.z) > 0.001;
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
    return this.on && feet > this.brim - DIVING ? Math.max(step, this.brim + CLIMB - feet) : step;
  }

  /** Whether they can stand on this floor, or the water has gone. */
  leaves(floor: number | null) {
    return this.level === -Infinity || (floor !== null && floor > this.level - SWIM_SHALLOW);
  }

  stop() { this.on = false; this.high = -Infinity; }
}

/** How to go up and down, in the words of what they hold. Said on the first swim on this device. */
export function swimWords(form: "headset" | "touch" | "desk") {
  return form === "headset" ? "You're swimming. Press X to go up. Squeeze the left grip to go down."
    : form === "touch" ? "You're swimming. Tap Rise to go up and Descend to go down."
      : "You're swimming. Hold Space to go up and Q to go down.";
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
