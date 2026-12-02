// The worked example in docs/a-game-with-items.md: a round of target practice. It is run against the kit's own
// controls by packages/sdk/test/game-guide.test.ts, so it can't go stale without the gate saying so.
import type { Controls } from "nswp-sdk/ui";
import type { WorldPlay } from "nswp-sdk/three";

/**
 * A round of target practice: so many seconds, a hit for each target struck, the bar stepped aside while it runs, and
 * the score handed to `record` at the end (in this repository's worlds, `kit.scores.record` for a board).
 *
 * Where items are in play (`play`, the world's `kit.play`), a hit is a shot from what the visitor holds coming to
 * rest on a target: the same in every way of playing (a click or a tap fires it, the trigger in a headset, the left
 * mouse at an intense desk). Where they aren't, a click or a tap on a target is the shot.
 */
export function targetPractice(controls: Controls, targets: object[], o: { play?: WorldPlay | null; seconds?: number; record?: (hits: number) => void } = {}) {
  const seconds = o.seconds ?? 30;
  let hits = 0;
  let running = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  // Items in play: what the visitor fires, come to rest on one of the targets. Only their own shots count
  // (`mine`): not a world's body's, nor someone else's in the room.
  const stopLanded = o.play?.onLanded((landed) => {
    if (running && landed.mine && landed.on === "world" && landed.object && targets.includes(landed.object)) hits++;
  });
  // No items in play: a click or a tap on a target fires at it, and the round is told which target.
  const means = o.play ? null : controls.means([{ meaning: "fire", says: "Fire at a target", things: targets }]);
  means?.on("fire", (down, thing) => {
    if (running && down === true && thing !== undefined) hits++;
  });

  const end = () => {
    if (!running) return;
    running = false;
    if (timer) clearTimeout(timer);
    timer = null;
    controls.setPlaying(false);
    controls.say(`Time. ${hits} ${hits === 1 ? "hit" : "hits"}.`);
    o.record?.(hits);
  };

  return {
    get running() {
      return running;
    },
    get hits() {
      return hits;
    },
    /** A round begins: the count from nought, the bar stepped aside, and the time running. */
    start() {
      if (running) return;
      hits = 0;
      running = true;
      controls.setPlaying(true);
      controls.say(`Go: ${seconds} seconds.`);
      timer = setTimeout(end, seconds * 1000);
    },
    /** The visitor leaves the range: a round running ends there, and nothing more is heard. */
    leave() {
      end();
      means?.done();
      stopLanded?.();
    },
  };
}
