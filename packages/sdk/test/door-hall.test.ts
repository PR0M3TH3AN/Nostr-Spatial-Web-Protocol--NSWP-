// A hall of doors (door-hall.ts): built as the visitor walks and taken away behind them, pages asked for ahead, never
// a blank wall, the kit's own words, and a stranger's picture fetched only at the visitor's own press. The feeder, the
// page's canvas, its pictures and its `fetch` are stand-ins; every request is counted.
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import * as THREE from "three";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { DoorHall, HallDoor, HallPage } from "../src/door-hall.js";

const pen = new Proxy({}, { get: (_t, key) => (key === "measureText" ? () => ({ width: 10 }) : () => {}), set: () => true });
const g = globalThis as Record<string, unknown>;
/** Each test's own pictures: the hall keeps pictures by their hash for the whole page, so no test sees another's. */
let salt = 0;
/** The page's canvas and pictures, as stand-ins. */
const standIns = () => {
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
};
// The hall's module, and three.js with it, loaded once before the tests, under the same stand-ins: loading it took over
// a second on a busy machine, and was counted against the first test's five. The hook waits on that import and
// nothing else, and the import is the work: three.js and the hall's own modules. At a load of 26 it took more than a
// hook's ten seconds (kit 0.127.0's first gate), so it has 60, said here.
beforeAll(async () => {
  standIns();
  await import("../src/door-hall.js");
}, 60_000);
beforeEach(() => {
  salt++;
  standIns();
});
afterEach(() => {
  delete g.document;
  delete g.Image;
});

/** A PNG's header, 256 by 128: small enough for either kind of picture. */
const HEADER = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 1, 0, 0, 0, 0, 128];
/** A picture's bytes: its own for each address (and each test). */
const bytesOf = (url: string) => new Uint8Array([...HEADER, ...new TextEncoder().encode(`${url}#${salt}`)]);
const pictureAt = (i: number) => `https://pictures.example/${i}.webp`;
const door = (i: number, o: Partial<HallDoor> = {}): HallDoor => ({ destination: { url: `https://world-${i}.example/` }, label: `World ${i}`, picture: { url: pictureAt(i), sha256: bytesToHex(sha256(bytesOf(pictureAt(i)))) }, pictureNow: true, ...o });
/**
 * Until the hall has nothing on its way: no page being asked (beside one a test is holding back), and no picture being
 * fetched, checked and decoded. Waited for, not counted in turns. It was six turns of the page, which a busy machine
 * didn't finish a picture's hash in (it is checked off the page's thread). The walk went on before pictures came, so
 * they came with no doorway, and one was fetched again. And 201 steps of six turns each ran past a test's 5 s.
 */
const settled = async (hall: DoorHall, f?: { holding(): number }) => {
  const { hallPicturesInfo } = await import("../src/door-hall.js");
  const onItsWay = () => hallPicturesInfo().coming > 0 || (hall.info().asking && !(f && f.holding() > 0));
  // A page asked for, or a picture started, is on its way from the moment `update` returns: where nothing is, nothing
  // is waited for. Where something is, the page's own turn, which no timer's least delay holds back.
  while (onItsWay()) await new Promise((ok) => setImmediate(ok));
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
  return { feed, asked, letGo: () => held.splice(0).forEach((f) => f()), holding: () => held.length };
};
const counting = () => {
  const urls: string[] = [];
  const fetchFn = (async (url: string) => (urls.push(String(url)), { ok: true, arrayBuffer: async () => bytesOf(String(url)).buffer })) as unknown as typeof fetch;
  return { urls, fetchFn };
};
const head = (along: number) => new THREE.Vector3(0, 1.6, -along);

