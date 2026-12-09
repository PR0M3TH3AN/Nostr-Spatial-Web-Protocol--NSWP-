// Where the room's others are, for a world's own scene (docs/backlog/scene-sees-room-heads.md): this page's own id for
// each, never their key.
import { describe, expect, it } from "vitest";
import { createRoomIds } from "../src/presence.js";

describe("this page's own names for the room's members", () => {
  it("are m1, m2, ... in the order first seen, the same each time, and nothing of the key", () => {
    const idOf = createRoomIds();
    const ada = "a".repeat(64);
    const ben = "b".repeat(64);
    expect(idOf(ada)).toBe("m1");
    expect(idOf(ben)).toBe("m2");
    // Asked again, or after leaving and coming back: the same.
    expect(idOf(ada)).toBe("m1");
    expect(idOf(ben)).toBe("m2");
    for (const id of [idOf(ada), idOf(ben)]) expect(id).not.toMatch(/[ab]{4}/);
  });

  it("are each page's own: another page names the same people by when it met them", () => {
    const here = createRoomIds();
    const there = createRoomIds();
    here("x");
    expect(here("y")).toBe("m2");
    expect(there("y")).toBe("m1");
  });
});
