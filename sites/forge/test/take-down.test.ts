// Taking a published world down, over relays that differ: one deletes, one keeps, one says nothing, one comes back later.
import { beforeEach, expect, test, vi } from "vitest";
import { DEFAULT_RELAYS, getTagValue, type Filter, type NostrEvent } from "@nswp/core";
import { memory } from "./device-memory.js";
import { largeStore } from "./device-large.js";
import { account, aside, net, open, pubkey, signed, signer } from "./worlds-page.js";

const small = memory(), large = largeStore();
vi.stubGlobal("localStorage", small.store);
vi.stubGlobal("IDBKeyRange", large.IDBKeyRange);
vi.stubGlobal("indexedDB", large.indexedDB);
const { newRecipe, normalize, recipeText, stateRoot } = await import("../src/voxel/recipe.js"), { id, thumbnail } = await import("../src/library.js");
const { publicNote } = await import("../src/cloud.js");
const own = "forge:user:" + pubkey + ":", empty = newRecipe(1), site = "https://forge.bitblocks.network";
const doc = async (n: number, name: string, world = id()) => {
  const recipe = normalize({ ...newRecipe(5), edits: Array.from({ length: n }, (_, i) => ({ id: i + 1, op: "dig" as const, pointsMm: [[(i + 1) * 1000, 0, 0]], radiusMm: 1500 })) });
  return { recipe, info: { world, root: await stateRoot(recipe), name, seed: 5, parent: null, date: 1_700_000_000_000 + n, thumb: thumbnail([], recipe), count: n } };
};
type Doc = Awaited<ReturnType<typeof doc>>;
const post = async (d: Doc, at: number) => { const n = await publicNote(d as never); return signed(1, [...n.tags, ["nswp:world", site]], n.content, at); };
function onDevice(...docs: Doc[]) {
  for (const d of docs) small.raw.set(own + d.info.root, recipeText(d.recipe));
  small.raw.set(own + "library", JSON.stringify({ format: "forge-library/1", rows: docs.map((d) => d.info) }));
}
/** `keeps`: takes a deletion and holds on to the post. `few`: hands out so many at a time. `breaks`: so many parts of a world, then nothing. */
type Relay = { posts: Map<string, NostrEvent>; dels: NostrEvent[]; silent?: boolean; keeps?: boolean; few?: number; breaks?: number };
const relays = new Map<string, Relay>(), asks: { kind: number; tags?: string[][] }[] = [];
const at = (i: number) => relays.get(DEFAULT_RELAYS[i]!)!;
const hold = (i: number, ...posts: NostrEvent[]) => { for (const p of posts) at(i).posts.set(p.id, p); };
let answer: (e: NostrEvent) => NostrEvent | null;
beforeEach(() => {
  small.raw.clear(); large.raw.clear(); account.reset(); relays.clear(); asks.length = 0;
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubGlobal("fetch", async () => { throw Error("no network"); });
  answer = (e) => e;
  aside.way = undefined;
  for (const url of DEFAULT_RELAYS) relays.set(url, { posts: new Map(), dels: [] });
  net.ask = (url, f: Filter) => {
    if (!f.kinds?.some((k) => k === 1 || k === 5)) return undefined;
    const r = relays.get(url);
    if (!r || r.silent || (f["#d"] && f.kinds.includes(1) && r.breaks !== undefined && r.breaks-- <= 0)) return "silent";
    const all = [...r.posts.values(), ...r.dels].filter((e) => f.kinds!.includes(e.kind) && (!f.ids || f.ids.includes(e.id)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f.until || e.created_at <= f.until) &&
      (!f["#d"] || f["#d"].includes(getTagValue(e, "d")!)) && (!f["#e"] || e.tags.some((t) => t[0] === "e" && f["#e"]!.includes(t[1]!)))).sort((a, b) => b.created_at - a.created_at);
    return all.slice(0, Math.min(f.limit ?? 500, r.few ?? 500));
  };
  net.send = (url, e) => {
    const r = relays.get(url);
    if (!r || r.silent) return undefined;
    if (e.kind === 1) r.posts.set(e.id, e);
    else { r.dels.push(e); if (!r.keeps) for (const t of e.tags) if (t[0] === "e") r.posts.delete(t[1]!); }
    return "ok";
  };
  net.propose = async (note) => { asks.push(note); return answer(signed(note.kind, [...(note.tags ?? []), ["nswp:world", site]], note.content)); };
});
type Page = Awaited<ReturnType<typeof open>>;
const look = async (page: Page, name: string) => {
  expect(await page.until(() => [0, 1, 2, 3].some((i) => page.label("fg-tile-" + i).startsWith(name + " ·")) && /(?:versions?|Nothing) in your account/.test(page.line()))).toBe(true);
  await page.press("fg-tile-" + [0, 1, 2, 3].find((i) => page.label("fg-tile-" + i).startsWith(name + " ·")));
};
const ask = async (page: Page) => {
  expect(await page.until(() => page.label("fg-down-world"))).toBe(true);
  page.press("fg-down-world");
  expect(await page.until(() => page.label("fg-down-ask") !== "One moment…")).toBe(true);
};
const QUESTION = "Take Island down? The link stops working. Copies others made stay. If something private was in it, treat it as seen.";

