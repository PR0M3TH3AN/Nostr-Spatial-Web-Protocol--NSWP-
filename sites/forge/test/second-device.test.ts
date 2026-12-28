// The world the empty map offers to go on with: this device's own last one, or the account's newest from another device. My
// Worlds itself without a browser (worlds-page.ts).
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { memory } from "./device-memory.js";
import { largeStore } from "./device-large.js";
import { account, open, signer } from "./worlds-page.js";

const small = memory(), large = largeStore();
vi.stubGlobal("localStorage", small.store);
vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
vi.stubGlobal("indexedDB", { open: () => large.indexedDB.open() });
const { offerWords, openedWords } = await import("../src/offer.js");
const { newRecipe, normalize, stateRoot } = await import("../src/voxel/recipe.js"), { thumbnail } = await import("../src/library.js");
const flat = newRecipe(1), empty = normalize({ ...flat, terrain: { ...flat.terrain, heightMm: 0 } });
const strokes = (n: number) => normalize({ ...newRecipe(5), edits: Array.from({ length: n }, (_, i) => ({ id: i + 1, op: "dig" as const, pointsMm: [[(i + 1) * 1000, 0, 0]], radiusMm: 1500 })) });
type Page = Awaited<ReturnType<typeof open>>;
const HOUR = 3600_000, start = Date.now() - 48 * HOUR;
const line = (page: Page) => page.f.keeping.said()?.line, offered = (page: Page) => (page.f.startOffer.visible() ? page.f.startOffer.name() : "");
const now = (page: Page) => page.f.startOffer.now(), opening = (page: Page) => page.f.startOffer.visible() && now(page).waiting;
const listed = (page: Page) => page.until(() => /(?:versions?|Nothing) in your account/.test(page.line()));
/** What the open page gets when it asks the account for one version. Every page loads its own code: this is its. */
const fetched = async () => vi.spyOn((await import("../src/cloud.js")).Cloud.prototype, "exact");
const unreached = async () => new (await import("../src/sending.js")).Late((await import("../src/sending.js")).UNREACHED);
/** Nobody answers until this is called. */
const hold = () => { let answer!: () => void; account.answer = new Promise<void>((done) => (answer = done)); return answer; };
const arrive = (guest = false) => open(empty, guest, true);

/** Another device saves this version, `at` hours after the start. The next of the same name goes on from it. */
async function elsewhere(name: string, n: number, at: number) {
  const { Cloud } = await import("../src/cloud.js"), was = signer.state;
  signer.state = "unlocked";
  const cloud = new Cloud(signer as any), rows = await cloud.index(), recipe = strokes(n), before = rows.find((r) => r.name === name), world = before?.world ?? String(n).repeat(24);
  await cloud.save({ recipe, info: { world, root: await stateRoot(recipe), name, seed: 5, parent: before?.root ?? null, date: start + at * HOUR, thumb: thumbnail([]), count: n } } as any, rows);
  signer.state = was;
}
/** What this browser keeps from an earlier visit: this world, saved to the account or only here. */
async function own(name: string, n: number, at: number, sent = true) {
  const { Library } = await import("../src/library.js"), { device } = await import("../src/device.js"), { Cloud } = await import("../src/cloud.js");
  signer.state = "unlocked";
  const lib = new Library(device, signer.pubkey), recipe = strokes(n), root = await stateRoot(recipe), row = (await new Cloud(signer as any).index()).find((r) => r.root === root);
  if (sent) await lib.put(row!, recipe, true);
  else await lib.put({ world: (row ?? (await new Cloud(signer as any).index()).find((r) => r.name === name))?.world ?? String(n).repeat(24), root, name, seed: 5, parent: null, date: start + at * HOUR, thumb: thumbnail([]), count: n }, recipe, true);
}

