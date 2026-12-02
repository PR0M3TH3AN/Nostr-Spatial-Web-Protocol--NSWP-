// The worked example in docs/a-game-with-items.md: a round of target practice, made only of what a world's own code
// can reach today. It is run against the kit's own controls by packages/sdk/test/game-guide.test.ts, so it can't go
// stale without the gate saying so.
import type { Controls } from "nswp-sdk/ui";

/**
 * A round of target practice: so many seconds, a hit for each target fired at, the bar stepped aside while it runs,
 * and the score handed to `record` at the end (in this repository's worlds, `kit.scores.record` for a board).
 */
export function targetPractice(controls: Controls, targets: object[], o: { seconds?: number; record?: (hits: number) => void } = {}) {
  const seconds = o.seconds ?? 30;
  let hits = 0;
  let running = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  // A click or a tap on a target fires at it (a casual desk, a phone), and the round is told which target.
  const means = controls.means([{ meaning: "fire", says: "Fire at a target", things: targets }]);
  means.on("fire", (down, thing) => {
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
      means.done();
    },
  };
}
