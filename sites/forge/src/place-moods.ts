// The guard room's evening for lamps that are baked: how much of its built brightness each keeps (room-atmosphere.ts).
// Another mood is another picture, so a change of mood is one step, and no lamp is worked out again on the page.
import type { PlaceMood } from "./place-job.js";

export const eveningMood: PlaceMood = {
  name: "evening",
  dim([x, y, z], spot) {
    // The Forge's own light over the desk shines from one point. The tube's own soft shadows stand in for it.
    if (spot) return 0;
    if (x < 2.8 || x > 7.2 || y < 0 || y > 2.8 || z < 4.3 || z > 7.7) return 1;
    // The failing bulb in the middle, the tube over the desk, and any other.
    return Math.hypot(x - 4, y - 2.25, z - 6) < .3 ? .15 : Math.hypot(x - 6.24, z - 6.07) < .5 ? .28 : .05;
  },
};
