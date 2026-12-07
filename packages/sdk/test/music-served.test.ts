import { describe, expect, it } from "vitest";
import { MADE_PARTS_CODEC, MADE_PARTS_FORMAT } from "@nswp/core";
import { fetchServedParts } from "../src/music.js";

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
});
