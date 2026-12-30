import { expect, test } from "vitest";
import { along, clock, PRESSES, quick, standing, whereOf, type Standing, type Stop } from "../src/standing.js";

const at = (h: number, m: number, day = 31) => new Date(2026, 11, day, h, m).getTime(), now = at(21, 30);
const say = (s: Partial<Standing> = {}) => standing({ name: "Island", account: true, built: true, kept: true, ...s }, now, "en-GB");
const all = { at: at(21, 4), all: true }, part = { at: at(21, 4), all: false };

const side = { label: "On screen now", small: "saved on this device, 21:04", picture: () => null };
test.each<[string, Partial<Standing>, string, string[]]>([
  ["nothing built", { built: false }, "", []],
  ["a guest", { account: false }, "Only on this device", ["sign-in"]],
  ["signed in, never saved", {}, "Only on this device", ["save"]],
  ["being saved", { going: true, saved: part }, "Saving to your account", []],
  ["saved", { saved: all }, "In your account", []],
  ["drawn on since", { saved: part }, "New changes only on this device", ["save"]],
  ["Undo to an earlier version", { saved: { at: at(20, 0), all: true }, later: at(21, 4) }, "An older version is open", ["save"]],
  ["drawn on since another day", { saved: { at: at(21, 4, 24), all: false } }, "New changes only on this device", ["save"]],
  ["saved, in one place only", { saved: all, thin: at(21, 4), bitrelay: {} }, "In your account, second copy on its way", []],
  ["saved, in one place only for more than a day", { saved: all, thin: at(21, 4, 30), bitrelay: {} }, "In your account, one copy only", ["files"]],
  ["drawn on since a version in one place only", { saved: part, thin: at(21, 4) }, "New changes only on this device", ["save"]],
  ["saved, but BitRelay lacks it", { saved: all, bitrelay: {} }, "In your account", []],
  ["remembered, but the account's list doesn't have it", { saved: all, doubt: "gone" }, "Not found in your account", ["save"]],
  ["on the list, but a piece is missing", { saved: all, doubt: "torn" }, "Not complete in your account", ["save"]],
  ["the account doesn't answer", { saved: all, doubt: "silent" }, "Your account can't be reached", ["ask-again"]],
  ["the account doesn't answer, drawn on since", { saved: part, doubt: "silent" }, "Your account can't be reached", ["ask-again", "save"]],
  ["never saved, and the account doesn't answer", { doubt: "silent" }, "Only on this device", ["save"]],
  ["newer elsewhere", { saved: all, newer: true }, "Newer on another device", ["open-newer", "keep-own"]],
  ["changed here and elsewhere", { saved: part, newer: true, two: { now: side, other: side, looked: false } }, "Changed on two devices", ["see-other", "go-on-this", "keep-both"]],
  ["changed here and elsewhere, and looked at both", { newer: true, two: { now: side, other: side, looked: true } }, "Changed on two devices", ["go-on-this", "see-other", "keep-both"]],
  ["just chosen", { saved: part, going: true, chosen: "Going on with this one." }, "Going on with this one", ["undo-choice"]],
  ["not kept", { kept: false, keptAt: at(20, 51), saved: part }, "Not kept since 20:51. What you built before is safe.", ["save", "download"]],
  ["a guest's, not kept", { account: false, kept: false, keptAt: at(20, 51) }, "Not kept since 20:51. What you built before is safe.", ["download", "sign-in"]],
  ["not kept, in a headset", { kept: false, keptAt: at(20, 51), inXR: true }, "Not kept since 20:51. What you built before is safe.", ["save"]],
  ["somebody else's", { maker: "Ada", account: false, kept: true }, "Made by Ada", []],
])("%s", (_, s, line, presses) => {
  const got = say(s);
  expect([got.line, got.presses]).toEqual([line, presses]);
  expect(got.warn).toBe(s.kept === false);
  for (const p of got.presses) expect(PRESSES[p]).toBeTruthy();
});

test("a world with nothing in it has no name of its own yet", () => {
  expect([say({ built: false }).name, say().name]).toEqual(["New world", "Island"]);
});

