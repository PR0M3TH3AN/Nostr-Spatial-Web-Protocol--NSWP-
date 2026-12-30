import { startSkySpeed } from "./sky-run.js";
import { receipt } from "./speed-drivers.js";
import type { Reading, SpeedStep, StepContext } from "./speed-run.js";

/** Example of a test with its own clock. All setup belongs in start. */
export function skyStep({kit, forge}: StepContext): SpeedStep {
  let cancel: (() => void) | undefined;
  let finish!: (reading: Reading) => void;
  const finished = new Promise<Reading>(resolve => { finish = resolve; });
  return {
    finished,
    start() {
      const world = forge.blockout;
      if (!world.skyState.atmosphere || world.skyState.atmosphere.space || world.water.submerged) {
        finish({outcome:"skipped",note:"No open sky here"});
        return;
      }
      cancel = startSkySpeed(kit,forge,lines => finish(lines.length
        ? receipt({answer:lines.slice(1).join(" · ")})
        : {outcome:"interrupted",note:"Stopped here"}));
      if (!cancel) finish({outcome:"skipped",note:"No clouds, mist or storm here"});
    },
    stop() { cancel?.(); },
  };
}
