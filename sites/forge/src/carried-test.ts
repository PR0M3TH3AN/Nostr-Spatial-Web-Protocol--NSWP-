// A press on a test in the dev world, its halls or its menu page, carried to the page of the map it stands on.
export type Walk = "speed" | "order" | "size" | "nature" | "costs" | "shadows";
export type Test = Walk | "sculpting";
const carried = "forge:quest-test";
export const carriedForMs = 180_000;
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const tab = (): Store | undefined => {
  try { return sessionStorage; } catch { return undefined; }
};
/** What a page was opened for, and what the page before it had measured already (size-test.ts). */
export type Came = { test: Test; parts?: unknown };
/** This tab remembers the press, once, for a few minutes. */
export function carry(test: Test, store = tab(), now = Date.now(), parts?: unknown) {
  try { store?.setItem(carried, test + " " + now + (parts ? " " + JSON.stringify(parts) : "")); } catch { /* The map's own page has a row that starts it too. */ }
}
export function arrive(store = tab(), now = Date.now()): Came | undefined {
  let kept: string | null = null;
  try {
    kept = store?.getItem(carried) ?? null;
    store?.removeItem(carried);
  } catch { return; }
  const [, test, at, more] = /^(speed|sculpting|order|size|nature|costs|shadows) (\d+)(?: (.+))?$/.exec(kept ?? "") ?? [], age = now - Number(at);
  if (!test || !(age >= 0 && age <= carriedForMs)) return;
  try { return { test: test as Test, ...(more && { parts: JSON.parse(more) }) }; } catch { return; }
}
