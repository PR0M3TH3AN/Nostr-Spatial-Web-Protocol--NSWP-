import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { MADE_PARTS_CODEC, MADE_PARTS_FORMAT } from "@nswp/core";
import { piecesOf } from "../../cli/src/music-make.js";
import { webmOpus } from "../../cli/src/webm-opus.js";
import { askServedList, fetchServedParts, leadFor, makeParts, makeSingerParts, servedBytes, WebmPart, WINDOW_RATE, type HeldPart } from "../src/music.js";

/**
 * The parts a world serves made (NSWP-18, "Parts a world serves made"), fetched by the visitor's device in place of
 * making them. Decoding needs a browser's Web Audio; here, what is fetched, in what order, and what is left to be made
 * on the device: a world without made parts, a file that isn't as pinned, and a device that can't decode one.
 */
const H = (c: string) => c.repeat(64);
const list = {
  format: MADE_PARTS_FORMAT,
  work: "hymns-a-line-of-ken",
  ...MADE_PARTS_CODEC,
  bitrate: 48000,
  from: { render: H("a"), data: H("b"), engine: H("c") },
  kit: "0.139.0",
  parts: ["S1", "A1", "S2", "A2"].map((singer) => ({ singer, section: singer[0]!, file: `parts/${singer}.webm`, bytes: 3, sha256: H("d"), seconds: 1 })),
};
const fake = (files: Record<string, unknown>) => {
  const asked: string[] = [];
  const f = (async (url: string) => {
    const path = new URL(url).pathname;
    asked.push(path);
    const body = files[path];
    if (body === undefined) return new Response("", { status: 404 });
    return new Response(body instanceof Uint8Array ? body : JSON.stringify(body), { status: 200 });
  }) as unknown as typeof fetch;
  return { f, asked };
};

