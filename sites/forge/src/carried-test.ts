// A press on a test under My Worlds → Performance tests, carried to the page of the map it stands on.
export type Walk = "speed" | "order" | "nature";
export type Test = Walk | "sculpting";
const carried = "forge:quest-test";
export const carriedForMs = 180_000;
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const tab = (): Store | undefined => {
  try { return sessionStorage; } catch { return undefined; }
};
/** This tab remembers the press, once, for a few minutes. */
export function carry(test: Test, store = tab(), now = Date.now()) {
  try { store?.setItem(carried, test + " " + now); } catch { /* The map's own page has a row that starts it too. */ }
}
export function arrive(store = tab(), now = Date.now()): Test | undefined {
  let kept: string | null = null;
  try {
    kept = store?.getItem(carried) ?? null;
    store?.removeItem(carried);
  } catch { return; }
  const [test, at] = (kept ?? "").split(" "), age = now - Number(at);
  return (test === "speed" || test === "sculpting" || test === "order" || test === "nature") && age >= 0 && age <= carriedForMs ? test : undefined;
}
