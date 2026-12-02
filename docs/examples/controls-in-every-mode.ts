// The worked example in docs/controls-in-every-mode.md: a range in a world, played the same way in every way of
// playing. It is run against the kit's own controls by packages/sdk/test/controls-guide.test.ts, so it can't go
// stale without the gate saying so.
import type { Controls } from "nswp-sdk/ui";

/** Open the range: what a player can mean here, the ball they can take, and what the range offers. */
export function openRange(controls: Controls, ball: object) {
  const log: string[] = [];

  // How the visitor plays, to lay the range out for it. It is theirs, and stays on their own page.
  log.push(`playing: ${controls.moving()}`);
  const stopMoving = controls.onMoving((way) => log.push(`now playing: ${way}`));

  // What a player can mean here, each in the range's own words. Never a key: the kit's one table gives each way's.
  const means = controls.means([
    { meaning: "fire", says: "Fire" },
    { meaning: "reload", says: "Reload" },
    // A click or a tap on the ball takes it (further off than 2 m, the visitor walks there first).
    { meaning: "take", says: "Take the ball", things: [ball] },
  ]);
  means.on("fire", (down) => log.push(down ? "fire: down" : "fire: up"));
  means.on("reload", () => log.push("reload"));
  means.on("take", (_value, thing) => log.push(thing === ball ? "take: the ball" : "take"));

  // More than walking about: a stick and buttons on a phone, the intense way at a casual desk. Theirs to take or not.
  const offered = controls.offer({ pad: true, intense: true, says: "The range is played with a stick and buttons, or the intense way." });
  offered.onAnswer((taken) => log.push(taken ? "offer: taken" : "offer: not now"));

  return {
    log,
    // An agent means the same things through the same call: `range.means.mean("fire", true)`.
    means,
    /** The visitor leaves the range: nothing more is heard, anything held is let go, the offer is put away. */
    leave() {
      means.done();
      offered.done();
      stopMoving();
    },
  };
}
