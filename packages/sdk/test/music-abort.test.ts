import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MADE_PARTS_CODEC, MADE_PARTS_FORMAT } from "@nswp/core";
import { fetchServedParts, inOrder, makeSingerParts } from "../src/music.js";

/**
 * `makeSingerParts` stopped by an `AbortSignal` (a choir let go, a visitor gone): an aborted call fetches nothing more,
 * hands nothing more on, and rejects with the signal's reason. The world's files and Web Audio are made up; every
 * fetch is counted.
 */
const H = (c: string) => c.repeat(64);
const bytes = new Uint8Array([1, 2, 3]);
const sha = createHash("sha256").update(bytes).digest("hex");
const list = {
  format: MADE_PARTS_FORMAT,
  work: "hymns-a-line-of-ken",
  ...MADE_PARTS_CODEC,
  bitrate: 48000,
  from: { render: H("a"), data: H("b"), engine: H("c") },
  kit: "0.139.0",
  parts: ["S1", "A1", "T1", "B1", "S2", "A2"].map((singer) => ({ singer, section: singer[0]!, file: `parts/${singer}.webm`, bytes: 3, sha256: sha, seconds: 1 })),
};
const WORK = "https://w.test/music/hymns-a-line-of-ken/";
const from = { library: "https://w.test/music/kit/render/not-here.js", engineBase: "https://w.test/music/kit/engine/", workBase: WORK };

/**
 * The world, made up: parts.json at once; each part's file held until `send()`, then answered. `listens`: a fetch on
 * its way is aborted with the signal, as a browser's is; otherwise it answers whatever was aborted.
 */
const world = (listens: boolean) => {
  const asked: string[] = [];
  const waiting: (() => void)[] = [];
  const f = (async (url: string, init?: RequestInit) => {
    asked.push(new URL(url).pathname.split("/").pop()!);
    if (url.endsWith("parts.json")) return new Response(JSON.stringify(list));
    return new Promise<Response>((ok, no) => {
      waiting.push(() => ok(new Response(bytes.slice())));
      const signal = init?.signal;
      if (listens && signal) signal.addEventListener("abort", () => no(signal.reason), { once: true });
    });
  }) as unknown as typeof fetch;
  return { f, asked, send: () => waiting.splice(0).forEach((go) => go()), waiting: () => waiting.length };
};
const turns = async (n = 20) => {
  for (let i = 0; i < n; i++) await new Promise((ok) => setTimeout(ok, 1));
};

afterEach(() => vi.unstubAllGlobals());

describe("making a choir's parts, aborted", () => {
  // Web Audio, made up: a file "decodes" to one sample a byte.
  const decoding = () =>
    vi.stubGlobal(
      "OfflineAudioContext",
      class {
        decodeAudioData(b: ArrayBuffer, ok: (x: unknown) => void) {
          ok({ getChannelData: () => new Float32Array(b.byteLength) });
        }
      },
    );

  it("aborted before it begins: nothing fetched, nothing handed on, and it rejects with the signal's reason", async () => {
    const w = world(true);
    vi.stubGlobal("fetch", w.f);
    const stop = new AbortController();
    stop.abort();
    const got: string[] = [];
    await expect(makeSingerParts(from, (id) => got.push(id), () => {}, { signal: stop.signal })).rejects.toMatchObject({ name: "AbortError" });
    expect(w.asked).toEqual([]);
    expect(got).toEqual([]);
  });

  it("aborted while its parts are on their way: those fetches are aborted, no more are asked, nothing is handed on, and it rejects", async () => {
    decoding();
    const w = world(true);
    vi.stubGlobal("fetch", w.f);
    const stop = new AbortController();
    const got: string[] = [];
    const making = makeSingerParts(from, (id) => got.push(id), () => {}, { signal: stop.signal });
    const settled = making.then(
      () => "resolved",
      (e: unknown) => (e as Error).name,
    );
    await turns();
    // parts.json, and the first round of parts (four sections: four at once).
    expect(w.asked).toEqual(["parts.json", "S1.webm", "A1.webm", "T1.webm", "B1.webm"]);
    stop.abort();
    expect(await settled).toBe("AbortError");
    // What was on its way is answered late: still nothing more asked, nothing handed on.
    w.send();
    await turns();
    expect(w.asked).toHaveLength(5);
    expect(got).toEqual([]);
  });

  it("a part that comes after the abort, from a fetch that didn't hear it, is never handed on", async () => {
    decoding();
    const w = world(false);
    const stop = new AbortController();
    const got: string[] = [];
    const fetching = fetchServedParts(WORK, (id) => got.push(id), { fetch: w.f, signal: stop.signal });
    await turns();
    expect(w.waiting()).toBe(4);
    stop.abort();
    w.send();
    const r = await fetching;
    await turns();
    expect(got).toEqual([]);
    expect(r.got.size).toBe(0);
    // Stopped, not failed: nothing is said to have failed, and nothing more was asked.
    expect(r.failed).toEqual([]);
    expect(w.asked).toHaveLength(5);
  });

  it("left alone, the same world's parts all come: the signal changes nothing until it is aborted", async () => {
    decoding();
    const w = world(true);
    vi.stubGlobal("fetch", w.f);
    const stop = new AbortController();
    const got: string[] = [];
    const making = makeSingerParts(from, (id) => got.push(id), () => {}, { signal: stop.signal });
    for (let i = 0; i < 5 && got.length < 6; i++) {
      await turns();
      w.send();
    }
    await making;
    expect(got.sort()).toEqual(["A1", "A2", "B1", "S1", "S2", "T1"]);
  });
});

describe("singers begun in order, aborted", () => {
  it("rejects at once while every job waits on a budget of 0, and begins none", async () => {
    const begun: string[] = [];
    const stop = new AbortController();
    const all = inOrder(["S1", "A1"], () => 0, async (j) => void begun.push(j), stop.signal);
    const said = all.then(
      () => "resolved",
      (e: unknown) => (e as Error).name,
    );
    await turns(3);
    stop.abort();
    expect(await said).toBe("AbortError");
    await turns(3);
    expect(begun).toEqual([]);
  });

  it("begins no more once aborted, the one begun left to its own end", async () => {
    const begun: string[] = [];
    const ends: (() => void)[] = [];
    const stop = new AbortController();
    const all = inOrder(["S1", "A1", "T1"], () => 1, (j) => (begun.push(j), new Promise<void>((ok) => void ends.push(ok))), stop.signal);
    const said = all.then(
      () => "resolved",
      (e: unknown) => (e as Error).name,
    );
    await turns(2);
    stop.abort();
    ends.splice(0).forEach((ok) => ok());
    expect(await said).toBe("AbortError");
    await turns(3);
    expect(begun).toEqual(["S1"]);
  });
});