test("published twelve times, on relays that hand out few: one question names them all, and every place lets go", async () => {
  const island = await doc(2, "Island"), posts = await Promise.all(Array.from({ length: 12 }, (_, i) => post(island, 1_700_000_000 + i)));
  onDevice(island);
  hold(0, ...posts.slice(0, 5)); hold(1, ...posts); hold(2, posts[11]!);
  at(1).few = 3;
  const page = await open(empty);
  await look(page, "Island");
  await ask(page);
  expect(page.label("fg-down-ask")).toBe(QUESTION);
  // The question, its yes, and only then the way back; how many worlds there are isn't said over it.
  expect(page.all()).toEqual([QUESTION, "Take it down", "Keep it"]);
  expect(page.line()).toBe("");
  await page.press("fg-down-yes");
  expect(asks.length).toBe(1);
  expect(asks[0]!.kind).toBe(5);
  expect(new Set(asks[0]!.tags!.filter((t) => t[0] === "e").map((t) => t[1]))).toEqual(new Set(posts.map((p) => p.id)));
  expect(page.said.at(-1)).toBe("Island is taken down.");
  expect([...relays.values()].every((r) => !r.posts.size)).toBe(true);
  expect(page.label("fg-down-world")).toBe("");
  expect(page.label("fg-down-told")).toBe("");
}, 30_000);

test("one keeps it and one is silent: said as it is, sent again without a question, and gone once the silent one comes back", async () => {
  const island = await doc(2, "Island"), p = await post(island, 1_700_000_000);
  onDevice(island);
  hold(0, p); hold(1, p); hold(2, p);
  at(1).keeps = true;
  let page = await open(empty);
  await look(page, "Island");
  expect(await page.until(() => page.label("fg-down-world"))).toBe(true);
  at(2).silent = true;
  await ask(page);
  await page.press("fg-down-yes");
  expect(page.said.at(-1)).toBe("The link no longer opens Island. 2 places still keep it, so other apps may still show it.");
  // The page is closed and opened again: it still stands at the world, and nobody is asked anything.
  at(2).silent = false;
  page = await open(empty);
  await look(page, "Island");
  expect(await page.until(() => page.label("fg-down-told").includes(" 1 place still keeps it, so"))).toBe(true);
  expect(at(2).posts.size).toBe(0);
  at(1).keeps = false;
  await page.press("fg-down-again");
  expect(page.said.at(-1)).toBe("Island is taken down.");
  expect(page.label("fg-down-told")).toBe("");
  expect(asks.length).toBe(1);
}, 30_000);

test("\"Fine\" ends the line, for good", async () => {
  const island = await doc(2, "Island"), p = await post(island, 1_700_000_000);
  onDevice(island);
  hold(0, p); hold(1, p);
  at(1).keeps = true;
  let page = await open(empty);
  await look(page, "Island");
  await ask(page);
  await page.press("fg-down-yes");
  expect(page.label("fg-down-fine")).toBe("Fine");
  page.press("fg-down-fine");
  expect(page.label("fg-down-told")).toBe("");
  page = await open(empty);
  await look(page, "Island");
  await page.until(() => page.label("fg-down-told"), 600);
  expect(page.label("fg-down-told")).toBe("");
}, 30_000);

test("no at BitLogin, or a deletion that isn't what was asked: nothing is sent", async () => {
  const island = await doc(2, "Island"), p = await post(island, 1_700_000_000);
  onDevice(island);
  hold(0, p);
  const page = await open(empty);
  await look(page, "Island");
  for (const said of [() => null, () => signed(5, [["e", "ab".repeat(32)], ["k", "1"]]), () => signed(5, [["e", p.id], ["e", "ab".repeat(32)]]), () => signed(1, [["e", p.id]])]) {
    answer = said;
    await ask(page);
    await page.press("fg-down-yes");
    expect(page.said.at(-1)).toBe("Nothing was changed. Island is still public.");
    expect(at(0).dels.length + at(1).dels.length).toBe(0);
    expect(page.label("fg-down-ask")).toBe("");
    expect(page.label("fg-details")).toBe("Island");
  }
  expect(small.raw.get(own + "downs")).toBeUndefined();
  expect(page.label("fg-down-world")).toBe("Take it down…");
}, 30_000);

