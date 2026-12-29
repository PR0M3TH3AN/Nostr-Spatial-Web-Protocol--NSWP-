/**
 * The one door to what this browser keeps, for the visit in which worlds that save by themselves are tried (saving-test.ts).
 * In that visit every part of the page finds only what the test itself put there: the small store, the tab's and the large
 * one know its names alone. All that isn't named here doesn't exist for it.
 *
 * It is a script of its own (`saving-door-page.ts`), and the page runs it before app.js: the pieces app.js is built into don't begin
 * in the order they are imported in, and some of them read a store as they begin.
 */
export const KEY = "forge:saving-test";
/** Every name the test has in this browser begins with this. */
export const OWN = "forge-saving-test:";
const FRESH = 120_000, WHO = Symbol.for("forge:saving-test");
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
/** Read once as a page begins, and gone with that. */
export function takeTest(store: Store, now = Date.now()): string | undefined {
  let kept: string | null = null;
  try { kept = store.getItem(KEY); if (kept !== null) store.removeItem(KEY); } catch { return; }
  const [, who, at] = /^([0-9a-f]{64}) (\d+)$/.exec(kept ?? "") ?? [], age = now - Number(at);
  return who && age >= 0 && age <= FRESH ? who : undefined;
}
/** Whether anything may be sent to us, and what that has said already. A choice made in the test holds after it, too. */
const through = (key: string) => key === "nswp:unseen" || key === "forge:share-tests" || key.startsWith("bitpulse.");
/** Turning in steps, a darker edge, and that the welcome was read: as it was, until something else is chosen in the test. */
const asBefore = (key: string) => key === "nswp:comfort" || key.startsWith("forge:welcome:");
/** The browser's store as the test sees it: its own names, under one that nothing else uses. */
export function ownDoor(store: Storage): Storage {
  const at = (key: string) => (through(key) ? key : OWN + key);
  const names = () => Array.from({ length: store.length }, (_, i) => store.key(i) ?? "").filter((k) => k.startsWith(OWN)).map((k) => k.slice(OWN.length));
  return {
    getItem: (key: string) => store.getItem(at(key)) ?? (asBefore(key) ? store.getItem(key) : null),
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
/** Shuts the door if this page is the test. Where a browser doesn't let it, there is no test: the Forge opens as always. */
export function shutDoor(page = globalThis as unknown as Record<PropertyKey, unknown>) {
  try {
    if (location.pathname !== "/") return;
    const who = takeTest(sessionStorage);
    if (!who) return;
    const doors = { localStorage: ownDoor(localStorage), sessionStorage: ownDoor(sessionStorage), indexedDB: ownLarge(indexedDB) };
    for (const [name, value] of Object.entries(doors)) Object.defineProperty(page, name, { configurable: true, writable: true, value });
    if (Object.entries(doors).every(([name, value]) => page[name] === value)) page[WHO] = who;
    // Half of it would be worse than none: this page begins anew, and the mark is gone.
    else location.reload();
  } catch { /* A browser that keeps nothing at all has nothing to keep apart, and no test. */ }
}
/** The account that pressed, on a page whose door is shut. */
export const whose = () => (globalThis as unknown as Record<PropertyKey, unknown>)[WHO] as string | undefined;
