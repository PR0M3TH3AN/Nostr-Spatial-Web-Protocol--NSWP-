// A hall of doors (door-hall.ts): built as the visitor walks and taken away behind them, pages asked for ahead, never
// a blank wall, the kit's own words, and a stranger's picture fetched only at the visitor's own press. The feeder, the
// page's canvas, its pictures and its `fetch` are stand-ins; every request is counted.
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { HallDoor, HallPage } from "../src/door-hall.js";

const pen = new Proxy({}, { get: (_t, key) => (key === "measureText" ? () => ({ width: 10 }) : () => {}), set: () => true });
const g = globalThis as Record<string, unknown>;
beforeEach(() => {
  g.document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) };
  g.Image = class {
    src = "";
    decode() {
      return Promise.resolve();
    }
  };
  g.__urls = URL.createObjectURL;
  URL.createObjectURL = () => "blob:stand-in";
  URL.revokeObjectURL = () => {};
});
afterEach(() => {
  delete g.document;
  delete g.Image;
});

const BYTES = new Uint8Array([1, 2, 3, 4]);
const SHA = bytesToHex(sha256(BYTES));
const door = (i: number, o: Partial<HallDoor> = {}): HallDoor => ({ destination: { url: `https://world-${i}.example/` }, label: `World ${i}`, picture: { url: `https://pictures.example/${i}.webp`, sha256: SHA }, pictureNow: true, ...o });
const flush = async () => {
  for (let i = 0; i < 6; i++) await new Promise((ok) => setTimeout(ok, 0));
};
/** A feeder in pages of `size`, `pages` of them; its answers held until let go where `hold` is set. */
const feeder = (o: { size?: number; pages?: number; doorOf?: (i: number) => HallDoor; fail?: number; hold?: boolean } = {}) => {
  const asked: (string | null)[] = [];
  let fails = o.fail ?? 0;
  const held: (() => void)[] = [];
  const feed = (cursor: string | null): Promise<HallPage> => {
    asked.push(cursor);
    const n = cursor === null ? 0 : Number(cursor);
    const page = (): HallPage => ({ doors: Array.from({ length: o.size ?? 20 }, (_, i) => (o.doorOf ?? door)(n * (o.size ?? 20) + i)), next: n + 1 < (o.pages ?? 1000) ? String(n + 1) : null });
    if (fails > 0) {
      fails--;
      return Promise.reject(new Error("a relay was slow"));
    }
    if (o.hold) return new Promise((ok) => void held.push(() => ok(page())));
    return Promise.resolve(page());
  };
  return { feed, asked, letGo: () => held.splice(0).forEach((f) => f()) };
};
const counting = () => {
  const urls: string[] = [];
  const fetchFn = (async (url: string) => (urls.push(String(url)), { ok: true, arrayBuffer: async () => BYTES.buffer.slice(0) })) as unknown as typeof fetch;
  return { urls, fetchFn };
};
const head = (along: number) => new THREE.Vector3(0, 1.6, -along);

