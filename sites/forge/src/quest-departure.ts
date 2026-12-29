import type { Forge } from "./forge.js";

type Drawing = Pick<Forge, "ready" | "root" | "prefix" | "stream" | "unfinished" | "placing" | "hydrating" |
  "team" | "pen" | "bench" | "unkept">;

/** Verify the same drawing on both sides of asynchronous storage. The
 * caller changes page in the final synchronous turn, never in a later task. */
export async function departForTour(
  f: Drawing, checkAccount: () => void, saving: () => boolean,
  read: (key: string) => string | null, preserve: () => Promise<void>, go: () => void,
) {
  const { root, prefix, stream } = f;
  function check() {
    checkAccount();
    if (!root || f.root !== root || f.prefix !== prefix || f.stream !== stream ||
        !f.ready || f.unfinished || f.placing || f.hydrating)
      throw Error("Finish editing before leaving for the tour.");
    if (f.team?.active || f.team?.blocked) throw Error("End co-op before leaving for the tour.");
    if (f.pen.unsaved || f.pen.book?.draft) throw Error("Finish your comment before leaving for the tour.");
    if (f.bench && !f.bench.safeToRefresh) throw Error("Save your Studio model before leaving for the tour.");
    if (saving()) throw Error("Finish saving in My Worlds before leaving for the tour.");
    if (stream?.editing && (f.unkept || (read(stream.draftKey(stream.home ?? prefix) + "last") ?? "[]") !== JSON.stringify(stream.overlay)))
      throw Error("Save a full copy of the landscape before leaving for the tour.");
  }
  check();
  await preserve();
  check();
  go();
}
