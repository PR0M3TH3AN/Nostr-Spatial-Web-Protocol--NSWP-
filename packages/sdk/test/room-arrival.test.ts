// Arriving still among people (protocol/02-doors.md, "Staying joined"): the open room is joined as before, and the
// microphone is offered one press away, beside Leave, not opened. A refresh of this page keeps what this page kept.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildAirlockUrl, buildWayUrl, decodeArrival, encodeArrival, MENU_LIMITS, parseAirlockFragment, wayWithoutDestination } from "@nswp/core";
import { carriedLine, carriedOver, carriedSaid, carriedWords, opensMic } from "../src/room-controls.js";
import { clientRoomWord, forgetClientWord, heardClientHas } from "../src/client-frame.js";
import { clientBelieved, namedHere } from "../src/index.js";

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

  it("says where they stand in one line, and the rest behind More (docs/backlog/room-notice-one-line.md)", () => {
    const arrived = carriedLine({ from: "arrived", mic: false }, false);
    expect(arrived).toEqual({ line: "You are in the room", more: "Others here can see you. Your microphone is off: Mic, beside Leave, turns it on. Leave is where Join was. Arrive unseen, in Room, keeps you out until you join." });
    const there = carriedLine({ from: "there", mic: false, offerMic: true }, false);
    expect(there).toEqual({ line: "You are still in the room", more: "As you were where you came from: others here can see you. Your microphone is off here: Mic, beside Leave, turns it on. Leave is where Join was." });
    expect(carriedLine({ from: "refresh", mic: true }, true)).toEqual({ line: "You are still in the room", more: "Others here can see and hear you. Your microphone is on. Leave is where Join was." });
    // Every way of it fits what a client carries up (`more`, protocol/02-doors.md), and says nothing the whole didn't.
    for (const c of [{ from: "arrived", mic: false }, { from: "there", mic: false }, { from: "there", mic: false, offerMic: true }, { from: "refresh", mic: true }, { from: "refresh", mic: false }] as const)
      for (const heard of [true, false]) {
        const { line, more } = carriedLine(c, heard);
        expect([...more].length).toBeLessThanOrEqual(MENU_LIMITS.sayMore);
        expect(carriedWords(c, heard).toLowerCase().replace(/[^a-z]/g, "")).toBe(`${line}${more}`.toLowerCase().replace(/[^a-z]/g, ""));
      }
    // Told as the line and the rest: the strip shows the line, the Room row keeps the whole.
    const src = readFileSync(join(import.meta.dirname, "../src/room-controls.ts"), "utf8");
    expect(src).toMatch(/tell\(said\.line, said\.more\);/);
    expect(src).toMatch(/last = sayWhole\(text, more\);\n\s*controls\.say\(text, more\);/);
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
    expect(src).toMatch(/const carried = carriedOver\(opts\.arrived, kept\) \?\? \(!invited && !leftHere && opts\.arrive !== "asked" \? \{ from: "arrived" as const, mic: false \} : null\);/);
    // Arriving unseen is read after the client's first word, which says it for them under a client.
    expect(src).toMatch(/const word = carried\.from !== "refresh" \? await clientRoomWord\(clientBelieved\) : null;\n(\s*\/\/[^\n]*\n)*\s*if \(carried\.from === "arrived" && arrivesUnseen\(\)\) return;/);
    expect(src).toMatch(/kept = wasRefreshed\(\) \? sessionStorage\.getItem\(JOINED_KEY\(\)\) : null;/);
    const at = src.indexOf("const heard = open && lent ? await microphone() : false;");
    // A frame the browser says has no microphone is never asked for it unpressed: offered, one press away.
    expect(src).toMatch(/const lent = micLentHere\(\) !== false;/);
    expect(at).toBeGreaterThan(0);
    // Opened only on this page's own record (a refresh), or the client's word from its own record: never the arrival's `mic`.
    // The client's word is waited for before the join, so they join as they will be seen (the look it says).
    expect(src).toMatch(/const word = carried\.from !== "refresh" \? await clientRoomWord\(clientBelieved\) : null;\n(\s*\/\/[^\n]*\n|\s*if \(carried[^\n]*\n)*\s*await presence\.join\(carried\.from === "refresh" \? invited : null\);\n(\s*\/\/[^\n]*\n)*\s*const open = opensMic\(carried, word\);/);
    expect(src.indexOf("if (heard) refresh();", at)).toBeGreaterThan(at);
    expect(src.indexOf("if (heard) refresh();", at)).toBeLessThan(src.indexOf("tell(said.line, said.more);", at));
  });

  it("with the client's own word that the microphone was on there: says it is on, or that the browser didn't allow it", () => {
    expect(carriedWords({ from: "there", mic: true }, true)).toBe("You are still in the room, as you were where you came from: others here can see and hear you. Your microphone is on. Leave is where Join was.");
    expect(carriedWords({ from: "there", mic: true }, false)).toBe("You are still in the room, as you were where you came from: others here can see you. Your microphone is off here: the browser didn't allow it. Leave is where Join was.");
  });
});

