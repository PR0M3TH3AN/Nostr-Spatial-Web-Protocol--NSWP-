/**
 * Each identity's list of devices signed out, read at most once a day and kept (devices-out.ts; protocol/10-identity.md,
 * "Signing a device out"). Relays are stand-ins: nothing here reaches the network.
 */
import { describe, expect, it } from "vitest";
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { buildDevicesOut, finalizeEvent, getPublicKey, type Filter, type NostrEvent, type QueryResult } from "@nswp/core";
import { createDevicesOut, DEVICES_OUT_EVERY_MS, DEVICES_OUT_RETRY_MS } from "../src/devices-out.js";

const key = (n: number) => sha256(utf8ToBytes(`nswp devices out test key ${n}`));
const ID = getPublicKey(key(1));
const DEVICE = getPublicKey(key(2));
const T = 1_800_000_000;

/** Relays that hold these events, and say how they answered; and a count of how often they were asked. */
function relays(events: NostrEvent[], said = "eose") {
  const asked: Filter[] = [];
  const query = async (urls: string[], filter: Filter): Promise<QueryResult> => {
    asked.push(filter);
    const authors = filter.authors ?? [];
    return { events: said === "eose" ? events.filter((e) => authors.includes(e.pubkey) && filter.kinds?.includes(e.kind)) : [], relays: Object.fromEntries(urls.map((u) => [u, said])) };
  };
  return { query, asked };
}
function storage() {
  const kept = new Map<string, string>();
  return { kept, getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
}

describe("an identity's list of devices signed out", () => {
  it("is read from relays, kept, and not read again for a day", async () => {
    const list = finalizeEvent(buildDevicesOut({ devices: [{ device: DEVICE, before: T }], createdAt: T }), key(1));
    const r = relays([list]);
    let now = T * 1000;
    const store = storage();
    const out = createDevicesOut({ relays: ["wss://a.example", "wss://b.example", "wss://c.example"], query: r.query, now: () => now, storage: store });
    expect(out.known(ID)).toBeUndefined();
    expect((await out.ask(ID))?.get(DEVICE)).toBe(T);
    const times = r.asked.length;
    // Their own relay list is looked for too, to ask their relays: and the list itself, by its address.
    expect(r.asked).toContainEqual(expect.objectContaining({ kinds: [37312], authors: [ID], "#d": ["nswp-devices-out"] }));
    now += DEVICES_OUT_EVERY_MS - 1;
    expect((await out.ask(ID))?.get(DEVICE)).toBe(T);
    expect(r.asked.length).toBe(times);
    // Kept on the device: a new page knows it at once.
    const again = createDevicesOut({ query: r.query, now: () => now, storage: store });
    expect(again.known(ID)?.get(DEVICE)).toBe(T);
    now += 2;
    await out.ask(ID);
    expect(r.asked.length).toBeGreaterThan(times);
  });

  it("is a list with nobody on it where the relays answered and none had one", async () => {
    const out = createDevicesOut({ relays: ["wss://a.example", "wss://b.example", "wss://c.example"], query: relays([]).query, now: () => T * 1000, storage: storage() });
    expect((await out.ask(ID))?.size).toBe(0);
    expect(out.known(ID)?.size).toBe(0);
  });

  it("isn't taken from anyone but the identity, and is unknown where nobody answered", async () => {
    const someoneElse = finalizeEvent(buildDevicesOut({ devices: [{ device: DEVICE, before: T }], createdAt: T }), key(3));
    const forged = { ...someoneElse, pubkey: ID };
    const out = createDevicesOut({ relays: ["wss://a.example", "wss://b.example", "wss://c.example"], query: relays([forged]).query, now: () => T * 1000, storage: storage() });
    expect((await out.ask(ID))?.get(DEVICE)).toBeUndefined();
    const silent = createDevicesOut({ relays: ["wss://a.example"], query: relays([], "timeout").query, now: () => T * 1000, storage: storage() });
    expect(await silent.ask(ID)).toBeUndefined();
    expect(silent.known(ID)).toBeUndefined();
  });

  it("is tried again after an hour where no relay answered, and not for a day once one did", async () => {
    const list = finalizeEvent(buildDevicesOut({ devices: [{ device: DEVICE, before: T }], createdAt: T }), key(1));
    let said = "timeout";
    const asked: Filter[] = [];
    const query = async (urls: string[], filter: Filter): Promise<QueryResult> => {
      asked.push(filter);
      const found = said === "eose" && (filter.authors ?? []).includes(ID) && filter.kinds?.includes(37312) ? [list] : [];
      return { events: found, relays: Object.fromEntries(urls.map((u) => [u, said])) };
    };
    let now = T * 1000;
    const out = createDevicesOut({ relays: ["wss://a.example", "wss://b.example", "wss://c.example"], query, now: () => now, storage: storage() });
    expect(await out.ask(ID)).toBeUndefined();
    const once = asked.length;
    now += DEVICES_OUT_RETRY_MS - 1;
    expect(await out.ask(ID)).toBeUndefined();
    expect(asked.length).toBe(once);
    // An hour on, the relays are back: read, and kept for the day.
    said = "eose";
    now += 2;
    expect((await out.ask(ID))?.get(DEVICE)).toBe(T);
    const read = asked.length;
    expect(read).toBeGreaterThan(once);
    now += DEVICES_OUT_RETRY_MS * 2;
    await out.ask(ID);
    expect(asked.length).toBe(read);
  });
});
