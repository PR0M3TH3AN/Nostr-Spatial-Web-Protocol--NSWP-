import { describe, expect, it } from "vitest";
import { atTheDoor, cleanSettings, decodeSettings, doorsSetting, DOORS_NOTE, encodeSettings, parseAirlockFragment, buildAirlockUrl } from "../src/index.js";

describe("doors straight through (protocol/02-doors.md)", () => {
  it("travels as `doors` and `doorsNoted`, and only as they are said", () => {
    expect(cleanSettings({ doors: "ask", doorsNoted: true })).toEqual({ doors: "ask", doorsNoted: true });
    expect(cleanSettings({ doors: "through" })).toEqual({ doors: "through" });
    // Anything else is left out: a door setting is one of two words, and only a note seen travels.
    expect(cleanSettings({ doors: "never", doorsNoted: false })).toEqual({});
    expect(cleanSettings({ doors: true, doorsNoted: "yes" })).toEqual({});
    expect(decodeSettings(encodeSettings({ doors: "ask", doorsNoted: true }))).toEqual({ doors: "ask", doorsNoted: true });
  });

  it("goes on a world's link to its Airlock", () => {
    const url = buildAirlockUrl("https://portal.example/go/", { url: "https://grove.example/" }, { settings: { doors: "ask", doorsNoted: true } });
    expect(parseAirlockFragment(new URL(url).hash)?.settings).toEqual({ doors: "ask", doorsNoted: true });
  });

  it("a clean door goes straight through, once the note has been shown", () => {
    expect(atTheDoor({}, true)).toBe("note");
    expect(atTheDoor(undefined, true)).toBe("note");
    expect(atTheDoor({ doorsNoted: true }, true)).toBe("through");
    expect(atTheDoor({ doors: "through", doorsNoted: true }, true)).toBe("through");
  });

  it("asks at each door when they said so, and at any door with something off", () => {
    expect(atTheDoor({ doors: "ask", doorsNoted: true }, true)).toBe("card");
    expect(atTheDoor({ doors: "ask" }, true)).toBe("card");
    expect(atTheDoor({ doorsNoted: true }, false)).toBe("card");
    expect(atTheDoor({ doors: "through", doorsNoted: true }, false)).toBe("card");
    expect(atTheDoor({}, false)).toBe("card");
  });

  it("takes `ask` from anyone, and `through` never over their own `ask`", () => {
    expect(doorsSetting({ doors: "ask" }, { doors: "through" })).toEqual({ doors: "ask" });
    expect(doorsSetting({ doors: "through" }, { doors: "ask" })).toEqual({ doors: "ask" });
    expect(doorsSetting(undefined, { doors: "ask" })).toEqual({ doors: "ask" });
    expect(doorsSetting({ doors: "through" }, undefined)).toEqual({ doors: "through" });
    expect(doorsSetting(undefined, { doors: "through" })).toEqual({ doors: "through" });
    expect(doorsSetting(undefined, undefined)).toEqual({});
  });

  it("takes the note as seen from anyone, and never unsees it", () => {
    expect(doorsSetting({}, { doorsNoted: true })).toEqual({ doorsNoted: true });
    expect(doorsSetting({ doorsNoted: true }, {})).toEqual({ doorsNoted: true });
    expect(doorsSetting({ doors: "ask", doorsNoted: true }, { doors: "through" })).toEqual({ doors: "ask", doorsNoted: true });
  });

  it("says where to turn it off", () => {
    expect(DOORS_NOTE).toMatch(/Ask at each door/);
  });
});

describe("a door someone else chose (ask=1)", () => {
  it("shows the card at a clean door, whatever the visitor set", () => {
    expect(atTheDoor({ doors: "through", doorsNoted: true }, true, { ask: true })).toBe("card");
    expect(atTheDoor({}, true, { ask: true })).toBe("card");
    expect(atTheDoor({ doorsNoted: true }, true, { ask: false })).toBe("through");
  });

  it("is on the link as ask=1, and read back", () => {
    const url = buildAirlockUrl("https://portal.example/go/", { url: "https://grove.example/" }, { ask: true, immersive: true });
    expect(new URL(url).hash).toMatch(/(^#|&)ask=1(&|$)/);
    expect(parseAirlockFragment(new URL(url).hash)).toMatchObject({ ask: true, immersive: true, url: "https://grove.example/" });
    expect(parseAirlockFragment("#to=https%3A%2F%2Fgrove.example%2F")?.ask).toBeUndefined();
    expect(parseAirlockFragment("#to=https%3A%2F%2Fgrove.example%2F&ask=0")?.ask).toBeUndefined();
  });
});
