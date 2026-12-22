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
import { checked, fileOf, fromFile, Library, id, thumbnail, type Document } from "../src/library.js";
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
it("refuses readback loss, locked devices, altered files and oversized layouts", async () => {
  const { signer } = device(crypto.getRandomValues(new Uint8Array(32)));
  const net = relays();
  const data = await doc();
  await expect(
    new Cloud(signer, net.query, async (urls) => ({ relays: Object.fromEntries(urls.map((u) => [u, "ok"])) })).save(data, []),
  ).rejects.toThrow(/confirm/);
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
  expect(model.scale.x).toBe(0.4);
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
