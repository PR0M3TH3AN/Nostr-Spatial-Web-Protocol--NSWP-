import { expect, it } from "vitest";
import * as T from "three";
import {
  buildMessageRelays,
  cleanMessage,
  finalizeEvent,
  getPublicKey,
  nowSeconds,
  openWrap,
  sealMessage,
  wrapSeal,
  type Message,
} from "@nswp/core";
import { type Comment, feedback, viewpoint } from "../src/comments.js";
import { createInvite, mailParts, readInvite, readMail, REVIEW_RELAYS } from "../src/review-mail.js";
import catalog from "../door/catalog.json";

// Public test fixtures only. No CLI key or network.
const agent = new Uint8Array(32).fill(7),
  visitor = new Uint8Array(32).fill(8);
const pubkey = getPublicKey(agent),
  from = getPublicKey(visitor);
const { root, world } = catalog.find((d) => d.slug === "woodland-dive")!;
function fixture(points = 1): Comment {
  return {
    id: "1".repeat(24),
    root,
    world,
    view: viewpoint(new T.Group(), new T.PerspectiveCamera(), true),
    ink: "Aqua",
    weight: 1,
    created: 1,
    text: "Move Mira up 50 cm. 🌲",
    marks: [{ mode: "surface", pointsMm: Array.from({ length: points }, (_, i) => [i, i * 3, i * i]) }],
  };
}

it("accepts a signed pairing address and refuses substitutions, other relays and future timestamps", () => {
  const value = createInvite(agent);
  expect(readInvite(value)).toEqual({ pubkey, relays: REVIEW_RELAYS });
  expect(() => readInvite(value.replace(pubkey, from))).toThrow();
  expect(() => readInvite(value + ".wss://localhost")).toThrow();
  for (const event of [
    finalizeEvent(buildMessageRelays(["wss://unrelated.example"], nowSeconds())!, agent),
    finalizeEvent(buildMessageRelays(REVIEW_RELAYS, nowSeconds() + 3600)!, agent),
  ])
    expect(() => readInvite([event.pubkey, event.created_at, event.sig].join("."))).toThrow();
});

it("opens only the paired recipient's authenticated Woodland Dive feedback, including exact pose and stroke data", async () => {
  const comment = fixture();
  const parts = await mailParts(comment);
  expect(parts).toHaveLength(1);
  const now = nowSeconds();
  const sealed = sealMessage({ secretKey: visitor, to: pubkey, text: parts[0], now })!;
  const wrap = wrapSeal(sealed.seals[0], pubkey, { now })!;
  expect(JSON.stringify(wrap)).not.toContain("Mira");
  expect(JSON.stringify(wrap)).not.toContain(from);
  expect(openWrap(wrap, visitor)).toBeNull();
  expect(openWrap({ ...wrap, content: wrap.content + "!" }, agent)).toBeNull();
  const message = openWrap(wrap, agent)!;
  expect(await readMail([message, message], pubkey)).toEqual([
    expect.objectContaining({ from, comment: JSON.parse(feedback(comment)), count: 1 }),
  ]);
});

it("checks multipart digest, author and recipient, rejecting incomplete, ambiguous and corrupt deliveries", async () => {
  const comment = fixture(384);
  const parts = await mailParts(comment);
  expect(parts.length).toBeGreaterThan(1);
  const messages: Message[] = parts.map((text) => {
    expect(cleanMessage(text)).toBe(text);
    return { from, to: [pubkey], text, at: 1, id: "a".repeat(64) };
  });
  const [first, ...rest] = messages;
  const changed = { ...first!, text: first!.text.replace(" H4", " A4") };
  expect(changed.text).not.toBe(first!.text);
  expect(await readMail([...rest, first!, first!], pubkey)).toEqual([
    expect.objectContaining({ from, comment: JSON.parse(feedback(comment)), count: 384 }),
  ]);
  for (const invalid of [
    rest,
    [changed, ...rest],
    [changed, ...messages],
    [{ ...first!, from: "b".repeat(64) }, ...rest],
    [{ ...first!, to: [pubkey, from] }, ...rest],
    [{ ...first!, to: [from] }, ...rest],
  ])
    expect(await readMail(invalid, pubkey)).toEqual([]);
});

it("refuses over-budget drawings before any sealing", async () => {
  const comment = fixture();
  let seed = 1;
  const rand = () => (seed = (seed * 16807) % 2147483647) % 999999;
  comment.marks = Array.from({ length: 12 }, () => ({
    mode: "tip",
    pointsMm: Array.from({ length: 384 }, () => [rand(), rand(), rand()]),
  }));
  await expect(mailParts(comment)).rejects.toThrow(/too large/);
});