test("nobody reached after the yes: still public, and Try again sends the very same", async () => {
  const island = await doc(2, "Island"), p = await post(island, 1_700_000_000);
  onDevice(island);
  hold(0, p);
  const page = await open(empty);
  await look(page, "Island");
  await ask(page);
  answer = (e) => { for (const r of relays.values()) r.silent = true; return e; };
  await page.press("fg-down-yes");
  expect(page.said.at(-1)).toBe("Island is still public. Nobody could be reached. Check your connection.");
  expect(page.label("fg-down-fine")).toBe("");
  for (const r of relays.values()) r.silent = false;
  await page.press("fg-down-again");
  expect(page.said.at(-1)).toBe("Island is taken down.");
  expect(asks.length).toBe(1);
}, 30_000);

test("the public one is the last copy: it is saved first, and only then can it be taken down", async () => {
  const island = await doc(2, "Island"), harbor = await doc(3, "Harbor", island.info.world), p = await post(island, 1_800_000_000);
  // On this device only something older under the same world.
  onDevice(harbor);
  hold(0, p);
  const page = await open(empty);
  await look(page, "Harbor");
  await ask(page);
  expect(page.label("fg-down-ask")).toBe("This is your last copy. Save it first.");
  expect(page.label("fg-down-yes")).toBe("");
  await page.press("fg-down-save");
  expect(small.raw.get(own + "library")).toContain(island.info.root);
  expect(page.label("fg-down-ask")).toContain("Take Harbor down?");
  expect(page.label("fg-down-yes")).toBe("Take it down");
  expect(asks.length).toBe(0);
}, 30_000);

test("deleting a world that is still public asks about that too, and comes back to its own question", async () => {
  const island = await doc(2, "Island"), p = await post(island, 1_700_000_000);
  onDevice(island);
  hold(0, p);
  const page = await open(empty);
  await look(page, "Island");
  page.press("fg-delete");
  expect(await page.until(() => page.label("fg-delete-ask").endsWith("Island is still public. Take it down too?"))).toBe(true);
  page.press("fg-down-too");
  expect(await page.until(() => page.label("fg-down-yes"))).toBe(true);
  await page.press("fg-down-yes");
  expect(at(0).posts.size).toBe(0);
  expect(page.label("fg-delete-yes")).toBe("Delete " + page.label("fg-details"));
  expect(page.label("fg-delete-ask")).not.toContain("still public");
}, 30_000);

test("from the list of what they published, also when it isn't in My Worlds any more", async () => {
  const island = await doc(2, "Island"), p = await post(island, 1_700_000_000);
  hold(0, p);
  const page = await open(empty);
  expect(await page.until(() => /(?:versions?|Nothing) in your account/.test(page.line()))).toBe(true);
  page.press("fg-browse-mine");
  expect(await page.until(() => page.label("fg-result-0").startsWith("Island"))).toBe(true);
  page.press("fg-result-0");
  expect(page.label("fg-down-listed")).toBe("Take it down…");
  page.press("fg-down-listed");
  expect(await page.until(() => page.label("fg-down-ask") === "This is your last copy. Save it first.")).toBe(true);
  page.press("fg-keep-it");
  expect(await page.until(() => page.label("fg-result-0").startsWith("Island"))).toBe(true);
  page.press("fg-result-0");
  page.press("fg-down-listed");
  expect(await page.until(() => page.label("fg-down-save"))).toBe(true);
  await page.press("fg-down-save");
  await page.press("fg-down-yes");
  expect(page.said.at(-1)).toBe("Island is taken down.");
  expect(at(0).posts.size).toBe(0);
}, 30_000);

