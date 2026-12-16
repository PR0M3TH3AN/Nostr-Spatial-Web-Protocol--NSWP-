import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { buildWorldEvent, getTagValue, verifyEvent, parseWorldEvent, finalizeEvent, prepareForWorld } from "@nswp/core";
import { catalog, doorAt, origin, publisher, verifyLevel } from "../src/doors.js";
import { publicNote } from "../src/cloud.js";
import { defaultEntrance } from "../src/entities.js";
import { policyTag } from "../src/policy.js";
const read = (file: string) => JSON.parse(readFileSync(new URL("../door/" + file, import.meta.url), "utf8"));
it("keeps the signed editor in sync with the live door configuration", () => {
  const event = read("forge.event.json");
  const draft = buildWorldEvent(read("world.json"));
  expect(verifyEvent(event) && event.pubkey === publisher).toBe(true);
  expect(parseWorldEvent(event).ok).toBe(true);
  expect(event.tags).toEqual(draft.tags);
  expect(event.content).toEqual(draft.content);
  expect(getTagValue(event, "d")).toBe("forge");
  expect(getTagValue(event, "r")).toBe(origin + "/");
  expect(event.tags).toContainEqual(["t", "forge"]);
});
it("keeps projects and room paths distinct", () => {
  expect(new Set(catalog.map((d) => d.slug)).size).toBe(catalog.length);
  expect(doorAt("/")).toBeUndefined();
  expect(doorAt("/afterlight/other")).toBeUndefined();
  expect(catalog.length).toBeGreaterThanOrEqual(5);
});
for (const row of catalog)
  it("loads the exact public post and settings behind " + row.name, async () => {
    const event = read("posts/" + row.post + ".json"),
      door = read(row.slug + ".event.json");
    expect(doorAt("/" + row.slug)).toBe(row);
    expect(event.tags).toContainEqual(["t", "forge"]);
    expect(event.content).toContain("#forge");
    const doc = await verifyLevel(row, event);
    expect(doc.info.root).toBe(row.root);
    expect(verifyEvent(door) && door.pubkey === publisher).toBe(true);
    expect(parseWorldEvent(door).ok).toBe(true);
    expect(getTagValue(door, "e")).toBe(row.post);
    expect(getTagValue(door, "r")).toBe(origin + "/" + row.slug);
    expect(door.tags).toContainEqual(policyTag(row));
    expect(door.tags).toContainEqual(["t", "forge"]);
    expect(door.content).toContain("#forge");
    const spawn = row.spawn ?? defaultEntrance;
    await expect(verifyLevel({ ...row, spawn: { ...spawn, yaw: (spawn.yaw + 1) % 360 } }, event)).rejects.toThrow("entrance");
    await expect(verifyLevel({ ...row, companion: !row.companion }, event)).rejects.toThrow();
    await expect(verifyLevel({ ...row, author: "0".repeat(64) }, event)).rejects.toThrow();
    await expect(verifyLevel(row, { ...event, content: "different" })).rejects.toThrow();
  });
it("requires opt-in and complete settings on a creator's signable post", async () => {
  const row = catalog[0];
  const doc = await verifyLevel(row, read("posts/" + row.post + ".json"));
  const key = crypto.getRandomValues(new Uint8Array(32));
  const policy = { items: "none" as const, skins: true, npc: false, companion: false };
  for (const invite of [false, true]) {
    const template = prepareForWorld(await publicNote(doc, invite ? policy : undefined), origin, 1700000000)!;
    const e = finalizeEvent(template, key);
    expect(e.tags).toContainEqual(["t", "forge"]);
    expect(e.content).toContain("#forge");
    const loaded = verifyLevel({ ...row, ...policy, post: e.id, author: e.pubkey }, e);
    if (invite) expect((await loaded).info.root).toBe(row.root);
    else await expect(loaded).rejects.toThrow();
  }
  expect(() => policyTag({ ...policy, skins: undefined as never })).toThrow();
});

it("round-trips visitor choices and refuses a listing that expands them", async () => {
  const { normalize, stateRoot } = await import("../src/voxel/recipe.js");
  const { studio } = await import("../src/voxel/studio.js");
  const row = catalog[0];
  const doc = await verifyLevel(row, read("posts/" + row.post + ".json"));
  const visitors = { items: "none" as const, skins: false, npc: true, companion: false };
  const recipe = normalize({ seed: 19, studio: { ...studio(), visitors } });
  const root = await stateRoot(recipe);
  const saved = { recipe, info: { ...doc.info, root, seed: 19, count: 0 } };
  await expect(publicNote(saved, { ...visitors, skins: true })).rejects.toThrow(/settings/);
  const key = crypto.getRandomValues(new Uint8Array(32));
  const event = finalizeEvent(prepareForWorld(await publicNote(saved, visitors), origin, 1700000000)!, key);
  const door = { ...row, ...visitors, post: event.id, author: event.pubkey, root };
  expect((await verifyLevel(door, event)).recipe.studio?.visitors).toEqual(visitors);
  const bad = finalizeEvent({ ...event, tags: event.tags.map(t => t[0] === "forge-door" ? policyTag(row) : t) }, key);
  await expect(verifyLevel({ ...door, ...visitors, items: "allowed", skins: true, companion: true, post: bad.id }, bad)).rejects.toThrow();
  expect(() => normalize({ seed: 19, studio: { ...studio(), visitors: { ...visitors, npc: 1 } } })).toThrow();
});

it("publishes Woodland Dive separately with the playable station, HUD and Chimera ranger", async () => {
  const dive = doorAt("/woodland-dive")!, walk = doorAt("/woodland")!;
  expect(dive.world).not.toBe(walk.world);
  expect(dive.npc).toBe(true);
  const load = async (row: typeof dive) => (await verifyLevel(row, read("posts/" + row.post + ".json"))).recipe.studio!;
  const s = await load(dive);
  expect(s.game?.pieces.some(p => p.label === "Field journal")).toBe(true);
  expect(s.ranger?.actor?.name).toBe("Mira");
  expect(s.ranger?.voice.engine).toMatch(/^chimera-/);
  expect(s.signs?.some(p => p.id === s.ranger?.actor?.station && p.action === "start" && p.channel === s.dive)).toBe(true);
  expect((await load(walk)).game).toBeUndefined();
});
