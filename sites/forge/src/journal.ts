import { createSaves, worldSigner, type Saves, type WorldSigner } from "nswp-sdk/three";
import type { Door } from "./doors.js";
import { sha256Hex } from "./voxel/canonical.js";
import { savingTest } from "./saving-test.js";

// Checkpoints are personal. No scene objects, transforms, input, code, pending
// requests, room channels, credentials or editor changes cross this boundary.
type Visit = Pick<Door, "author" | "world" | "root">;
export type Progress = {
  air: number;
  filters: number;
  warned: boolean;
  greeted: boolean;
  filled: boolean;
  marked: boolean;
  visible: boolean;
  done: number;
};
export function encodeProgress(place: Visit, progress: Progress) {
  return JSON.stringify({ v: 1, author: place.author, world: place.world, root: place.root, progress });
}
export function decodeProgress(place: Visit, data: string, allowed: number, trail: boolean): Progress {
  if (typeof data !== "string" || data.length > 1024) throw Error("Invalid checkpoint.");
  const doc = JSON.parse(data);
  if (doc?.v !== 1 || doc.author !== place.author || doc.world !== place.world || doc.root !== place.root)
    throw Error("This checkpoint belongs to a different world or revision.");
  const p = doc.progress;
  if (
    !p ||
    Object.keys(p).length !== 8 ||
    !Number.isInteger(p.air) ||
    p.air < 0 ||
    p.air > 10000 ||
    !Number.isInteger(p.filters) ||
    p.filters < 0 ||
    p.filters > 3 ||
    !Number.isInteger(p.done) ||
    p.done < 0 ||
    p.done > 255 ||
    (p.done & ~allowed) !== 0 ||
    ![p.warned, p.greeted, p.filled, p.marked, p.visible].every((x) => typeof x === "boolean") ||
    (p.filled && p.filters === 3) ||
    (p.marked && (!trail || !p.greeted || !p.filled)) ||
    (p.visible && !p.marked)
  )
    throw Error("Invalid checkpoint.");
  return p;
}
// The SDK can offer to carry guest saves over on sign-in. Keep distinct
// slots for anonymous play. Guests share one local checkpoint on this browser.
export async function visitSlot(place: Visit, signed: boolean) {
  return (
    (signed ? "fg-p-" : "fg-g-") +
    (await sha256Hex(JSON.stringify([place.author, place.world, place.root]))).slice(0, 27)
  );
}

export function journal(
  place: Visit,
  read: () => Progress | undefined,
  apply: (p: Progress) => void,
  allowed: number,
  trail: boolean,
  changed: () => void,
  reset: () => void,
  signer: WorldSigner = worldSigner(),
  supplied?: Saves,
) {
  function owner() {
    // In the test of saving by itself it stays on the device: that signs nothing but a test world's edits.
    return !savingTest.who && signer.state === "unlocked" && !signer.device && !signer.guest ? signer.pubkey : null;
  }
  const saves = supplied ?? createSaves({ signer: () => (owner() ? signer : null) });
  let user = owner(),
    cycle = 0,
    busy = false,
    applied = false,
    notice = "";
  signer.onChange(() => {
    if (owner() === user) return;
    const previous = user;
    user = owner();
    cycle++;
    busy = false;
    notice = "";
    if (previous || applied) reset();
    applied = false;
    changed();
  });
  async function run(save: boolean) {
    if (busy) return;
    const turn = ++cycle,
      start = read();
    if (!start) {
      notice = "Surface beside the station and close the conversation first.";
      changed();
      return;
    }
    const current = () => turn === cycle && owner() === user;
    busy = true;
    notice = save ? "Saving checkpoint…" : "Checking for progress…";
    changed();
    try {
      const slot = await visitSlot(place, !!user);
      if (!current()) return;
      if (save) {
        const data = encodeProgress(place, start);
        decodeProgress(place, data, allowed, trail);
        // Their own press on Save: sent to their account at once, not at the kit's five-minute pace.
        const result = await saves.save(data, slot, { now: true });
        if (current())
          notice =
            result.kept === "account"
              ? "Progress saved to BitLogin."
              : result.kept === "nowhere"
                ? "Could not save. Try again."
                : user
                  ? "Saved on this device only. Retry to sync."
                  : "Guest progress saved on this device.";
      } else {
        const result = await saves.load(slot);
        if (!current()) return;
        if (!result) {
          notice = "No checkpoint found for this revision. Check your connection and account.";
          return;
        }
        if (JSON.stringify(read()) !== JSON.stringify(start)) {
          notice = "Visit changed. Choose Resume again.";
          return;
        }
        const progress = decodeProgress(place, result.data, allowed, trail);
        apply(progress);
        applied = true;
        notice = result.from === "account" ? "Resumed from BitLogin." : "Resumed from this device.";
      }
    } catch {
      if (current()) notice = save ? "Could not save this visit." : "Could not restore this revision. Kept your visit.";
    } finally {
      if (current()) {
        busy = false;
        changed();
      }
    }
  }
  return {
    run,
    get busy() {
      return busy;
    },
    get status() {
      return notice;
    },
    get signed() {
      return !!user;
    },
  };
}