describe("parts a world serves made", () => {
  it("a world without them: nothing listed, nothing fetched but the list, every part left to be made here", async () => {
    const { f, asked } = fake({});
    const r = await fetchServedParts("https://w.test/music/hymns-a-line-of-ken/", () => {}, { fetch: f });
    expect(r.listed).toBe(false);
    expect(r.got.size).toBe(0);
    expect(asked).toEqual(["/music/hymns-a-line-of-ken/parts.json"]);
  });
  it("a list that doesn't read is as none", async () => {
    const { f } = fake({ "/music/hymns-a-line-of-ken/parts.json": { format: "x" } });
    expect((await fetchServedParts("https://w.test/music/hymns-a-line-of-ken/", () => {}, { fetch: f })).listed).toBe(false);
  });
  it("one of each section first; a file not as pinned is never used, and is left to be made here", async () => {
    const parts = Object.fromEntries(list.parts.map((p) => [`/music/hymns-a-line-of-ken/${p.file}`, new Uint8Array([1, 2, 3])]));
    const { f, asked } = fake({ "/music/hymns-a-line-of-ken/parts.json": list, ...parts });
    const used: string[] = [];
    const r = await fetchServedParts("https://w.test/music/hymns-a-line-of-ken/", (s) => used.push(s), { fetch: f, atOnce: 1 });
    expect(r.listed).toBe(true);
    expect(r.total).toBe(4);
    expect(asked.slice(1)).toEqual(["S1", "A1", "S2", "A2"].map((s) => `/music/hymns-a-line-of-ken/parts/${s}.webm`));
    expect(used).toEqual([]);
    expect(r.failed.map((x) => x.why)).toEqual(Array(4).fill("not the file its pin names"));
  });
  it("the nearest of each section first, where the world says how near", async () => {
    const { f, asked } = fake({ "/music/hymns-a-line-of-ken/parts.json": list });
    const near: Record<string, number> = { S1: 9, S2: 1, A1: 2, A2: 8 };
    await fetchServedParts("https://w.test/music/hymns-a-line-of-ken/", () => {}, { fetch: f, atOnce: 1, distance: (s) => near[s]! });
    expect(asked.slice(1).map((p) => p.split("/").pop())).toEqual(["S2.webm", "A1.webm", "A2.webm", "S1.webm"]);
  });

  it("an instrument's part beside the singers': makeParts asks for the instruments, makeSingerParts for the singers", async () => {
    const both = { ...list, parts: [{ singer: "organ", section: "organ", kind: "instrument", file: "parts/organ.webm", bytes: 3, sha256: H("d"), seconds: 1 }, ...list.parts] };
    const { f } = fake({ "/music/hymns-a-line-of-ken/parts.json": both });
    const players = await fetchServedParts("https://w.test/music/hymns-a-line-of-ken/", () => {}, { fetch: f, kind: "instrument" });
    expect([players.listed, players.total]).toEqual([true, 1]);
    const singers = await fetchServedParts("https://w.test/music/hymns-a-line-of-ken/", () => {}, { fetch: f, kind: "singer" });
    expect(singers.total).toBe(4);
  });

  it("a list asked for already, beside the work's performance: none asked for again, the first part asked for at once", async () => {
    const { f, asked } = fake({ "/music/hymns-a-line-of-ken/parts.json": list });
    const early = askServedList("https://w.test/music/hymns-a-line-of-ken/", { fetch: f });
    expect(asked).toEqual(["/music/hymns-a-line-of-ken/parts.json"]);
    const r = await fetchServedParts("https://w.test/music/hymns-a-line-of-ken/", () => {}, { fetch: f, atOnce: 1, list: early });
    expect(r.listed).toBe(true);
    expect(asked.filter((p) => p.endsWith("parts.json"))).toHaveLength(1);
    expect(asked[1]).toBe("/music/hymns-a-line-of-ken/parts/S1.webm");
  });
  it("a list asked for already is null where there is none, it doesn't read, or it was let go; and then nothing is listed", async () => {
    expect(await askServedList("https://w.test/music/hymns-a-line-of-ken/", { fetch: fake({}).f })).toBeNull();
    expect(await askServedList("https://w.test/music/hymns-a-line-of-ken/", { fetch: fake({ "/music/hymns-a-line-of-ken/parts.json": { format: "x" } }).f })).toBeNull();
    const stop = new AbortController();
    stop.abort();
    const { f, asked } = fake({ "/music/hymns-a-line-of-ken/parts.json": list });
    expect(await askServedList("https://w.test/music/hymns-a-line-of-ken/", { fetch: f, signal: stop.signal })).toBeNull();
    expect(asked).toEqual([]);
    const thrown = (async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;
    expect(await askServedList("https://w.test/music/hymns-a-line-of-ken/", { fetch: thrown })).toBeNull();
    const r = await fetchServedParts("https://w.test/music/hymns-a-line-of-ken/", () => {}, { fetch: f, list: Promise.resolve(null) });
    expect(r.listed).toBe(false);
    expect(asked).toEqual([]);
  });

  it("one of every section at once in the first round, where a work has more sections than three", async () => {
    const five = { ...list, parts: ["S1", "A1", "T1", "B1", "D1"].map((singer) => ({ singer, section: singer[0]!, file: `parts/${singer}.webm`, bytes: 3, sha256: H("d"), seconds: 1 })) };
    let open = 0;
    let most = 0;
    const f = (async (url: string) => {
      if (url.endsWith("parts.json")) return new Response(JSON.stringify(five));
      open++;
      most = Math.max(most, open);
      await new Promise((ok) => setTimeout(ok, 20));
      open--;
      return new Response(new Uint8Array([1, 2, 3]));
    }) as unknown as typeof fetch;
    await fetchServedParts("https://w.test/music/hymns-a-line-of-ken/", () => {}, { fetch: f });
    expect(most).toBe(5);
  });
});

describe("a part pinned in pieces, played from its opening while the rest comes", () => {
  const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
  // 108 s of 20 ms packets: pieces to 10, 20, 40, 80 s and the end.
  const file = webmOpus({ channels: 1, rate: 48000, frames: 5400 * 960, packets: Array.from({ length: 5400 }, (_, i) => ({ timestamp: i * 20000, data: new Uint8Array([0xf8, i & 0xff, 1, 2]) })) });
  const pieces = piecesOf(file)!;
  const part = { singer: "S1", section: "S", file: "parts/S1.webm", bytes: file.length, sha256: sha(file), seconds: 108, pieces };
  const listed = { ...list, parts: [part] };
  // Web Audio, made up: a file "decodes" to one sample a byte, so what was decoded says how much of it.
  vi.stubGlobal("OfflineAudioContext", class {
    decodeAudioData(b: ArrayBuffer, ok: (x: unknown) => void) {
      ok({ getChannelData: () => new Float32Array(b.byteLength) });
    }
  });
  /** The file sent in pieces of `chunk` bytes, a little apart; `bad` changes one byte at that place. */
  const sending = (chunk: number, bad?: number) => {
    const asked: string[] = [];
    const f = (async (url: string) => {
      asked.push(url);
      if (url.endsWith("parts.json")) return new Response(JSON.stringify(listed));
      const body = file.slice();
      if (bad !== undefined) body[bad] ^= 0xff;
      let at = 0;
      return new Response(
        new ReadableStream({
          async pull(c) {
            await new Promise((ok) => setTimeout(ok, 1));
            if (at >= body.length) return c.close();
            c.enqueue(body.slice(at, (at += chunk)));
          },
        }),
      );
    }) as unknown as typeof fetch;
    return { f, asked };
  };
  it("its opening, then longer, then whole: each handed on only once its pieces are checked, the file fetched once", async () => {
    const { f, asked } = sending(4096);
    const got: { n: number; early: boolean }[] = [];
    const r = await fetchServedParts("https://w.test/music/hymns-a-line-of-ken/", (_s, samples, _rate, early) => got.push({ n: samples.length, early: !!early }), { fetch: f });
    expect(asked.filter((u) => u.endsWith(".webm")).length).toBe(1);
    expect(r.got.has("S1")).toBe(true);
    expect(r.begunEarly.has("S1")).toBe(true);
    const early = got.filter((g) => g.early);
    expect(early.length).toBeGreaterThanOrEqual(1);
    // The first opening is the first piece (its header rewritten: a few bytes more), never more than was checked.
    expect(early[0]!.n).toBeGreaterThanOrEqual(pieces[0]!.bytes);
    expect(early[0]!.n).toBeLessThan(pieces[0]!.bytes + 64);
    // Each longer than the last; the whole file last, and not early.
    for (let i = 1; i < got.length; i++) expect(got[i]!.n).toBeGreaterThan(got[i - 1]!.n);
    expect(got.at(-1)).toEqual({ n: file.length, early: false });
  });
  it("its openings are in once the first round has handed on an opening, before the whole file", async () => {
    const { f } = sending(4096);
    const said: string[] = [];
    await fetchServedParts("https://w.test/music/hymns-a-line-of-ken/", (_s, _x, _r, early) => said.push(early ? "opening" : "whole"), { fetch: f, onOpenings: () => said.push("openings") });
    expect(said.indexOf("openings")).toBe(1);
    expect(said.filter((x) => x === "openings").length).toBe(1);
    expect(said.at(-1)).toBe("whole");
  });
  it("a piece not as pinned: nothing from it on is ever handed on, and the part is left to be made here", async () => {
    // A byte wrong in the third piece.
    const bad = pieces[0]!.bytes + pieces[1]!.bytes + 10;
    const { f } = sending(4096, bad);
    const got: number[] = [];
    const r = await fetchServedParts("https://w.test/music/hymns-a-line-of-ken/", (_s, samples) => got.push(samples.length), { fetch: f });
    expect(r.got.has("S1")).toBe(false);
    expect(r.failed).toEqual([{ singer: "S1", why: "not the file its pin names" }]);
    expect(got.length).toBeGreaterThanOrEqual(1);
    expect(Math.max(...got)).toBeLessThan(bad);
  });
  it("more bytes than pinned: refused as they come", async () => {
    const more = { ...listed, parts: [{ ...part, bytes: file.length - 1, pieces: [...pieces.slice(0, -1), { ...pieces.at(-1)!, bytes: pieces.at(-1)!.bytes - 1 }] }] };
    const f = (async (url: string) => (url.endsWith("parts.json") ? new Response(JSON.stringify(more)) : new Response(file.slice()))) as unknown as typeof fetch;
    const r = await fetchServedParts("https://w.test/music/hymns-a-line-of-ken/", () => {}, { fetch: f });
    expect(r.failed.map((x) => x.why)).toEqual(["not the file its pin names"]);
  });
});

describe("a player's part never holds up the first chord", () => {
  const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
  const bytes = new Uint8Array([1, 2, 3]);
  const part = (singer: string, section: string, kind?: string) => ({ singer, section, ...(kind ? { kind } : {}), file: `parts/${singer}.webm`, bytes: 3, sha256: sha(bytes), seconds: 1 });
  const work = { ...list, parts: [part("organ", "organ", "instrument"), part("S1", "S"), part("A1", "A"), part("S2", "S"), part("A2", "A")] };

  it("openings said once: at once where nothing is listed, and where every part is fetched whole", async () => {
    let n = 0;
    await fetchServedParts("https://w.test/music/hymns-a-line-of-ken/", () => {}, { fetch: fake({}).f, onOpenings: () => n++ });
    expect(n).toBe(1);
  });
  it("makeParts asks for the organ only once one voice of each section has come", async () => {
    const said: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      const name = new URL(url).pathname.split("/").pop()!;
      if (name === "parts.json") return new Response(JSON.stringify(work));
      said.push(`ask ${name.replace(".webm", "")}`);
      await new Promise((ok) => setTimeout(ok, 5));
      return new Response(bytes.slice());
    });
    try {
      await makeParts({ library: "/music/kit/render/renderer.js", engineBase: "/music/kit/engine/", workBase: "https://w.test/music/hymns-a-line-of-ken/", instruments: ["organ"] }, (id) => said.push(`got ${id}`));
    } finally {
      vi.unstubAllGlobals();
    }
    const at = (x: string) => said.indexOf(x);
    expect(at("ask organ")).toBeGreaterThan(at("got S1"));
    expect(at("ask organ")).toBeGreaterThan(at("got A1"));
    expect(said.filter((x) => x.startsWith("got")).sort()).toEqual(["got A1", "got A2", "got S1", "got S2", "got organ"]);
  });
  it("makeParts with the list asked for already: the singers' and the players' parts from it, no list asked for", async () => {
    const said: string[] = [];
    // Web Audio, made up, of its own: an earlier test's unstubbing takes the file's away.
    vi.stubGlobal("OfflineAudioContext", class {
      decodeAudioData(b: ArrayBuffer, ok: (x: unknown) => void) {
        ok({ getChannelData: () => new Float32Array(b.byteLength) });
      }
    });
    vi.stubGlobal("fetch", async (url: string) => {
      const name = new URL(url).pathname.split("/").pop()!;
      said.push(`ask ${name.replace(".webm", "")}`);
      if (name === "parts.json") return new Response(JSON.stringify(work));
      await new Promise((ok) => setTimeout(ok, 5));
      return new Response(bytes.slice());
    });
    try {
      const servedList = askServedList("https://w.test/music/hymns-a-line-of-ken/");
      await makeParts({ library: "/music/kit/render/renderer.js", engineBase: "/music/kit/engine/", workBase: "https://w.test/music/hymns-a-line-of-ken/", instruments: ["organ"], servedList }, (id) => said.push(`got ${id}`));
    } finally {
      vi.unstubAllGlobals();
    }
    expect(said.filter((x) => x === "ask parts.json")).toEqual(["ask parts.json"]);
    expect(said[0]).toBe("ask parts.json");
    expect(said.filter((x) => x.startsWith("got")).sort()).toEqual(["got A1", "got A2", "got S1", "got S2", "got organ"]);
  });
  it("makeParts let go (its signal aborted): no player's part asked for, made or handed on, no singer's handed on, and it rejects", async () => {
    const said: string[] = [];
    const stop = new AbortController();
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      const name = new URL(url).pathname.split("/").pop()!;
      if (name === "parts.json") return new Response(JSON.stringify(work));
      said.push(`ask ${name.replace(".webm", "")}`);
      // Let go as the first part is on its way.
      stop.abort(new Error("let go"));
      await new Promise((ok) => setTimeout(ok, 5));
      if (init?.signal?.aborted) throw init.signal.reason;
      return new Response(bytes.slice());
    });
    let rejected: unknown = null;
    try {
      await makeParts(
        { library: "/music/kit/render/renderer.js", engineBase: "/music/kit/engine/", workBase: "https://w.test/music/hymns-a-line-of-ken/", instruments: ["organ"] },
        (id) => said.push(`got ${id}`),
        () => {},
        { signal: stop.signal },
      ).catch((e) => (rejected = e));
    } finally {
      vi.unstubAllGlobals();
    }
    expect(String(rejected)).toContain("let go");
    expect(said).not.toContain("ask organ");
    expect(said.filter((x) => x.startsWith("got"))).toEqual([]);
  });
});

