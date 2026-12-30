// A part of the walls' programs that this device's graphics chip turned down (light-programs.ts): what is drawn stays, and
// whatever asked for the part is switched off again, so that its row says what is seen.
import type { Forge } from "./forge.js";
import type { LightPart } from "./light-programs.js";
import { refuseThings } from "./things-choice.js";

const names: Record<LightPart, string> = {
  rooms: "the light that fills rooms", probes: "bounced light", finished: "the light finished ahead of time", oldShadows: "the lamp shadows to compare with", noMirrors: "reflections of the room", noMaps: "a finish's own pictures", cut: "holes in a finish's own picture",
  noLines: "measured lines on the walls", cheapClose: "the full wall shading",
  paint: "fine detail on painted things", metal: "fine detail on metal things", wood: "fine detail on wooden things", cloth: "fine detail on cloth",
};
export function cantDraw(f: Pick<Forge, "blockout" | "previewMode">, say: (text: string) => void, changed: () => void) {
  const b = f.blockout, { rooms, programs } = b.coatings.shade;
  programs.declined.add((parts) => {
    if (parts.includes("noMirrors")) rooms.reflections = false;
    // Its lamps shine for themselves then, as in a room that never had one.
    if (parts.includes("finished")) { b.placeLit = false; rooms.place.dispose(); }
    if (parts.includes("rooms") && !b.placeLit) rooms.refuse();
    if (parts.includes("noLines")) b.guides.value = 0;
    if (parts.includes("probes")) b.coatings.shade.probes.here = false;
    if (parts.some((part) => part === "paint" || part === "metal" || part === "wood" || part === "cloth") && b.coatings.fine) refuseThings(b.coatings.fine);
    say("This device's graphics chip can't draw this here: " + parts.map((part) => names[part]).join(", ") + ". It stays off.");
    changed();
  });
}
