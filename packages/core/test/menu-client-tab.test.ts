import { describe, expect, it } from "vitest";
import { cleanMenuClientTab, MENU_LIMITS, readMenuWordDown, readMenuWordUp } from "../src/index.js";

// A tab of the client's own, lent to the world in its frame (protocol/02-doors.md, "A tab the client lends").
describe("a tab the client lends", () => {
  const tab = {
    id: "agents",
    label: "BitAgents · 1 needs you",
    icon: "chat",
    note: "Your computers and their sessions.",
    rows: [
      { id: "agents-s-1", label: "Fix the build, Claude Code, waiting on you", kind: "button", tone: "warn", icon: "chat" },
      { id: "agents-line", label: "ThinkPad: online, 2 sessions", kind: "line", on: true },
      { id: "agents-add", label: "Add a computer", kind: "field" },
      { id: "agents-npub", label: "Copy its key", kind: "copy", copy: "npub1x" },
      { id: "agents-file", label: "A file", kind: "file", accept: ["image"] },
      { id: "agents-swatch", label: "A colour", kind: "swatch", color: "#ff0000" },
      { id: "agents-s-1", label: "The same id again", kind: "button" },
      { id: "agents-pic", label: "With a picture", kind: "button", picture: {}, bar: true },
    ],
    letters: {
      id: "agents-letters",
      with: "Fix the build",
      title: "Fix the build, on ThinkPad",
      lead: "What you write goes in as if you typed it there.",
      said: "",
      suggestion: "Run the tests\u200b again",
      limit: 50_000,
      lines: [
        { key: "a1", mine: false, who: "Fix the build", text: "Shall I go on?\n\tYes or no.", at: 1_800_000_000 },
        { key: "a2", mine: true, who: "You", text: "Yes", at: 1_800_000_010, state: "sending" },
        { key: "a3", mine: true, who: "You", text: "", at: 1_800_000_020 },
        { key: "a 4", mine: true, who: "You", text: "A key with a space is no key", at: 1_800_000_030 },
      ],
    },
  };

  it("is kept as buttons, lines, fields and copy rows only, each id once, with no pictures and nothing on the bar", () => {
    const kept = cleanMenuClientTab(tab)!;
    expect(kept.rows.map((r) => [r.id, r.kind])).toEqual([
      ["agents-s-1", "button"],
      ["agents-line", "line"],
      ["agents-add", "field"],
      ["agents-npub", "copy"],
      ["agents-pic", "button"],
    ]);
    expect(kept.rows[4]).not.toHaveProperty("picture");
    expect(kept.rows[4]).not.toHaveProperty("bar");
    expect(kept).toMatchObject({ id: "agents", label: "BitAgents · 1 needs you", icon: "chat", note: "Your computers and their sessions." });
  });

  it("keeps the conversation's lines as text, with what can't be seen taken out, and its limit held to a session's", () => {
    const l = cleanMenuClientTab(tab)!.letters!;
    expect(l.limit).toBe(MENU_LIMITS.letter);
    expect(l.suggestion).toBe("Run the tests again");
    expect(l.lines.map((x) => x.key)).toEqual(["a1", "a2"]);
    expect(l.lines[0]!.text).toBe("Shall I go on?\n\tYes or no.");
    expect(l.lines[1]).toMatchObject({ mine: true, state: "sending" });
  });

  it("keeps the newest lines that fit, and leaves the oldest with the client", () => {
    const long = "x".repeat(MENU_LIMITS.letter + 50);
    const lines = Array.from({ length: 80 }, (_, i) => ({ key: `k${i}`, mine: false, who: "It", text: long, at: i }));
    const l = cleanMenuClientTab({ ...tab, letters: { ...tab.letters, lines } })!.letters!;
    expect(l.lines.length).toBeGreaterThan(0);
    expect(l.lines.length).toBeLessThan(MENU_LIMITS.letterLines);
    expect(l.lines.at(-1)!.key).toBe("k79");
    expect([...l.lines[0]!.text].length).toBe(MENU_LIMITS.letter);
    expect(JSON.stringify(cleanMenuClientTab({ ...tab, letters: { ...tab.letters, lines } })).length).toBeLessThanOrEqual(MENU_LIMITS.bytes);
  });

  it("is a word down, and null takes it back; nothing that isn't a tab is a word", () => {
    expect(readMenuWordDown({ nswp: "menu", clientTab: tab })).toMatchObject({ what: "clientTab", tab: { id: "agents" } });
    expect(readMenuWordDown({ nswp: "menu", clientTab: null })).toEqual({ what: "clientTab", tab: null });
    expect(readMenuWordDown({ nswp: "menu", clientTab: { id: "no label", rows: [] } })).toBeNull();
    // A world never says it upward.
    expect(readMenuWordUp({ nswp: "menu", clientTab: tab })).toBeNull();
  });

  it("is pressed by id from the world, with what was typed carried whole or not at all", () => {
    expect(readMenuWordUp({ nswp: "menu", tabPress: "agents-s-1" })).toEqual({ what: "tabPress", id: "agents-s-1" });
    expect(readMenuWordUp({ nswp: "menu", tabPress: "agents-letters", typed: "Yes, go on.\nThen the tests." })).toEqual({ what: "tabPress", id: "agents-letters", typed: "Yes, go on.\nThen the tests." });
    expect(readMenuWordUp({ nswp: "menu", tabPress: "agents-letters", typed: "hidden\u202eturn" })).toBeNull();
    expect(readMenuWordUp({ nswp: "menu", tabPress: "agents-letters", typed: "x".repeat(MENU_LIMITS.letter + 1) })).toBeNull();
    expect(readMenuWordUp({ nswp: "menu", tabPress: "an id with spaces" })).toBeNull();
    // A client never says it downward.
    expect(readMenuWordDown({ nswp: "menu", tabPress: "agents-s-1" })).toBeNull();
  });
});
