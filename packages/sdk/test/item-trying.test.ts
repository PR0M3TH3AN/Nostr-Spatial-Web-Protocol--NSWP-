// Trying an unsigned item on the builder's own machine (docs/backlog/items-made-by-strangers.md, slice 3): the item
// store takes `trying` only on a host of the kit's own local serving, answers a tried item from that list alone (no
// relay, no keep), and the room never says one and never takes one from anyone else. The Bag shows each as a "Try"
// tile that says plainly it is seen only by you, and a press never puts it in the bag.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getPublicKey, ITEM_KIND, TRYING_MAKER } from "@nswp/core";
import { createItemStore } from "../src/item-store.js";
import { addBagControls, TRYING_WORDS } from "../src/bagging.js";
import type { Bag } from "../src/bag.js";
import type { Controls, UiAction } from "../src/ui/model.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";

const H = (c: string) => c.repeat(64);
const mug = { d: "my-mug", title: "My mug", model: { url: "https://192.168.68.84:4396/try/a.glb", sha256: H("a") }, size: [0.1, 0.1, 0.1] as [number, number, number] };
const broken = { ...mug, d: "Broken Thing" };
const MUG = `${ITEM_KIND}:${TRYING_MAKER}:my-mug`;
const starterMug = (JSON.parse(readFileSync(join(__dirname, "..", "..", "..", "sites", "items", "items.json"), "utf8")) as { d: string; model: { sha256: string } }[]).find((i) => i.d === "tin-mug")!;

describe("createItemStore({ trying })", () => {
  const store = (host: string) => {
    const asked: unknown[] = [];
    const s = createItemStore({ trying: [mug, broken], host: () => host, keep: null, relays: ["wss://relay.stand-in.test"], query: (async (_relays: unknown, filter: unknown) => (asked.push(filter), { events: [], eose: [] })) as never });
    return { s, asked };
  };

  it("takes them on a host of the kit's own local serving: one with an error left out, nothing asked of a relay", async () => {
    for (const host of ["192.168.68.84", "localhost", "grove.test"]) {
      const { s, asked } = store(host);
      expect(s.trying().map((i) => i.id)).toEqual([MUG]);
      expect((await s.describe(MUG))?.title).toBe("My mug");
      expect(s.known(MUG)?.maker).toBe(TRYING_MAKER);
      expect(await s.describe(`${ITEM_KIND}:${TRYING_MAKER}:broken-thing`)).toBeNull();
      expect(asked).toEqual([]);
    }
  });

  it("fetches a tried item's model from the page's own host, where it is, and nowhere else; checked by its hash", async () => {
    const mugFile = new Uint8Array(readFileSync(join(__dirname, "..", "..", "..", "sites", "items", "models", `${starterMug.model.sha256}.glb`)));
    const own = { ...mug, model: { url: `https://192.168.68.84:4396/try/${starterMug.model.sha256}.glb`, sha256: starterMug.model.sha256 } };
    const asked: string[] = [];
    const s = createItemStore({ trying: [own], host: () => "192.168.68.84", keep: null, fetchBytes: async (url) => (asked.push(url), url.startsWith("/try/") ? mugFile : null), query: (async () => ({ events: [], eose: [] })) as never });
    const got = await s.modelBytes(s.trying()[0]!);
    expect(got?.bytes.length).toBe(mugFile.length);
    // At its path on this page's own address: whatever its scheme and port, the page serves it.
    expect(asked).toEqual([`/try/${starterMug.model.sha256}.glb`]);
    // A file that isn't the one its hash names is refused, as any is.
    const lied = createItemStore({ trying: [own], host: () => "192.168.68.84", keep: null, fetchBytes: async () => new Uint8Array([1, 2, 3]), query: (async () => ({ events: [], eose: [] })) as never });
    expect(await lied.modelBytes(lied.trying()[0]!)).toBeNull();
  });

  it("fetches it at its path on a page served over plain http, as the world template's `npm run dev` is", async () => {
    const mugFile = new Uint8Array(readFileSync(join(__dirname, "..", "..", "..", "sites", "items", "models", `${starterMug.model.sha256}.glb`)));
    // The description names an https address on the page's host (it must name https); the page is http://127.0.0.1:5173.
    const own = { ...mug, model: { url: `https://127.0.0.1/try/${starterMug.model.sha256}.glb`, sha256: starterMug.model.sha256 } };
    const asked: string[] = [];
    const s = createItemStore({ trying: [own], host: () => "127.0.0.1", keep: null, fetchBytes: async (url) => (asked.push(url), url.startsWith("/try/") ? mugFile : null), query: (async () => ({ events: [], eose: [] })) as never });
    expect((await s.modelBytes(s.trying()[0]!))?.bytes.length).toBe(mugFile.length);
    expect(asked).toEqual([`/try/${starterMug.model.sha256}.glb`]);
  });

  it("ignores them anywhere else, and still never asks a relay for a tried item's coordinate", async () => {
    for (const host of ["grove.bitblocks.network", "example.com", "127.0.0.2", "169.254.1.1", "100.121.92.77"]) {
      const { s, asked } = store(host);
      expect(s.trying()).toEqual([]);
      expect(await s.describe(MUG)).toBeNull();
      expect(s.known(MUG)).toBeNull();
      expect(asked).toEqual([]);
    }
  });
});