describe("a microphone opened with no press", () => {
  const yes = { joined: true as const, mic: true as const };
  it("takes both words, arriving from another world: the client's, that it was on, and the arrival's, that it may come", () => {
    expect(opensMic(carriedOver({ joined: true, mic: true }, null)!, yes)).toBe(true);
    // They unticked it at the door: the client's record may still say it was on.
    expect(opensMic(carriedOver({ joined: true }, null)!, yes)).toBe(false);
    // A link's word alone, or a visitor who wasn't in a room there.
    expect(opensMic(carriedOver({ joined: true, mic: true }, null)!, null)).toBe(false);
    expect(opensMic({ from: "arrived", mic: false }, yes)).toBe(false);
  });
  it("goes along as they left it ticked: out of a world, through their client's door or home, and in at the next place", () => {
    // What a world says as they leave by a door or for home, and what their client writes on the arrival from it.
    const left = { joined: true, mic: true };
    for (const link of [buildAirlockUrl("https://portal.example/go/", { url: "https://garden.example/" }, left), buildWayUrl("https://portal.example/go/", left)]) {
      const at = (parseAirlockFragment(new URL(link).hash) ?? wayWithoutDestination(new URL(link).hash))!;
      expect([at.joined, at.mic], link).toEqual([true, true]);
      const arrived = decodeArrival(encodeArrival({ joined: at.joined, mic: at.mic } as never));
      if (!arrived.ok) throw new Error("not an arrival");
      const carried = carriedOver(arrived.value, null)!;
      expect(opensMic(carried, yes)).toBe(true);
      expect(carriedWords(carriedSaid(carried, yes, true), true)).toMatch(/others here can see and hear you\. Your microphone is on\./);
    }
  });
  it("says it is off, and the one press, where only the client says it was on: never silence", () => {
    // Unticked at the door, or a client that doesn't write it on the arrival: the page can't tell which.
    const only = carriedOver({ joined: true }, null)!;
    expect(carriedWords(carriedSaid(only, yes, true), false)).toMatch(/others here can see you\. Your microphone is off here: Mic, beside Leave, turns it on\./);
    // The browser says this frame has none: the same words, as before.
    expect(carriedSaid(carriedOver({ joined: true, mic: true }, null)!, yes, false)).toEqual({ from: "there", mic: false, offerMic: true });
    // It wasn't on there: nothing is said of it, as before.
    expect(carriedSaid(only, null, true)).toEqual(only);
    expect(carriedSaid(carriedOver(null, "mic")!, null, true)).toEqual({ from: "refresh", mic: true });
  });
  it("is as this page kept it on a refresh, which no client is asked about", () => {
    expect([opensMic(carriedOver(null, "mic")!, null), opensMic(carriedOver(null, "joined")!, null)]).toEqual([true, false]);
  });
});

describe("the client's word about the room they came from", () => {
  // The page names its own clients (index.ts, `namedHere`): its default Airlock's site, its signer's, its named ones.
  const named = (origin: string) => origin === "https://portal.bitblocks.network";

  it("is believed only from a client the page names, by the browser's word for its origin, and only the first", async () => {
    try {
      forgetClientWord();
      // From a page this world doesn't name, though it says the same words: nothing.
      heardClientHas({ joined: true, mic: true }, "https://evil.example");
      // Outside a frame it is answered at once, with what was heard.
      expect(await clientRoomWord(named)).toBeNull();
      // A second word changes nothing: the first was the client's one say.
      heardClientHas({ joined: true, mic: true }, "https://portal.bitblocks.network");
      expect(await clientRoomWord(named)).toBeNull();
      forgetClientWord();
      heardClientHas({ joined: true, mic: true }, "https://portal.bitblocks.network");
      expect(await clientRoomWord(named)).toEqual({ joined: true, mic: true });
      // A name that only begins like it, a sandboxed page, or none: nothing.
      for (const origin of ["https://portal.bitblocks.network.evil.example", "null", ""]) {
        forgetClientWord();
        heardClientHas({ joined: true, mic: true }, origin);
        expect(await clientRoomWord(named), origin).toBeNull();
      }
      // The client said nothing of the room.
      forgetClientWord();
      heardClientHas(null, "https://portal.bitblocks.network");
      expect(await clientRoomWord(named)).toBeNull();
      // Half a word is none.
      forgetClientWord();
      heardClientHas({ joined: true, mic: false } as never, "https://portal.bitblocks.network");
      expect(await clientRoomWord(named)).toBeNull();
    } finally {
      forgetClientWord();
    }
  });

  it("is believed on the page's own site, though it names nobody, and never between two sandboxed pages", async () => {
    const g = globalThis as unknown as { location?: unknown };
    const was = g.location;
    try {
      for (const [here, above, believed] of [
        ["https://portal.example", "https://portal.example", true],
        ["https://portal.example", "https://elsewhere.example", false],
        ["https://portal.example", "https://portal.example.evil.example", false],
        ["https://portal.example", "http://portal.example", false],
        ["https://portal.example", "null", false],
        ["https://portal.example", "", false],
        ["null", "null", false],
        ["file://", "file://", false],
        ["data:", "data:", false],
      ] as const) {
        g.location = { origin: here };
        expect(clientBelieved(above), `${above} above ${here}`).toBe(believed);
        forgetClientWord();
        heardClientHas({ joined: true, mic: true }, above);
        expect(await clientRoomWord(clientBelieved), `${above} above ${here}`).toEqual(believed ? { joined: true, mic: true } : null);
        // BitPortal's own room, and home again: left ticked it opens there without a press; unticked at the door, never.
        const word = await clientRoomWord(clientBelieved);
        expect(opensMic(carriedOver({ joined: true, mic: true }, null)!, word), `ticked, ${above} above ${here}`).toBe(believed);
        expect(opensMic(carriedOver({ joined: true }, null)!, word), `unticked, ${above} above ${here}`).toBe(false);
      }
      // Of an address a link gives, nothing changes: the page's own site isn't one it names.
      g.location = { origin: "https://portal.example" };
      expect(namedHere("https://portal.example/go/")).toBe(false);
    } finally {
      g.location = was;
      forgetClientWord();
    }
  });

  it("is judged by the kit's own list of the clients a page names, not by anything an arrival says", () => {
    const src = readFileSync(join(import.meta.dirname, "../src/room-controls.ts"), "utf8");
    expect(src).toMatch(/import \{ clientBelieved \} from "\.\/index\.js";/);
    const frame = readFileSync(join(import.meta.dirname, "../src/client-frame.ts"), "utf8");
    expect(frame).not.toMatch(/airlock/i);
  });
});

