// For relief under a light that was finished ahead of time (place-light.ts): that picture says how much light a flat wall gets
// and how much of it is the room's main lamp. This finds the strongest other lamp of each room, so that a hole or a broken edge
// has its shade from both. Read off the lamps as they hang, once for a mood; nothing here looks at where the visitor is.
import type * as T from "three";
import type { Blockout } from "./blockout.js";
import type { PlaceLight } from "./place-light.js";
import type { PlaceMood } from "./place-job.js";
import type { RoomXYZ } from "./room-depth.js";

const channel = (hex: number, shift: number) => { const c = ((hex >> shift) & 255) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; };
/** The brightness of a lamp's colour, weighed as the shader weighs it. */
const bright = (hex: number) => .3 * channel(hex, 16) + .5 * channel(hex, 8) + .2 * channel(hex, 0);

export function closeLamps(out: readonly T.Vector4[], { fgPlaceMin, fgPlaceMax, fgPlaceLamp }: Pick<PlaceLight["uniforms"], "fgPlaceMin" | "fgPlaceMax" | "fgPlaceLamp">, b: Pick<Blockout, "roomFixtures" | "roomPoints">, mood?: PlaceMood) {
  out.forEach((v, i) => {
    v.set(0, 0, 0, 0);
    const [x, y, z] = fgPlaceLamp.value[i]!.toArray(), min = fgPlaceMin.value[i]!.toArray(), max = fgPlaceMax.value[i]!.toArray();
    // The main one hangs where the picture says.
    b.roomFixtures.forEach((l, k) => {
      const at = b.roomPoints[k]!.position.toArray() as RoomXYZ;
      if (Math.hypot(at[0] - x, at[1] - y, at[2] - z) < .01 || at.some((c, a) => c < min[a]! || c > max[a]!)) return;
      const gives = bright(l.color) * l.power * (mood ? mood.dim(at, false) : 1) / Math.PI;
      if (gives > v.w) v.set(...at, gives);
    });
  });
}