test("what is kept of it on the device: told for a week, tried on after \"Fine\", and nothing foreign taken", async () => {
  const { readDowns, withDown, stillTold, stillTried, WEEK_MS } = await import("../src/take-down.js");
  const event = signed(5, [["e", "ab".repeat(32)], ["k", "1"]]), now = 1_800_000_000_000;
  const down = { world: "5".repeat(24), name: "Island", event, ids: ["ab".repeat(32)], wait: ["wss://one.example"], silent: [], at: now, closed: true, took: true };
  expect([stillTold(down, now + 1), stillTold(down, now + WEEK_MS), stillTold({ ...down, fine: true }, now + 1), stillTried({ ...down, fine: true }, now + 1)]).toEqual([true, false, false, true]);
  // Another post turned up: told also after "Fine" and after the week, but not once it was published again on purpose.
  const more = { ...down, fine: true, more: ["ef".repeat(32)] };
  expect([stillTold(more, now + 2 * WEEK_MS), stillTold({ ...more, again: true }, now + 1)]).toEqual([true, false]);
  expect(readDowns(JSON.stringify(withDown([], down)), pubkey)).toEqual([down]);
  // Somebody else's, or changed on the way: not taken.
  expect(readDowns(JSON.stringify([down]), "cd".repeat(32))).toEqual([]);
  expect(readDowns(JSON.stringify([{ ...down, ids: ["cd".repeat(32)] }]), pubkey)).toEqual([]);
  expect(readDowns("{broken", pubkey)).toEqual([]);
});

test("a world with a door stays open, and the row says so", async () => {
  const island = await doc(2, "Island"), p = await post(island, 1_700_000_000);
  onDevice(island);
  hold(0, p);
  vi.doMock("../src/doors.js", async (real) => ({ ...(await real<object>()), currentDoors: async () => [{ slug: "island", name: "Island", world: island.info.world, author: pubkey, root: island.info.root, post: p.id }] }));
  const page = await open(empty);
  await look(page, "Island");
  await ask(page);
  expect(page.label("fg-down-ask")).toBe("This world has a door, and stays open.");
  expect(page.label("fg-down-yes")).toBe("");
  page.press("fg-keep-it");
  expect(page.label("fg-down-door")).toBe("This world has a door, and stays open.");
  expect(page.label("fg-down-world")).toBe("");
  vi.doUnmock("../src/doors.js");
}, 30_000);

test("silent while it was looked for and while it was sent, back later with the same post: it is sent there quietly", async () => {
  const island = await doc(2, "Island"), p = await post(island, 1_700_000_000);
  onDevice(island);
  hold(0, p); hold(2, p);
  at(2).silent = true;
  let page = await open(empty);
  await look(page, "Island");
  await ask(page);
  await page.press("fg-down-yes");
  expect(page.said.at(-1)).toBe("Island is taken down.");
  expect(page.label("fg-down-told")).toBe("");
  at(2).silent = false;
  page = await open(empty);
  await look(page, "Island");
  expect(await page.until(() => !at(2).posts.size)).toBe(true);
  expect(at(2).dels.length).toBe(1);
  expect(asks.length).toBe(1);
  expect(await page.until(() => page.label("fg-down-told") || page.label("fg-down-more"), 500)).toBe(false);
  // Nothing is left to try: the next visit sends nothing.
  page = await open(empty);
  await look(page, "Island");
  await page.until(() => false, 500);
  expect(at(2).dels.length).toBe(1);
}, 30_000);

test("silent both times, back later with one nobody knew: public again, and only another yes takes that one down", async () => {
  const island = await doc(2, "Island"), first = await post(island, 1_700_000_000), p = await post(island, 1_700_000_100);
  onDevice(island);
  hold(0, p); hold(2, first, p);
  at(2).silent = true;
  let page = await open(empty);
  await look(page, "Island");
  await ask(page);
  await page.press("fg-down-yes");
  expect(page.said.at(-1)).toBe("Island is taken down.");
  at(2).silent = false;
  page = await open(empty);
  await look(page, "Island");
  expect(await page.until(() => page.label("fg-down-told"))).toBe(true);
  expect(page.label("fg-down-told")).toBe("An earlier version of Island is still public.");
  expect([page.label("fg-down-more"), page.label("fg-down-again"), page.label("fg-down-fine"), page.label("fg-down-world")]).toEqual(["Take it down…", "", "", ""]);
  expect([...at(2).posts.keys()]).toEqual([first.id]);
  expect(asks.length).toBe(1);
  // Silent once more just then: said so, and not that it is gone.
  at(2).silent = true;
  page.press("fg-down-more");
  expect(await page.until(() => page.label("fg-down-ask") !== "One moment…")).toBe(true);
  expect(page.label("fg-down-ask")).toBe("An earlier version of Island is still public. The place that keeps it isn't answering. Try again later.");
  expect(page.label("fg-down-yes")).toBe("");
  at(2).silent = false;
  await page.press("fg-down-look");
  expect(page.label("fg-down-ask")).toBe(QUESTION);
  await page.press("fg-down-yes");
  expect(asks[1]!.tags!.filter((t) => t[0] === "e").map((t) => t[1])).toEqual([first.id]);
  expect(at(2).posts.size).toBe(0);
  expect(page.said.at(-1)).toBe("Island is taken down.");
  expect([page.label("fg-down-told"), page.label("fg-down-world")]).toEqual(["", ""]);
}, 30_000);

