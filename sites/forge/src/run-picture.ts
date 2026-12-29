import { vrOf } from "./added-load.js";
import { quests, type Ran } from "./ran.js";
import { askedFoveation, drawnNow, pictureSaid, type Drawn, type Visit } from "./speed-report.js";
import { emulatedXR } from "./test-readout.js";

type XR = Parameters<typeof drawnNow>[0];
/** How a run's picture was drawn, in the speed tests' names and limits. */
export type RunPicture = Drawn & Pick<Visit, "foveationAsked" | "tileSmoothing"> & { /** BitBrowser's switch for overlapped frames. Missing is "not known", never "off". */ overlapFrames?: boolean };

/** For a test without views of its own, such as sculpting: one reading for the whole run, taken while it runs. */
export class PictureWatch {
  private first?: Drawn & { foveationAsked: number | null };
  private said: Partial<Drawn> | null = null;
  private changed = false;
  private looked = -Infinity;
  /** Make it as the run begins. */
  constructor(private readonly xr: XR, private readonly tileSmoothing: boolean, emulated = emulatedXR()) {
    this.look();
    if (this.first) void pictureSaid(emulated).then((said) => { this.said = said; });
  }
  /** Every frame, and it reads about once a second. A picture of another size, layer or softness on the way is no one picture. */
  frame(now: number) {
    if (now - this.looked < 1000) return;
    this.looked = now;
    this.look();
  }
  /** Once more as the run ends, while its picture still stands. */
  look() {
    const now = { ...drawnNow(this.xr), foveationAsked: askedFoveation(this.xr) }, was = this.first;
    // Out of VR there is no picture, and that is no change of it.
    if (!now.route) return;
    if (!was) { this.first = now; return; }
    for (const k of ["route", "width", "height", "foveationAsked"] as const) {
      if (was[k] !== null && now[k] !== null && was[k] !== now[k]) this.changed = true;
      // What wasn't known yet as it began.
      else if (was[k] === null && now[k] !== null) Object.assign(was, { [k]: now[k] });
    }
  }
  /** The run's picture, or nothing where it was never one and the same. `vr`: how the headset was set, as BitBrowser said it at the end (HeadsetLoad). */
  shown(vr: unknown = null): RunPicture | undefined {
    if (!this.first || this.changed) return;
    const overlapFrames = vrOf(vr)?.overlapFrames;
    return { ...this.first, ...this.said, tileSmoothing: this.tileSmoothing, ...(typeof overlapFrames === "boolean" && { overlapFrames }) };
  }
}

/** What goes into a result: all seven or none, and what only BitBrowser can know only from BitBrowser. */
export function pictureFields(ran: Ran, p?: RunPicture) {
  if (!p) return;
  const { width, height, samples, route, backend, foveationAsked, tileSmoothing, resolve, overlapFrames } = p, told = ran.browser === "bitbrowser";
  return {
    width, height, samples, route, backend, foveationAsked, tileSmoothing,
    ...(told && resolve && { resolve }),
    ...(told && ran.device in quests && overlapFrames !== undefined && { overlapFrames }),
  };
}
