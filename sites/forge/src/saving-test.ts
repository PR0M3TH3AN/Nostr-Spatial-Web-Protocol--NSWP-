/**
 * Worlds that save by themselves, tried on one device before anybody has it: Dev Worlds has a row for it under Games and tests,
 * shown to the accounts below and to nobody else. The press opens the Forge anew, and for that one visit `streamed.open` is on. A
 * reload, or the next visit, is without it.
 *
 * That visit can't touch anything from before. Its page has one door to what this browser keeps, and behind it stands only
 * what the test itself put there (saving-door.ts): no world, no drawing, no save that waits, no list of what a relay still has to
 * get, no draft or name of the Studio, no material. It shuts before any other part of the Forge looks. What still goes
 * through says whether anything may be sent to us, and how somebody likes to move in a headset.
 *
 * Of the account's worlds it lists only those in the new folder, and only what a test put there: those files say so
 * themselves (`needsOf`), and to every other visit, also in a page that was open all along, they are a form it doesn't know.
 * And it signs no record but the edits of a world made here (`maySign`): no world, no list and no mark of a deleted one. Finished
 * goals and a dive's checkpoint stay on the device, and nothing is published (`publishes`). What the test leaves can be taken away
 * once it has ended (test-worlds.ts).
 */
import { KEY, whose } from "./saving-door.js";
import { streamed } from "./streamed.js";
import { sha256Hex } from "./voxel/canonical.js";

/** Who may try it: hashes of their public keys. */
const MAY: readonly string[] = ["c1bf33f5b66fbfa416332f4d579805aeaf208a33e1b240009a8c24fea1a32aeb", "a57882c5b871c0a8bac18700dd062a36ea6dea7bff54841a6be1a21bb630777c"];
/** The account that pressed, in the visit the press opened. */
export const savingTest: { who?: string } = { who: whose() };

/** The next page of this tab is the test, once. */
export function startTest(who: string, now = Date.now()) {
  try { sessionStorage.setItem(KEY, who + " " + now); } catch { throw Error("This browser can't carry the test over to the next page."); }
}
export const mayTest = async (who: string) => MAY.includes(await sha256Hex("forge:saving-test:" + who));

/**
 * What the menu knows about who may. It looks at every drawing, and an answer draws it anew: so an account is asked about once, and a no
 * is an answer like a yes. A question that failed draws nothing, and is put again when the menu is next opened.
 */
export function askOnce(ask: (who: string) => Promise<boolean>, draw: () => void) {
  let about: { who: string; may?: boolean; failed?: true } | undefined;
  return {
    may(who: string | null) {
      if (!who) return false;
      if (about?.who !== who) {
        const mine: typeof about = about = { who };
        // An answer about somebody who has gone meanwhile counts for nobody.
        void ask(who).then((may) => { if (about === mine) mine.may = may, draw(); }, () => { mine.failed = true; });
      }
      return about.may === true;
    },
    opened() { if (about?.failed) about = undefined; },
  };
}

/** What a file of the test says it needs to be read: far above every form there is. */
const FAR = 1_000_000;
export const needsOf = (form: number) => (savingTest.who ? FAR + form : form);
/** And back. A file that isn't the test's is as unknown in the test as the test's is elsewhere. */
export const formOf = (needs = 0) => (savingTest.who ? (needs >= FAR ? needs - FAR : FAR) : needs);
/** Whether a file is a test's, asked when no test is on. */
export const isTests = (needs = 0) => needs >= FAR;
/** Whether the account may be asked to sign a record of this name. */
export const maySign = (name: string) => !savingTest.who || name.startsWith("fg-e-");
export const ONLY_FOLDER = "This test saves only into the folder of its own among your files. Press Save by itself, and allow the folder.";

/** Everything else that asks for a signature or for a public file stands before this: a post, a public item, a deletion of posts. */
export const NOTHING_PUBLIC = "Nothing is published from this test. End it first: My Worlds, More, End the test.";
export function publishes() { if (savingTest.who) throw Error(NOTHING_PUBLIC); }

export const SAYS = {
  row: "Test: worlds that save by themselves",
  what: "Test: worlds that save by themselves. The Forge opens anew, with an empty place for test worlds. What you build there saves by itself, into a new folder among your files. BitLogin asks you for that folder once.",
  safe: "Your own worlds aren't shown there, and nothing changes them. It counts for this device and this one visit: whenever you open the Forge again, it is off.",
  vr: "You leave VR for that. Once the Forge is open again, press Enter VR.",
  stays: "What stays afterwards: the test worlds, in your files and on this device, until you delete them here; and in your account one sealed record for each, with its last changes.",
  go: "Start the test", no: "Not now",
  on: "Test: worlds save by themselves here. Only worlds made in this test are shown. They stay in your files, and starting the test again shows them.",
  end: "End the test",
  later: "Test worlds are deleted together, after the test: My Worlds, Dev Worlds, and there the row under Games and tests.",
  remove: (n: number) => (n === 1 ? "Delete the test world…" : "Delete the " + n + " test worlds…"),
  sure: (n: number) => (n === 1 ? "Delete the test world?" : "Delete the " + n + " test worlds?") + " In your files they go to the bin. What the test kept on this device is gone for good. Your own worlds stay as they are.",
  yes: "Delete them", keep: "Keep them",
  gone: "The test worlds are deleted. In your files they are in the bin.",
};

if (savingTest.who) streamed.open = true;
/** This account isn't the one that pressed, or isn't one that may: the page begins anew, as it is for everybody. */
export function endsHere(at: string | null): boolean {
  if (!savingTest.who || !at || at === savingTest.who) return false;
  streamed.open = false;
  return true;
}