afterEach(async () => { signer.state = "locked"; vi.restoreAllMocks(); await new Promise((r) => setTimeout(r, 100)); });
beforeEach(() => { small.raw.clear(); large.raw.clear(); account.reset(); vi.spyOn(console, "warn").mockImplementation(() => {}); });

test("a device that has nothing offers the account's newest world, and fetches it only at the press", async () => {
  await elsewhere("Island", 1, 1);
  await elsewhere("Harbor", 2, 2);
  const page = await arrive(), exact = await fetched();
  expect(await page.until(() => offered(page))).toBe(true);
  expect([offered(page), opening(page)]).toEqual(["Harbor", false]);
  expect(page.f.startOffer.picture()).toBeTruthy();
  await page.until(() => !/…$/.test(page.line()));
  expect(exact).not.toHaveBeenCalled();
  let answer!: () => void;
  account.answer = new Promise<void>((done) => (answer = done));
  page.f.startOffer.go();
  expect([opening(page), offered(page)]).toEqual([true, "Harbor"]);
  answer();
  expect(await page.until(() => page.f.strokes === 2), JSON.stringify([page.said, page.warned])).toBe(true);
  expect(await page.until(() => line(page) === "In your account")).toBe(true);
  expect(page.f.startOffer.visible()).toBe(false);
  const told = () => page.said.filter((s: string) => /^Harbor as you left it on another device, .+ at .+\.$/.test(s)).length;
  expect(await page.until(() => told() === 1, 3000), JSON.stringify(page.said)).toBe(true);
  expect(page.said.some((s: string) => /^Opened /.test(s))).toBe(false);
}, 30_000);

test("somebody who signs in on the open page is offered it too, unless they have begun something", async () => {
  await elsewhere("Island", 1, 1);
  let page = await arrive(true);
  expect(offered(page)).toBe("");
  page.signIn();
  expect(await page.until(() => offered(page) === "Island")).toBe(true);
  page = await arrive(true);
  await page.draw(strokes(3));
  page.signIn();
  await page.until(() => /(?:versions?|Nothing) in your account/.test(page.line()));
  await new Promise((r) => setTimeout(r, 300));
  expect(offered(page)).toBe("");
}, 30_000);

test("of this device's last world and another device's later one, the later is offered", async () => {
  await elsewhere("Island", 1, 1);
  await own("Island", 1, 1);
  await elsewhere("Harbor", 2, 2);
  let page = await arrive();
  expect(await page.until(() => offered(page))).toBe(true);
  expect(offered(page)).toBe("Harbor");
  // The other way round: what was built here last.
  small.raw.clear(), large.raw.clear();
  await elsewhere("Orchard", 4, 3);
  await own("Orchard", 4, 3);
  page = await arrive();
  expect(await page.until(() => offered(page))).toBe(true);
  expect(offered(page)).toBe("Orchard");
}, 30_000);

test("while the account doesn't answer, this device's own stands there, and it stays once it was shown", async () => {
  await elsewhere("Island", 1, 1);
  await own("Island", 1, 1);
  await elsewhere("Harbor", 2, 2);
  let answer!: () => void;
  account.answer = new Promise<void>((done) => (answer = done));
  const page = await arrive(), seen = new Set<string>();
  expect(await page.until(() => offered(page))).toBe(true);
  expect(offered(page)).toBe("Island");
  answer();
  await page.until(() => (seen.add(offered(page)), /(?:versions?|Nothing) in your account/.test(page.line())));
  await page.until(() => (seen.add(offered(page)), false), 600);
  expect([...seen]).toEqual(["Island"]);
}, 30_000);

test("the account has all its time, however late the sign-in became known", async () => {
  await elsewhere("Island", 1, 1);
  await own("Island", 1, 1);
  await elsewhere("Harbor", 2, 2);
  const page = await arrive(true);
  await page.until(() => false, 1700);
  const answer = hold();
  page.signIn();
  setTimeout(answer, 900);
  expect(await page.until(() => offered(page))).toBe(true);
  expect(offered(page)).toBe("Harbor");
}, 30_000);