test("breaks off after the first part, back later with an older one nobody knew: it is asked for the whole world until it has answered to the end", async () => {
  const island = await doc(2, "Island"), first = await post(island, 1_700_000_000), p = await post(island, 1_700_000_100);
  onDevice(island);
  hold(0, p); hold(2, first, p);
  at(2).silent = true;
  // Silent while it was looked for. By the time it is sent it answers, holds on to the post and gives one part at a time.
  answer = (e) => { Object.assign(at(2), { silent: false, keeps: true, few: 1, breaks: 1 }); return e; };
  let page = await open(empty);
  await look(page, "Island");
  await ask(page);
  await page.press("fg-down-yes");
  expect(page.said.at(-1)).toBe("The link no longer opens Island. 1 place still keeps it, so other apps may still show it.");
  // It breaks off at once the next time: what it was known to keep, it still keeps.
  at(2).breaks = 0;
  page = await open(empty);
  await look(page, "Island");
  await page.until(() => at(2).dels.length === 2);
  await page.until(() => false, 500);
  expect(page.label("fg-down-told")).toMatch(/1 place still keeps it/);
  Object.assign(at(2), { keeps: false, few: undefined, breaks: undefined });
  page = await open(empty);
  await look(page, "Island");
  expect(await page.until(() => page.label("fg-down-told") === "An earlier version of Island is still public."), page.label("fg-down-told")).toBe(true);
  expect([...at(2).posts.keys()]).toEqual([first.id]);
  expect(asks.length).toBe(1);
}, 30_000);

test("more than twenty in a headset, answered inside VR: said before anything is asked", async () => {
  const island = await doc(2, "Island"), posts = await Promise.all(Array.from({ length: 21 }, (_, i) => post(island, 1_700_000_000 + i)));
  onDevice(island);
  hold(0, ...posts);
  const page = await open(empty);
  page.f.inXR = true;
  signer.vr = ["post"];
  await look(page, "Island");
  await ask(page);
  expect([page.label("fg-down-ask"), page.label("fg-down-yes")]).toEqual(["Take it down on a phone or computer.", ""]);
  // Out of VR for BitLogin's own page there is no such limit.
  signer.vr = [];
  expect(page.label("fg-down-ask")).toBe(QUESTION);
  await page.press("fg-down-yes");
  expect(asks[0]!.tags!.filter((t) => t[0] === "e").length).toBe(21);
}, 30_000);

test("a window that opens only at the second press: the yes given there counts", async () => {
  const island = await doc(2, "Island"), p = await post(island, 1_700_000_000);
  onDevice(island);
  hold(0, p);
  let again: (() => unknown) | undefined;
  aside.way = (_c, put) => { again = put; return put(); };
  answer = () => null;
  const page = await open(empty);
  await look(page, "Island");
  await ask(page);
  await page.press("fg-down-yes");
  expect(page.said.at(-1)).toBe("Nothing was changed. Island is still public.");
  // The kit's "Open BitLogin" on the flat page, pressed afterwards.
  answer = (e) => e;
  again!();
  expect(await page.until(() => page.said.at(-1) === "Island is taken down.")).toBe(true);
  expect(at(0).posts.size).toBe(0);
}, 30_000);

test("before it is published again it says that there will be a new link, and before that it doesn't", async () => {
  const island = await doc(2, "Island"), p = await post(island, 1_700_000_000);
  onDevice(island);
  hold(0, p); hold(1, p);
  at(1).keeps = true;
  const page = await open(island.recipe);
  await page.openWorld("Island");
  expect(await page.until(() => page.root() === island.info.root && page.label("fg-share"))).toBe(true);
  await page.press("fg-share");
  expect(page.label("fg-new-link")).toBe("");
  page.press("fg-back");
  expect(await page.until(() => page.label("fg-tile-0").startsWith("Island"))).toBe(true);
  await page.press("fg-tile-0");
  await ask(page);
  await page.press("fg-down-yes");
  page.press("fg-back");
  await page.press("fg-share");
  expect(page.label("fg-new-link")).toBe("You get a new link. The old one stays closed, so send the new one.");
}, 30_000);
