// Arriving still among people (protocol/02-doors.md, "Staying joined"): the open room is joined as before, and the
// microphone is offered one press away, beside Leave, not opened. A refresh of this page keeps what this page kept.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { carriedOver, carriedWords } from "../src/room-controls.js";

describe("arriving still among people", () => {
  it("joins as before, and offers the microphone without opening it", () => {
    expect(carriedOver({ joined: true, mic: true }, null)).toEqual({ from: "there", mic: false, offerMic: true });
    expect(carriedOver({ joined: true }, null)).toEqual({ from: "there", mic: false });
    expect(carriedOver({ mic: true }, null)).toBeNull();
    expect(carriedOver(null, null)).toBeNull();
  });

  it("says the microphone is off here and the one press, and never that it was on before", () => {
    const offered = carriedWords({ from: "there", mic: false, offerMic: true }, false);
    expect(offered).toBe("You are still in the room, as you were where you came from: others here can see you. Your microphone is off here: Mic, beside Leave, turns it on. Leave is where Join was.");
    expect(offered).not.toMatch(/was on|stays on|still on/);
    expect(carriedWords({ from: "there", mic: false }, false)).toBe("You are still in the room, as you were where you came from: others here can see you. Leave is where Join was.");
  });

  it("keeps a refresh of this page as it was, the visitor's own microphone included", () => {
    expect(carriedOver(null, "mic")).toEqual({ from: "refresh", mic: true });
    expect(carriedOver(null, "joined")).toEqual({ from: "refresh", mic: false });
    // A refresh is the only way back to it: kept for the tab, read only when the browser says the page was reloaded.
    expect(carriedOver({ joined: true, mic: true }, "mic")).toEqual({ from: "there", mic: false, offerMic: true });
    expect(carriedWords({ from: "refresh", mic: true }, true)).toBe("You are still in the room: others here can see and hear you. Your microphone is on. Leave is where Join was.");
    expect(carriedWords({ from: "refresh", mic: true }, false)).toMatch(/Your microphone is off here: the browser didn't allow it\./);
  });

  it("asks for the microphone only where it is to be opened, and shows it on the bar before the words", () => {
    const src = readFileSync(join(import.meta.dirname, "../src/room-controls.ts"), "utf8");
    expect(src).toMatch(/const carried = carriedOver\(opts\.arrived, kept\);/);
    expect(src).toMatch(/kept = wasRefreshed\(\) \? sessionStorage\.getItem\(JOINED_KEY\(\)\) : null;/);
    const at = src.indexOf("const heard = carried.mic ? await microphone() : false;");
    expect(at).toBeGreaterThan(0);
    expect(src.indexOf("if (heard) refresh();", at)).toBeGreaterThan(at);
    expect(src.indexOf("if (heard) refresh();", at)).toBeLessThan(src.indexOf("tell(carriedWords(carried, heard));", at));
  });
});
