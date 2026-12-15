import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SAY_STAYS, sayStays, sayWhole } from "../src/ui/model.js";
import { sayWhole as fromUi } from "../src/ui.js";

/** How long words said for a moment stay up (ui/model.ts): longer the longer they are, within limits. */
describe("how long a said line stays", () => {
  it("is four seconds and a little for a short line, as it always was", () => {
    expect(sayStays("Copied.")).toBe(4200);
    expect(sayStays("A picture from The Gallery was saved to this device.")).toBe(4200);
    expect(sayStays("x".repeat(SAY_STAYS.easy))).toBe(4200);
  });

  it("is longer for a longer line, by so much a letter", () => {
    expect(sayStays("x".repeat(61))).toBe(4270);
    // The recording notice, which says that others can see: 87 letters.
    expect(sayStays("Recording, picture only, for up to 30 seconds. Others in the room can see that you are.")).toBe(4200 + 27 * 70);
    expect(sayStays("x".repeat(100))).toBeGreaterThan(sayStays("x".repeat(80)));
  });

  it("is never more than ten seconds, which the kit's longest lines come to", () => {
    expect(sayStays("x".repeat(146))).toBe(10_000);
    expect(sayStays("x".repeat(140))).toBe(4200 + 80 * 70);
    expect(sayStays("x".repeat(5000))).toBe(10_000);
  });

  it("counts letters, not the pieces a letter is stored in", () => {
    expect(sayStays("é".repeat(61))).toBe(sayStays("x".repeat(61)));
    expect(sayStays("😀".repeat(61))).toBe(sayStays("x".repeat(61)));
  });
});

/** A said line and the rest behind its More, as More shows them (ui/model.ts `sayWhole`; BitPortal, 2026-12-15). */
describe("a said line joined to the rest behind its More", () => {
  it("adds a full stop where the line has none", () => {
    expect(sayWhole("You are in the room", "Others here can see you.")).toBe("You are in the room. Others here can see you.");
  });

  it("keeps the line's own mark, and never doubles it", () => {
    expect(sayWhole("You are in the room.", "Others here can see you.")).toBe("You are in the room. Others here can see you.");
    expect(sayWhole("You won!", "Press Again to play.")).toBe("You won! Press Again to play.");
    expect(sayWhole("Ready?", "Press Start.")).toBe("Ready? Press Start.");
    expect(sayWhole("Loading…", "It takes a moment.")).toBe("Loading… It takes a moment.");
    expect(sayWhole("As you were:", "your microphone is off.")).toBe("As you were: your microphone is off.");
    expect(sayWhole('He said "Go."', "So we went.")).toBe('He said "Go." So we went.');
    expect(sayWhole("(Saved.)", "It is kept here.")).toBe("(Saved.) It is kept here.");
    expect(sayWhole("You are in the room.  ", "  Others here.")).toBe("You are in the room. Others here.");
  });

  it("is the line alone with no rest, and the rest alone with no line", () => {
    expect(sayWhole("Saved")).toBe("Saved");
    expect(sayWhole("Saved", "")).toBe("Saved");
    expect(sayWhole("Saved", "   ")).toBe("Saved");
    expect(sayWhole("", "Others here.")).toBe("Others here.");
  });

  it("is what a client imports from the kit's ui, and every place in the kit that shows the whole joins by it", () => {
    expect(fromUi).toBe(sayWhole);
    for (const f of ["ui/hud.ts", "said-line.ts", "menu-drawing.ts", "room-controls.ts"]) {
      const src = readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
      expect(src, f).toContain("sayWhole(");
      expect(src, f).not.toMatch(/\$\{(?:text|next|words|says)\}\. \$\{(?:more|saysRest)\}/);
    }
  });
});
