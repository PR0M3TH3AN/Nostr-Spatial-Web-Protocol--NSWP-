// The switch for the light that fills rooms, for visitors and builders.
import type { UiAction } from "nswp-sdk/ui";
import type { Blockout } from "./blockout.js";

export function roomLightRow(b: Pick<Blockout, "placeLit" | "coatings">, section: string): UiAction {
  const { rooms } = b.coatings.shade;
  // Reflections stay out of this: they draw the whole room again as somebody moves.
  const lit = () => rooms.enabled;
  return {
    id: "fg-access-room-light", section, label: "Light that fills rooms · This visit", on: lit,
    // A place whose light was finished ahead of time has no other: without it one stands nearly in the dark.
    hidden: () => !!b.placeLit || rooms.place.ready,
    act() { rooms.enabled = rooms.bounce = !lit(); if (rooms.running) rooms.warm(b as Blockout); },
  };
}
