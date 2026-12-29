/**
 * Worlds that save by themselves, tried on one device before anybody has it: My Worlds has a row for it, shown to the
 * accounts below and to nobody else. The press opens the Forge anew, and for that one visit `streamed.open` is on. A
 * reload, or the next visit, is without it.
 *
 * That visit can't touch anything from before. Its page has one door to what this browser keeps, and behind it stands only
 * what the test itself put there (`ownDoor`): no world, no drawing, no save that waits, no list of what a relay still has to
 * get, no draft or name of the Studio, no material. It shuts before any other part of the Forge looks. What still goes
 * through says whether anything may be sent to us, and how somebody likes to move in a headset.
 *
 * Of the account's worlds it lists only those in the new folder, and only what a test put there: those files say so
 * themselves (`needsOf`), and to every other visit, also in a page that was open all along, they are a form it doesn't know.
 * And it signs no record but the edits of a world made here (`maySign`): no world, no list and no mark of a deleted one.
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

const OWN = "forge-saving-test:";
/** Whether anything may be sent to us, and what that has said already. A choice made in the test holds after it, too. */
const through = (key: string) => key === "nswp:unseen" || key === "forge:share-tests" || key.startsWith("bitpulse.");
/** Turning in steps, a darker edge: read as it was, until something else is chosen in the test. */
const asBefore = new Set(["nswp:comfort"]);
/** The browser's store as the test sees it: its own names, under one that nothing else uses. */
export function ownDoor(store: Storage): Storage {
  const at = (key: string) => (through(key) ? key : OWN + key);
  const names = () => Array.from({ length: store.length }, (_, i) => store.key(i) ?? "").filter((k) => k.startsWith(OWN)).map((k) => k.slice(OWN.length));
  return {
    getItem: (key: string) => store.getItem(at(key)) ?? (asBefore.has(key) ? store.getItem(key) : null),
    setItem: (key: string, value: string) => store.setItem(at(key), value),
    removeItem: (key: string) => store.removeItem(at(key)),
    key: (i: number) => names()[i] ?? null,
    get length() { return names().length; },
    clear() { for (const key of names()) store.removeItem(OWN + key); },
  };
}
const ownLarge = (all: IDBFactory) => ({
  open: (name: string, version?: number) => all.open(OWN + name, version),
  deleteDatabase: (name: string) => all.deleteDatabase(OWN + name),
  databases: async () => (await all.databases()).flatMap(({ name, version }) => (name?.startsWith(OWN) ? [{ name: name.slice(OWN.length), version }] : [])),
  cmp: (a: unknown, b: unknown) => all.cmp(a, b),
}) as IDBFactory;
/** From here on every part of this page finds only the test's own. No: this browser doesn't let it, and then there is no test. */
function shut(): boolean {
  try {
    const doors = { localStorage: ownDoor(localStorage), sessionStorage: ownDoor(sessionStorage), indexedDB: ownLarge(indexedDB) };
    const page = globalThis as unknown as Record<string, unknown>;
    for (const [name, value] of Object.entries(doors)) Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
    return Object.entries(doors).every(([name, value]) => page[name] === value);
  } catch { return false; }
}
/** What a file of the test says it needs to be read: far above every form there is. */
const FAR = 1_000_000;
export const needsOf = (form: number) => (savingTest.who ? FAR + form : form);
/** And back. A file that isn't the test's is as unknown in the test as the test's is elsewhere. */
export const formOf = (needs = 0) => (savingTest.who ? (needs >= FAR ? needs - FAR : FAR) : needs);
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
if (who && shut()) { savingTest.who = who; streamed.open = true; }
/** This account isn't the one that pressed, or isn't one that may: the page begins anew, as it is for everybody. */
export function endsHere(at: string | null): boolean {
  if (!savingTest.who || !at || at === savingTest.who) return false;
  streamed.open = false;
  return true;
}