describe("a hall of doors", () => {
  it("extends the floor only through a visible, settled aperture for a continuous step", async () => {
    const { createDoorHall } = await import("../src/door-hall.js");
    const hall = createDoorHall({ feed: feeder({ size: 1, pages: 1 }).feed, fetch: counting().fetchFn });
    const { WARM } = await import("../src/warm.js");
    vi.useFakeTimers({ toFake:["setTimeout","clearTimeout"] });
    try {
      hall.update(.016,head(0));
      await settled(hall);
      hall.update(1,head(0));
      await settled(hall);
      expect(hall.canStandThrough(-2.2,-3)).toBe(false); // still held while its programs warm
      vi.advanceTimersByTime(WARM.doorsWithinMs);
      expect(hall.canStand(-2.2,-3)).toBe(false);
      expect(hall.canStandThrough(-2.2,-3)).toBe(true);
      expect(hall.canStandThrough(2.2,-3)).toBe(false);
      expect(hall.canStandThrough(-2.2,-3.7)).toBe(false);
      expect(hall.canStandThrough(-2.4,-3)).toBe(false);
      hall.gates()[0]!.group.visible = false;
      expect(hall.canStandThrough(-2.2,-3)).toBe(false);
    } finally {
      hall.dispose();
      vi.useRealTimers();
    }
  });

  it("stands the doors near the visitor and takes away those far behind: the same however far they walk", async () => {
    const { createDoorHall, HALL_DOORS_MOST } = await import("../src/door-hall.js");
    const f = feeder();
    const { fetchFn } = counting();
    const hall = createDoorHall({ feed: f.feed, fetch: fetchFn });
    let told = 0;
    hall.onGates(() => void told++);
    hall.update(0.016, head(0));
    await settled(hall);
    let most = 0;
    for (let along = 0; along <= 200; along += 1) {
      hall.update(0.016, head(along));
      await settled(hall);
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
    const hall = createDoorHall({ fetch: counting().fetchFn, feed: slow.feed, now: () => clock });
    hall.update(0.016, head(0));
    await settled(hall, slow);
    expect(hall.info().says).toBe(HALL_WORDS.coming);
    expect(hall.gates()).toHaveLength(0);
    // The corridor goes on as far as its arches still to come, and no further.
    expect(hall.canStand(0, -3)).toBe(true);
    expect(hall.canStand(0, -20)).toBe(false);
    expect(hall.canStand(3, -3)).toBe(false);
    slow.letGo();
    await settled(hall, slow);
    hall.update(0.016, head(0));
    await settled(hall, slow);
    slow.letGo();
    await settled(hall, slow);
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
    const again = createDoorHall({ fetch: counting().fetchFn, feed: failing.feed, now: () => clock });
    again.update(0.016, head(0));
    await settled(again);
    again.update(0.016, head(0));
    expect(again.info().says).toBe(HALL_WORDS.retrying);
    expect(failing.asked).toHaveLength(1);
    clock += 1000;
    again.update(0.016, head(0));
    await settled(again);
    expect(failing.asked).toHaveLength(2);
    clock += 1500;
    again.update(0.016, head(0));
    await settled(again);
    expect(failing.asked).toHaveLength(2);
    clock += 600;
    again.update(0.016, head(0));
    await settled(again);
    again.update(0.016, head(0));
    expect(failing.asked).toHaveLength(3);
    expect(again.info()).toMatchObject({ doors: 4, state: "done", says: HALL_WORDS.end });
    again.dispose();
  });

  it("says it's the end as soon as the feed has said so, however far from the end the visitor stands: 13 doors", async () => {
    const { createDoorHall, HALL_WORDS } = await import("../src/door-hall.js");
    for (const [size, pages] of [[13, 1], [10, 2], [5, 3]] as const) {
      const f = feeder({ size, pages, doorOf: (i) => door(i, { pictureNow: false }) });
      const hall = createDoorHall({ fetch: counting().fetchFn, feed: f.feed });
      const said = `${size}×${pages}`;
      // Stepped while the pages come, then not again: a page that stands still until the visitor moves.
      for (let k = 0; k < pages; k++) {
        hall.update(0.016, head(0));
        await settled(hall);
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
      await settled(hall);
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
    await settled(hall);
    hall.seeWhereItLeads(held);
    await settled(hall);
    const its = urls.slice(before).filter((u) => u.endsWith(`/${index}.webp`));
    expect(its).toHaveLength(1);
    expect(HALL_WORDS).toEqual({ see: "See where it leads", coming: "More doors are on their way", retrying: "Couldn't load more. Trying again.", end: "That's all for now" });
    hall.dispose();
  });

  it("takes from a feeder only a door's label and why, cut, with the rest the kit's", async () => {
    const { createDoorHall } = await import("../src/door-hall.js");
    const odd = feeder({ size: 3, pages: 1, doorOf: (i) => ({ ...door(i), label: `  World\n${i}  ${"x".repeat(100)}`, why: "Here because you follow them" }) });
    const hall = createDoorHall({ fetch: counting().fetchFn, feed: odd.feed });
    hall.update(0.016, head(0));
    await settled(hall);
    hall.update(0.016, head(0));
    const d = hall.doorOf(hall.gates()[0]!)!;
    expect(d.label).toHaveLength(60);
    expect(d.label.startsWith("World 0 ")).toBe(true);
    expect(d.why).toBe("Here because you follow them");
    hall.dispose();
  });

  it("walking back and forth fetches each picture once, and stands the doorways it took away again rather than building them anew", async () => {
    const { createDoorHall, hallPicturesInfo, HALL_GATES_KEPT, HALL_PICTURES_KEPT, HALL_PICTURES_MOST } = await import("../src/door-hall.js");
    const f = feeder();
    const { urls, fetchFn } = counting();
    const hall = createDoorHall({ feed: f.feed, fetch: fetchFn });
    const built = new Set<unknown>();
    const walk = async (from: number, to: number) => {
      for (let along = from; from < to ? along <= to : along >= to; along += from < to ? 1 : -1) {
        hall.update(0.016, head(along));
        await settled(hall);
        hall.update(0.016, head(along));
        for (const gate of hall.gates()) built.add(gate);
      }
    };
    await walk(0, 24);
    const gatesBefore = built.size;
    // Back a few rows and forward again, three times: nothing fetched again, and no doorway built again.
    for (let k = 0; k < 3; k++) {
      await walk(24, 16);
      await walk(16, 24);
    }
    const again = new Map<string, number>();
    for (const u of urls) again.set(u, (again.get(u) ?? 0) + 1);
    for (const [u, n] of again) expect(n, u).toBe(1);
    expect(built.size).toBe(gatesBefore);
    expect(HALL_GATES_KEPT).toBe(8);
    // Shown: at most the nearest; kept besides them: at most HALL_PICTURES_KEPT.
    expect(hall.info().pictures).toBeGreaterThan(0);
    expect(hall.info().pictures).toBeLessThanOrEqual(HALL_PICTURES_MOST.desk);
    expect(hallPicturesInfo().idle).toBeLessThanOrEqual(HALL_PICTURES_KEPT);
    hall.dispose();
    // Given back: every picture kept is one no doorway shows, waiting its turn to go.
    expect(hallPicturesInfo().kept).toBe(hallPicturesInfo().idle);
  });

  it.each(["phone", "headset"] as const)("reuses all 16 panoramas on a return walk on %s, then trims the idle hall", async (device) => {
    const { createDoorHall, hallPicturesInfo, HALL_PICTURES_KEPT } = await import("../src/door-hall.js");
    const { urls, fetchFn } = counting();
    const hall = createDoorHall({ feed: feeder({ size: 16, pages: 1 }).feed, device: () => device, fetch: fetchFn });
    const step = async (along: number) => {
      // Let the previous row finish fading before counting the pictures still in use.
      hall.update(1, head(along));
      await settled(hall);
      hall.update(1, head(along));
      await settled(hall);
      expect(hall.info().pictures).toBeLessThanOrEqual(4);
      expect(hallPicturesInfo().kept).toBeLessThanOrEqual(16);
    };
    try {
      for (let i = 0; i <= 24; i++) await step(i);
      expect(new Set(urls).size).toBe(16);
      for (let i = 24; i >= 0; i--) await step(i);
      expect(urls).toHaveLength(16);
    } finally {
      hall.dispose();
    }
    expect(hallPicturesInfo()).toMatchObject({ kept: HALL_PICTURES_KEPT, idle: HALL_PICTURES_KEPT });
  });

  it("keeps a picture whose bytes were coming as the visitor walked past: the next door with it fetches nothing", async () => {
    const { createDoorHall } = await import("../src/door-hall.js");
    // Its own addresses: the hall's pictures are kept across halls, by hash, for the whole page.
    const at = (i: number) => `https://pictures.example/walked-past-${i}.webp`;
    const asked: string[] = [];
    let aborted = false;
    let letBodyCome: () => void = () => {};
    const bodyHeld = new Promise<void>((ok) => (letBodyCome = ok));
    // Door 0's picture is answered at once, and its bytes come only when the test says: as a large one does.
    const fetchFn = ((url: string, init?: RequestInit) => {
      asked.push(String(url));
      const bytes = bytesOf(String(url)).buffer;
      if (String(url) !== at(0)) return Promise.resolve({ ok: true, arrayBuffer: async () => bytes });
      init?.signal?.addEventListener("abort", () => (aborted = true));
      return Promise.resolve({
        ok: true,
        arrayBuffer: () =>
          new Promise((ok, no) => {
            init?.signal?.addEventListener("abort", () => no(new Error("aborted")));
            void bodyHeld.then(() => ok(bytes));
          }),
      });
    }) as unknown as typeof fetch;
    // Door 12 shows the same picture as door 0, as Worlds found doors 11 and 19 do.
    const doorOf = (i: number) => {
      const url = at(i === 12 ? 0 : i);
      return door(i, { picture: { url, sha256: bytesToHex(sha256(bytesOf(url))) } });
    };
    const hall = createDoorHall({ feed: feeder({ size: 20, pages: 3, doorOf }).feed, fetch: fetchFn });
    // Door 0's bytes are held, so the hall is moved along frame by frame rather than waited on.
    const walk = async (from: number, to: number) => {
      for (let along = from; from < to ? along <= to : along >= to; along += from < to ? 1 : -1) {
        for (let i = 0; i < 3; i++) {
          hall.update(0.016, head(along));
          await new Promise((ok) => setImmediate(ok));
        }
      }
    };
    await walk(0, 0);
    expect(asked).toContain(at(0));
    // Walked on past it while its bytes are still coming: the door is let go of by row 9 (where the kit before this
    // let the fetch go too), and its fetch is not.
    await walk(0, 10);
    expect(aborted).toBe(false);
    letBodyCome();
    await settled(hall);
    // On to door 12, which shows the same picture: shown, and not fetched again.
    await walk(10, 24);
    await settled(hall);
    expect(asked.filter((u) => u === at(0))).toHaveLength(1);
    hall.dispose();
  });

  it("fetches a picture only on a public name and port, with no redirect followed: one that fails leaves the doorway as it was", async () => {
    const { createDoorHall } = await import("../src/door-hall.js");
    const local = ["https://127.0.0.1/", "https://pictures.local/", "https://pictures.example:8443/", "https://nas/", "https://pictures.example./", "http://pictures.example/"];
    const at = (i: number) => (i % 2 ? `${local[(i >> 1) % local.length]}${i}.webp` : pictureAt(i));
    const f = feeder({ doorOf: (i) => door(i, { picture: { url: at(i), sha256: bytesToHex(sha256(bytesOf(at(i)))) } }) });
    const asked: [string, RequestInit | undefined][] = [];
    const fetchFn = (async (url: string, init?: RequestInit) => (asked.push([String(url), init]), { ok: true, arrayBuffer: async () => bytesOf(String(url)).buffer })) as unknown as typeof fetch;
    const hall = createDoorHall({ feed: f.feed, fetch: fetchFn });
    for (let along = 0; along <= 30; along += 1) {
      hall.update(0.016, head(along));
      await settled(hall);
    }
    expect(asked.length).toBeGreaterThan(0);
    for (const [url, init] of asked) {
      expect(url.startsWith("https://pictures.example/"), url).toBe(true);
      expect(init).toMatchObject({ credentials: "omit", referrerPolicy: "no-referrer", redirect: "error" });
    }
    // The doors whose pictures weren't asked for still stand, showing their own doorway.
    const standing = hall.gates().map((gate) => hall.doorOf(gate)!.picture!.url);
    expect(standing.some((url) => !url.startsWith("https://pictures.example/"))).toBe(true);
    expect(hall.info().pictures).toBeLessThan(hall.info().gates);
    hall.dispose();
  });

  it("never decodes a picture that is larger than its kind may be, whatever its announcement says: a few bytes can unpack to a gigabyte", async () => {
    const { createDoorHall, hallPicturesInfo } = await import("../src/door-hall.js");
    const at = (i: number) => `https://large.example/${i}.webp`;
    // Its own hash is right and it is 24 bytes and a name long: only its header says 16383 by 16383.
    const large = (url: string) => {
      const bytes = bytesOf(url);
      new DataView(bytes.buffer).setUint32(16, 16383);
      new DataView(bytes.buffer).setUint32(20, 16383);
      return bytes;
    };
    const f = feeder({ doorOf: (i) => door(i, { picture: { url: at(i), sha256: bytesToHex(sha256(large(at(i)))) } }) });
    let fetched = 0;
    const fetchFn = (async (url: string) => (fetched++, { ok: true, arrayBuffer: async () => large(String(url)).buffer })) as unknown as typeof fetch;
    const before = hallPicturesInfo().kept;
    const hall = createDoorHall({ feed: f.feed, fetch: fetchFn });
    for (let i = 0; i < 30; i++) {
      hall.update(0.1, head(0));
      await settled(hall);
    }
    expect(fetched).toBeGreaterThan(0);
    expect(hallPicturesInfo().kept).toBe(before);
    hall.dispose();
  });

  it("fetches a door's picture on the page's own site (a client's own copy, `/previews/<hash>.webp`): kit 0.128.0 refused every one", async () => {
    const { createDoorHall } = await import("../src/door-hall.js");
    const had = Object.getOwnPropertyDescriptor(globalThis, "location");
    Object.defineProperty(globalThis, "location", { value: { href: "https://portal.example/walk/", hostname: "portal.example" }, configurable: true });
    try {
      const own = (i: number) => `/previews/${i}.webp`;
      const f = feeder({ doorOf: (i) => door(i, { picture: { url: own(i), sha256: bytesToHex(sha256(bytesOf(own(i)))) } }) });
      const asked: [string, RequestInit | undefined][] = [];
      const fetchFn = (async (url: string, init?: RequestInit) => (asked.push([String(url), init]), { ok: true, arrayBuffer: async () => bytesOf(String(url)).buffer })) as unknown as typeof fetch;
      const hall = createDoorHall({ feed: f.feed, fetch: fetchFn });
      for (let along = 0; along <= 10; along += 1) {
        hall.update(0.016, head(along));
        await settled(hall);
      }
      expect(asked.length).toBeGreaterThan(0);
      for (const [url, init] of asked) {
        expect(url).toMatch(/^\/previews\/\d+\.webp$/);
        expect(init).toMatchObject({ credentials: "omit", referrerPolicy: "no-referrer", redirect: "error" });
      }
      hall.update(0.016, head(10));
      expect(hall.info().pictures).toBeGreaterThan(0);
      hall.dispose();
    } finally {
      if (had) Object.defineProperty(globalThis, "location", had);
      else delete (globalThis as { location?: unknown }).location;
    }
  });

  it("decodes a picture off the page's thread, at a hall window's size, the right way up, and lets the bitmap go with the texture", async () => {
    const { decodePanorama } = await import("../src/three.js");
    const { HALL_PICTURE_SIZE } = await import("../src/door-hall.js");
    const asked: unknown[] = [];
    let closed = 0;
    g.createImageBitmap = async (_blob: Blob, o: unknown) => (asked.push(o), { width: 1024, height: 512, close: () => void closed++ });
    try {
      const texture = await decodePanorama(new Uint8Array([1, 2, 3]), HALL_PICTURE_SIZE);
      expect(HALL_PICTURE_SIZE).toEqual({ width: 1024, height: 512 });
      expect(asked).toEqual([{ imageOrientation: "flipY", premultiplyAlpha: "none", colorSpaceConversion: "none", resizeWidth: 1024, resizeHeight: 512, resizeQuality: "high" }]);
      // Already the right way up: uploaded as it is, with nothing for the browser to decode again.
      expect(texture.flipY).toBe(false);
      expect(texture.colorSpace).toBe(THREE.SRGBColorSpace);
      texture.dispose();
      expect(closed).toBe(1);
    } finally {
      delete g.createImageBitmap;
    }
  });
});

describe("a hall whose doors arrive (docs/plans/doors-come-to-be-seen.md §5a)", () => {
  /** Step the hall `seconds` on, in frames, standing at `along`. */
  const step = async (hall: DoorHall, seconds: number, along = 0) => {
    for (let s = 0; s < seconds; s += 0.05) {
      hall.update(0.05, head(along));
      await settled(hall);
    }
  };

  it("is water at every doorway from its first frame, and a picture fades up under it", async () => {
    const { createDoorHall } = await import("../src/door-hall.js");
    const { portalPictureShown } = await import("../src/three.js");
    const { fetchFn } = counting();
    const hall = createDoorHall({ feed: feeder({ size: 6, pages: 1 }).feed, fetch: fetchFn });
    hall.update(0.016, head(0));
    await settled(hall);
    hall.update(0.016, head(0));
    // Every doorway has its window from the first frame, whether or not its picture has come.
    const shown = () => hall.gates().map((gate) => portalPictureShown(gate.target.children.find((c) => portalPictureShown(c) !== null)!));
    expect(hall.gates()).toHaveLength(6);
    expect(shown().every((v) => v !== null)).toBe(true);
    await settled(hall);
    await step(hall, 0.2);
    expect(hall.info().pictures).toBeGreaterThan(0);
    // The fade runs on the window's own clock, the page's: the nearest ones' pictures faded up over it, and the rest
    // are water over the door's colour.
    await new Promise((ok) => setTimeout(ok, 500));
    expect(shown().filter((v) => v === 1).length).toBe(hall.info().pictures);
    expect(shown().filter((v) => v === 0).length).toBe(6 - hall.info().pictures);
    hall.dispose();
  });

  it("stands a first page nearest first, each door pressable once it has settled, the end arch travelling back meanwhile", async () => {
    const { createDoorHall, HALL_ARRIVING } = await import("../src/door-hall.js");
    const hall = createDoorHall({ fetch: counting().fetchFn, feed: feeder({ size: 8, pages: 1 }).feed, arriving: true });
    hall.update(0.016, head(0));
    await settled(hall);
    hall.update(0.016, head(0));
    const start = hall.info();
    expect(start.arriving).toBe(8);
    expect(start.settled).toBe(false);
    expect(hall.gates()).toHaveLength(0);
    expect(start.end.to).toBeGreaterThan(start.end.at);
    // The nearest settles first: after one door's settling, the first is pressable and the last is still to come.
    await step(hall, HALL_ARRIVING.settleS + 0.05);
    const first = hall.gates().map((gate) => -gate.group.position.z);
    expect(first.length).toBeGreaterThan(0);
    expect(first.length).toBeLessThan(8);
    expect(Math.max(...first)).toBeLessThan(10);
    await step(hall, 8 * HALL_ARRIVING.gapS + HALL_ARRIVING.settleS + 3);
    const done = hall.info();
    expect(done).toMatchObject({ arriving: 0, settled: true, gates: 8 });
    expect(done.end.at).toBe(done.end.to);
    expect(hall.gates().every((gate) => gate.group.scale.y === 1 && gate.group.position.y === 0)).toBe(true);
    hall.dispose();
  });

  it("puts everything in place at once where motion is turned down", async () => {
    const { createDoorHall } = await import("../src/door-hall.js");
    const hall = createDoorHall({ fetch: counting().fetchFn, feed: feeder({ size: 8, pages: 1 }).feed, arriving: true, motion: () => false });
    hall.update(0.016, head(0));
    await settled(hall);
    hall.update(0.016, head(0));
    expect(hall.info()).toMatchObject({ arriving: 0, settled: true, gates: 8 });
    hall.dispose();
  });

  it("starts over with again(): what stood leaves, the first page is asked again, the arch comes back, and nobody is left off the floor", async () => {
    const { createDoorHall } = await import("../src/door-hall.js");
    const f = feeder({ size: 8, pages: 1 });
    const hall = createDoorHall({ fetch: counting().fetchFn, feed: f.feed, arriving: true });
    hall.update(0.016, head(0));
    await settled(hall);
    await step(hall, 4);
    const before = hall.info();
    expect(before).toMatchObject({ settled: true, gates: 8, doors: 8 });
    const left = hall.gates();
    // Standing well down the hall when it starts over.
    hall.update(0.016, head(10));
    hall.again();
    expect(hall.gates()).toHaveLength(0);
    expect(hall.canStand(0, -10)).toBe(true);
    await settled(hall);
    await step(hall, 4, 10);
    expect(f.asked).toEqual([null, null]);
    expect(hall.info()).toMatchObject({ settled: true, gates: 8, doors: 8 });
    // The doorways that stood before left, and were given back: none of them stands now.
    expect(hall.gates().some((gate) => left.includes(gate))).toBe(false);
    expect(left.every((gate) => gate.group.parent === null)).toBe(true);
    hall.dispose();
  });

  it("says the page's own words over the end of an empty hall, or none, and the kit's once doors stand", async () => {
    const { createDoorHall, HALL_WORDS } = await import("../src/door-hall.js");
    let pages: HallPage[] = [{ doors: [], next: null }];
    const words = (n: number) => (n === 0 ? "Search above" : undefined);
    const hall = createDoorHall({ fetch: counting().fetchFn, feed: async () => pages.shift() ?? { doors: [], next: null }, arriving: true, endWords: words });
    // Not settled before it has taken its first page (the trial read a hall stood a moment before its first frame).
    expect(hall.info().settled).toBe(false);
    hall.update(0.016, head(0));
    await settled(hall);
    await step(hall, 1);
    expect(hall.info()).toMatchObject({ doors: 0, state: "done", says: "Search above", settled: true });
    // Up close: the end arch stands at the hall's mouth while it is empty.
    expect(hall.info().end.at).toBeLessThan(3);
    pages = [{ doors: [door(1), door(2)], next: null }];
    hall.again();
    await settled(hall);
    await step(hall, 3);
    expect(hall.info()).toMatchObject({ doors: 2, says: HALL_WORDS.end, settled: true });
    expect(hall.info().end.at).toBeGreaterThan(3);
    hall.dispose();
    const none = createDoorHall({ fetch: counting().fetchFn, feed: async () => ({ doors: [], next: null }), endWords: () => null });
    none.update(0.016, head(0));
    await settled(none);
    none.update(0.016, head(0));
    expect(none.info().says).toBeNull();
    expect(none.group.getObjectByName("hall-beyond")!.children.some((c) => (c as THREE.Sprite).isSprite)).toBe(false);
    none.dispose();
  });
});

describe("soft pictures, and full ones as the visitor nears (docs/plans/doors-come-to-be-seen.md §3, §6, §7, §7a)", () => {
  const softAt = (i: number) => `https://pictures.example/soft-${i}.webp`;
  const withSoft = (i: number, o: Partial<HallDoor> = {}): HallDoor => door(i, { soft: { url: softAt(i), sha256: bytesToHex(sha256(bytesOf(softAt(i)))) }, ...o });
  /** A fetch that answers each address a turn later, counting how many are on their way at once, of each kind. */
  const pacing = () => {
    const urls: string[] = [];
    let soft = 0;
    let fullNow = 0;
    const most = { soft: 0, full: 0, fullBeforeSofts: 0 };
    let softsDone = 0;
    const fetchFn = (async (url: string) => {
      const u = String(url);
      urls.push(u);
      const isSoft = u.includes("/soft-");
      if (isSoft) most.soft = Math.max(most.soft, ++soft);
      else {
        most.full = Math.max(most.full, ++fullNow);
        if (softsDone === 0) most.fullBeforeSofts++;
      }
      await new Promise((ok) => setImmediate(ok));
      if (isSoft) soft--, softsDone++;
      else fullNow--;
      return { ok: true, arrayBuffer: async () => bytesOf(u).buffer };
    }) as unknown as typeof fetch;
    return { urls, fetchFn, most };
  };

  it("shows a soft picture on every doorway standing, a few fetched at a time, nearest first, and full ones only after", async () => {
    const { createDoorHall, HALL_FETCHING, HALL_PICTURES_MOST } = await import("../src/door-hall.js");
    const p = pacing();
    const hall = createDoorHall({ feed: feeder({ size: 20, pages: 1, doorOf: (i) => withSoft(i) }).feed, fetch: p.fetchFn, sharpen: "near" });
    for (let i = 0; i < 40; i++) {
      hall.update(0.05, head(0));
      await settled(hall);
    }
    const info = hall.info();
    expect(info.softs).toBe(info.gates);
    expect(info.pictures).toBe(HALL_PICTURES_MOST.desk);
    expect(p.most.soft).toBeLessThanOrEqual(HALL_FETCHING.softs);
    expect(p.most.full).toBeLessThanOrEqual(HALL_FETCHING.full);
    // Every soft one was asked before any full one, and the first soft ones were the nearest doors'.
    const firstFull = p.urls.findIndex((u) => !u.includes("/soft-"));
    expect(p.urls.slice(0, firstFull).every((u) => u.includes("/soft-"))).toBe(true);
    expect(p.urls.slice(0, 2).map((u) => Number(/soft-(\d+)/.exec(u)![1]))).toEqual([0, 1]);
    hall.dispose();
  });

  it("sharpens by default: the soft picture a stand-in, the nearest doors' full ones in its place (the owner, 2026-12-16)", async () => {
    const { createDoorHall, HALL_PICTURES_MOST } = await import("../src/door-hall.js");
    const { urls, fetchFn } = counting();
    const hall = createDoorHall({ feed: feeder({ size: 8, pages: 1, doorOf: (i) => withSoft(i) }).feed, fetch: fetchFn });
    for (let i = 0; i < 20; i++) {
      hall.update(0.05, head(0));
      await settled(hall);
    }
    expect(urls.filter((u) => !u.includes("/soft-")).length).toBe(HALL_PICTURES_MOST.desk);
    expect(hall.info()).toMatchObject({ softs: 8, pictures: HALL_PICTURES_MOST.desk });
    hall.dispose();
  });

  it("stays soft where a world asks it never to sharpen: no full picture fetched for a door that has a soft one", async () => {
    const { createDoorHall } = await import("../src/door-hall.js");
    const { urls, fetchFn } = counting();
    const hall = createDoorHall({ feed: feeder({ size: 8, pages: 1, doorOf: (i) => withSoft(i) }).feed, fetch: fetchFn, sharpen: "never" });
    for (let i = 0; i < 20; i++) {
      hall.update(0.05, head(0));
      await settled(hall);
    }
    expect(urls.every((u) => u.includes("/soft-"))).toBe(true);
    expect(hall.info()).toMatchObject({ softs: 8, pictures: 0 });
    hall.dispose();
  });

  it("never fetches a full picture where the hall doesn't sharpen, but a door with no soft one still shows its full one near", async () => {
    const { createDoorHall } = await import("../src/door-hall.js");
    const { urls, fetchFn } = counting();
    const hall = createDoorHall({ feed: feeder({ size: 8, pages: 1, doorOf: (i) => (i === 3 ? door(i) : withSoft(i)) }).feed, fetch: fetchFn, sharpen: "never" });
    for (let i = 0; i < 20; i++) {
      hall.update(0.05, head(0));
      await settled(hall);
    }
    expect(urls.filter((u) => !u.includes("/soft-"))).toEqual([pictureAt(3)]);
    expect(hall.info()).toMatchObject({ softs: 7, pictures: 1 });
    hall.dispose();
  });

  it("gives a slow soft picture up after a while, leaving the door as water, and goes on to the full ones", async () => {
    const { createDoorHall, HALL_FETCHING } = await import("../src/door-hall.js");
    const asked: string[] = [];
    // One door's soft picture never comes, until the hall gives up on it (its signal).
    const fetchFn = ((url: string, init?: RequestInit) => {
      asked.push(String(url));
      if (String(url) === softAt(0)) return new Promise((_ok, no) => init?.signal?.addEventListener("abort", () => no(new Error("given up"))));
      return Promise.resolve({ ok: true, arrayBuffer: async () => bytesOf(String(url)).buffer });
    }) as unknown as typeof fetch;
    const real = globalThis.setTimeout;
    const late: (() => void)[] = [];
    // The hall's own give-up timer, run by the test when it says so.
    globalThis.setTimeout = ((fn: () => void, ms?: number) => (ms === HALL_FETCHING.softS * 1000 ? (late.push(fn), 0) : real(fn, ms))) as unknown as typeof setTimeout;
    try {
      const hall = createDoorHall({ feed: feeder({ size: 4, pages: 1, doorOf: (i) => withSoft(i) }).feed, fetch: fetchFn, sharpen: "near" });
      for (let i = 0; i < 10; i++) {
        hall.update(0.05, head(0));
        await new Promise((ok) => setImmediate(ok));
      }
      // Held by the slow one: no full picture asked for yet.
      expect(asked.filter((u) => !u.includes("/soft-"))).toEqual([]);
      for (const fn of late.splice(0)) fn();
      for (let i = 0; i < 20; i++) {
        hall.update(0.05, head(0));
        await settled(hall);
      }
      expect(hall.info().softs).toBe(3);
      expect(asked.filter((u) => !u.includes("/soft-")).length).toBeGreaterThan(0);
      // Never asked again this visit.
      expect(asked.filter((u) => u === softAt(0))).toHaveLength(1);
      hall.dispose();
    } finally {
      globalThis.setTimeout = real;
    }
  });

  it("keeps moving water on the nearest few and still water beyond", async () => {
    const { createDoorHall } = await import("../src/door-hall.js");
    const hall = createDoorHall({ fetch: counting().fetchFn, feed: feeder({ size: 20, pages: 1 }).feed, waterMost: 6 });
    hall.update(0.016, head(0));
    await settled(hall);
    hall.update(0.016, head(0));
    expect(hall.info().still).toBe(hall.info().gates - 6);
    hall.dispose();
  });
});


describe("a hall's glowing walls (walls: true; glow-walls.ts)", () => {
  it("stand behind both rows of doors, to a little past its end arch, and follow the arch as it moves", async () => {
    const { createDoorHall, HALL_WALL_X, HALL_WALLS_PAST_END } = await import("../src/door-hall.js");
    const plain = createDoorHall({ feed: feeder().feed, fetch: counting().fetchFn });
    expect(plain.info().walls).toBeNull();
    plain.dispose();
    const f = feeder({ size: 6, pages: 1 });
    let motion = true;
    const hall = createDoorHall({ feed: f.feed, fetch: counting().fetchFn, walls: true, motion: () => motion });
    hall.update(0.016, head(0));
    await settled(hall);
    for (let i = 0; i < 20; i++) hall.update(0.05, head(0));
    const info = hall.info();
    expect(info.walls).toMatchObject({ walls: 2, pointable: 0, motes: 0 });
    // Six doors, three rows: the arch at its end, and the walls a little past it.
    expect(info.end.at).toBeGreaterThan(6);
    expect(info.walls!.lengths[0]).toBeCloseTo(info.end.at + HALL_WALLS_PAST_END, 1);
    // Behind the doors (2.2 m out): at HALL_WALL_X either side.
    const xs: number[] = [];
    hall.group.updateMatrixWorld(true);
    hall.group.traverse((o) => {
      if (o.name === "glow-wall") xs.push(Math.round(o.getWorldPosition(new THREE.Vector3()).x * 100) / 100);
    });
    expect(xs.sort((a, b) => a - b)).toEqual([-HALL_WALL_X, HALL_WALL_X]);
    // Motion off: the traces stand still.
    motion = false;
    const t = hall.info().walls!.time;
    hall.update(0.5, head(0));
    expect(hall.info().walls!.time).toBe(t);
    hall.dispose();
  });
});

// Worlds found only through doors (protocol/01-worlds.md): a hall that gathers worlds leaves them out; a hall of a
// world's own doors, or of Saved Doors, shows them; a list by another key never brings one.
describe("a hall, and worlds found only through doors", () => {
  const announced = async (i: number, doorsOnly: boolean, key: Uint8Array) => {
    const { buildWorldEvent, finalizeEvent } = await import("@nswp/core");
    return finalizeEvent(buildWorldEvent({ d: `w${i}`, title: `World ${i}`, url: `https://world-${i}.example/`, createdAt: 1794430800, ...(doorsOnly ? { discovery: "doors" as const } : {}) }), key);
  };
  const keyA = sha256(new TextEncoder().encode("discovery test key a"));
  const keyB = sha256(new TextEncoder().encode("discovery test key b"));

  it("says which doors each hall shows", async () => {
    const { hallMayShow } = await import("../src/door-hall.js");
    const { buildListEvent, finalizeEvent } = await import("@nswp/core");
    const doors = await announced(1, true, keyA);
    const open = await announced(2, false, keyA);
    const listBy = (key: Uint8Array) => finalizeEvent(buildListEvent({ d: "l", title: "L", worlds: [`37300:${doors.pubkey}:w1`], createdAt: 1794430800 }), key);
    expect(hallMayShow({ announcement: doors }, "feed")).toBe(false);
    expect(hallMayShow({ announcement: doors }, "search")).toBe(false);
    expect(hallMayShow({ announcement: open }, "feed")).toBe(true);
    expect(hallMayShow({ announcement: doors })).toBe(true);
    expect(hallMayShow({ announcement: doors }, "saved")).toBe(true);
    expect(hallMayShow({}, "feed")).toBe(true);
    // Through a list: by its own key, shown; by another's, left out, unless the hall is of doors that name it.
    expect(hallMayShow({ announcement: doors, listedBy: listBy(keyA) })).toBe(true);
    expect(hallMayShow({ announcement: doors, listedBy: listBy(keyB) })).toBe(false);
    expect(hallMayShow({ announcement: doors, listedBy: listBy(keyB) }, "door")).toBe(true);
    expect(hallMayShow({ announcement: doors }, { list: open.pubkey })).toBe(true);
  });

  it("a feed's hall stands no door to a world found only through doors; a world's own hall stands it", async () => {
    const { createDoorHall } = await import("../src/door-hall.js");
    const events = await Promise.all([0, 1, 2, 3].map((i) => announced(i, i % 2 === 1, keyA)));
    const doorOf = (i: number) => door(i, { announcement: events[i]! });
    for (const [through, want] of [["feed", 2], [undefined, 4]] as const) {
      const f = feeder({ size: 4, pages: 1, doorOf });
      const hall = createDoorHall({ fetch: counting().fetchFn, feed: f.feed, ...(through ? { through } : {}) });
      hall.update(0.016, head(0));
      await settled(hall);
      hall.update(0.016, head(0));
      expect(hall.info().doors).toBe(want);
      hall.dispose();
    }
  });
});

// The hall's frame (door-hall.ts `update`), done with less: the page's end words cleaned only when they change, and each
// doorway's distance worked out from the hall's own world matrix. The same as before, wherever the hall stands.
describe("a hall's frame", () => {
  it("cleans the page's own end words once, not every frame, and again when they change", async () => {
    const { createDoorHall } = await import("../src/door-hall.js");
    let words = "  Search\u0001 above ";
    const hall = createDoorHall({ fetch: counting().fetchFn, feed: async () => ({ doors: [], next: null }), endWords: () => words });
    hall.update(0.016, head(0));
    await settled(hall);
    hall.update(0.016, head(0));
    expect(hall.info().says).toBe("Search above");
    const replace = vi.spyOn(String.prototype, "replace");
    const ofWords = () => replace.mock.contexts.filter((c) => String(c) === words).length;
    for (let i = 0; i < 30; i++) hall.update(0.016, head(0));
    expect(ofWords()).toBe(0);
    words = "Find\nmore";
    hall.update(0.016, head(0));
    expect(hall.info().says).toBe("Find more");
    expect(ofWords()).toBeGreaterThan(0);
    replace.mockRestore();
    hall.dispose();
  });

  /** An upright phone as Cyberspace has it, ten metres along the hall and looking `turned` to the right of straight ahead. */
  const phoneAt = (along: number, turned = 0) => {
    const camera = new THREE.PerspectiveCamera(62, 390 / 844, 0.05, 300);
    camera.position.copy(head(along));
    camera.rotation.y = -turned;
    camera.updateMatrixWorld(true);
    return camera;
  };
  const doorsOf = (urls: string[]) => urls.map((u) => Number(/\/(\d+)\.webp$/.exec(u)![1]));

  it("gives its few pictures to the doors in sight, nearest first: on an upright phone those are none of the nearest", async () => {
    const { createDoorHall, HALL_PICTURES_MOST } = await import("../src/door-hall.js");
    const run = async (camera?: THREE.Camera) => {
      salt++;
      const { urls, fetchFn } = counting();
      const hall = createDoorHall({ feed: feeder({ size: 20, pages: 1 }).feed, fetch: fetchFn, device: () => "phone" });
      for (let i = 0; i < 20; i++) {
        hall.update(0.05, head(10), camera);
        await settled(hall);
      }
      expect(hall.info().pictures).toBe(HALL_PICTURES_MOST.phone);
      hall.dispose();
      return doorsOf(urls);
    };
    // Rows stand at 3 m and every 2.5 m after. From 10 m an opening comes into this view about 7.4 m ahead: the rows at 18 and 20.5 m.
    expect(await run(phoneAt(10))).toEqual([12, 13, 14, 15]);
    // With no camera, and so nothing known of what is in sight: the nearest, as before.
    expect(await run()).toEqual([6, 7, 4, 5]);
  });

  it("walking on, the pictures go ahead with the visitor, and never more at once than the device takes", async () => {
    const { createDoorHall, HALL_PICTURES_MOST } = await import("../src/door-hall.js");
    const { urls, fetchFn } = counting();
    const hall = createDoorHall({ feed: feeder({ size: 20, pages: 3 }).feed, fetch: fetchFn, device: () => "phone" });
    for (let along = 0; along <= 40; along += 0.12) {
      hall.update(0.05, head(along), phoneAt(along));
      await settled(hall);
      expect(hall.info().pictures).toBeLessThanOrEqual(HALL_PICTURES_MOST.phone);
    }
    // Each asked for once, in the order they come into sight, well before they are reached: the last stand 7.4 m ahead or more.
    const asked = doorsOf(urls);
    expect(new Set(asked).size).toBe(asked.length);
    expect(asked).toEqual([...asked].sort((a, b) => a - b));
    expect(Math.max(...asked)).toBeGreaterThanOrEqual(37);
    hall.dispose();
  });

  it("a quick turn of the head fetches nothing; a look that stays does, and looking back fetches nothing again", async () => {
    const { createDoorHall } = await import("../src/door-hall.js");
    const { urls, fetchFn } = counting();
    const hall = createDoorHall({ feed: feeder({ size: 20, pages: 1 }).feed, fetch: fetchFn, device: () => "phone" });
    const look = async (turned: number, seconds: number) => {
      for (let i = 0; i < Math.round(seconds / 0.05); i++) {
        hall.update(0.05, head(10), phoneAt(10, turned));
        await settled(hall);
      }
    };
    await look(0, 1);
    expect(doorsOf(urls)).toEqual([12, 13, 14, 15]);
    for (let k = 0; k < 5; k++) {
      await look(Math.PI / 2, 0.2);
      await look(0, 0.2);
    }
    expect(urls).toHaveLength(4);
    // The door beside them, looked at: its picture comes.
    await look(Math.PI / 2, 1);
    expect(doorsOf(urls)).toContain(7);
    const then = urls.length;
    await look(0, 1);
    expect(urls).toHaveLength(then);
    hall.dispose();
  });

  it("pictures held out of sight give way: with fewer doors in sight than there are pictures, those in sight get theirs", async () => {
    const { createDoorHall, HALL_PICTURES_MOST } = await import("../src/door-hall.js");
    // Short halls, and so the last rows of any: how many doors, where the visitor stands, and the only two in sight there.
    for (const [doors, along, seen] of [[8, 2, [6, 7]], [10, 4, [8, 9]], [12, 6, [10, 11]]] as const)
      for (const [before, camera] of [["with no camera", undefined], ["looking back", phoneAt(along, Math.PI)], ["looking to the side", phoneAt(along, Math.PI / 2)]] as const) {
        salt++;
        const { urls, fetchFn } = counting();
        const hall = createDoorHall({ feed: feeder({ size: doors, pages: 1 }).feed, fetch: fetchFn, device: () => "phone" });
        const look = async (at: THREE.Camera | undefined, seconds: number) => {
          for (let i = 0; i < Math.round(seconds / 0.05); i++) {
            hall.update(0.05, head(along), at);
            await settled(hall);
          }
        };
        const said = `${doors} doors, from ${along} m, first ${before}`;
        await look(camera, 2);
        // The four pictures there are have gone to others: otherwise this would show nothing.
        expect(hall.info().pictures, said).toBe(HALL_PICTURES_MOST.phone);
        expect(doorsOf(urls).filter((i) => (seen as readonly number[]).includes(i)), said).toEqual([]);
        await look(phoneAt(along), 1);
        expect(doorsOf(urls).filter((i) => (seen as readonly number[]).includes(i)), said).toEqual([...seen]);
        expect(hall.info().pictures, said).toBe(HALL_PICTURES_MOST.phone);
        hall.dispose();
      }
  });

  it("ranks its doors nearest first by where they stand in the world, however the hall is placed", async () => {
    const { createDoorHall } = await import("../src/door-hall.js");
    /** The full pictures a hall fetches, in order, for a visitor standing at `at` in the hall's own frame. */
    const run = async (place: (root: THREE.Object3D) => void) => {
      // Pictures of its own (the pictures a hall has are kept for the page, by their hash).
      salt++;
      const { urls, fetchFn } = counting();
      const hall = createDoorHall({ feed: feeder({ size: 12, pages: 1 }).feed, fetch: fetchFn });
      const root = new THREE.Group();
      place(root);
      root.add(hall.group);
      root.updateMatrixWorld(true);
      // Down the hall and off to one side: the nearest are the doors on that side, a few rows in.
      const at = (local: THREE.Vector3) => root.localToWorld(local.clone());
      const visitor = new THREE.Vector3(1.2, 1.6, -9);
      for (let i = 0; i < 20; i++) {
        hall.update(0.05, at(visitor));
        await settled(hall);
      }
      hall.dispose();
      return urls;
    };
    const plain = await run(() => {});
    const placed = await run((root) => {
      root.position.set(40, 2, -15);
      root.rotation.set(0, 2.1, 0);
    });
    expect(plain.length).toBeGreaterThan(0);
    expect(placed).toEqual(plain);
    // And not the order of a hall standing at the world's origin: the placing is what decides it.
    expect(plain).not.toEqual([...plain].sort());
  });
});

describe("the names of its far doors", () => {
  const seenFrom = async (z: number, o: { farNames?: boolean } = {}) => {
    const { createDoorHall } = await import("../src/door-hall.js");
    const { WARM } = await import("../src/warm.js");
    const scene = new THREE.Scene();
    const hall = createDoorHall({ feed: feeder({ size: 4, pages: 1 }).feed, fetch: counting().fetchFn, ...o });
    scene.add(hall.group);
    const eyes = new THREE.Vector3(0, 1.6, z);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      hall.update(0.016, eyes);
      await settled(hall);
      hall.update(0.016, eyes);
      vi.advanceTimersByTime(WARM.doorsWithinMs);
    } finally {
      vi.useRealTimers();
    }
    const step = (at: number, times = 40) => {
      eyes.z = at;
      for (let i = 0; i < times; i++) hall.update(0.05, eyes);
    };
    step(z);
    /** Over each door: how much of its sign shows, and its name alone. */
    const over = () =>
      hall.gates().map((g) => {
        const [sign, far] = g.group.children.filter((c) => (c as THREE.Sprite).isSprite) as THREE.Sprite[];
        return { sign: sign!.material.opacity, name: far?.visible ? far.material.opacity : 0 };
      });
    return { hall, step, over };
  };
  it("stand in their signs' place from afar, and the signs are back as one walks up", async () => {
    const { hall, step, over } = await seenFrom(9);
    expect(hall.info().names.filter((n) => n.shows === "name").length).toBeGreaterThanOrEqual(2);
    expect(over().filter((o) => o.name === 1 && o.sign === 0).length).toBeGreaterThanOrEqual(2);
    step(-1);
    expect(over().slice(0, 2)).toEqual([{ sign: 1, name: 0 }, { sign: 1, name: 0 }]);
    hall.dispose();
  });
  it("are left out where the hall says so", async () => {
    const { hall, over } = await seenFrom(9, { farNames: false });
    expect(hall.info().names).toEqual([]);
    expect(over().every((o) => o.sign === 1 && o.name === 0)).toBe(true);
    hall.dispose();
  });
});