describe("a part handed to a player, held as it came", () => {
  const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
  const file = webmOpus({ channels: 1, rate: 48000, frames: 5400 * 960, packets: Array.from({ length: 5400 }, (_, i) => ({ timestamp: i * 20000, data: new Uint8Array([0xf8, i & 0xff, 1, 2]) })) });
  const pieces = piecesOf(file)!;
  const listed = { ...list, parts: [{ singer: "S1", section: "S", file: "parts/S1.webm", bytes: file.length, sha256: sha(file), seconds: 108, pieces }] };
  const sending = () =>
    (async (url: string) => {
      if (url.endsWith("parts.json")) return new Response(JSON.stringify(listed));
      const body = file.slice();
      let at = 0;
      return new Response(
        new ReadableStream({
          async pull(c) {
            await new Promise((ok) => setTimeout(ok, 1));
            if (at >= body.length) return c.close();
            c.enqueue(body.slice(at, (at += 4096)));
          },
        }),
      );
    }) as unknown as typeof fetch;

  it("its first window, primed, is decoded once (lined up by a short decode beside it) and kept while it is held", async () => {
    const decoded: number[] = [];
    vi.stubGlobal("OfflineAudioContext", class {
      decodeAudioData(b: ArrayBuffer, ok: (x: unknown) => void) {
        decoded.push(b.byteLength);
        ok({ length: 48000, sampleRate: 48000, getChannelData: () => new Float32Array(48000) });
      }
    });
    try {
      const part = new WebmPart(file);
      part.prime();
      const first = await part.decode(0, WINDOW_RATE);
      // The first window and the short decode to line it up by (a second and a tenth): two decodes, the second small.
      expect(decoded.length).toBe(2);
      expect(decoded[1]!).toBeLessThan(decoded[0]! / 2);
      expect(await part.decode(0, WINDOW_RATE)).toBe(first);
      part.prime();
      expect(decoded.length).toBe(2);
      // At another rate (a meter's own, say) it is decoded afresh.
      await part.decode(0, 44100);
      expect(decoded.length).toBe(4);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("one part, handed on from its first checked piece and growing as each is checked: never decoded whole", async () => {
    const decoded: number[] = [];
    vi.stubGlobal("OfflineAudioContext", class {
      decodeAudioData(b: ArrayBuffer, ok: (x: unknown) => void) {
        decoded.push(b.byteLength);
        ok({ length: 48000, sampleRate: 48000, getChannelData: () => new Float32Array(48000) });
      }
    });
    try {
      const handed: { part: HeldPart; whole: boolean; windows: number }[] = [];
      const grew: number[] = [];
      const taker = {
        usePart: (_id: string, part: HeldPart) => {
          if (!handed.length) part.listen(() => grew.push(part.windows.length));
          handed.push({ part, whole: part.whole, windows: part.windows.length });
          return true;
        },
      };
      const r = await fetchServedParts("https://w.test/music/hymns-a-line-of-ken/", taker, { fetch: sending() });
      expect(r.got.has("S1")).toBe(true);
      expect(r.begunEarly.has("S1")).toBe(true);
      // Its opening first (the first piece: two clusters, the second not playable until the next comes), then whole.
      expect(handed[0]!.whole).toBe(false);
      expect(handed[0]!.windows).toBe(1);
      expect(handed.at(-1)!.whole).toBe(true);
      expect(handed.every((h) => h.part === handed[0]!.part)).toBe(true);
      expect(handed[0]!.part.windows.length).toBe(22);
      expect(handed[0]!.part.bytes).toBe(file.length);
      for (let i = 1; i < grew.length; i++) expect(grew[i]!).toBeGreaterThanOrEqual(grew[i - 1]!);
      // Only windows decoded (its first, to see this browser can), never the file.
      expect(decoded.length).toBe(1);
      expect(Math.max(...decoded)).toBeLessThan(file.length / 5);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("how long before the next work its parts are asked for", () => {
  it("at least the least lead; more on a slow link, one and a half times what the parts take", () => {
    const MB = 1e6;
    // The longest work's singers, 29 MB: at 2.7 Mbit/s (337,500 bytes a second) they take 86 s.
    expect(leadFor(29 * MB, 337_500)).toBeCloseTo((1.5 * 29 * MB) / 337_500, 6);
    expect(Math.round(leadFor(29 * MB, 337_500))).toBe(129);
    // A fast link: the least.
    expect(leadFor(29 * MB, 9e6 / 8)).toBe(60);
    // Nothing measured yet, nothing to fetch, or a rate that says nothing: the least.
    expect(leadFor(29 * MB, null)).toBe(60);
    expect(leadFor(29 * MB, 0)).toBe(60);
    expect(leadFor(29 * MB, Number.NaN)).toBe(60);
    expect(leadFor(29 * MB, Number.POSITIVE_INFINITY)).toBe(60);
    expect(leadFor(0, 337_500)).toBe(60);
    expect(leadFor(29 * MB, 337_500, 90)).toBe(Math.max(90, (1.5 * 29 * MB) / 337_500));
  });
  it("a list's bytes, of one kind where asked", () => {
    const both = { ...list, parts: [{ singer: "organ", section: "organ", kind: "instrument", file: "parts/organ.webm", bytes: 100, sha256: H("d"), seconds: 1 }, ...list.parts] };
    expect(servedBytes(both as never)).toBe(112);
    expect(servedBytes(both as never, "singer")).toBe(12);
    expect(servedBytes(both as never, "instrument")).toBe(100);
    expect(servedBytes(null)).toBe(0);
  });
  it("makeSingerParts says the bytes of whole parts it fetched", async () => {
    const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
    const bytes = new Uint8Array([7, 7, 7, 7, 7]);
    const one = { ...list, work: "fetched-bytes-test", parts: [{ singer: "S1", section: "S", file: "parts/S1.webm", bytes: 5, sha256: sha(bytes), seconds: 1 }] };
    vi.stubGlobal("OfflineAudioContext", class {
      decodeAudioData(b: ArrayBuffer, ok: (x: unknown) => void) {
        ok({ getChannelData: () => new Float32Array(b.byteLength) });
      }
    });
    vi.stubGlobal("fetch", async (url: string) => (url.endsWith("parts.json") ? new Response(JSON.stringify(one)) : new Response(bytes.slice())));
    const said: number[] = [];
    try {
      const from = { library: "/music/kit/render/renderer.js", engineBase: "/music/kit/engine/", workBase: "https://w.test/music/fetched-bytes-test/" };
      await makeSingerParts(from, () => {}, (p) => said.push(p.fetchedBytes));
      expect(said.at(-1)).toBe(5);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
