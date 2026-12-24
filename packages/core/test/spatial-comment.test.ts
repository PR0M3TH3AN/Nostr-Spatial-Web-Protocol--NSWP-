/**
 * A comment made in a place (protocol/19-spatial-comments.md): a strict reader of what anyone may have written, and
 * the private messages it goes in. The keys are made up, and nothing is asked of any relay.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { schnorr } from "@noble/curves/secp256k1.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { describe, expect, it } from "vitest";
import {
  cleanMessage,
  COMMENT_LIMITS,
  commentParts,
  COMMENTS_ADDRESS,
  COMMENTS_PHRASE,
  commentsFilter,
  commentWord,
  commentWrapTags,
  finalizeEvent,
  getPublicKey,
  isCommentMessage,
  isSealAsked,
  joinCommentParts,
  MESSAGE_LIMITS,
  openWrap,
  readCommentAnswer,
  readCommentWord,
  readSpatialComment,
  sealMessage,
  thinComment,
  wrapSeal,
  writeSpatialComment,
  type Message,
  type Mm,
  type SpatialComment,
} from "../src/index.js";

const root = join(import.meta.dirname, "../../..");
const vectors = JSON.parse(readFileSync(join(root, "vectors/spatial-comments.json"), "utf8"));
const example = JSON.parse(/```json\n([\s\S]*?)```/.exec(readFileSync(join(root, "protocol/19-spatial-comments.md"), "utf8"))![1]!) as SpatialComment;
const key = (n: number) => sha256(utf8ToBytes(`nswp comment test key ${n}`));
const ME = getPublicKey(key(1));
const T = 1_794_430_800;

/** A winding line, with a little shake in it so that it packs badly, the same each time. */
const line = (n: number, seed = 1): Mm[] => {
  let r = seed;
  const shake = () => ((r = (r * 48271) % 2147483647) % 41) - 20;
  return Array.from({ length: n }, (_, i): Mm => [Math.round(4000 * Math.sin(i / 30)) + shake(), 1000 + shake(), Math.round(4000 * Math.cos(i / 25)) + shake()]);
};
const withMarks = (lines: Mm[][], more: Partial<SpatialComment> = {}): SpatialComment => ({ ...example, anchorMm: lines[0]![0]!, marks: lines.map((pointsMm) => ({ mode: "surface", pointsMm })), ...more });
const full = () => withMarks(Array.from({ length: 12 }, (_, i) => line(384, i + 1)));
const said = (texts: string[], from = ME, to = [COMMENTS_ADDRESS]): Pick<Message, "from" | "to" | "text" | "at">[] => texts.map((text) => ({ from, to, text, at: T }));

describe("the comments' address", () => {
  it("is the first hash of a public phrase that is a point of the curve, so nobody holds its key", () => {
    let n = 0;
    let found = "";
    for (; !found; n++) {
      const x = bytesToHex(sha256(utf8ToBytes(`${COMMENTS_PHRASE}:${n}`)));
      try {
        schnorr.utils.lift_x(BigInt(`0x${x}`));
        found = x;
      } catch {
        /* not a point: the next */
      }
    }
    expect([found, n - 1]).toEqual([COMMENTS_ADDRESS, 0]);
    const page = readFileSync(join(root, "protocol/19-spatial-comments.md"), "utf8");
    expect(page).toContain(COMMENTS_ADDRESS);
    expect(page).toContain(`${COMMENTS_PHRASE}:0`);
  });
});

