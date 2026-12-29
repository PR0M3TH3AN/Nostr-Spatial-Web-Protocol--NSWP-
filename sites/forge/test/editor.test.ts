import {lantern} from "../src/studio-model.js";
import {expect, it } from "vitest";
import { Group, Vector3 } from "three";
import {
  finalizeEvent,
  getConversationKey,
  getPublicKey,
  getTagValue,
  openSave,
  saveAddress,
  sealSave,
  prepareForWorld,
  type Filter,
  type NostrEvent,
} from "@nswp/core";
import { Cloud, eventRef, headRef, pointer, openPost, publicNote, storageSize, share } from "../src/cloud.js";
import { checked, deleted, deleteQuestion, lookedWords, fileOf, fromFile, indexSlot, Library, living, id, packIndex, thumbnail, writeList, type Document } from "../src/library.js";
import { Overview } from "../src/overview.js";
import { newRecipe, stateRoot } from "../src/voxel/recipe.js";
import { footprint, layout, pieces, studio } from "../src/voxel/studio.js";

const origin = "https://forge.bitblocks.network";
function device(key: Uint8Array) {
  const pubkey = getPublicKey(key),
    conversationKey = getConversationKey(key, pubkey);
  const options = { conversationKey, world: origin, pubkey };
  const store = new Map<string, string>();
  return {
    library: new Library({ getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }, pubkey),
    signer: {
      state: "unlocked" as const,
      pubkey,
      guest: false,
      device: false,
      find: async (slot: string) => saveAddress(conversationKey, origin, slot),
      save: async (slot: string, data: string) => finalizeEvent(sealSave({ ...options, slot, data, now: ++clock })!, key),
      open: async (e: NostrEvent) => openSave(e, options),
      sign: async () => null,
    },
  };
}
let clock = 1800000000;
function relays() {
  const db = new Map<string, NostrEvent>();
  const status = (urls: string[], s: string) => ({ relays: Object.fromEntries(urls.map((u) => [u, s])) });
  return {
    db,
    query: async (urls: string[], filter: Filter | Filter[]) => {
      const f = Array.isArray(filter) ? filter[0] : filter;
      return {
        ...status(urls, "eose"),
        events: [...db.values()].filter(
          (e) =>
            (!f.kinds || f.kinds.includes(e.kind)) &&
            (!f.authors || f.authors.includes(e.pubkey)) &&
            (!f.ids || f.ids.includes(e.id)) &&
            (!f["#d"] || f["#d"].includes(getTagValue(e, "d")!)),
        ),
      };
    },
    publish: async (urls: string[], e: NostrEvent) => {
      db.set(getTagValue(e, "d")!, e);
      return status(urls, "ok");
    },
  };
}
it("syncs an encrypted lantern across devices and refuses a stale writer",async()=>{
  const key=crypto.getRandomValues(new Uint8Array(32)),net=relays();
  const quest=new Cloud(device(key).signer,net.query,net.publish);
  const laptop=new Cloud(device(key).signer,net.query,net.publish);
  const other=new Cloud(device(crypto.getRandomValues(new Uint8Array(32))).signer,net.query,net.publish);
  const model=lantern(),first=await quest.studioSave(model,null);
  expect(await laptop.studioRead()).toEqual(first);
  expect(await other.studioRead()).toBeNull();
  expect(await quest.index()).toEqual([]);
  expect([...net.db.values()].every(e=>!e.content.includes("Chimney"))).toBe(true);
  model.parts[0].finish="Porcelain";
  const next=await laptop.studioSave(model,first.id);
  expect(next.hash).not.toBe(first.hash);
  await expect(quest.studioSave(lantern(),first.id)).rejects.toThrow(/Another draft/);
  expect(await quest.studioRead()).toEqual(next);
  // A name alone is saved too, sealed like the rest, and the same draft again is not.
  const named=await laptop.studioSave(model,next.id,"Reading lamp");
  expect([named.hash,named.name,named.id===next.id]).toEqual([next.hash,"Reading lamp",false]);
  expect(await quest.studioRead()).toEqual(named);
  expect([...net.db.values()].every(e=>!e.content.includes("Reading lamp"))).toBe(true);
  expect((await quest.studioSave(model,named.id,"Reading lamp")).id).toBe(named.id);
});
async function doc(seed = 1, previous?: Document): Promise<Document> {
  const recipe = newRecipe(seed);
  const s = (recipe.studio = studio());
  s.blocks.push(footprint("room", [-2, 4, -2], [2, 4, 2], 500, 3000, 200, "orange"));
  s.lights.push({ x: 0, y: 5000, z: 0, color: 0xffaa44, range: 7000, power: 30 });
  return {
    recipe,
    info: {
      world: previous?.info.world ?? id(),
      root: await stateRoot(recipe),
      name: "Private workshop",
      seed,
      parent: previous?.info.root ?? null,
      date: ++clock * 1000,
      thumb: thumbnail([]),
      count: 0,
    },
  };
}
it("opens an encrypted, editable Quest scene on a clean laptop and preserves pinned and latest versions", async () => {
  const key = crypto.getRandomValues(new Uint8Array(32));
  const quest = device(key),
    laptop = device(key),
    net = relays();
  const a = new Cloud(quest.signer, net.query, net.publish),
    b = new Cloud(laptop.signer, net.query, net.publish);
  const first = await doc();
  quest.library.put(first.info, first.recipe);
  const rows = await a.save(first, []);
  expect(laptop.library.list()).toEqual([]);
  expect(await b.index()).toEqual(rows);
  const row = rows[0];
  expect(pointer(eventRef(row.event!, quest.signer.pubkey)).data).toMatchObject({ id: row.event });
  expect(pointer(headRef(row.address!, quest.signer.pubkey)).data).toMatchObject({ identifier: row.address });
  expect(JSON.stringify([...net.db.values()])).not.toContain(first.info.name);
  const second = await doc(2, first);
  await b.save(second, rows);
  expect(await a.exact(row.event!)).toEqual(first);
  expect(await a.latest(row.address!)).toEqual(second);
  await expect(a.save(await doc(3, first), rows)).rejects.toThrow(/device|version/);
  const other = new Cloud(device(crypto.getRandomValues(new Uint8Array(32))).signer, net.query, net.publish);
  expect(await other.index()).toEqual([]);
  await expect(other.exact(row.event!)).rejects.toThrow();
  const e = [...net.db.values()].find((e) => e.id === row.event)!;
  net.db.set(getTagValue(e, "d")!, { ...e, content: "tampered" });
  await expect(a.exact(row.event!)).rejects.toThrow();
});
it("finds the list of worlds on a new browser though half of the owner's relays are slow, and keeps it whole", async () => {
  const key = crypto.getRandomValues(new Uint8Array(32)), net = relays(), at = (n: number) => `wss://relay-${n}.example.com`;
  const before = await new Cloud(device(key).signer, net.query, net.publish).save(await doc(), []);
  const mine = finalizeEvent({ kind: 10002, created_at: ++clock, content: "", tags: [1, 2, 3, 4, 5, 6].map((n) => ["r", at(n)]) }, key);
  // The first three never got the saves and say so. The last three have them, and are too slow the first time they are asked.
  const asked = new Map<string, number>(), put = new Set<string>();
  const query = async (urls: string[], filter: Filter | Filter[]) => {
    const f = Array.isArray(filter) ? filter[0] : filter, all = (await net.query(urls, filter)).events;
    if (f.kinds?.includes(10002)) return { relays: Object.fromEntries(urls.map((u) => [u, "eose"])), events: [mine] };
    const say = (u: string) => {
      const k = u + JSON.stringify(f), n = (asked.get(k) ?? 0) + 1;
      asked.set(k, n);
      return ![4, 5, 6].some((r) => u.startsWith(at(r))) || n > 1 ? "eose" : "timeout";
    };
    const said = urls.map((u) => [u, say(u)]);
    return { relays: Object.fromEntries(said), events: said.some(([u, w]) => w === "eose" && (put.has(u) || [4, 5, 6].some((r) => u.startsWith(at(r))))) ? all : [] };
  };
  const clean = new Cloud(device(key).signer, query, async (urls, e) => { for (const u of urls) put.add(u); return net.publish(urls, e); });
  expect(await clean.index()).toEqual(before);
  const after = await clean.save(await doc(9), []);
  expect(after.map((r) => r.world)).toEqual(expect.arrayContaining(before.map((r) => r.world)));
  expect(after).toHaveLength(2);
});
it("deletes a world everywhere, keeps it deleted, and brings it back with its history", async () => {
  const key = crypto.getRandomValues(new Uint8Array(32)), net = relays();
  const a = new Cloud(device(key).signer, net.query, net.publish), b = new Cloud(device(key).signer, net.query, net.publish);
  const first = await doc(), second = await doc(2, first), other = await doc(3);
  await a.save(first, []);
  await a.save(second, []);
  const both = await a.save(other, []);
  expect(both).toHaveLength(3);
  const left = await a.remove(first.info.world, both);
  expect(left.map((r) => r.world)).toEqual([other.info.world]);
  expect(a.marks).toMatchObject([{ world: first.info.world, name: first.info.name }]);
  // Another device that still has the old list saves something else: the deleted world stays away.
  const later = await b.save(await doc(4), both);
  expect(later.some((r) => r.world === first.info.world)).toBe(false);
  expect(later).toHaveLength(2);
  // The look does not take it for a lost one.
  expect((await b.lookForMissing()).found).toEqual([]);
  const back = await b.restore(first.info.world);
  expect(back.filter((r) => r.world === first.info.world).map((r) => r.root)).toEqual([second.info.root, first.info.root]);
  expect(back).toHaveLength(4);
  expect(await a.index()).toEqual(back);
  expect(await a.latest(back.find((r) => r.root === second.info.root)!.address!)).toMatchObject({ recipe: second.recipe });
  // Deleted here while it is open there: saving it there keeps it.
  await a.remove(first.info.world, back);
  const kept = await b.save(await doc(5, second), back);
  expect(kept.some((r) => r.world === first.info.world && r.seed === 5)).toBe(true);
  await expect(a.remove(id(), kept)).rejects.toThrow(/isn't in your account/);
});
it("finds the worlds a short list has lost, and a newest version it never got", async () => {
  const key = crypto.getRandomValues(new Uint8Array(32)), net = relays(), mine = device(key).signer;
  // A relay hands over no more than it was asked for, the newest first.
  const query = async (urls: string[], filter: Filter | Filter[]) => {
    const f = Array.isArray(filter) ? filter[0] : filter, got = await net.query(urls, filter);
    const events = got.events.filter((e) => f.until === undefined || e.created_at <= f.until).sort((x, y) => y.created_at - x.created_at);
    return { ...got, events: events.slice(0, f.limit) };
  };
  const cloud = new Cloud(mine, query, net.publish), at = await cloud["address"](indexSlot);
  const lost = await doc(1), lostToo = await doc(2), known = await doc(3), gone = await doc(4);
  for (const d of [lost, lostToo, known, gone]) await cloud.save(d, []);
  await cloud.remove(gone.info.world, []);
  // Enough of other things that one page doesn't hold them all, and a save too big and one not Forge's.
  for (let n = 0; n < 120; n++) await net.publish(["r"], await mine.save("other-" + n, n % 2 ? "x".repeat(3000) : "small"));
  const newer = await doc(6, known), before = net.db.get(at)!;
  await cloud.save(newer, []);
  net.db.set(at, before);
  const short = (await cloud.index()).filter((r) => r.world === known.info.world);
  await cloud["put"](indexSlot, await packIndex(short));
  expect(await cloud.index()).toHaveLength(1);
  const told: number[] = [], got = await cloud.lookForMissing((n) => told.push(n));
  expect(got).toMatchObject({ broken: 0, sure: true });
  expect(got.found.map((r) => r.root).sort()).toEqual([lost.info.root, lostToo.info.root, newer.info.root].sort());
  expect(told.at(-1)).toBeGreaterThan(120);
  expect((await cloud.index()).find((r) => r.world === known.info.world)?.root).toBe(newer.info.root);
  expect((await cloud.lookForMissing()).found).toEqual([]);
  // A world with a part missing is counted and left out; relays that don't answer are not taken for a no.
  await cloud["put"](indexSlot, await packIndex([]));
  const e = got.found.find((r) => r.root === lost.info.root)!.event;
  for (const [d, x] of net.db) if (x.id === e) net.db.delete(d);
  expect(await cloud.lookForMissing()).toMatchObject({ broken: 1 });
  const deaf = new Cloud(mine, async (urls, f) => {
    const got = await query(urls, f);
    return (Array.isArray(f) ? f[0] : f)["#d"] ? got : { events: [], relays: Object.fromEntries(urls.map((u) => [u, "timeout"])) };
  }, net.publish);
  expect(await deaf.lookForMissing()).toMatchObject({ found: [], sure: false });
});
it("only adds when it looks: an older save never takes a newer one's place, and a stop keeps what was found", async () => {
  const key = crypto.getRandomValues(new Uint8Array(32)), net = relays(), mine = device(key).signer;
  const cloud = new Cloud(mine, net.query, net.publish);
  const first = await doc(1), second = await doc(2, first), third = await doc(3, second), other = await doc(4);
  await cloud.save(first, []);
  await cloud.save(second, []);
  const world = (await cloud.index())[0].address!, older = net.db.get(world)!;
  const all = await cloud.save(third, []);
  // The relays still hand out the world's second save, and the list knows the first and the third.
  net.db.set(world, older);
  await cloud["put"](indexSlot, await packIndex(all.filter((r) => r.root !== second.info.root)));
  const got = await cloud.lookForMissing();
  expect(got.found.map((r) => r.root)).toEqual([second.info.root]);
  expect(got.rows[0].root).toBe(third.info.root);
  expect((await cloud.index()).map((r) => r.root).sort()).toEqual([first, second, third].map((d) => d.info.root).sort());
  expect((await cloud.index())[0].root).toBe(third.info.root);
  // Two worlds lost; stopped once one is found.
  await cloud.save(other, []);
  const more = await doc(5);
  await cloud.save(more, []);
  await cloud["put"](indexSlot, await packIndex([]));
  let found = 0;
  const part = await cloud.lookForMissing((_, n) => (found = n), () => found > 0);
  expect(part).toMatchObject({ stopped: true, sure: false });
  expect(part.found).toHaveLength(1);
  expect(await cloud.index()).toHaveLength(1);
  // The rest comes with the next look.
  expect((await cloud.lookForMissing()).found.length).toBeGreaterThan(0);
  expect(new Set((await cloud.index()).map((r) => r.world)).size).toBe(3);
});
it("calls nothing missing only when the owner's own relays answered, and writes nothing otherwise", async () => {
  const mine = device(crypto.getRandomValues(new Uint8Array(32))).signer, net = relays();
  const cloud = new Cloud(mine, net.query, net.publish);
  await cloud.save(await doc(1), []);
  const own = ["wss://mine-1.example", "wss://mine-2.example", "wss://mine-3.example"];
  let silent = 2, wrote = 0;
  const careful = new Cloud(mine, async (urls, f) => {
    const got = await net.query(urls, f);
    // The look asks by date and not by address.
    if ((Array.isArray(f) ? f[0] : f)["#d"]) return got;
    return { ...got, relays: Object.fromEntries(urls.map((u) => [u, own.indexOf(u) >= 0 && own.indexOf(u) < silent ? "timeout" : "eose"])) };
  }, (async (...a: Parameters<typeof net.publish>) => { wrote++; return net.publish(...a); }) as typeof net.publish);
  const index = careful.index.bind(careful);
  careful.index = async () => { const rows = await index(); careful["own"] = own; return rows; };
  expect(await careful.lookForMissing()).toMatchObject({ found: [], sure: false });
  silent = 1;
  expect(await careful.lookForMissing()).toMatchObject({ found: [], sure: true });
  expect(wrote).toBe(0);
});
it("goes on from where a look ended, to a lost world beyond the first stretch", async () => {
  const key = crypto.getRandomValues(new Uint8Array(32)), net = relays(), mine = device(key).signer;
  const asked: { until?: number; urls: string[] }[] = [];
  const cloud = new Cloud(mine, async (urls, filter) => {
    const f = Array.isArray(filter) ? filter[0] : filter, got = await net.query(urls, filter);
    if (f.kinds?.[0] === 37304 && !f["#d"] && !f.ids) asked.push({ until: f.until, urls });
    return { ...got, events: got.events.filter((e) => f.until === undefined || e.created_at <= f.until).sort((x, y) => y.created_at - x.created_at).slice(0, f.limit) };
  }, net.publish);
  // The lost world is the oldest of all, below more saves than two pages hold.
  const lost = await doc(1);
  await cloud.save(lost, []);
  for (let n = 0; n < 130; n++) await net.publish(["r"], await mine.save("other-" + n, "small"));
  await cloud["put"](indexSlot, await packIndex([]));
  cloud.stretch = 2;
  const first = await cloud.lookForMissing();
  expect(first).toMatchObject({ found: [], sure: false, stopped: false, own: false });
  expect(first.read).toBeLessThan(130);
  expect(lookedWords(first)).toBe("Looked at your newest " + first.read + " saves. Nothing missing so far. Keep looking goes on from here.");
  const before = asked.length, second = await cloud.lookForMissing(undefined, undefined, first.next);
  expect(asked[before].until).toBeLessThan(Math.max(...[...net.db.values()].map((e) => e.created_at)));
  expect(second.found.map((r) => r.root)).toEqual([lost.info.root]);
  expect((await cloud.index()).map((r) => r.root)).toEqual([lost.info.root]);
  expect(second.read).toBeGreaterThan(130);
});
it("asks the owner's own relays first, and the usual ones when some are silent or the owner goes on", async () => {
  const mine = device(crypto.getRandomValues(new Uint8Array(32))).signer, net = relays();
  await new Cloud(mine, net.query, net.publish).save(await doc(1), []);
  const own = ["wss://mine-1.example", "wss://mine-2.example", "wss://mine-3.example"], asked = new Set<string>();
  let silent = "", waits = 0;
  const cloud = new Cloud(mine, async (urls, f) => {
    const got = await net.query(urls, f), one = Array.isArray(f) ? f[0] : f;
    if (one["#d"] || one.ids || one.kinds?.[0] !== 37304) return got;
    urls.forEach((u) => asked.add(u));
    if (urls.includes(silent)) waits++;
    return { events: got.events.filter((e) => one.until === undefined || e.created_at <= one.until), relays: Object.fromEntries(urls.map((u) => [u, u === silent ? "timeout" : "eose"])) };
  }, net.publish);
  const index = cloud.index.bind(cloud);
  cloud.index = async () => { const rows = await index(); cloud["own"] = own; return rows; };
  const mineOnly = await cloud.lookForMissing();
  expect([...asked]).toEqual(own);
  expect(mineOnly).toMatchObject({ sure: true, own: true });
  expect(lookedWords(mineOnly)).toMatch(/^Nothing is missing on your own relays\. \d+ saves read\. Keep looking asks Forge's usual relays too\.$/);
  const rest = await cloud.lookForMissing(undefined, undefined, mineOnly.next);
  expect(asked.size).toBeGreaterThan(own.length);
  expect(rest).toMatchObject({ sure: true, own: false, next: undefined });
  expect(lookedWords(rest)).toMatch(/^Nothing is missing\. /);
  asked.clear();
  silent = own[0];
  expect(await cloud.lookForMissing()).toMatchObject({ sure: true, own: false, next: undefined });
  expect(waits).toBe(1);
  expect(asked.size).toBeGreaterThan(own.length);
});
it("says before a deletion what becomes of the door and the copies", () => {
  expect(deleteQuestion("Mill", true, "Old mill")).toBe("Delete Mill? It leaves My Worlds on all your devices. You can bring it back for 30 days. Its public door “Old mill” stays open to visitors.");
  expect(deleteQuestion("Mill", true, null)).toBe("Delete Mill? It leaves My Worlds on all your devices. You can bring it back for 30 days.");
  expect(deleteQuestion("Mill", true)).toMatch(/If it has a public door, that stays open/);
  expect(deleteQuestion("Mill", false)).toBe("Delete Mill? It's only on this device. You can bring it back from Deleted worlds, as long as this browser keeps its data.");
});
it("keeps deletions beside the device's list, for older Forges too", async () => {
  const mine = device(crypto.getRandomValues(new Uint8Array(32))).library, one = await doc(1), two = await doc(2);
  await mine.put(one.info, one.recipe);
  await mine.put(two.info, two.recipe);
  await mine.mark({ world: one.info.world, at: one.info.date, name: one.info.name });
  expect(living(mine.list(), mine.marks()).map((r) => r.world)).toEqual([two.info.world]);
  expect(deleted(mine.list(), mine.marks()).map((m) => m.name)).toEqual([one.info.name]);
  await mine.put({ ...two.info, name: "Again" });
  expect(mine.marks()).toHaveLength(1);
  // An older Forge reads the same rows from it.
  expect(JSON.parse(writeList(mine.list(), mine.marks()))).toMatchObject({ format: "forge-library/1", rows: [{}, {}] });
  await mine.mark({ world: one.info.world, at: one.info.date + 1, name: null });
  expect(living(mine.list(), mine.marks())).toHaveLength(2);
  expect(await mine.get(one.info)).toEqual(one);
  // Full: the deleted world makes room, the others stay.
  await mine.mark({ world: one.info.world, at: one.info.date + 2, name: "One" });
  for (let n = 0; n < 510; n++) await mine.put({ ...two.info, root: n.toString(16).padStart(64, "0") });
  await mine.put({ ...two.info, root: "f".repeat(64) });
  expect(mine.list()).toHaveLength(512);
  expect(mine.list().some((r) => r.world === one.info.world)).toBe(false);
  expect(() => mine.put({ ...two.info, root: "e".repeat(64) })).toThrow(/full/);
});
it("never clears a version that is nowhere else to make room, and those of a deleted world last", async () => {
  const mine = device(crypto.getRandomValues(new Uint8Array(32))).library, aside = await doc(1), gone = await doc(2), hash = (n: number) => n.toString(16).padStart(64, "0");
  // The oldest of all, and never sent.
  await mine.put({ ...aside.info, date: 1 }, aside.recipe);
  await mine.put({ ...gone.info, date: 2 }, gone.recipe);
  for (let n = 0; n < 505; n++) await mine.put({ ...aside.info, root: hash(n), event: hash(n + 1000), date: 1000 + n });
  for (let n = 0; n < 5; n++) await mine.put({ ...gone.info, root: hash(n + 2000), event: hash(n + 3000), date: 2000 + n });
  await mine.mark({ world: gone.info.world, at: 9000, name: "Dunes" });
  const has = (root: string) => mine.list().some((r) => r.root === root);
  for (let n = 0; n < 5; n++) await mine.put({ ...aside.info, root: hash(n + 4000), date: 9000 + n });
  expect([mine.list().length, has(aside.info.root), has(gone.info.root)]).toEqual([512, true, true]);
  await mine.put({ ...aside.info, root: hash(5000), date: 9500 });
  expect([mine.list().length, has(aside.info.root), has(gone.info.root)]).toEqual([512, true, false]);
  expect(() => mine.put({ ...aside.info, root: hash(5001), date: 9600 })).toThrow(/full/);
  expect((await mine.get({ ...aside.info, date: 1 }))?.recipe).toEqual(aside.recipe);
});
it("refuses readback loss, locked devices, altered files and oversized layouts", async () => {
  const { signer } = device(crypto.getRandomValues(new Uint8Array(32)));
  const net = relays();
  const data = await doc();
  const lost = new Cloud(signer, net.query, async (urls) => ({ relays: Object.fromEntries(urls.map((u) => [u, "ok"])) }));
  lost.waits = [0, 1, 1];
  await expect(lost.save(data, [])).rejects.toThrow(/haven't shown/);
  expect(() => new Cloud({ ...signer, device: true })).toThrow();
  expect(() => new Cloud({ ...signer, guest: true })).toThrow();
  data.recipe.studio!.sky = 0;
  await expect(fromFile(fileOf(data))).rejects.toThrow(/hash/);
  data.recipe.studio!.lights = Array(24).fill(data.recipe.studio!.lights[0]);
  expect(checked(data.recipe).studio!.lights).toHaveLength(24);
  data.recipe.studio!.lights.push(data.recipe.studio!.lights[0]);
  expect(() => checked(data.recipe)).toThrow();
});
it("validates shared posts against actual signer policy and the Forge origin", async () => {
  const data = await doc(),
    key = crypto.getRandomValues(new Uint8Array(32));
  data.info.name = "🌋 Café";
  const post = await publicNote(data);
  expect(post.content).toContain("#forge");
  expect(post.tags).toContainEqual(["t", "forge"]);
  const signed = finalizeEvent(prepareForWorld(post, origin, ++clock)!, key);
  const size = await storageSize(data);
  expect(size.message).toBe(new TextEncoder().encode(JSON.stringify(["EVENT", signed])).length);
  expect(size.parts).toBe(1);
  expect(await openPost(signed)).toEqual(data);
  await expect(openPost(finalizeEvent(prepareForWorld(post, "https://elsewhere.test", ++clock)!, key))).rejects.toThrow();
  await expect(openPost({ ...signed, content: "changed" })).rejects.toThrow();
});
it("pins the grabbed midpoint through scale, yaw, single-hand release and clamping", () => {
  const model = new Group(),
    view = new Overview(model);
  const a = new Vector3(1, 2, 3),
    b = new Vector3(2, 2, 3);
  model.scale.setScalar(0.05);
  view.grab(a, b);
  const anchor = model.worldToLocal(a.clone().lerp(b, 0.5));
  b.set(1, 2, 5);
  view.grab(a, b);
  expect(model.scale.x).toBeCloseTo(0.1);
  expect(model.localToWorld(anchor.clone()).distanceTo(a.clone().lerp(b, 0.5))).toBeLessThan(0.00001);
  b.z = 100;
  view.grab(a, b);
  // Hands can bring the world up to its full size, and no further.
  expect(model.scale.x).toBe(1);
  const p = model.position.clone();
  view.grab(a, null);
  expect(model.position).toEqual(p);
  view.exit(4);
  expect(model.scale.x).toBe(1);
});
it("snaps the wall, splits the entrance and rejects out-of-map brushes", async () => {
  const wall = footprint("wall", [0, 4, 0], [3.4, 4, 1.1], 500, 3000, 200, "gray");
  expect(wall).toMatchObject({ w: 3500, d: 200, z: -100 });
  const s = (await doc()).recipe.studio!;
  const parts = pieces(s.blocks[0]);
  expect(parts).toHaveLength(7);
  expect(parts[5].x - parts[4].x - parts[4].w).toBe(1500);
  s.blocks[0].x = 31500;
  expect(() => layout(s)).toThrow();
});

it("assembles multi-slot saves and fails safely with a missing chunk", async () => {
  const net = relays();
  const { signer } = device(crypto.getRandomValues(new Uint8Array(32)));
  const cloud = new Cloud(signer, net.query, net.publish);
  const data = await doc();
  // Many compact strokes, each with individual points near its centre.
  let value = 41;
  const random = () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value % 1000;
  };
  for (let i = 0; i < 80; i++) {
    data.recipe.edits.push({
      op: "dig",
      id: i + 1,
      radiusMm: 250,
      pointsMm: Array.from({ length: 50 }, () => [random(), 4000 + random(), random()]),
    });
  }
  data.info.root = await stateRoot(data.recipe);
  data.info.count = data.recipe.edits.length;
  const size = await storageSize(data);
  expect(size.message).toBeNull();
  expect(size.parts).toBeGreaterThan(1);
  await expect(publicNote(data)).rejects.toThrow(/Too large/);
  const [row] = await cloud.save(data, []);
  expect(net.db.size).toBe(size.parts! + 2);
  expect(net.db.size).toBeGreaterThan(3);
  expect((await cloud.exact(row.event!)).info.root).toBe(data.info.root);
  net.db.delete(net.db.keys().next().value!);
  await expect(cloud.exact(row.event!)).rejects.toThrow(/missing/);
});

it("draws every kind of ground a hair further off, so a floor laid level with it is whole, and nothing else", async () => {
  const { Mesh, MeshBasicMaterial, Scene } = await import("three");
  const { Blockout } = await import("../src/blockout.js");
  const scene = new Scene(), model = new Group(), b = new Blockout(scene, model, new MeshBasicMaterial());
  const s = (await doc()).recipe.studio!, grounds = new Set<unknown>();
  s.blocks.push(footprint("floor", [4, 4, 4], [8, 4, 8], 500, 3000, 200, "gray"));
  for (const surface of ["natural", "gray"] as const) {
    b.apply({ ...s, surface });
    for (const worn of [false, true]) grounds.add(b.terrainMaterial(worn));
  }
  expect(grounds.size).toBe(3);
  const back = (m: unknown) => { const { polygonOffset: on, polygonOffsetFactor: f, polygonOffsetUnits: u } = m as InstanceType<typeof MeshBasicMaterial>; return on && f > 0 && f < 1 / 8 && u > 0; };
  expect([...grounds].every(back)).toBe(true);
  let others = 0;
  for (const top of [scene, model]) top.traverse((o) => { if (o instanceof Mesh) for (const m of [o.material].flat()) { others++; expect(back(m)).toBe(false); } });
  expect(others).toBeGreaterThan(5);
});

it("uses the room doorway for walking, blocks walls and supports raised floors", async () => {
  const { Scene } = await import("three");
  const { Blockout } = await import("../src/blockout.js");
  const { MeshBasicMaterial } = await import("three");
  const b = new Blockout(new Scene(), new Group(), new MeshBasicMaterial());
  const s = (await doc()).recipe.studio!;
  s.blocks.push(footprint("floor", [4, 4, 4], [8, 4, 8], 500, 3000, 200, "gray"));
  b.apply(s);
  expect(b.clear(0, 4.05, 1.9, 1.6)).toBe(true);
  expect(b.clear(1, 4.05, 1.9, 1.6)).toBe(false);
  expect(b.floor(5, 5, 5, 4)).toBeCloseTo(4.2);
});

it("crosses thresholds, four edges, seams and corners in both directions without walking through walls", async () => {
  const { Scene, MeshBasicMaterial } = await import("three");
  const { Blockout } = await import("../src/blockout.js");
  const b = new Blockout(new Scene(), new Group(), new MeshBasicMaterial());
  const s = (await doc()).recipe.studio!;
  const slab = (x: number, y: number, z: number) => footprint("floor", [x, y, z], [x + 4, y, z + 4], 500, 3000, 200, "gray");
  s.blocks.push(slab(4, 4, 4), slab(8, 4.1, 4), slab(-8, 6, -8), slab(-8, 4.8, 4));
  b.apply(s);
  const walk = (path: (t: number) => number[], start: number, end: number) => {
    let y = start;
    for (const sign of [1, -1]) {
      for (let i = -40; i <= 40; i++) {
        const [x, z] = path(sign * i / 40);
        y = b.floor(x, z, y + 0.501, 4)!;
        expect(b.clear(x, y, z, 1.6)).toBe(true);
      }
      expect(y).toBeCloseTo(sign > 0 ? end : start);
    }
  };
  for (const x of [-0.5, 0, 0.5]) walk(t => [x, 2 + t], 4.05, 4);
  expect(b.clear(0.54, 4.05, 1.9, 1.6)).toBe(false);
  expect(b.clear(0, 4.05, 1.9, 2.1)).toBe(false);
  walk(t => [4 - t, 6], 4.2, 4);
  walk(t => [6, 4 - t], 4.2, 4);
  walk(t => [6, 8 + t], 4.2, 4);
  walk(t => [8 + t, 6], 4.2, 4.3);
  walk(t => [12 + t, 6], 4.3, 4);
  walk(t => [4 - t, 4 - t], 4.2, 4);
  walk(t => [-8 + t, -6], 4, 4);
  expect(b.floor(-6, 6, 4.501, 4)).toBe(4);
  expect(b.clear(-6, 4, 6, 1.6)).toBe(false);
});

it("resolves only pinned local data presets and keeps values in existing brushes", async () => {
  const { construction, readPreset, sculpt, surfaces } = await import("../src/catalog.js");
  const { canonical, sha256Hex } = await import("../src/voxel/canonical.js");
  const read = async (p: unknown) => readPreset(JSON.stringify(p), await sha256Hex(canonical(p)));
  for (const entry of [...construction, sculpt.add, sculpt.dig]) expect(await read(entry)).toEqual(entry);
  expect(surfaces).toEqual({ grass: [0.33,0.47,0.22], rock: [0.42,0.38,0.33], cliff: 45 });
  const tool = construction[1];
  await expect(readPreset(JSON.stringify(tool), "0".repeat(64))).rejects.toThrow();
  for (const bad of [{ ...tool, version: 2 }, { ...tool, script: "unknown" }, { ...tool, op: "other" },
    { ...tool, settings: { ...tool.settings, snap: 0 } }, { ...sculpt.dig, radiusMm: 4001 }])
    await expect(read(bad)).rejects.toThrow();
  const b = { ...tool.settings };
  const wall = footprint("wall", [0,4,0], [1.25,4,0], b.snap, b.height, b.thickness, b.finish);
  Object.assign(b, construction[0].settings);
  expect(wall).toMatchObject({ w: 1250, h: 2500, thickness: 100, finish: "gray" });
});

it("never asks guests or device-only keys to sign a public post", async () => {
  const draft = await doc();
  const { signer } = device(crypto.getRandomValues(new Uint8Array(32)));
  let requests = 0;
  for (const state of [{ guest: true }, { device: true }]) {
    await expect(share(draft, { ...signer, ...state, sign: async () => { requests++; return null; } })).rejects.toThrow(/Sign in/);
  }
  expect(requests).toBe(0);
});

it("round trips an editable HUD through an encrypted save and a signed public world snapshot",async()=>{
  const {woodlandLayout}=await import("../src/dive.js");
  const key=crypto.getRandomValues(new Uint8Array(32)), net=relays(), draft=await doc();
  const first=new Cloud(device(key).signer,net.query,net.publish),second=new Cloud(device(key).signer,net.query,net.publish);
  draft.recipe.studio!.game=woodlandLayout();
  draft.recipe.studio!.dive=2;
  draft.info.root=await stateRoot(draft.recipe);
  const [row]=await first.save(draft,[]);
  expect(JSON.stringify([...net.db.values()])).not.toContain("Field journal");
  expect(await second.exact(row.event!)).toEqual(draft);
  const post=finalizeEvent(prepareForWorld(await publicNote(draft),origin,++clock)!,key);
  expect(await openPost(post)).toEqual(draft);
  expect(await fromFile(fileOf(draft))).toEqual(draft);
});
