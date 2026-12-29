import { createSaves, worldSigner, type Saves, type WorldSigner } from "nswp-sdk/three";
import type { Door } from "./doors.js";
import type { PhysicsRoom } from "./mechanics.js";
import { sha256Hex } from "./voxel/canonical.js";
import { savingTest } from "./saving-test.js";

type Publication = Pick<Door, "author" | "world" | "root">;
type Room = Pick<PhysicsRoom, "run" | "following" | "completedGoals" | "suggestedGoals" |
  "offering" | "offer" | "cancelOffer" | "restoreGoals">;

// The scope is taken from a verified door or the exact editor playtest root.
// A playtest cannot open a published slot, even with an identical recipe.
export function goalScope(root: string, level?: Publication) {
  if (!/^[a-f0-9]{64}$/.test(root) || (level && root !== level.root)) throw Error("Wrong world revision.");
  return JSON.stringify(level ? ["door", level.author, level.world, root] : ["playtest", root]);
}
export async function goalSlot(scope: string, signed: boolean) {
  return (signed ? "fg-r-" : "fg-t-") + (await sha256Hex(scope)).slice(0, 27);
}
export function encodeGoals(scope: string, done: number) {
  return JSON.stringify({ v: 1, scope, done });
}
export function decodeGoals(scope: string, data: string, mask: number) {
  if (typeof data !== "string" || data.length > 512) throw Error("Invalid saved goals.");
  const value = JSON.parse(data);
  const bits: number = value?.done;
  if (value?.v !== 1 || value.scope !== scope || Object.keys(value).length !== 3 ||
      !Number.isInteger(bits) || bits <= 0 || bits > 65535 || (bits & ~mask))
    throw Error("Invalid saved goals.");
  return bits;
}

// Only explicit menu actions touch storage. The room receives at most a
// proposed completion mask. Neither the slot nor its owner travels with it.
export function goalBook(
  scope: string, outputs: number, room: () => Room | undefined, changed: () => void,
  signer: WorldSigner = worldSigner(), supplied?: Saves,
) {
  // In the test of saving by itself they stay on the device: that signs nothing but a test world's edits.
  const owner = () => !savingTest.who && signer.state === "unlocked" && !signer.device && !signer.guest ? signer.pubkey : null;
  const saves = supplied ?? createSaves({ signer: () => owner() ? signer : null });
  let user = owner(), cycle = 0, busy = false, notice = "";
  let review: { run: string; bits: number; peer: boolean } | undefined;
  const reset = () => {
    cycle++;
    busy = false;
    review = undefined;
    notice = "";
    room()?.cancelOffer();
  };
  const stop = signer.onChange(() => {
    if (owner() === user) return;
    reset();
    user = owner();
    changed();
  });

  async function run(save: boolean) {
    const current = room();
    if (!current || busy || review || current.offering) return;
    const done = current.completedGoals;
    if (save && !done) return;
    const version = current.run, turn = ++cycle;
    const valid = () => cycle === turn && owner() === user && room()?.run === version;
    busy = true;
    notice = save ? "Saving completed goals…" : "Checking saved goals…";
    changed();
    try {
      const slot = await goalSlot(scope, !!user);
      if (!valid()) return;
      if (save) {
        // A second playthrough should add to the player's saved checklist.
        // Skip a network read if all objectives are already complete.
        const previous = done === outputs ? null : await saves.load(slot);
        if (!valid()) return;
        const kept = previous ? decodeGoals(scope, previous.data, outputs) : 0;
        const data = encodeGoals(scope, done | kept);
        decodeGoals(scope, data, outputs);
        // Their own press on Save: sent to their account at once, not at the kit's five-minute pace.
        const result = await saves.save(data, slot, { now: true });
        if (!valid()) return;
        notice = result.kept === "account" ? "Goals saved to BitLogin." :
          result.kept === "nowhere" ? "Could not save goals. Try again." :
          user ? "Goals on this device only. Retry to sync." : "Goals saved on this device.";
      } else {
        const result = await saves.load(slot);
        if (!valid()) return;
        if (!result) {
          notice = "No saved goals found here. Check this revision and account.";
          return;
        }
        const bits = decodeGoals(scope, result.data, outputs) & ~current.completedGoals;
        if (bits) review = { run: version, bits, peer: false };
        notice = bits ? "" : "All saved goals are already complete.";
      }
    } catch {
      if (valid()) notice = save ? "Could not save goals." : "Could not read this save. Room unchanged.";
    } finally {
      if (turn === cycle) {
        busy = false;
        if (!valid()) notice = "Session changed. Check goals again.";
        changed();
      }
    }
  }
  function preview() {
    if (busy || review) return;
    const r = room();
    if (!r?.suggestedGoals) return;
    review = { run: r.run, bits: r.suggestedGoals, peer: true };
    notice = "";
    changed();
  }
  function accept() {
    if (!review) return;
    const { run, bits, peer } = review, r = room();
    review = undefined;
    if (!r || r.run !== run || (peer && bits !== r.suggestedGoals)) {
      notice = "Room or offer changed. Review again.";
    } else if (!(bits & ~r.completedGoals)) {
      notice = "Already complete.";
    } else if (r.following) {
      notice = !peer && r.offer(bits) ? "" : "Host changed. Review again.";
    } else {
      notice = r.restoreGoals(bits, peer) ? "Goals restored for this run." : "Room changed. Review again.";
    }
    changed();
  }
  return {
    run, preview, accept,
    cancel() { reset(); changed(); },
    dispose() { stop(); reset(); },
    get busy() { return busy; },
    get signed() { return !!user; },
    get review() { return review; },
    get notice() { return notice; },
  };
}