describe("the room and a tried item", () => {
  let RoomSession: typeof import("../src/room.js").RoomSession;
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
    vi.stubGlobal("location", { origin: "https://world.example", pathname: "/" });
    vi.stubGlobal("RTCPeerConnection", class {
      connectionState = "connected";
      signalingState = "stable";
      close() {}
      getTransceivers() { return []; }
    });
    ({ RoomSession } = await import("../src/room.js"));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const room = () => {
    const s = new RoomSession({ world: "https://world.example/", relays: [] });
    const internals = s as unknown as { createPeer(pubkey: string): { member: { holding?: string } }; wirePoseChannel(peer: unknown, ch: unknown): void };
    const peer = internals.createPeer(getPublicKey(sha256(utf8ToBytes("nswp trying test ben"))));
    const sent: string[] = [];
    const ch: Record<string, unknown> = { readyState: "open", send: (t: string) => void sent.push(t) };
    internals.wirePoseChannel(peer, ch);
    (ch.onopen as () => void)();
    return { s, member: peer.member, sent, say: (text: string) => (ch.onmessage as (e: { data: string }) => void)({ data: text }) };
  };
  const SIGNED = `${ITEM_KIND}:${H("b")}:lantern`;

  it("never says one: to everyone else this visitor holds nothing", () => {
    const r = room();
    r.sent.length = 0;
    r.s.setHolding(MUG);
    vi.advanceTimersByTime(3000);
    expect(r.s.self.holding).toBeUndefined();
    expect(r.sent.filter((t) => t.startsWith("hold:") && t !== "hold:")).toEqual([]);
    r.s.setHolding(SIGNED);
    vi.advanceTimersByTime(100);
    expect(r.sent).toContain(`hold:${SIGNED}`);
  });

  it("never takes one from anyone else: a tried item's coordinate said by another is holding nothing", () => {
    const r = room();
    r.say(`hold:${SIGNED}`);
    expect(r.member.holding).toBe(SIGNED);
    r.say(`hold:${MUG}`);
    expect(r.member.holding).toBeUndefined();
  });
});

describe("the Bag and a tried item", () => {
  const tab = async (me: string | null, host = "192.168.68.84") => {
    const actions = new Map<string, UiAction>();
    const said: string[] = [];
    const controls = { add: (...xs: UiAction[]) => xs.forEach((x) => actions.set(x.id, x)), remove: (id: string) => void actions.delete(id), addSection: () => {}, say: (t: string) => void said.push(t), signal: () => {} } as unknown as Controls;
    const added: string[] = [];
    const bag = { items: () => [], looking: () => null, load: async () => [], canChange: () => true, canAdd: () => true, add: async (item: string) => (added.push(item), { ok: true, said: "Put in your bag." }), remove: async () => ({ ok: true, said: "" }), start: async () => ({ ok: true, said: "" }), tints: () => ({}), setTints: () => {}, onChange: () => () => {} } as unknown as Bag;
    const items = createItemStore({ trying: [mug], host: () => host, keep: null, query: (async () => ({ events: [], eose: [] })) as never });
    let held = "";
    const bagging = addBagControls(controls, { bag, items, me: () => me, rule: () => "allowed", holding: () => held, hold: async (item) => ((held = item), { ok: true, said: item ? "You are trying My mug." : "Put away." }) });
    bagging.refresh();
    return { actions, said, added, held: () => held, press: (id: string) => actions.get(id)?.act?.() };
  };
  const label = (a: UiAction | undefined) => (typeof a?.label === "function" ? (a.label as () => string)() : a?.label);

  it("shows each as a Try tile that says plainly nobody else sees it, with a key of theirs or without", async () => {
    for (const me of ["e".repeat(64), null]) {
      const t = await tab(me);
      expect(label(t.actions.get("bag-try-my-mug"))).toBe(`Try: My mug. ${TRYING_WORDS}`);
      expect(TRYING_WORDS).toBe("Not published: seen only by you, on this machine.");
    }
  });

  it("holds it with one press and never puts it in their bag; and shows none on a public host", async () => {
    const t = await tab("e".repeat(64));
    await t.press("bag-try-my-mug");
    expect(t.held()).toBe(MUG);
    expect(t.added).toEqual([]);
    const away = await tab("e".repeat(64), "grove.bitblocks.network");
    expect([...away.actions.keys()].filter((id) => id.startsWith("bag-try-"))).toEqual([]);
  });
});
