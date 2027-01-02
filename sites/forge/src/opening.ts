import { furniture } from "./studio-limits.js";
import { buildArrivalUrl } from "@nswp/core";
import { leavingOnPurpose } from "nswp-sdk/keep-open";
import {woodlandDive} from "./dive.js";
import type { TourPath } from "./quest-tour.js";
import { sameVisit, type DEV_WORLD } from "./dev-way.js";
import { device } from "./device.js";
import { checked, MAX_BYTES } from "./library.js";
import { needsNewer, newerWords, stateRoot, newRecipe, type Recipe } from "./voxel/recipe.js";

/** What is in the works, to walk through and measure before it comes here: the first of its doors (dev-doors.json). A site
 *  of its own: it has no account, and what is tried there never touches a world kept here. */
export const newRooms = "https://nswp-forge-preview.vercel.app/?tour=next-valley";

/** The way back from a room that was put beside a preview, which has no halls of its own. */
export const liveDevWorlds = "https://forge.bitblocks.network/dev/";

// Shortcuts to our own pages. Carry only the headset request, never editor links or invitations.
// The kit consumes the arrival fragment before the 320 m reporting eligibility check.
// Whoever presses this meant to leave, so the browser isn't to ask "Leave site?": in a headset that question may never be
// seen. What was drawn is kept on the device before this is called.
export function openForgePage(path: import("./quality-trials.js").QualityPath | `/x10/?pace=${import("./quest-budget.js").QuestPace}` | TourPath | typeof DEV_WORLD | "/" | "/?example=stress" | "/?example=stress640" | "/?example=palmbay640" | "/empty-room/" | typeof newRooms | typeof liveDevWorlds, immersive: boolean) {
  const page = new URL(path, location.origin), target = page.href;
  // What this visit has is for our own pages alone: another site, ours too, learns only that they came in a headset.
  const to = immersive ? buildArrivalUrl(target, { ...(page.origin === location.origin ? sameVisit() : {}), immersive: true }) : target;
  leavingOnPurpose();
  // Where this page's own address is asked for, only the fragment would change, and the browser would load nothing.
  if (location.pathname + location.search !== path) return location.assign(to);
  history.replaceState(history.state, "", to);
  location.reload();
}

export interface Opening {
  recipe: Recipe;
  from: "new" | "root" | "last" | "recipe" | "seed" | "recovery";
  refused?: string;
}

/** A world of a later format: what to do is said, and nothing of it is touched. */
const madeLater = (): Opening => ({ recipe: newRecipe(1), from: "recovery", refused: newerWords(1) + " Showing a temporary landscape." });

/** Both explicit and last-used roots must match. A recovery view must not replace the last good save. */
export async function opening(location: URL, signal?: AbortSignal): Promise<Opening> {
  signal?.throwIfAborted();
  try {
    const q = location.searchParams;
    let root = q.get("root");
    const dive = q.get("example") === "woodland-dive";
    const file = dive ? "/woodland.json" : q.get("recipe");
    const seed = q.get("seed");
    if (root === null) {
      if(q.get("example")==="cabin-floors"||q.get("example")==="bunker-floors")return {recipe:(await import("./cut-examples.js")).stacked(q.get("example")==="cabin-floors"?"cabin":"bunker"),from:"recipe"};
      const example = q.get("example");
      if (furniture && (example === "cabin-furnished" || example === "bunker-furnished" || example === "cabin-shelf")) {
        const { furnishedExample } = await import("./furniture-examples.js");
        return { recipe: await furnishedExample(example === "cabin-shelf" ? "shelf" : example === "cabin-furnished" ? "cabin" : "bunker"), from: "recipe" };
      }
      if(q.get("example")==="cabin-cuts")return {recipe:(await import("./cut-examples.js")).furnished((await import("./lakeside.js")).lakeside(),"cabin"),from:"recipe"};
      if(q.get("example")==="bunker-cuts")return {recipe:(await import("./cut-examples.js")).furnished((await import("./bunker.js")).bunker(true),"bunker"),from:"recipe"};
      if (q.get("example") === "cabin") return { recipe: (await import("./lakeside.js")).lakeside(), from: "recipe" };
      if (q.get("example") === "bunker-materials") return { recipe: (await import("./bunker.js")).bunker(true), from: "recipe" };
      if (q.get("example") === "bunker") return { recipe: (await import("./bunker.js")).bunker(), from: "recipe" };
      if (file !== null) {
        const url = new URL(file, location);
        if (url.origin !== location.origin) throw Error("Different site");
        const response = await fetch(url, { redirect: "error", ...(signal ? {signal} : {}) });
        if (!response.ok) throw Error("Missing recipe");
        const bytes = await response.arrayBuffer();
        signal?.throwIfAborted();
        if (bytes.byteLength > MAX_BYTES) throw Error("Too large");
        const sent = JSON.parse(new TextDecoder().decode(bytes));
        if (needsNewer(sent)) return madeLater();
        const recipe = checked(sent);
        if (dive) woodlandDive(recipe.studio!);
        return { recipe: dive ? checked(recipe) : recipe, from: "recipe" };
      }
      if (seed !== null) return { recipe: newRecipe(Number(seed) >>> 0,q.get("size")==="640"?640:q.get("size")==="320"?320:64), from: "seed" };
      if(q.get("resume")==="1")await device.prepare("forge:");
      root = q.get("resume")==="1" ? device.getItem("forge:last") : null;
      if (root === null) {
        const recipe = newRecipe(1,q.get("size")==="640"?640:q.get("size")==="320"?320:64);
        recipe.terrain.heightMm = 0;
        return { recipe, from: "new" };
      }
    }
    if (!/^[0-9a-f]{64}$/.test(root)) throw Error("Invalid hash");
    const text = await device.body(`forge:${root}`);
    if (!text) throw Error("Missing save");
    const kept = JSON.parse(text);
    if (needsNewer(kept)) return madeLater();
    const recipe = checked(kept);
    if ((await stateRoot(recipe)) !== root) throw Error("Hash mismatch");
    return { recipe, from: q.has("root") ? "root" : "last" };
  } catch {
    signal?.throwIfAborted();
    return {
      recipe: newRecipe(1),
      from: "recovery",
      refused: "Couldn't verify the world. Showing a temporary landscape. Editing starts a new save.",
    };
  }
}