describe("the microphone row in a client's frame that may not have lent it", () => {
  it("asks the client first, loads again on its lending with the room kept on, and says no plainly", () => {
    const src = readFileSync(join(import.meta.dirname, "../src/room-controls.ts"), "utf8");
    const at = src.indexOf('id: "room-mic"');
    expect(at).toBeGreaterThan(0);
    const row = src.slice(at, src.indexOf("},\n    },", at));
    expect(row).toMatch(/if \(micLentHere\(\) !== true && clientSpokeMenu\(\)\) \{\n\s*const answer = await askClientForMic\(\);/);
    // Lent now: the room is kept with the microphone on for the load that takes it up, and nothing asks the browser first.
    expect(row).toMatch(/if \(answer === "again"\) \{\n\s*reloadingForMic = true;\n\s*remember\(\);/);
    expect(row.indexOf("location.reload()")).toBeGreaterThan(row.indexOf("reloadingForMic = true"));
    expect(row.indexOf("location.reload()")).toBeLessThan(row.indexOf("await microphone()"));
    // On no: where to turn it on, and in a headset, that the page above can't see a press on this page's console.
    expect(row).toMatch(/Your microphone is off here: the page this place is shown in didn't lend it\. Turn it on there, in its own menu\./);
    expect(row).toMatch(/opts\.presenting\?\.\(\) \? "Your microphone is off here: the page this place is shown in lends it from its own menu\. Leave VR for a moment and turn it on there\."/);
    expect(src).toMatch(/if \(reloadingForMic\) sessionStorage\.setItem\(JOINED_KEY\(\), "mic"\);/);
  });
});

describe("arriving in the room (protocol/06-rooms.md, \"Arriving in the room\")", () => {
  it("is told at once that others see them, the microphone off and one press away, and how to arrive unseen", () => {
    const words = carriedWords({ from: "arrived", mic: false }, false);
    expect(words).toBe("You are in the room: others here can see you. Your microphone is off: Mic, beside Leave, turns it on. Leave is where Join was. Arrive unseen, in Room, keeps you out until you join.");
  });

  it("keeps an offline workspace out of carried, automatic and manually joined rooms", () => {
    const src = readFileSync(join(import.meta.dirname, "../src/room-controls.ts"), "utf8");
    expect(src).toContain('const offline = opts.arrive === "offline"');
    expect(src).toContain('if (!offline && carried && (carried.from === "refresh" || !invited))');
    const action = (id: string) => src.slice(src.indexOf('id: "' + id + '"')).split("await presence.join(")[0];
    expect(action("room-join")).toMatch(/if \(offline\) return;[\s\S]*if \(joining\(\)\) return notYet\(\);\s*if \(busy\) return /);
    expect(action("room-invite")).toContain("if (offline) return");
  });

  it("leaves a tab where they pressed Leave out of the room, a refresh included", () => {
    expect(carriedOver(null, "left")).toBeNull();
    const src = readFileSync(join(import.meta.dirname, "../src/room-controls.ts"), "utf8");
    expect(src).toMatch(/else if \(leftHere\) sessionStorage\.setItem\(JOINED_KEY\(\), "left"\);/);
    expect(src).toMatch(/presence\.leave\(\);\n\s*leftHere = true;/);
  });
});
