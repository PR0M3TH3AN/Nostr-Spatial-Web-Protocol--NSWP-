// "More about this world" (door-details.ts): what is asked, when, and what is shown of a door's world. And the door's
// title it is pressed on (door-title.ts).
import { buildWorldEvent, finalizeEvent, type NostrEvent, type WorldInput } from "@nswp/core";
import { describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { createDoorDetails, DOOR_DETAILS_LEFT, DOOR_DETAILS_SAY, newestAnnouncement, type DoorDetailsOptions } from "../src/door-details.js";
import { createDoorTitle } from "../src/door-title.js";
import { checkHallDoor } from "../src/follow-hall.js";
import type { Panels } from "../src/panels.js";

const KEY = "11".repeat(32);
const H = (c: string) => c.repeat(32);
const note = (over: Partial<WorldInput> = {}, at = 1_760_000_000, key = KEY): NostrEvent =>
  finalizeEvent(
    {
      ...buildWorldEvent({
        d: "museum",
        title: "Museum",
        url: "https://museum.example/",
        summary: "Three wings of art",
        previews: [{ url: "https://museum.example/p.webp", type: "pano", sha256: H("ab"), width: 2048, height: 1024 }],
        modes: ["immersive-vr"],
        ...over,
      }),
      created_at: at,
    } as never,
    Uint8Array.from(Buffer.from(key, "hex")),
  );
const first = note();
const PLACE = `37300:${first.pubkey}:museum`;
const flush = async () => {
  for (let i = 0; i < 12; i++) await new Promise((ok) => setTimeout(ok, 0));
};

const setUp = (answer: NostrEvent[] | "never", more: Partial<DoorDetailsOptions> = {}) => {
  const asked: unknown[] = [];
  const said: string[] = [];
  const fetched: string[] = [];
  let full = false;
  const panels = {
    open(content: any) {
      if (full) throw new Error("full");
      const group = new THREE.Group();
      let closed = false;
      return { group, source: content, close: () => void (closed || ((closed = true), content.onClose?.())) } as never;
    },
  } as unknown as Panels;
  const details = createDoorDetails({
    panels,
    relays: ["wss://one.example", "wss://two.example"],
    query: (async (relays: string[], filter: unknown, _ms: number, o?: { onRest?: (g: unknown) => void }) => {
      asked.push(filter);
      if (answer === "never") return { events: [], relays: Object.fromEntries(relays.map((r) => [r, "timeout"])) };
      void o;
      return { events: answer, relays: Object.fromEntries(relays.map((r) => [r, "eose"])) };
    }) as never,
    fetch: async (f) => (fetched.push(f.url), { bytes: null, why: "failed" }),
    measure: (t, f) => t.length * Number.parseFloat(f.split(" ")[1]!) * 0.55,
    say: (l) => said.push(l),
    ...more,
  });
  return { details, asked, said, fetched, fill: () => (full = true) };
};
const door = (over = {}) => ({ title: "The Museum", url: "https://museum.example/", coordinate: PLACE, verified: true, enter: vi.fn(), ...over });
const now = (h: { view(): any } | null) => {
  const { view, layout } = h!.view();
  return { standing: view.standing, title: view.details.title, whose: view.details.whose, ids: layout.boxes.map((b: any) => b.id) as string[] };
};

describe("more about a door's world", () => {
  it("asks for that one announcement at the press, says it is reading, then shows it", async () => {
    const { details, asked, fetched } = setUp([first]);
    expect(asked).toEqual([]);
    const h = details.about(door());
    // At once: whose door it is, the way in and the way out, and nothing that isn't known: no price, no "Free".
    expect(now(h)).toMatchObject({ standing: DOOR_DETAILS_SAY.reading, title: "The Museum", whose: "museum.example" });
    expect(now(h).ids).not.toContain("cost");
    expect(now(h).ids).toEqual(expect.arrayContaining(["enter", "close"]));
    await flush();
    expect(asked[0]).toMatchObject({ kinds: [37300], authors: [first.pubkey], "#d": ["museum"] });
    expect(now(h)).toMatchObject({ standing: undefined, title: "Museum", whose: "As Museum describes itself" });
    expect(now(h).ids).toEqual(expect.arrayContaining(["gallery", "summary", "cost"]));
    // Its door's picture is asked for only now.
    expect(fetched).toEqual(["https://museum.example/p.webp"]);
    // Again within a few minutes: nothing is asked again.
    details.about(door());
    await flush();
    expect(asked).toHaveLength(1);
    expect(now(details.current)).toMatchObject({ standing: undefined, title: "Museum" });
  });

  it("no relay answered: it says so, and the way in is still there", async () => {
    const { details } = setUp("never");
    const d = door();
    const h = details.about(d);
    await flush();
    expect(now(h)).toMatchObject({ standing: DOOR_DETAILS_SAY.none });
    h!.press("enter");
    expect(d.enter).toHaveBeenCalledTimes(1);
    expect(details.current).toBeNull();
  });

  it("an announcement for another address than the door's is never shown", async () => {
    const { details, fetched } = setUp([note({ url: "https://elsewhere.example/" })]);
    const h = details.about(door());
    await flush();
    expect(now(h)).toMatchObject({ standing: DOOR_DETAILS_SAY.elsewhere, title: "The Museum" });
    expect(fetched).toEqual([]);
  });

  it("the newest one that is really that world's: not a stranger's, not a changed one, not an older one", () => {
    const older = note({ title: "Older" }, 1_750_000_000);
    const stranger = note({ title: "Stranger" }, 1_770_000_000, "22".repeat(32));
    const changed = { ...note({ title: "Real" }, 1_780_000_000), content: "changed" };
    const other = note({ d: "garden", title: "Garden" }, 1_770_000_000);
    expect(newestAnnouncement([older, stranger, changed, other, first], PLACE)?.title).toBe("Museum");
    expect(newestAnnouncement([stranger, other], PLACE)).toBeNull();
  });

  it("a door that came with its announcement shows it at once and asks no relay; its site is asked at the press", async () => {
    const { details, asked } = setUp([]);
    const world = checkHallDoor({ destination: { url: "https://museum.example/" }, label: "x", announcement: first } as never).world;
    expect(world?.title).toBe("Museum");
    let answer: (yes: boolean) => void = () => {};
    const check = vi.fn(() => new Promise<boolean | null>((ok) => (answer = ok)));
    const h = details.about(door({ world, verified: null, check }));
    expect(now(h)).toMatchObject({ standing: undefined, whose: "As announced for museum.example, not verified" });
    expect(check).toHaveBeenCalledTimes(1);
    answer(true);
    await flush();
    expect(now(h).whose).toBe("As Museum describes itself");
    expect(asked).toEqual([]);
  });

  it("a paid world: no Buy, and never said to be free", async () => {
    const { details } = setUp([note({ access: [`30078:${first.pubkey}:day`] })]);
    const h = details.about(door());
    await flush();
    const cost = h!.view().layout.boxes.find((b) => b.id === "cost")!.lines.join(" ");
    expect(cost).toBe("Walking in is free. Part of this world is paid.");
    expect(now(h).ids).not.toContain("buy");
  });

  it("an answer that comes after it was closed, or for the door before, changes nothing", async () => {
    const { details } = setUp([first]);
    details.about(door());
    details.close();
    const h = details.about(door({ title: "Another", url: "https://another.example/", coordinate: null }));
    await flush();
    expect(now(h)).toMatchObject({ title: "Another", standing: DOOR_DETAILS_SAY.unsaid });
  });

  it("is put away once they walk off, and says so where there is no room for it", () => {
    const { details, said, fill } = setUp([first]);
    details.about(door());
    details.update({ x: DOOR_DETAILS_LEFT - 0.1, y: 1.6, z: 0 });
    expect(details.current).not.toBeNull();
    details.update({ x: DOOR_DETAILS_LEFT + 0.1, y: 1.6, z: 0 });
    expect(details.current).toBeNull();
    fill();
    expect(details.about(door())).toBeNull();
    expect(said).toEqual([DOOR_DETAILS_SAY.full]);
  });
});

describe("a door's title", () => {
  const title = () => {
    const t = createDoorTitle(new THREE.Color(0xffb703), "#ffffff");
    t.fit(2.2, 0.3);
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    camera.position.set(0, 1.6, 3);
    camera.updateMatrixWorld(true);
    t.group.updateMatrixWorld(true);
    const ray = new THREE.Raycaster();
    ray.camera = camera;
    const aim = (x: number, y: number, z = 0) => {
      ray.set(camera.position, new THREE.Vector3(x, y, z).sub(camera.position).normalize());
      return ray.intersectObject(t.target, false);
    };
    return { t, aim };
  };

  it("is met where its sign is, from any side, and is met as the door's own title", () => {
    const { t, aim } = title();
    const y = t.group.position.y;
    expect(aim(0, y)[0]?.object).toBe(t.target);
    expect(aim(0.9, y)).toHaveLength(1);
    expect(aim(1.4, y)).toHaveLength(0);
    // Below it is the door, not the title.
    expect(aim(0, y - 0.6)).toHaveLength(0);
  });

  it("draws nothing until it is lit", () => {
    const { t } = title();
    t.light(0, 0.016);
    expect(t.group.children.filter((c) => (c as THREE.Sprite).isSprite)).toEqual([]);
    expect(() => t.dispose()).not.toThrow();
  });
});
