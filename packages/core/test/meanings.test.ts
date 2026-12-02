// What a player means, and the one table of inputs (meanings.ts; docs/plans/intent-in-every-mode.md, step 2).
import { describe, expect, it } from "vitest";
import { CHOOSE_KEYS, isMeaning, MEANING_KINDS, MEANING_TABLE, MEANINGS, meaningBindings, meaningSaid, meaningsOfKey, PLAYING_WAYS } from "../src/meanings.js";

describe("the meanings and the one table", () => {
  it("are one word each, each of a known kind, in the four ways a headset's first", () => {
    for (const [m, kind] of Object.entries(MEANINGS)) {
      expect(m, m).toMatch(/^[a-z]+(-[a-z]+)?$/);
      expect(MEANING_KINDS).toContain(kind);
    }
    expect(isMeaning("let-go")).toBe(true);
    expect(isMeaning("let go")).toBe(false);
    expect(isMeaning("toString")).toBe(false);
    expect(PLAYING_WAYS).toEqual(["headset", "intense", "casual", "touch"]);
    // Every way's table names only meanings.
    for (const way of PLAYING_WAYS) for (const m of Object.keys(MEANING_TABLE[way])) expect(isMeaning(m), `${way}: ${m}`).toBe(true);
  });

  it("binds a headset's second press to B or Y on the holding hand (the owner's choice), and nothing else to B or Y", () => {
    expect(MEANING_TABLE.headset.second).toEqual({ say: "B or Y on the hand that holds it", pad: "secondary" });
    expect(meaningSaid("reload", "headset")).toBe("B or Y on the hand that holds it");
    // B and Y are otherwise the kit's menu: only the item's second press (and reload, its name in a game) is on them.
    const onB = Object.entries(MEANING_TABLE.headset).filter(([, b]) => b?.pad === "secondary").map(([m]) => m);
    expect(onB.sort()).toEqual(["reload", "second"]);
    // A and X stay jump.
    expect(MEANING_TABLE.headset.jump?.pad).toBe("primary");
  });

  it("gives an intense desk's keys without taking the kit's own: the walking keys, M, T, Escape", () => {
    const kit = ["KeyW", "KeyA", "KeyS", "KeyD", "KeyM", "KeyT", "Escape"];
    for (const b of Object.values(MEANING_TABLE.intense)) if (b?.code) expect(kit, b.say).not.toContain(b.code);
    // F is use, and use is the default for things in the world; the mouse fires.
    expect(meaningsOfKey("KeyF", "intense", ["use", "fire", "take"])).toEqual(["use", "take"]);
    expect(MEANING_TABLE.intense.fire).toMatchObject({ mouse: 0, hold: true });
    // Crouch is held by default.
    expect(MEANING_TABLE.intense.crouch).toMatchObject({ say: "Ctrl or C", code: "ControlLeft", hold: true });
    expect(MEANING_TABLE.casual.crouch).toEqual(MEANING_TABLE.intense.crouch);
    // The number row chooses only where `choose` is meant.
    expect(meaningsOfKey("Digit3", "intense", ["choose"])).toEqual(["choose"]);
    expect(meaningsOfKey("Digit3", "intense", ["use"])).toEqual([]);
    // A binding's other keys give it too: crouch on either Ctrl and on C.
    for (const code of ["ControlLeft", "ControlRight", "KeyC"]) expect(meaningsOfKey(code, "casual", ["crouch"]), code).toEqual(["crouch"]);
    expect(meaningsOfKey("KeyX", "intense", ["crouch"], { crouch: { say: "X", code: "KeyX", also: "KeyY" } })).toEqual(["crouch"]);
    expect(meaningsOfKey("KeyY", "intense", ["crouch"], { crouch: { say: "X", code: "KeyX", also: "KeyY" } })).toEqual([]);
    expect(CHOOSE_KEYS).toHaveLength(9);
  });

  it("takes a visitor's own changes over the table, and nothing that isn't one", () => {
    const mine = meaningBindings("intense", { use: { say: "E", code: "KeyE" }, crouch: null, nonsense: { say: "X" }, jump: 7 });
    expect(mine.use).toEqual({ say: "E", code: "KeyE" });
    expect(mine.crouch).toBeNull();
    expect(mine.jump).toEqual(MEANING_TABLE.intense.jump);
    expect("nonsense" in mine).toBe(false);
    expect(meaningsOfKey("KeyE", "intense", ["use"], { use: { say: "E", code: "KeyE" } })).toEqual(["use"]);
  });
});