test("lost work is said before anything else, and never that something is safe that isn't", () => {
  for (const more of [{ newer: true }, { going: true }, { saved: all }, { maker: "Ada" }, { account: false }]) expect(say({ kept: false, ...more })).toMatchObject({ line: "Not kept.", warn: true });
  expect(JSON.stringify(say({ kept: false }))).not.toContain("What you built before is safe");
  const more = (s: Partial<Standing>) => say({ kept: false, ...s }).more, lost = "This device couldn't keep your last changes. Leave this page open";
  expect([more({}), more({ inXR: true })]).toEqual([lost + " and save it to your account.", lost + " and save it to your account."]);
  expect([more({ account: false }), more({ account: false, inXR: true })]).toEqual([lost + ", and download a copy to be safe.", lost + "."]);
});

test("it says \"in your account\" only of what is there", () => {
  for (const s of [{}, { going: true }, { account: false, saved: all }, { newer: true, saved: all }, { kept: false, saved: all }]) expect(say(s).line).not.toContain("In your account");
  for (const doubt of ["gone", "torn", "silent"] as const) expect(say({ saved: all, doubt, thin: at(21, 4, 30), bitrelay: {} }).line).not.toContain("In your account");
  // No answer says nothing of what is there.
  expect(say({ saved: all, doubt: "silent" }).more).toBe("This version was saved there at 21:04. Whether it's still there can't be told now. What you see is kept on this device.");
});

test("what BitRelay lacks is said on a press, with its own words where it is full, and with no button that would do nothing", () => {
  expect(say({ saved: all, bitrelay: {} })).toMatchObject({ more: "Your other devices can open this version. BitRelay doesn't have it yet.", presses: [] });
  expect(say({ saved: all, bitrelay: { full: "Your BitRelay storage is full." } }).more).toBe("Your BitRelay storage is full.");
});

test("the day stands after the time in every sentence", () => {
  const old = { at: at(21, 4, 24), all: true };
  expect(say({ saved: old }).more).toBe("Saved at 21:04 on 24 December. Your other devices can open it.");
  expect(say({ saved: { ...old, all: false } }).more).toBe("Your other devices open it as it was at 21:04 on 24 December.");
  expect(say({ kept: false, keptAt: at(20, 51, 30) }).line).toBe("Not kept since 20:51 on 30 December. What you built before is safe.");
});

test("a time has its day once that isn't today, also just after midnight", () => {
  expect([clock(at(21, 4), now, "en-GB"), clock(at(23, 59, 30), at(0, 5), "en-GB")]).toEqual(["21:04", "23:59 on 30 December"]);
});

test("only here, on its way or in the account: each has its own sign, and a list knows it by the words", () => {
  const states: [Partial<Standing>, string | undefined][] = [[{}, "here"], [{ account: false }, "here"], [{ saved: part }, "changed"], [{ going: true, slow: true }, "going"], [{ failed: "Safe on this device." }, "look"], [{ going: true }, "going"], [{ saved: all }, "there"],
    [{ saved: all, thin: at(21, 4) }, "there"], [{ saved: all, doubt: "gone" }, "look"], [{ saved: all, doubt: "torn" }, "look"], [{ saved: all, doubt: "silent" }, "look"], [{ saved: all, newer: true }, "look"], [{ saved: all, later: at(21, 20) }, "look"], [{ kept: false }, "look"]];
  for (const [s, where] of states) { const got = say(s); expect([got.where, whereOf(got.line)], got.line).toEqual([where, where]); }
});

test("a bad day has a sign of its own, and its first press stands beside the name in a few words", () => {
  const says = (s: Partial<Standing>) => quick(say(s));
  expect([says({}), says({ account: false }), says({ saved: part }), says({ saved: all }), says({ going: true }), says({ kept: false }), says({ kept: false, account: false })]).toEqual(["Save", "Sign in to save", "Save", undefined, undefined, "Save", "Download"]);
  expect([says({ saved: all, doubt: "gone" }), says({ saved: all, doubt: "silent" }), says({ saved: all, newer: true }), says({ failed: "Why." }), says({ saved: all, thin: at(21, 4, 29) })]).toEqual(["Save", "Try again", "Open the newer one", "Try again", undefined]);
});

