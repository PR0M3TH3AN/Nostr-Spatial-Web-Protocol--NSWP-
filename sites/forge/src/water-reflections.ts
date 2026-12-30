// "Reflections in water": the trees and the shore around it, or the sky alone. It is this device's setting and never the world's: nothing
// of it goes into a map. Every device opens with trees and shore; a phone keeps them until it turns out too slow for them. A headset
// keeps a choice of its own: a computer may have one plugged in.
import { HEADSET_BROWSERS } from "@nswp/core";
import { onComputer } from "./computer.js";
import { FrameBudget } from "./frame-budget.js";

const KEYS = { flat: "forge.waterReflections", headset: "forge.waterReflectionsVR" } as const;
type Where = keyof typeof KEYS;
export type WaterShows = "shore" | "sky";
export const waterSaid = { shore: "Trees and shore", sky: "Sky only" } as const;

export class WaterReflections {
  /** What was chosen here. Without a choice: as this kind of device opens. */
  flat?: boolean;
  headset?: boolean;
  /** A phone that was late with its pictures while the water showed trees. */
  slow = false;
  /** The trees and the shore couldn't be drawn, also not on three more tries. Until this page is left, or the row is pressed. */
  broken = false;
  private pace?: FrameBudget;
  constructor(private inXR: () => boolean, private computer = onComputer(), private agent = globalThis.navigator?.userAgent ?? "") {
    for (const where of ["flat", "headset"] as const) {
      try {
        const was = localStorage.getItem(KEYS[where]);
        if (was === "1" || was === "0") this[where] = was === "1";
        else if (was === "slow") this.slow = true;
      } catch { /* This page only. */ }
    }
  }
  /** A headset's own browser is one outside VR as well: the same chip draws its flat page. */
  private get where(): Where { return this.inXR() || HEADSET_BROWSERS.test(this.agent) ? "headset" : "flat"; }
  private opens(where: Where) { return where === "headset" || !this.slow; }
  get shore() { const { where } = this; return !this.broken && (this[where] ?? this.opens(where)); }
  get shows(): WaterShows { return this.shore ? "shore" : "sky"; }
  /**
   * Watches a phone while its water shows trees: `late` pictures for two seconds and more, a fifth of them or worse, and it goes back
   * to the sky by itself. That is remembered, so that it doesn't start slow each time. A press on the row stands above it.
   */
  drawn(now: number) {
    if (this.computer || this.slow || this.where !== "flat" || this.flat !== undefined) return;
    this.pace ??= new FrameBudget();
    this.pace.frame(now, 60);
    if (this.pace.level < 2) return;
    this.slow = true;
    this.pace = undefined;
    try { localStorage.setItem(KEYS.flat, "slow"); } catch { /* This page only. */ }
  }
  /** What is on the way, not the trees, holds these pictures up. */
  rest() { this.pace?.reset(); }
  /** For a test that sets its own settings: as this device opens, and what was chosen is back after it (test-settings.ts). */
  lent() {
    const { where } = this;
    return {
      now: () => (this[where] === this.opens(where) ? undefined : this[where]),
      set: (to: unknown) => { this[where] = to as boolean | undefined; },
      opens: undefined,
    };
  }
  row() {
    return {
      id: "fg-access-water-reflections", label: () => "Reflections in water: " + waterSaid[this.shows] + (this.broken ? " · Trees and shore didn't work. Press to try again" : " · This device"), on: () => this.shore,
      act: () => {
        const { where } = this, to = (this[where] = !this.shore);
        this.broken = false;
        try { localStorage.setItem(KEYS[where], to ? "1" : "0"); } catch { /* This page only. */ }
      },
    };
  }
}