describe("reading a comment", () => {
  it("takes the protocol page's example as it stands, and writes it back", () => {
    expect(readSpatialComment(example)).toEqual(example);
    expect(JSON.parse(writeSpatialComment(example))).toEqual(example);
    expect(readSpatialComment(writeSpatialComment(example))).toEqual(example);
  });

  it("agrees with the vectors, and reads its own answer the same again", () => {
    for (const v of vectors.reading) {
      const got = readSpatialComment(v.comment);
      expect(got, v.name).toEqual(v.expect);
      if (got) expect(readSpatialComment(got), v.name).toEqual(got);
    }
  });

  it("refuses any part that is missing or of another kind, and never throws", () => {
    const bad = [undefined, null, true, 7, "x", [], {}, () => 1, Symbol("x"), 10n, NaN, new Date(0), new Map()];
    for (const v of bad) expect(readSpatialComment(v)).toBeNull();
    const paths = ["type", "version", "id", "created", "site", "world", "world.name", "frame", "anchorMm", "anchorMm.0", "view", "view.positionMm", "view.xyzw", "view.xyzw.3", "view.projection", "view.projection.15", "view.scale", "view.xr", "marks", "marks.0", "marks.0.mode", "marks.0.pointsMm", "marks.0.pointsMm.1", "marks.0.pointsMm.1.2", "color", "weight", "text", "object.name"];
    for (const path of paths)
      for (const v of bad) {
        const c = structuredClone(example) as unknown as Record<string, unknown>;
        const keys = path.split(".");
        const at = keys.slice(0, -1).reduce((o, k) => o[k] as Record<string, unknown>, c);
        const last = keys.at(-1)!;
        // What is allowed there is no fault: any words, a number where a number goes, true for true.
        if (typeof v === typeof at[last] && !Number.isNaN(v) && typeof v !== "object" && (path.endsWith("name") || path === "text" || path === "frame" || path === "view.xr" || path === "created" || path === "view.scale" || path === "view.projection.15" || path.startsWith("marks.0.pointsMm.1."))) continue;
        at[last] = v;
        expect(readSpatialComment(c), `${path} = ${String(v)}`).toBeNull();
      }
  });

  it("takes nothing from a prototype, and keeps nothing it doesn't know", () => {
    expect(readSpatialComment(Object.create(example))).toBeNull();
    const { text: _text, ...noText } = example;
    expect(readSpatialComment(JSON.stringify(noText).replace(/}$/, ',"__proto__":{"text":"from a prototype"}}'))).toBeNull();
    const got = readSpatialComment(JSON.stringify(example).replace(/}$/, ',"__proto__":{"admin":true},"constructor":{"prototype":{"admin":true}},"run":"rm"}'))!;
    expect(got).toEqual(example);
    expect(Object.keys(got).sort()).toEqual(Object.keys(example).sort());
    expect(Object.getPrototypeOf(got)).toBe(Object.prototype);
    expect(({} as { admin?: boolean }).admin).toBeUndefined();
  });

  it("doesn't walk a huge list, one with holes, or one that answers differently each time", () => {
    const huge = new Array(4_000_000_000);
    const began = performance.now();
    expect(readSpatialComment({ ...example, marks: huge })).toBeNull();
    expect(readSpatialComment({ ...example, marks: [{ mode: "surface", pointsMm: huge }] })).toBeNull();
    expect(readSpatialComment({ ...example, anchorMm: huge })).toBeNull();
    expect(readSpatialComment({ ...example, view: { ...example.view, projection: huge } })).toBeNull();
    expect(readSpatialComment({ ...example, text: "a".repeat(20_000_000) })).toBeNull();
    expect(readSpatialComment("[".repeat(COMMENT_LIMITS.chars + 1))).toBeNull();
    expect(performance.now() - began).toBeLessThan(1000);
    expect(readSpatialComment("[".repeat(100_000))).toBeNull();
    expect(readSpatialComment({ ...example, marks: new Array(3) })).toBeNull();
    expect(readSpatialComment({ ...example, marks: [{ mode: "surface", pointsMm: [example.anchorMm, , example.anchorMm] }] })).toBeNull();
    const thrower = { ...example, get text(): string { throw new Error("no"); } };
    expect(readSpatialComment(thrower)).toBeNull();
  });

  it("keeps every number in its range, and a -0 as 0", () => {
    const at = (n: number) => withMarks([[[n, 0, 0], [0, 0, 0]]]);
    for (const n of [COMMENT_LIMITS.mm, -COMMENT_LIMITS.mm]) expect(readSpatialComment(at(n))).not.toBeNull();
    for (const n of [COMMENT_LIMITS.mm + 1, -COMMENT_LIMITS.mm - 1, 0.5, Infinity, -Infinity, NaN, 1e300]) expect(readSpatialComment(at(n)), String(n)).toBeNull();
    expect(Object.is(readSpatialComment(at(-0))!.anchorMm[0], 0)).toBe(true);
    for (const scale of [0, -1, Infinity, NaN, 1e-9, 1e9]) expect(readSpatialComment({ ...example, view: { ...example.view, scale } }), String(scale)).toBeNull();
    for (const created of [0, -5, 1.5, Infinity, T * 1000]) expect(readSpatialComment({ ...example, created }), String(created)).toBeNull();
    expect(readSpatialComment({ ...example, view: { ...example.view, projection: [...Array(15).fill(0), Infinity] } })).toBeNull();
  });

  it("leaves nothing hidden in names and words: no controls, nothing that reorders, nothing that is never drawn", () => {
    const hidden = "\u0000\u0007\u001b\u007f\u0085\u00ad\u034f\u061c\u115f\u180e\u200b\u200c\u200d\u200e\u200f\u202a\u202e\u2028\u2060\u2066\u2069\u3164\ufe00\ufe0f\ufeff\uffa0\ufff9\u{e0001}\u{e0041}\u{e007f}\u{e0100}\ud800";
    const got = readSpatialComment({ ...example, text: `Dig${hidden} here`, world: { name: `Bell${hidden}\n${hidden}water` }, object: { name: `River${hidden}` } })!;
    expect([got.text, got.world.name, got.object!.name]).toEqual(["Dig here", "Bell water", "River"]);
    expect(readSpatialComment({ ...example, world: { name: hidden } })).toBeNull();
    // Markup stays words: it is for whoever shows it to show it as text.
    expect(readSpatialComment({ ...example, text: "<img src=x onerror=alert(1)>" })!.text).toBe("<img src=x onerror=alert(1)>");
    for (const address of ["a b", "a\u202eb", "\u00e9", "", "a".repeat(301)]) expect(readSpatialComment({ ...example, world: { ...example.world, address } }), address).toBeNull();
  });

  it("takes a site only as an https origin", () => {
    for (const site of ["https://forge.bitblocks.network:8443", "https://192.168.1.4:5300"]) expect(readSpatialComment({ ...example, site })!.site).toBe(site);
    for (const site of ["", "null", "forge.bitblocks.network", "javascript:alert(1)", "https://", "https://a@b.example", "https://b.example/x", "https://B.example", "https://b.example:443", " https://b.example", `https://${"a".repeat(300)}.example`]) expect(readSpatialComment({ ...example, site }), site).toBeNull();
  });
});