test("newer changes here, and a save that didn't get through, say when the account's own was saved", () => {
  expect([say({ saved: part }).since, say({ saved: part, failed: "Why." }).since, say({ failed: "Why." }).since, say({ saved: all }).since]).toEqual(["In your account: 21:04", "In your account: 21:04", undefined, undefined]);
  expect(say({ saved: part, failed: "Why." })).toMatchObject({ line: "Couldn't save to your account", more: "Why." });
  // It is there after all, or on its way again.
  expect([say({ saved: all, failed: "Why." }).line, say({ failed: "Why.", going: true }).line]).toEqual(["In your account", "Saving to your account"]);
});

test("a save that waits its turn says so, and the bar stays", () => {
  expect(say({ going: true, slow: true, part: .4 })).toMatchObject({ line: "Still saving. You can go on building.", part: .4, presses: [] });
});

test("a save shows how far it is, and is never full before it is done", () => {
  expect(say({ going: true, part: .4 }).part).toBe(.4);
  expect(say({ saved: all, part: .4 }).part).toBeUndefined();
  const steps = [along(0, 0), along(0, 10), along(1, 10), along(9, 10), along(10, 10)];
  expect([...steps].sort((a, b) => a - b)).toEqual(steps);
  expect([steps[0]! > 0, steps.at(-1)! < 1]).toEqual([true, true]);
});

test("another world that is being saved is named beside the one that is open", () => {
  expect(say({ saved: all, also: { name: "Harbor", part: .3 } })).toMatchObject({ name: "Island", line: "In your account", also: { name: "Harbor", part: .3 } });
});

