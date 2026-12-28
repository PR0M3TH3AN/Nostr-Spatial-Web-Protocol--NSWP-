import { afterEach, expect, it, vi } from "vitest";
import { finalizeEvent, getPublicKey, prepareForWorld, type Filter, type NostrEvent } from "@nswp/core";
import { checked, thumbnail, type Document } from "../src/library.js";
import { newRecipe, stateRoot } from "../src/voxel/recipe.js";
import { eventRef, publicNote, resolveWorld } from "../src/cloud.js";
import { publicFeed } from "../src/discovery.js";
import { deletedBy, Missing, readFrom, takenDown, TakenDown, TAKEN_MS } from "../src/taken-down.js";
import * as relays from "../../../packages/sdk/src/relay-book.js";

const ada = crypto.getRandomValues(new Uint8Array(32)), stranger = crypto.getRandomValues(new Uint8Array(32)), author = getPublicKey(ada);
const signer = { state: "locked", pubkey: null, guest: false, device: false } as unknown as Parameters<typeof resolveWorld>[1];
afterEach(() => vi.restoreAllMocks());

let seed = 40;
async function world(name = "Island"): Promise<Document> {
  const recipe = checked(newRecipe(++seed));
  return { recipe, info: { name, world: "5".repeat(24), root: await stateRoot(recipe), seed: recipe.seed, count: 0, parent: null, thumb: thumbnail([], recipe), date: 1700000000000 } };
}
const post = async (doc: Document, when: number) => finalizeEvent(prepareForWorld(await publicNote(doc), "https://forge.bitblocks.network", when)!, ada) as NostrEvent;
const deletion = (of: NostrEvent, by = ada) => finalizeEvent({ kind: 5, created_at: of.created_at + 60, content: "", tags: [["e", of.id], ["k", "1"]] }, by) as NostrEvent;
/** Relays that hold these. `silent`: the question about deletions gets no answer. */
function holding(events: NostrEvent[], silent = false) {
  const asked: Filter[] = [];
  vi.spyOn(relays, "askOwn").mockImplementation((async (f: Filter) => {
    asked.push(f);
    if (silent && f.kinds?.includes(5)) return new Promise(() => {});
    const found = events.filter((e) => f.kinds!.includes(e.kind) && (!f.ids || f.ids.includes(e.id)) &&
      Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k[1] && (v as string[]).includes(t[1]!))));
    // As a careless relay: it hands out other people's deletions too.
    return { events: found, own: [], relays: {}, state: found.length ? "found" : "none" };
  }) as unknown as typeof relays.askOwn);
  return asked;
}
const link = (e: NostrEvent) => eventRef(e.id, author, 1);

it("doesn't open a world that its maker took down, also where a relay still has the post or a newer one stands", async () => {
  const doc = await world(), old = await post(doc, 1700000000), newer = await post(await world(), 1700000900);
  holding([old, newer, deletion(old)]);
  for (const latest of [false, true]) {
    const gone = await resolveWorld(link(old), signer, latest).catch((e: unknown) => e);
    expect(gone).toBeInstanceOf(TakenDown);
    expect((gone as TakenDown).post?.id).toBe(old.id);
  }
  expect((await resolveWorld(link(newer), signer)).info.root).not.toBe(doc.info.root);
});
it("still opens it when somebody else asked for the deletion, or the signature is wrong, or it names another post", async () => {
  const doc = await world(), e = await post(doc, 1700000001), other = await post(await world(), 1700000002);
  const forged = { ...deletion(other), tags: [["e", e.id]] };
  holding([e, deletion(e, stranger), { ...deletion(e, stranger), pubkey: author }, forged, deletion(other)]);
  expect((await resolveWorld(link(e), signer)).info).toEqual(doc.info);
  expect(deletedBy([deletion(e, stranger), forged], [e]).size).toBe(0);
  expect([...deletedBy([deletion(e)], [e, other])]).toEqual([e.id]);
});
it("opens without an answer once the limit is over, and asks beside the post, not after it", async () => {
  const doc = await world(), e = await post(doc, 1700000003), asked = holding([e], true), from = performance.now();
  const opening = resolveWorld(link(e), signer);
  expect(asked.map((f) => f.kinds![0])).toEqual([1, 5]);
  expect((await opening).info).toEqual(doc.info);
  const took = performance.now() - from;
  expect(took).toBeGreaterThan(TAKEN_MS - 50);
});
it("skips a newer post that was taken down, and says of a post that no relay has whether it was deleted", async () => {
  const doc = await world(), first = await post(doc, 1700000004), second = await post(await world(), 1700000905), lost = await post(await world(), 1700000006);
  holding([first, second, deletion(second)]);
  expect((await resolveWorld(link(first), signer, true)).info).toEqual(doc.info);
  expect(await resolveWorld(link(lost), signer).catch((e: unknown) => e)).toBeInstanceOf(Missing);
  const later = await post(await world(), 1700000007);
  holding([deletion(later)]);
  const gone = await resolveWorld(link(later), signer).catch((e: unknown) => e);
  expect(gone).toBeInstanceOf(TakenDown);
  expect((gone as TakenDown).post).toBeUndefined();
});
it("leaves it out of the lists with one question for all, and shows an older post of that world that still stands", async () => {
  const a = await world("First"), b = await world("Second"), old = await post(a, 1700000010), now = await post(b, 1700000020);
  const other = await world("Harbor");
  other.info.world = "6".repeat(24);
  const harbor = await post(other, 1700000015), told: string[] = [];
  const asked = holding([old, now, harbor, deletion(now), deletion(harbor, stranger)]);
  const rows = await publicFeed("My posts", author, () => true, (e) => told.push(e.id));
  expect(rows.map((r) => r.name)).toEqual(["Harbor", "First"]);
  expect(told).toEqual([now.id]);
  expect(asked.filter((f) => f.kinds?.includes(5))).toHaveLength(1);
  // What is known isn't asked again.
  expect([...await takenDown([now])]).toEqual([now.id]);
  expect(asked.filter((f) => f.kinds?.includes(5))).toHaveLength(1);
});
it("takes the post kept beside strokes only as it was signed, for the world they belong to", async () => {
  const doc = await world(), e = await post(doc, 1700000030), text = JSON.stringify({ name: "Island", post: e });
  expect(readFrom(doc.info.root, text)?.post.id).toBe(e.id);
  expect(readFrom("a".repeat(64), text)).toBeUndefined();
  expect(readFrom(doc.info.root, JSON.stringify({ name: "Island", post: { ...e, content: "x" } }))).toBeUndefined();
  expect(readFrom(doc.info.root, null)).toBeUndefined();
});