test("a press before the account has answered opens this device's version at once, and what it answers is told beside the name", async () => {
  await elsewhere("Island", 1, 1);
  await own("Island", 1, 1);
  await elsewhere("Island", 3, 2);
  const answer = hold(), page = await arrive();
  await page.until(() => offered(page));
  page.f.startOffer.go();
  expect(await page.until(() => page.f.strokes === 1, 6000), JSON.stringify([page.said, page.warned, page.line()])).toBe(true);
  answer();
  expect(await page.until(() => line(page) === "Newer on another device"), String(line(page))).toBe(true);
  expect(page.warned).toEqual([]);
}, 30_000);

test("another world that comes too late moves nothing, and is told once", async () => {
  await elsewhere("Island", 1, 1);
  await own("Island", 1, 1);
  await elsewhere("Harbor", 2, 2);
  for (const pressed of [false, true]) {
    const answer = hold(), page = await arrive();
    await page.until(() => offered(page));
    if (pressed) { page.f.startOffer.go(); await page.until(() => page.f.strokes === 1); }
    answer();
    const words = "Harbor is newer, from another device. It's first in My Worlds.", told = () => page.said.filter((s: string) => s === words).length;
    expect(await page.until(() => told() === 1), JSON.stringify([pressed, page.said])).toBe(true);
    if (!pressed) expect(offered(page)).toBe("Island");
    await page.press("fg-refresh");
    await listed(page);
    await page.until(() => false, 400);
    expect(told()).toBe(1);
  }
}, 40_000);

test("Start new ends it while it is on its way, and after ten seconds the one on this device can be had", async () => {
  await elsewhere("Island", 1, 1);
  await own("Island", 1, 1);
  await elsewhere("Island", 3, 2);
  let page = await arrive();
  await page.until(() => offered(page)); await listed(page);
  const answer = hold();
  page.f.startOffer.go();
  expect(await page.until(() => opening(page))).toBe(true);
  expect(now(page)).toMatchObject({ go: "Opening Island…", other: "" });
  page.f.startOffer.dismiss();
  expect(offered(page)).toBe("");
  answer();
  await page.until(() => page.f.strokes > 0, 1500);
  expect([page.f.strokes, page.warned]).toEqual([0, []]);
  page = await arrive();
  await page.until(() => offered(page)); await listed(page);
  const never = (await fetched()).mockReturnValue(new Promise(() => {}));
  page.f.startOffer.go();
  await page.until(() => false, 9000);
  expect(now(page)).toMatchObject({ go: "Opening Island…", other: "" });
  expect(await page.until(() => !!now(page).other, 3000)).toBe(true);
  expect(now(page)).toMatchObject({ go: "Opening Island…", other: "Open the one on this device", waiting: true });
  page.f.startOffer.other();
  expect(await page.until(() => page.f.strokes === 1, 6000), JSON.stringify([page.said, page.warned])).toBe(true);
  never.mockRestore();
  expect(await page.until(() => line(page) === "Newer on another device")).toBe(true);
}, 50_000);

test("the same world later in the account: that version opens, and this device's stays in its history", async () => {
  await elsewhere("Island", 1, 1);
  await own("Island", 1, 1);
  await elsewhere("Island", 3, 2);
  let answer!: () => void;
  account.answer = new Promise<void>((done) => (answer = done));
  const page = await arrive();
  await page.until(() => offered(page));
  answer();
  await page.until(() => /(?:versions?|Nothing) in your account/.test(page.line()));
  page.f.startOffer.go();
  expect(await page.until(() => page.f.strokes === 3), JSON.stringify([page.said, page.warned])).toBe(true);
  expect(line(page)).toBe("In your account");
  const { Library } = await import("../src/library.js"), { device } = await import("../src/device.js");
  expect(await page.until(() => new Library(device, signer.pubkey).list().map((r) => r.count).sort().join() === "1,3")).toBe(true);
}, 30_000);

