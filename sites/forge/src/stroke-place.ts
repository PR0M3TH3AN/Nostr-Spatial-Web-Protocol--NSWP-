import type { BlossomTiles } from "./blossom-tiles.js";
import { device } from "./device.js";

// Where this device keeps what is built in a shared world. There is one place for each account and each world. Where two tabs
// build in the same one, nothing goes over anything: the later one goes on in a place of its own, and both are found again.
const ASIDE = /aside:[0-9a-f]{8}:$/;
export const isAside = (home?: string) => !!home && ASIDE.test(home);
/** Whose place it is, whether it stands beside the usual one or not. */
export const ownerOf = (home: string) => home.replace(ASIDE, "");
const newAside = (home: string) =>
  ownerOf(home) + "aside:" + [...crypto.getRandomValues(new Uint8Array(4))].map((b) => b.toString(16).padStart(2, "0")).join("") + ":";

/**
 * Writes these strokes down: those on screen, and with them what waits to land (forge.ts `stepsAside`). `prefix`: where, if the tools have no place yet. `first`: they were written there for the
 * first time. `apart`: the place in which another tab has built since; that stays as it is, and these stand in one of their own.
 */
export async function keepStrokes(stream: BlossomTiles, prefix: string, strokes = stream.overlay): Promise<{ first?: boolean; apart?: string }> {
  const text = JSON.stringify(strokes), had = stream.home;
  const write = async (home: string, stands: string) => {
    const key = stream.draftKey(home), of = stream.post ? { post: stream.post } : stream.map && isAside(home) ? { map: stream.map } : undefined;
    // With the first stroke the post is kept too: its maker may take it down, and the strokes are of no use without it.
    const from = of && stream.postKept !== key ? [[key + "from", JSON.stringify({ name: stream.index.info.name, ...of })] as [string, string]] : [];
    let theirs = false;
    // Looked at in the same step it is written in: what stands there has to be what this tab last read or wrote.
    await device.write(key, [[key + "last", (now) => ((theirs = !!now && now !== "[]" && now !== stands && now !== text) ? now! : text)], ...from]);
    if (theirs) return;
    stream.stands = text;
    if (from.length) stream.postKept = key;
    return { first: from.length > 0 };
  };
  const home = had ?? prefix, there = await write(home, stream.stands);
  // Signed in meanwhile, and carried over: then they stand in the account's place already.
  if (there || stream.home !== had) return there ?? {};
  const own = newAside(home), kept = await write(own, "[]");
  stream.home = own;
  return { ...kept, apart: home };
}
