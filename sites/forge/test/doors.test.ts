import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { getTagValue, verifyEvent, parseWorldEvent, finalizeEvent, prepareForWorld } from "@nswp/core";
import { catalog, doorAt, origin, publisher, verifyLevel } from "../src/doors.js";
import { publicNote } from "../src/cloud.js";
import { defaultEntrance } from "../src/entities.js";
import { policyTag } from "../src/policy.js";
const read = (file: string) => JSON.parse(readFileSync(new URL("../door/" + file, import.meta.url), "utf8"));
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