describe("fewer points where a drawing has to fit", () => {
  it("leaves a comment that fits as it is", async () => {
    expect(await thinComment(example, 8000)).toEqual({ comment: example, shown: 2, of: 2 });
  });

  it("keeps the words, the ends of every line and the anchor, and as many points as fit", async () => {
    const whole = full();
    const got = (await thinComment(whole, 8000))!;
    expect(got.of).toBe(12 * 384);
    expect(got.shown).toBe(got.comment.marks.reduce((n, m) => n + m.pointsMm.length, 0));
    expect(got.shown).toBeGreaterThan(200);
    const long = writeSpatialComment(got.comment).length;
    expect(long).toBeLessThanOrEqual(8000);
    expect(long).toBeGreaterThan(7900);
    const { marks, ...rest } = got.comment;
    const { marks: all, ...same } = whole;
    expect(rest).toEqual(same);
    marks.forEach((m, i) => {
      const before = all[i]!.pointsMm;
      expect([m.pointsMm[0], m.pointsMm.at(-1)]).toEqual([before[0], before.at(-1)]);
      // In their order, and none that wasn't drawn.
      let at = -1;
      for (const p of m.pointsMm) at = before.findIndex((q, j) => j > at && q.every((n, k) => n === p[k]));
      expect(at).toBe(before.length - 1);
    });
  });

  it("lets go of a point on a straight line before a corner", async () => {
    const corner: Mm[] = [...Array.from({ length: 50 }, (_, i): Mm => [i * 100, 0, 0]), ...Array.from({ length: 50 }, (_, i): Mm => [4900, 0, (i + 1) * 100])];
    const c = withMarks([corner]);
    const got = (await thinComment(c, writeSpatialComment(withMarks([corner.slice(0, 3)])).length + 6))!;
    expect(got.comment.marks[0]!.pointsMm).toEqual([[0, 0, 0], [4900, 0, 0], [4900, 0, 5000]]);
  });

  it("says so where even that is too long, or the comment can't be read", async () => {
    expect(await thinComment(example, 100)).toBeNull();
    expect(await thinComment({ ...example, id: "x" }, 8000)).toBeNull();
  });
});

