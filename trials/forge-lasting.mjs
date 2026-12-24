// A made-up world with a table of names and edits after its version, for the trials: put into a page's device store, or into
// the made-up account (`kept` of forge-private.mjs). It writes what this Forge only reads. No trial by itself.
//
//   const w = await lastingWorld("Hills");
//   await onDevice(page, w, { edits: "missing", who });   // on a page of the Forge; load it again afterwards
//   await inAccount(kept, w, { edits: "whole" });         // before the page signs in, or before Refresh
//
// `edits`: "whole", "missing" (the one in the middle isn't there), "newer" (a form no Forge knows yet), or "none".
// All of them have the same content, and so the same hash: each must keep its own table and edits all the same.
// The version is one hill (`w.version`). With all its edits it is four in a row (`w.whole`), one of them an agent's.
import { newRecipe, normalize, stateRoot } from "../sites/forge/src/voxel/recipe.ts";
import { id, metadata, pack, packIndex, privateFile, thumbnail, unpackShelf, writeList, PRIVATE_BYTES } from "../sites/forge/src/library.ts";
import { stampOf, worldText } from "../sites/forge/src/lasting-table.ts";
import { Lasting } from "../sites/forge/src/stream-state.ts";
import { editsSlot, packEdits } from "../sites/forge/src/stream-edits.ts";

export const kinds = ["whole", "missing", "newer", "none"];
const chosen = (w, kind) => { if (!kinds.includes(kind)) throw Error("Which edits? " + kinds.join(", ")); return kind === "none" ? [] : kind === "missing" ? w.edits.filter((_, i) => i !== 1) : w.edits; };

export async function lastingWorld(name = "Hills", date = Date.now() - 3600_000) {
  const hill = (n) => ({ id: n, op: "add", radiusMm: 3000, pointsMm: [[(n - 2.5) * 8000, 4000, -6000]] });
  const hills = (n) => normalize({ ...newRecipe(11), edits: Array.from({ length: n }, (_, i) => hill(i + 1)) });
  const version = hills(1), world = id(), names = await Lasting.open(version, undefined, { name: "Robin", kind: "person" }, true, world), agent = names.names.author({ name: "Builder", kind: "agent" });
  const made = names.table(version), on = await stampOf(version, made), edits = [names.change(hills(2), on), names.change(hills(3), on), names.change(hills(4), on, agent)];
  const info = { world, name, root: await stateRoot(version), parent: null, date, seed: version.seed, count: 1, thumb: thumbnail([]) };
  return { info, made, on, edits, version, whole: hills(4), wholeRoot: await stateRoot(hills(4)) };
}

/** What stands on the device: the keys of the drawing and of each edit. `who`: the owner's key, null for a guest. */
export function deviceEntries(w, { edits = "whole", who = null } = {}) {
  const v = edits === "newer" ? 2 : 1, prefix = who ? "forge:user:" + who + ":" : "forge:";
  return {
    prefix, row: metadata(w.info), body: [prefix + w.info.root + ":" + w.info.world, worldText(w.version, w.made)],
    edits: chosen(w, edits).map((edit) => { const [tag, n] = edit.n.split("-"); return ["forge-edits:" + (who ?? "guest") + ":" + w.info.world + ":" + tag + ":" + n.padStart(9, "0"), JSON.stringify({ v, edit })]; }),
  };
}
/** Adds it to what the page's device has. The list stands in the large store from then on, which the Forge reads first. */
export async function onDevice(page, w, how) {
  const { prefix, row, body, edits } = deviceEntries(w, how);
  await page.evaluate(async ({ prefix, row, body, edits, empty }) => {
    const db = await new Promise((done, fail) => { const q = indexedDB.open("forge-device", 1); q.onupgradeneeded = () => q.result.createObjectStore("revisions"); q.onsuccess = () => done(q.result); q.onerror = () => fail(q.error); });
    await new Promise((done, fail) => {
      const tx = db.transaction("revisions", "readwrite"), store = tx.objectStore("revisions"), now = store.get(prefix + "library"), last = store.get(prefix + "last");
      tx.oncomplete = done;
      tx.onabort = () => fail(tx.error);
      now.onsuccess = () => {
        const list = JSON.parse(now.result ?? localStorage.getItem(prefix + "library") ?? empty);
        store.put(JSON.stringify({ ...list, rows: [row, ...list.rows.filter((r) => r.world !== row.world)] }), prefix + "library");
      };
      last.onsuccess = () => { if (last.result === undefined) store.put(localStorage.getItem(prefix + "last") ?? row.root, prefix + "last"); };
      for (const [k, v] of [body, ...edits]) store.put(v, k);
    });
    db.close?.();
  }, { prefix, row, body, edits, empty: writeList([]) });
}
/**
 * The version, the world's own save, the list and the slot of edits, as `kept.write(slot, data)` seals them. Set `kept.replaces`.
 * `table: false`: the version has none, as a Forge from before saves it. `torn`: its second piece is nowhere.
 */
export async function inAccount(kept, w, { edits = "whole", table = true, torn = false } = {}) {
  const packed = await pack(privateFile({ info: w.info, recipe: w.version, ...(table ? { made: w.made } : {}) }), PRIVATE_BYTES);
  const event = kept.write("fg-v-" + id(), JSON.stringify({ format: "forge-chunks/1", first: packed, ids: torn ? ["0".repeat(64)] : [] })).id;
  kept.write("fg-h-" + w.info.world, JSON.stringify({ event, root: w.info.root, world: w.info.world }));
  const had = kept.read("forge-library-v1"), { rows, marks } = had ? await unpackShelf(had.data) : { rows: [], marks: [] };
  // Any address will do for the row: the Forge asks BitLogin for the real one.
  kept.write("forge-library-v1", await packIndex([{ ...w.info, event, address: "a".repeat(64) }, ...rows], marks));
  await slotOnly(kept, w, { edits });
  return event;
}
/** Only the slot of edits: another device drew on while the world is open here. */
export async function slotOnly(kept, w, { edits = "whole" } = {}) {
  if (edits === "none") return;
  const slot = JSON.parse(await packEdits(w.on, chosen(w, edits)));
  kept.write(editsSlot(w.info.world), JSON.stringify(edits === "newer" ? { ...slot, v: 2 } : slot));
}
