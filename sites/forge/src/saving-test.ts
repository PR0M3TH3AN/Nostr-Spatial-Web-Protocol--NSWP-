/**
 * Worlds that save by themselves, tried on one device before anybody has it: My Worlds has a row for it, shown to the
 * accounts below and to nobody else. The press opens the Forge anew, and for that one visit `streamed.open` is on. A
 * reload, or the next visit, is without it.
 *
 * That visit can't touch a world from before. On the device everything of the account stands under a name of its own
 * (`placeOf`), so it begins empty: no saved world, no last drawing, no save that still waits. Of the account's worlds it
 * lists only those in the new folder, which nothing but this test writes to. And it signs no record but the edits of a
 * world made here (`maySign`): no world, no list and no mark of a deleted one.
 */
import { streamed } from "./streamed.js";
import { sha256Hex } from "./voxel/canonical.js";

const KEY = "forge:saving-test", FRESH = 120_000;
/** Who may try it: hashes of their public keys. */
const MAY: readonly string[] = ["c1bf33f5b66fbfa416332f4d579805aeaf208a33e1b240009a8c24fea1a32aeb", "a57882c5b871c0a8bac18700dd062a36ea6dea7bff54841a6be1a21bb630777c"];
/** The account that pressed, in the visit the press opened. */
export const savingTest: { who?: string } = {};

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const tab = (): Store | undefined => { try { return sessionStorage; } catch { return undefined; } };
/** The next page of this tab is the test, once. */
export function startTest(who: string, store = tab(), now = Date.now()) {
  if (!store) throw Error("This browser can't carry the test over to the next page.");
  store.setItem(KEY, who + " " + now);
}
/** Read once as a page begins, and gone with that. */
export function takeTest(store = tab(), now = Date.now()): string | undefined {
  let kept: string | null = null;
  try { kept = store?.getItem(KEY) ?? null; store?.removeItem(KEY); } catch { return; }
  const [, who, at] = /^([0-9a-f]{64}) (\d+)$/.exec(kept ?? "") ?? [], age = now - Number(at);
  return who && age >= 0 && age <= FRESH ? who : undefined;
}
export const mayTest = async (who: string) => MAY.includes(await sha256Hex("forge:saving-test:" + who));

/** Under which key the account's things stand on this device. In the test another one, of the same form, that is nobody's. */
export function placeOf(who: string | null): string | null {
  return savingTest.who ? [...(who ?? "0".repeat(64))].reverse().join("") : who;
}
/** Whether the account may be asked to sign a record of this name. */
export const maySign = (name: string) => !savingTest.who || name.startsWith("fg-e-");
export const ONLY_FOLDER = "This test saves only into the folder of its own among your files. Press Save by itself, and allow the folder.";

export const SAYS = {
  row: "Test: worlds that save by themselves",
  what: "Test: worlds that save by themselves. The Forge opens anew, with an empty place for test worlds. What you build there saves by itself, into a new folder among your files. BitLogin asks you for that folder once.",
  safe: "Your own worlds aren't shown there, and nothing changes them. It counts for this device and this one visit: whenever you open the Forge again, it is off.",
  vr: "You leave VR for that. Once the Forge is open again, press Enter VR.",
  go: "Start the test", no: "Not now",
  on: "Test: worlds save by themselves here. Only worlds made in this test are shown. They stay in your files, and starting the test again shows them.",
  end: "End the test",
};

const who = typeof location === "undefined" || location.pathname !== "/" ? undefined : takeTest();
if (who) { savingTest.who = who; streamed.open = true; }