for (const [when, at] of [["earlier", 1.5], ["later", 2.5]] as const) test("what this device has of that world and never sent opens first, " + when + " than the account's, and it says that both have something", async () => {
  await elsewhere("Island", 1, 1);
  await own("Island", 2, at, false);
  await elsewhere("Island", 3, 2);
  const page = await arrive();
  expect(await page.until(() => offered(page) === "Island")).toBe(true);
  await page.until(() => /(?:versions?|Nothing) in your account/.test(page.line()));
  page.f.startOffer.go();
  expect(await page.until(() => page.f.strokes === 2), JSON.stringify([page.said, page.warned])).toBe(true);
  expect(await page.until(() => line(page) === "Changed on two devices"), String(line(page))).toBe(true);
}, 30_000);

test("one that can't be had stays offered, and says why once", async () => {
  await elsewhere("Island", 1, 1);
  let page = await arrive();
  await page.until(() => offered(page)); await listed(page);
  const exact = (await fetched()).mockRejectedValue(await unreached());
  page.f.startOffer.go();
  expect(await page.until(() => !!now(page).said)).toBe(true);
  expect(now(page)).toMatchObject({ said: "Couldn't reach your account. Check your connection and press again.", go: "Go on with Island", other: "" });
  exact.mockRejectedValue(Error("Missing account revision."));
  page.f.startOffer.go();
  expect(await page.until(() => /just now/.test(now(page).said))).toBe(true);
  expect(page.warned).toEqual([]);
  // With an earlier one here.
  exact.mockRestore();
  await own("Island", 1, 1);
  await elsewhere("Island", 3, 2);
  page = await arrive();
  await page.until(() => offered(page)); await listed(page);
  const away = (await fetched()).mockRejectedValue(await unreached());
  page.f.startOffer.go();
  expect(await page.until(() => !!now(page).said)).toBe(true);
  expect(now(page)).toMatchObject({ go: "Try again", other: "Open that one" });
  expect(now(page).said).toMatch(/^Couldn't get your latest Island\. This device has it as of .+\.$/);
  away.mockRestore();
  page.f.startOffer.other();
  expect(await page.until(() => page.f.strokes === 1), JSON.stringify([page.said, page.warned])).toBe(true);
}, 40_000);

test("one that needs a newer Forge says so, and doesn't send anybody round in circles", async () => {
  await elsewhere("Island", 1, 1);
  const marks = new Map<string, string>(), reload = vi.fn();
  vi.stubGlobal("sessionStorage", { getItem: (k: string) => marks.get(k) ?? null, setItem: (k: string, v: string) => void marks.set(k, v) });
  for (const said of ["Island was made with a newer Forge. Reload this page to open it.", "This page is still the older Forge. Try again in a few minutes. Island is safe in your account."]) {
    const page = await arrive();
    Object.assign(globalThis.location, { reload });
    await page.until(() => offered(page)); await listed(page);
    const exact = (await fetched()).mockRejectedValue(Error("This world needs a newer Forge: world format 99."));
    page.f.startOffer.go();
    expect(await page.until(() => !!now(page).said)).toBe(true);
    expect(now(page)).toMatchObject({ said, go: "Reload", other: "" });
    exact.mockRestore();
    page.f.startOffer.go();
  }
  expect(reload).toHaveBeenCalledTimes(2);
}, 30_000);

test("the words: days, today with its time, and a headset", () => {
  const at = new Date(2026, 11, 24, 21, 4).getTime(), later = new Date(2026, 11, 26, 9).getTime(), base = { name: "Harbor", at, elsewhere: true, inAccount: true };
  expect(offerWords(base, later, "en-GB")).toMatchObject({ said: "", go: "Go on with Harbor", small: "24 December, on another device", other: "", waiting: false });
  expect(offerWords(base, at + 60_000, "en-GB").small).toBe("21:04 today, on another device");
  expect(offerWords({ ...base, elsewhere: false }, later).small).toBe("");
  expect(offerWords({ ...base, step: "newer", inXR: true }, later).said).toBe("Harbor was made with a newer Forge. Reload this page to open it. You'll leave VR.");
  expect(offerWords({ ...base, inAccount: false, step: "still-older" }, later).said).toMatch(/Harbor is safe on this device\.$/);
  expect(openedWords("Island", at, later, "en-GB")).toBe("Island as you left it on another device, 24 December at 21:04.");
  expect(openedWords("Island", at, at, "en-GB")).toBe("Island as you left it on another device, today at 21:04.");
});

/** The tab, which stays the same while they are in their room. */
function tab() {
  const kept = new Map<string, string>();
  vi.stubGlobal("sessionStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
  return kept;
}
/** Draws, and keeps it as the Forge does with every stroke. */
async function draws(page: Page, n: number, guest: boolean) {
  const prefix = guest ? "forge:" : "forge:user:" + signer.pubkey + ":", recipe = strokes(n);
  await page.draw(recipe);
  page.f.prefix = prefix;
  await (await import("../src/day-names.js")).writeDrawing((await import("../src/device.js")).device, prefix, page.root(), JSON.stringify(recipe));
  return recipe;
}
/** What the kit does as "Go to your agents" is pressed, or a door is taken. Every page loads its own code: this is its. */
async function leaves(how: "room" | "door") {
  if (how === "room") (await import("../../../packages/sdk/src/stay.js")).markComingBack();
  await (await import("../../../packages/sdk/src/leaving.js")).sendLastWords();
}

test.each([[true, 300], [false, 300], [false, 5000]])("to their agents and back: the drawing nobody saved is open again by itself (guest: %s, the next stroke takes %s ms more)", async (guest, ms) => {
  const kept = tab(), page = await arrive(guest);
  await page.until(() => !/…$/.test(page.line()));
  const drawn = await draws(page, 3, guest);
  page.f.ready = false;
  setTimeout(() => (page.f.ready = true), ms);
  await leaves("room");
  const back = await arrive(guest);
  expect(await back.until(() => back.root() === page.root())).toBe(true);
  expect(back.f.recipe()).toEqual(drawn);
  // Read once: the next empty map only offers.
  expect(kept.has("forge:back-to")).toBe(false);
  const later = await arrive(guest);
  expect(await later.until(() => offered(later))).toBe(true);
  expect(later.f.recipe()).toBe(empty);
}, 60_000);

test("back to a world that is only in the account: it is fetched and opens", async () => {
  await elsewhere("Island", 1, 1);
  await elsewhere("Harbor", 2, 2);
  const kept = tab(), root = await stateRoot(strokes(1));
  kept.set("forge:back-to", JSON.stringify({ prefix: "forge:user:" + signer.pubkey + ":", root, at: Date.now() / 1000 - 600 }));
  const page = await arrive();
  // Not the newest one: the one they left.
  expect(await page.until(() => page.root() === root)).toBe(true);
}, 60_000);

test("through a door, or too long ago, or somebody else's: the empty map only offers", async () => {
  const kept = tab(), page = await arrive(true);
  await page.until(() => !/…$/.test(page.line()));
  await draws(page, 3, true);
  await leaves("door");
  expect(kept.has("forge:back-to")).toBe(false);
  for (const note of [{ prefix: "forge:", at: Date.now() / 1000 - 3600 }, { prefix: "forge:user:" + "ab".repeat(32) + ":", at: Date.now() / 1000 }]) {
    kept.set("forge:back-to", JSON.stringify({ ...note, root: page.root() }));
    const next = await arrive(true);
    // The door kept the drawing too.
    expect(await next.until(() => offered(next))).toBe(true);
    expect(next.f.recipe()).toBe(empty);
  }
}, 60_000);
