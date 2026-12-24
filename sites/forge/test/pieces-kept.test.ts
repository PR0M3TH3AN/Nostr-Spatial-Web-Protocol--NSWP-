import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readBounded, readExample, readPin, readPins, readPublicPin, savePart, verifyDoorMedia } from "../src/release.js";
import type { Pin } from "../src/release-codec.js";
import { sha256Hex } from "../src/voxel/canonical.js";
import * as hosts from "../../../packages/sdk/src/file-hosts.js";

const host = "https://files.example.org/";
type Answer = Uint8Array | number | "never" | "gone";
/** A browser with a cache of its own: what each way of asking gets, in order. The last answer stays. */
let kept: Answer[], server: Answer[], asked: string[];
const answer = (a: Answer, signal: AbortSignal) => {
  if (a === "gone") throw new TypeError("Failed to fetch");
  if (a === "never") return new Promise<Response>((_, fail) => signal.addEventListener("abort", () => fail(signal.reason)));
  return typeof a === "number" ? new Response("no", { status: a }) : new Response(a.slice());
};
beforeEach(() => {
  kept = []; server = []; asked = [];
  // One address for each file, so that a count is a count of asks and not of mirrors.
  vi.spyOn(hosts, "addressesFor").mockImplementation((_hash, url) => [url!]);
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
    asked.push(init.cache!);
    expect(init).toMatchObject({ credentials: "omit", referrerPolicy: "no-referrer", redirect: "error" });
    init.signal!.throwIfAborted();
    const from = init.cache === "force-cache" && kept.length ? kept : server;
    return answer(from.length > 1 ? from.shift()! : from[0], init.signal!);
  }));
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const body = new Uint8Array([1, 2, 3, 4]), damaged = new Uint8Array([1, 2, 3, 5]);
const pin = async (bytes = body) => {
  const hash = await sha256Hex(bytes);
  return { slot: "terrain", hash, bytes: bytes.length, decoded: 9, url: host + hash } as Pin;
};

it("takes a piece the browser kept without asking the server", async () => {
  const p = await pin();
  kept = [body];
  expect(await readPin(p)).toEqual(body);
  expect(asked).toEqual(["force-cache"]);
});

it("refuses a damaged kept piece and fetches it again, once", async () => {
  const p = await pin();
  for (const bad of [damaged, body.slice(1), new Uint8Array(9), 404, 503]) {
    asked = []; kept = [bad]; server = [body];
    expect(await readPin(p)).toEqual(body);
    expect(asked).toEqual(["force-cache", "reload"]);
  }
});

it("fails on a second damaged one", async () => {
  const p = await pin();
  kept = [damaged]; server = [damaged, body];
  await expect(readPin(p)).rejects.toThrow(/verify terrain/);
  expect(asked).toEqual(["force-cache", "reload"]);
});

it("asks once where no answer comes: out of time, no network, or called off", async () => {
  const p = await pin();
  const clock = new AbortController();
  const limit = vi.spyOn(AbortSignal, "timeout").mockReturnValue(clock.signal);
  server = ["never"];
  const late = readPin(p);
  await vi.waitFor(() => expect(asked).toHaveLength(1));
  clock.abort(new DOMException("late", "TimeoutError"));
  await expect(late).rejects.toThrow(/verify terrain/);
  expect(asked).toEqual(["force-cache"]);
  expect(limit).toHaveBeenCalledWith(8000);
  limit.mockRestore();

  asked = []; server = ["gone"];
  await expect(readPin(p)).rejects.toThrow(/verify terrain/);
  expect(asked).toEqual(["force-cache"]);

  asked = []; server = ["never"];
  const stop = new AbortController(), off = readPin(p, stop.signal);
  await vi.waitFor(() => expect(asked).toHaveLength(1));
  stop.abort();
  await expect(off).rejects.toThrow();
  expect(asked).toEqual(["force-cache"]);
});

it("gives both asks one time limit between them", async () => {
  const p = await pin();
  const clock = new AbortController();
  const limit = vi.spyOn(AbortSignal, "timeout").mockReturnValue(clock.signal);
  kept = [damaged]; server = ["never"];
  const late = readPin(p);
  await vi.waitFor(() => expect(asked).toHaveLength(2));
  clock.abort();
  await expect(late).rejects.toThrow(/verify terrain/);
  expect(limit).toHaveBeenCalledOnce();
});

it("asks the server itself whether a public file is there, and never twice", async () => {
  const p = await pin();
  const look: Record<string, () => Promise<unknown>> = {
    "before signing": () => readPublicPin(p),
    "an index before signing": () => readBounded(p.hash, p.url, 99, undefined, true),
    "a picture or film": () => verifyDoorMedia({ summary: "", description: "", previews: [], media: [{ type: "webp", url: p.url, sha256: p.hash, width: 1, height: 1, alt: "" }] } as never),
  };
  for (const [what, run] of Object.entries(look)) {
    asked = []; kept = [body]; server = [404];
    await expect(run(), what).rejects.toThrow();
    expect(asked, what).toEqual(["no-store"]);
  }
  // A part saved before is kept only if it is still on its server. Otherwise it is saved again, and looked for again.
  asked = []; server = [404, body];
  const saveFile = vi.fn(async () => ({ name: "x", size: p.bytes, private: false, url: p.url }));
  const { url, ...part } = p;
  expect(await savePart({ ...part, body } as never, { saveFile, pubkey: "", vr: [] } as never, () => true, p)).toEqual(p);
  expect(saveFile).toHaveBeenCalledOnce();
  expect(asked).toEqual(["no-store", "no-store"]);
  expect(url).toBe(p.url);
});

it("keeps the benchmark's own pieces the same way", async () => {
  const p = await pin();
  kept = [damaged]; server = [body];
  expect(await readExample.bellwater640(p)).toEqual(body);
  expect(asked).toEqual(["force-cache", "reload"]);
});

it("reads four pieces at a time, each once, in their own order", async () => {
  const pins = await Promise.all(Array.from({ length: 11 }, (_, i) => pin(new Uint8Array([i]))));
  let now = 0, most = 0;
  const reads: Pin[] = [];
  const bodies = await readPins(pins, undefined, async p => {
    reads.push(p);
    most = Math.max(most, ++now);
    await new Promise(r => setTimeout(r, reads.length % 3));
    now--;
    return new Uint8Array([pins.indexOf(p)]);
  });
  expect(most).toBe(4);
  expect(bodies.map(b => b[0])).toEqual(pins.map((_, i) => i));
  expect(new Set(reads).size).toBe(11);
  expect(reads).toHaveLength(11);
});

it("stops every lane on a failure or an abort, also with a reader that doesn't mind the signal", async () => {
  const pins = await Promise.all(Array.from({ length: 11 }, (_, i) => pin(new Uint8Array([i]))));
  const tick = () => new Promise(r => setTimeout(r, 1));
  let reads = 0;
  await expect(readPins(pins, undefined, async () => {
    if (++reads === 2) throw Error("broken");
    await tick();
    return body;
  })).rejects.toThrow("broken");
  await tick(); await tick();
  expect(reads).toBe(4);

  reads = 0;
  const stop = new AbortController();
  const all = readPins(pins, stop.signal, async () => { reads++; await tick(); return body; });
  stop.abort(Error("left"));
  await expect(all).rejects.toThrow("left");
  await tick(); await tick();
  expect(reads).toBe(4);
});