describe("a comment in private messages", () => {
  it("goes in one part, comes back the same, and each part is a message as it stands", async () => {
    const parts = await commentParts(example);
    expect(parts).toHaveLength(1);
    expect(await joinCommentParts(said(parts))).toEqual([example]);
    for (const p of [...parts, ...(await commentParts(full()))]) {
      expect([...p].length).toBeLessThanOrEqual(MESSAGE_LIMITS.chars);
      expect(cleanMessage(p)).toBe(p);
    }
  });

  it("fits the largest drawing in four, with its words whole", async () => {
    const whole = { ...full(), text: "\u{1f30a}".repeat(500), world: { name: "\u6c34".repeat(100), id: "i".repeat(300), address: "a".repeat(300), revision: "r".repeat(300) } };
    const parts = await commentParts(whole);
    expect(parts).toHaveLength(4);
    const [got] = await joinCommentParts(said(parts));
    expect([got!.text, got!.world, got!.anchorMm, got!.marks.length]).toEqual([whole.text, whole.world, whole.anchorMm, 12]);
    got!.marks.forEach((m, i) => expect([m.pointsMm[0], m.pointsMm.at(-1)]).toEqual([whole.marks[i]!.pointsMm[0], whole.marks[i]!.pointsMm.at(-1)]));
    await expect(commentParts({ ...whole, id: "x" })).rejects.toThrow();
  });

  it("is joined as the vectors say", async () => {
    for (const v of vectors.joining) expect(await joinCommentParts(v.messages), v.name).toEqual(v.expect);
  });

  it("is never put together from two senders, from a part that doesn't fit, or from two that claim one place", async () => {
    const parts = await commentParts(full());
    const them = getPublicKey(key(2));
    expect(await joinCommentParts([...said(parts.slice(0, 2)), ...said(parts.slice(2), them)])).toEqual([]);
    expect(await joinCommentParts(said(parts), { from: them })).toEqual([]);
    expect(await joinCommentParts(said(parts.slice(1)))).toEqual([]);
    const swap = (p: string) => p.replace(/(.)$/, (c) => (c === "A" ? "B" : "A"));
    const one = parts[0]!.slice(0, -1) + (parts[0]!.endsWith("A") ? "B" : "A");
    expect(await joinCommentParts(said([one, ...parts.slice(1)]))).toEqual([]);
    expect(await joinCommentParts(said([swap(parts[0]!), ...parts]))).toEqual([]);
    expect(await joinCommentParts(said([parts[0]!.replace(" 1/4 ", " 1/3 "), ...parts]))).toEqual([]);
    expect(await joinCommentParts(said([parts[0]!.replace(" 1/4 ", " 5/4 "), parts[0]!.replace(" 1/4 ", " 1/9 "), "Spatial comment v1", ""]))).toEqual([]);
    // One that is spoilt hides no other; and the same one again, or another with its id, isn't given twice.
    const again = await commentParts({ ...example, text: "Something else." });
    const later = said(again).map((m) => ({ ...m, at: T + 5 }));
    expect(await joinCommentParts([...later, ...said([swap(parts[0]!)]), ...said(await commentParts(example)), ...said(await commentParts(example))])).toEqual([example]);
  });

  it("isn't unpacked past the size of a comment", async () => {
    const bomb = new Uint8Array(await new Response(new Blob([new Uint8Array(4_000_000)]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
    const data = btoa(String.fromCharCode(...bomb));
    const hash = bytesToHex(sha256(utf8ToBytes(data)));
    const n = Math.ceil(data.length / 1880);
    expect(n).toBeLessThanOrEqual(4);
    expect(await joinCommentParts(said(Array.from({ length: n }, (_, i) => `Spatial comment v1 ${hash} ${i + 1}/${n} ${data.slice(i * 1880, (i + 1) * 1880)}`)))).toEqual([]);
  });

  it("is sealed by the signer as any message to the comments' address, and only the writer's own copy opens", async () => {
    const [part] = await commentParts(example);
    const sealed = sealMessage({ secretKey: key(1), to: COMMENTS_ADDRESS, text: part, now: T })!;
    expect(isSealAsked(sealed, { pubkey: ME, to: COMMENTS_ADDRESS, text: part! })).toBe(true);
    const wrap = wrapSeal(sealed.seals[1], ME, { now: T, tags: commentWrapTags(T) })!;
    expect(wrap.tags).toEqual([["p", ME], ...vectors.wrap]);
    expect(wrap.created_at).toBeLessThanOrEqual(T);
    const filter = commentsFilter(ME, T);
    expect(filter).toEqual({ ...vectors.filter, "#p": [ME] });
    expect(wrap.created_at).toBeGreaterThan(filter.since);
    const message = openWrap(wrap, key(1))!;
    expect([message.from, isCommentMessage(message)]).toEqual([ME, true]);
    expect(await joinCommentParts([message], { from: ME })).toEqual([example]);
    // The other seal is to a key nobody has: wrapped for the writer by mistake, it opens for nobody.
    expect(openWrap(wrapSeal(sealed.seals[0], ME, { now: T })!, key(1))).toBeNull();
  });
});

describe("the outer wrap's tags", () => {
  const seal = finalizeEvent({ kind: 13, created_at: T, tags: [], content: "x" }, key(1));
  const wrapped = (tags?: string[][]) => wrapSeal(seal, ME, { now: T, ...(tags ? { tags } : {}) })?.tags ?? null;

  it("are none for an ordinary message, and only labels and an end date for any", () => {
    expect(wrapped()).toEqual([["p", ME]]);
    expect(wrapped([["L", "nswp.comment"], ["l", "one", "nswp.comment"], ["expiration", "1795046400"]])).toEqual([["p", ME], ["L", "nswp.comment"], ["l", "one", "nswp.comment"], ["expiration", "1795046400"]]);
    for (const tags of [[["p", getPublicKey(key(2))]], [["e", "a".repeat(64)]], [["subject", "words"]], [["L", "Words of mine"]], [["L", "a".repeat(65)]], [["L"]], [["L", "a", "b"]], [["l", "a"]], [["expiration", "soon"]], [["expiration", "-1"]], [["expiration", "1795046400"], ["expiration", "1795046400"]], [[]], Array(5).fill(["L", "a"])]) expect(wrapped(tags), JSON.stringify(tags)).toBeNull();
  });
});

describe("the words between a world and its client", () => {
  it("are read as the vectors say", () => {
    for (const v of vectors.words) expect(readCommentWord(v.data, v.origin), v.name).toEqual(v.expect);
    for (const v of vectors.answers) expect(readCommentAnswer(v.data), v.name).toEqual(v.expect);
    for (const junk of [null, 7, "comment", [], { nswp: "comment" }]) expect([readCommentWord(junk, example.site), readCommentAnswer(junk)]).toEqual([null, null]);
    expect(readCommentWord(commentWord(example), "null")).toBeNull();
  });
});