describe("a hall of doors", () => {
  it("stands the doors near the visitor and takes away those far behind: the same however far they walk", async () => {
    const { createDoorHall, HALL_DOORS_MOST } = await import("../src/door-hall.js");
    const f = feeder();
    const { fetchFn } = counting();
    const hall = createDoorHall({ feed: f.feed, fetch: fetchFn });
    let told = 0;
    hall.onGates(() => void told++);
    hall.update(0.016, head(0));
    await flush();
    let most = 0;
    for (let along = 0; along <= 200; along += 1) {
      hall.update(0.016, head(along));
      await flush();
      most = Math.max(most, hall.info().gates);
      expect(hall.group.children.length).toBeLessThan(HALL_DOORS_MOST.desk + 4);
    }
    expect(most).toBeLessThanOrEqual(HALL_DOORS_MOST.desk);
    expect(most).toBeGreaterThan(HALL_DOORS_MOST.desk - 3);
    // Doors stood both sides of the visitor at 200 m, from pages asked for on the way, a page at a time.
    const near = hall.gates().map((gate) => -gate.group.position.z);
    expect(Math.min(...near)).toBeLessThan(200);
    expect(Math.max(...near)).toBeGreaterThan(200);
    expect(f.asked.slice(0, 3)).toEqual([null, "1", "2"]);
    expect(told).toBeGreaterThan(10);
    hall.dispose();
    expect(hall.gates()).toEqual([]);
  });

  it("never ends in a blank wall: arches and the kit's words while a page is coming or failed, a lit end when there are no more", async () => {
    const { createDoorHall, HALL_WORDS } = await import("../src/door-hall.js");
    let clock = 0;
    const slow = feeder({ hold: true, size: 4, pages: 2 });
    const hall = createDoorHall({ feed: slow.feed, now: () => clock });
    hall.update(0.016, head(0));
    await flush();
    expect(hall.info().says).toBe(HALL_WORDS.coming);
    expect(hall.gates()).toHaveLength(0);
    // The corridor goes on as far as its arches still to come, and no further.
    expect(hall.canStand(0, -3)).toBe(true);
    expect(hall.canStand(0, -20)).toBe(false);
    expect(hall.canStand(3, -3)).toBe(false);
    slow.letGo();
    await flush();
    hall.update(0.016, head(0));
    await flush();
    slow.letGo();
    await flush();
    hall.update(0.016, head(0));
    expect(hall.info()).toMatchObject({ doors: 8, state: "done", says: HALL_WORDS.end });
    // At the end, every door there is still stands, behind the visitor.
    hall.update(0.016, head(12));
    expect(hall.gates()).toHaveLength(8);
    // Its end: short of the lit arch across the corridor.
    expect(hall.canStand(0, -8)).toBe(true);
    expect(hall.canStand(0, -13)).toBe(false);
    hall.dispose();

    // A page that fails: said, and asked again after a second, then two.
    const failing = feeder({ fail: 2, size: 4, pages: 1 });
    const again = createDoorHall({ feed: failing.feed, now: () => clock });
    again.update(0.016, head(0));
    await flush();
    again.update(0.016, head(0));
    expect(again.info().says).toBe(HALL_WORDS.retrying);
    expect(failing.asked).toHaveLength(1);
    clock += 1000;
    again.update(0.016, head(0));
    await flush();
    expect(failing.asked).toHaveLength(2);
    clock += 1500;
    again.update(0.016, head(0));
    await flush();
    expect(failing.asked).toHaveLength(2);
    clock += 600;
    again.update(0.016, head(0));
    await flush();
    again.update(0.016, head(0));
    expect(failing.asked).toHaveLength(3);
    expect(again.info()).toMatchObject({ doors: 4, state: "done", says: HALL_WORDS.end });
    again.dispose();
  });

  it("says it's the end as soon as the feed has said so, however far from the end the visitor stands: 13 doors", async () => {
    const { createDoorHall, HALL_WORDS } = await import("../src/door-hall.js");
    for (const [size, pages] of [[13, 1], [10, 2], [5, 3]] as const) {
      const f = feeder({ size, pages, doorOf: (i) => door(i, { pictureNow: false }) });
      const hall = createDoorHall({ feed: f.feed });
      const said = `${size}×${pages}`;
      // Stepped while the pages come, then not again: a page that stands still until the visitor moves.
      for (let k = 0; k < pages; k++) {
        hall.update(0.016, head(0));
        await flush();
      }
      expect(hall.info(), said).toMatchObject({ state: "done", doors: size * pages, says: HALL_WORDS.end });
      // Its sign as drawn: the end's words, not "More doors are on their way".
      const signs = (hall.group.getObjectByName("hall-beyond")?.children ?? []).filter((o) => (o as { isSprite?: boolean }).isSprite);
      expect(signs.map((s) => s.userData.words), said).toEqual([HALL_WORDS.end]);
      hall.dispose();
    }
  });

  it("fetches a picture whose pictureNow is false only at that door's own press: every request counted", async () => {
    const { createDoorHall, HALL_PICTURES_MOST, HALL_WORDS } = await import("../src/door-hall.js");
    const f = feeder({ doorOf: (i) => door(i, { pictureNow: i % 3 === 0 }) });
    const { urls, fetchFn } = counting();
    const hall = createDoorHall({ feed: f.feed, fetch: fetchFn });
    for (let along = 0; along <= 60; along += 1) {
      hall.update(0.016, head(along));
      await flush();
      expect(hall.info().pictures).toBeLessThanOrEqual(HALL_PICTURES_MOST.desk);
    }
    // Only the doors cleared to load (every third) were ever asked for.
    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls) expect(Number(/\/(\d+)\.webp$/.exec(url)![1]) % 3, url).toBe(0);
    // A held door's sign says so, in the kit's words; its own press loads it, once, and the words go.
    const held = hall.gates().find((gate) => hall.doorOf(gate)!.pictureNow === false)!;
    const index = Number(/world-(\d+)/.exec(hall.doorOf(held)!.destination.url!)![1]);
    const before = urls.length;
    hall.seeWhereItLeads(held);
    await flush();
    hall.seeWhereItLeads(held);
    await flush();
    const its = urls.slice(before).filter((u) => u.endsWith(`/${index}.webp`));
    expect(its).toHaveLength(1);
    expect(HALL_WORDS).toEqual({ see: "See where it leads", coming: "More doors are on their way", retrying: "Couldn't load more. Trying again.", end: "That's all for now" });
    hall.dispose();
  });

  it("takes from a feeder only a door's label and why, cut, with the rest the kit's", async () => {
    const { createDoorHall } = await import("../src/door-hall.js");
    const odd = feeder({ size: 3, pages: 1, doorOf: (i) => ({ ...door(i), label: `  World\n${i}  ${"x".repeat(100)}`, why: "Here because you follow them" }) });
    const hall = createDoorHall({ feed: odd.feed });
    hall.update(0.016, head(0));
    await flush();
    hall.update(0.016, head(0));
    const d = hall.doorOf(hall.gates()[0]!)!;
    expect(d.label).toHaveLength(60);
    expect(d.label.startsWith("World 0 ")).toBe(true);
    expect(d.why).toBe("Here because you follow them");
    hall.dispose();
  });
});
