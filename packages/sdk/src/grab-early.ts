/**
 * Things to pick up, given by a world before the headset's input is there. A page sets its input up late, once there is
 * something to point with, and a world's own code may have built its scene by then. This holds what it gives until
 * `begin(input)`, and hands it straight on after that. Taken back before then, a thing is never given at all.
 *
 * A page made with the kit offers its world `grabbable` and `letGo` from here (`kit` in our worlds, `ctx` in the template).
 */
import type * as THREE from "three";
import type { GrabOptions, XrInput } from "./input.js";

type Takes = Pick<XrInput, "grabbable" | "letGo">;

export interface EarlyGrabs extends Takes {
  /** The input is there: everything given so far, in the order it was given, and all that is given from now on. */
  begin(input: Takes): void;
}

export function createEarlyGrabs(): EarlyGrabs {
  let input: Takes | null = null;
  const waiting = new Set<(to: Takes) => void>();
  return {
    begin(to) {
      input = to;
      for (const give of waiting) give(to);
      waiting.clear();
    },
    grabbable(object: THREE.Object3D, options?: GrabOptions) {
      if (input) return input.grabbable(object, options);
      let back: (() => void) | null = null;
      const give = (to: Takes) => void (back = to.grabbable(object, options));
      waiting.add(give);
      return () => {
        waiting.delete(give);
        back?.();
      };
    },
    letGo: (object) => input?.letGo(object) ?? false,
  };
}