test("a world that saves itself: \"All saved\" only when nothing waits", () => {
  const more = (s: Partial<Standing>) => { const { line, more, presses, where } = say(s); return [line, more, presses, where]; }, keep = true, named = " Named versions stay until you delete them.";
  expect(more({ self: { waits: true } })).toEqual(["Only on this device", "It goes to your account by itself in a few minutes.", ["save"], "here"]);
  expect(more({ saved: part, self: { waits: true, keep } })).toEqual(["Saved to 21:04 · newest strokes follow", "Your other devices have it as it was at 21:04." + named, ["keep-this"], "there"]);
  // The record has the newest: that is the time that counts.
  expect(more({ saved: part, self: { waits: false, at: at(21, 20), keep } })).toEqual(["All saved · 21:20", "Your other devices can open it." + named, ["keep-this"], "there"]);
  expect(more({ saved: all, self: { waits: false, keep } })).toEqual(["All saved · 21:04", "Your other devices can open it." + named, ["keep-this"], "there"]);
  // In a headset the line is short, and has no time.
  expect([say({ inXR: true, saved: all, self: { waits: false } }).line, say({ inXR: true, saved: part, self: { waits: true } }).line]).toEqual(["All saved", "Newest strokes follow"]);
  for (const line of ["All saved", "All saved · 21:04", "Saved to 21:04 · newest strokes follow", "Newest strokes follow"]) expect(whereOf(line)).toBe("there");
});
test("where it can't go on, it is kept on this device, and it says what is needed or when it goes on", () => {
  const is = (stop: Stop, s: Partial<Standing> = {}) => { const { line, more, presses, where } = say({ saved: part, self: { waits: true, stop }, ...s }); return [line, more, presses, where]; };
  expect(is({ is: "offline" })).toEqual(["Offline. Kept on this device", "Keep building, it saves when you're back online.", ["save"], "changed"]);
  expect(is({ is: "sign-in" })).toEqual(["Kept on this device", "Sign in to go on saving.", ["go-on"], "changed"]);
  expect(is({ is: "today", at: at(22, 0) })[1]).toBe("Today's automatic saves are used up. They go on at 22:00. Save still works.");
  expect(is({ is: "later", at: at(22, 0) })).toEqual(["Kept on this device", "Keep building. Saving goes on at 22:00, or when you next open the Forge.", ["save"], "changed"]);
  expect(is({ is: "full" })).toEqual(["Kept on this device", "Your storage is full, so other devices don't have the newest.", ["make-room", "save"], "changed"]);
  expect(is({ is: "full" }, { inXR: true })[1]).toContain("on your phone or outside VR");
  expect(is({ is: "full" }, { inXR: true })[2]).toEqual(["save"]);
  expect(is({ is: "silent" })[1]).toContain("Keep building");
  expect(say({ saved: part, self: { waits: true, stop: { is: "silent" } } }).since).toBe("In your account: 21:04");
  expect([quick(say({ self: { waits: true, stop: { is: "sign-in" } } })), quick(say({ self: { waits: true, stop: { is: "full" } } }))]).toEqual(["Sign in", "Make room"]);
  // Nothing waits: then nothing is wrong either.
  expect(say({ saved: all, self: { waits: false, stop: { is: "silent" } } }).line).toBe("All saved · 21:04");
});
test("the question: no press of Save is needed for it, and a no leaves a real Save", () => {
  expect(say({ ask: "now" })).toMatchObject({ line: "Only on this device", more: "Island is only on this device. Let it save by itself?", presses: ["by-itself", "not-now"] });
  expect(say({ ask: "now", saved: part })).toMatchObject({ line: "New changes only on this device", more: "The newest strokes of Island are only on this device. Let it save by itself?" });
  expect(say({ ask: "phone", inXR: true })).toMatchObject({ more: "Say yes once on your phone or computer, and your worlds save by themselves here too.", presses: ["save"] });
  expect(say({ ask: "later" })).toMatchObject({ line: "Only on this device", more: "Your other devices can't open it yet.", presses: ["save", "by-itself"] });
  expect(say({ ask: "now", saved: all }).line).toBe("In your account");
});
test("a device with a key of its own is told that it can't save, and gets no question", () => {
  expect(say({ account: false, ownKey: true, ask: "now" })).toMatchObject({ line: "Only on this device", more: "This device is signed in with a key of its own, and that can't save to your account. Sign in here with your account, and your worlds save.", presses: [] });
});
test("another device's strokes: they wait for a press in a headset, and putting both together can be taken back", () => {
  expect(say({ saved: part, arrived: "waits", inXR: true })).toMatchObject({ line: "Newer strokes from your other device are here", presses: ["show-newer", "later"], where: "look" });
  // Once pressed it isn't offered again.
  expect(say({ saved: part, arrived: "opens", inXR: true })).toMatchObject({ line: "Opening the newer strokes", presses: [], where: "look" });
  expect(say({ saved: part, arrived: "walking", inXR: true })).toMatchObject({ more: "They open when you are back in the editor.", presses: [], where: "look" });
  // Ground at their feet: one line, one press, and it goes before the rest that only came from elsewhere.
  expect(say({ saved: part, arrived: "waits", ground: "Claude changed the ground here", inXR: true })).toMatchObject({ line: "Claude changed the ground here", presses: ["show-ground"], where: "look" });
  expect(PRESSES["show-ground"]).toBe("Show it");
  expect(say({ saved: part, joined: true })).toMatchObject({ line: "Put together from both devices", presses: ["undo-joined"], where: "look" });
});
test("saving by itself hides nothing that somebody has to know or choose", () => {
  const self = { waits: true, stop: { is: "silent" } as const, keep: true };
  expect(say({ kept: false, self }).warn).toBe(true);
  expect(say({ account: false, self, ask: "now" }).presses).toEqual(["sign-in"]);
  expect(say({ saved: part, newer: true, self }).line).toBe("Newer on another device");
  expect(say({ saved: part, newer: true, two: { now: side, other: side, looked: false }, self }).line).toBe("Changed on two devices");
  for (const doubt of ["gone", "torn", "silent"] as const) expect(say({ saved: all, doubt, self }).line).not.toMatch(/In your account|All saved/);
});
