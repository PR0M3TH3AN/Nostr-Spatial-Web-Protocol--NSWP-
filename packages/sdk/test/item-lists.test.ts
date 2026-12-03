// A world's own lists of the items it takes (protocol/17-items.md, "A world's lists"), as the kit holds a visitor to
// them: what they may hold and wear here, and the words, the same everywhere. The world decides, never the item.
import { buildItem, finalizeEvent, ITEM_REFUSED_WORDS, parseItem } from "@nswp/core";
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { describe, expect, it } from "vitest";
import { mayHold, mayWear } from "../src/hold.js";

const KEY = sha256(utf8ToBytes("nswp item lists test maker"));
const H = "a".repeat(64);
const lantern = parseItem(finalizeEvent(buildItem({ d: "lantern", title: "Lantern", model: { url: `https://items.example/${H}.glb`, sha256: H }, size: [0.2, 0.3, 0.2], behaviors: ["holdable"], fits: ["hand-right"], now: 1_800_000_000 })!, KEY))!;
const hat = parseItem(finalizeEvent(buildItem({ d: "top-hat", title: "Top hat", model: { url: `https://items.example/${H}.glb`, sha256: H }, size: [0.25, 0.2, 0.25], behaviors: ["wearable"], fits: ["head"], now: 1_800_000_000 })!, KEY))!;
const hold = (lists: object, rule = "allowed") => mayHold(lantern, { rule, lists, scripts: false, asked: { sha: "" } });
const wear = (lists: object, rule = "allowed") => mayWear(hat, { rule, lists });
const STRANGER = "b".repeat(64);

describe("what a visitor may hold and wear, by a world's own lists", () => {
  it("is anything where the world names no list; only what it names where it says only these; all but what it refuses", () => {
    expect(hold({})).toEqual({ ok: true });
    expect(hold({ items_only: [lantern.id] })).toEqual({ ok: true });
    expect(hold({ items_only: [lantern.maker] })).toEqual({ ok: true });
    expect(hold({ items_only: [`37303:${STRANGER}:lantern`] })).toEqual({ ok: false, said: `Lantern: ${ITEM_REFUSED_WORDS}.` });
    expect(hold({ items_refused: [lantern.id] })).toEqual({ ok: false, said: "Lantern: Not allowed here." });
    expect(hold({ items_refused: [STRANGER] })).toEqual({ ok: true });
    expect(wear({ items_refused: [hat.maker] })).toEqual({ ok: false, said: "Top hat: Not allowed here." });
    expect(wear({ items_only: [hat.id] })).toEqual({ ok: true });
  });

  it("refuses where a refusal and an allowing both name it, and where only-these names nothing usable", () => {
    expect(hold({ items_only: [lantern.maker], items_refused: [lantern.id] })).toEqual({ ok: false, said: "Lantern: Not allowed here." });
    expect(hold({ items_only: ["every-item"] })).toEqual({ ok: false, said: "Lantern: Not allowed here." });
    expect(hold({ items_refused: ["every-item"] })).toEqual({ ok: true });
  });

  it("keeps a world with no items saying so, whatever its lists, and a play world held to its lists", () => {
    expect(hold({ items_only: [lantern.id] }, "none")).toEqual({ ok: false, said: "Nothing carried is drawn or works in this place." });
    expect(hold({ items_refused: [lantern.id] }, "play")).toEqual({ ok: false, said: "Lantern: Not allowed here." });
  });
});
