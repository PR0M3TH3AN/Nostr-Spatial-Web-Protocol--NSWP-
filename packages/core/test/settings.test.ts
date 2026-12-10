import { describe, expect, it } from "vitest";
import { buildAirlockUrl, buildWayUrl, cleanSettings, cleanSoundNudge, SOUND_NUDGE, PINNED_ITEMS_MOST, PINS_MOST, decodeArrival, decodeSettings, encodeArrival, encodeSettings, parseAirlockFragment, SETTINGS_LINK_LIMIT, wayWithoutDestination, type TravelSettings } from "../src/index.js";

const mine: TravelSettings = { sound: { off: false, effects: 0.7, music: 0, voices: 1, hum: true }, text: 1.15, motion: false, wrist: "right", turn: 45, hand: "right", narrow: true, full: true, intense: true, look: 1.5, fov: 90 };

describe("settings that travel", () => {
  it("keeps what it knows and is in range, and leaves out the rest", () => {
    expect(cleanSettings(mine)).toEqual(mine);
    expect(cleanSettings({ sound: { music: 7, effects: -2, voices: "loud", bass: 1 }, text: 9, wrist: "ankle", turn: 60, full: "yes", theme: "dark" })).toEqual({ sound: { effects: 0, music: 1 }, text: 1.5 });
    expect(cleanSettings({ text: 0.1 })).toEqual({ text: 0.85 });
    expect(cleanSettings({ sound: {} })).toEqual({});
    for (const odd of [null, undefined, 7, "loud", [], [mine]]) expect(cleanSettings(odd)).toEqual({});
  });

  it("never carries what needs asking about, however it is spelt", () => {
    const sly = cleanSettings({ ...mine, mic: true, joined: true, blocked: ["a".repeat(64)], hearShared: true, sound: { ...mine.sound, hearShared: true, shared: 1 }, moving: "intense", pass: {}, home: true });
    expect(sly).toEqual(mine);
  });

  it("goes on a link and comes off it the same", () => {
    const text = encodeSettings(mine);
    expect(text).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(text.length).toBeLessThanOrEqual(SETTINGS_LINK_LIMIT);
    expect(decodeSettings(text)).toEqual(mine);
    expect(encodeSettings({})).toBe("");
    expect(encodeSettings(undefined)).toBe("");
  });

  it("reads nothing from a link it can't read", () => {
    for (const bad of ["", "!!!", "e30", "bm90IGpzb24", "x".repeat(SETTINGS_LINK_LIMIT + 1), 7, null]) expect(decodeSettings(bad)).toEqual({});
  });

  it("travels through a door, and home", () => {
    const link = buildAirlockUrl("https://lobby.example/go/", { url: "https://world.example/" }, { settings: mine, moving: "intense" });
    expect(parseAirlockFragment(new URL(link).hash)).toMatchObject({ settings: mine, moving: "intense" });
    const home = buildWayUrl("https://lobby.example/go/", { settings: { sound: { music: 0 } }, immersive: true });
    expect(wayWithoutDestination(new URL(home).hash)).toEqual({ immersive: true, doors: false, settings: { sound: { music: 0 } } });
    // No settings, no flag.
    expect(buildWayUrl("https://lobby.example/go/", { settings: {} })).toBe("https://lobby.example/go/");
    // A way home with something else on it is still not a way home.
    expect(wayWithoutDestination("#set=e30&to=https%3A%2F%2Fworld.example%2F")).toBeNull();
    expect(wayWithoutDestination("#set=not base64")).toBeNull();
  });

  it("arrives in the arrival context, cleaned", () => {
    const r = decodeArrival(encodeArrival({ entry: "main-entrance", settings: mine }));
    expect(r.ok && r.value.settings).toEqual(mine);
    const odd = decodeArrival(Buffer.from(JSON.stringify({ v: "nswp/arrival/0.3", settings: { theme: "dark" } })).toString("base64url"));
    expect(odd.ok && odd.value.settings).toBeUndefined();
    expect(odd.warnings.map((w) => w.code)).toContain("invalid_settings");
  });

  it("keeps what a visitor prefers at a desk within what a world can do with it", () => {
    expect(cleanSettings({ intense: true, look: 9, fov: 170 })).toEqual({ intense: true, look: 3, fov: 110 });
    expect(cleanSettings({ intense: "yes", look: 0, fov: 12.4 })).toEqual({ look: 0.25, fov: 50 });
    expect(cleanSettings({ look: "fast", fov: null })).toEqual({});
    expect(cleanSettings({ fov: 84.6 })).toEqual({ fov: 85 });
  });
});

describe("the things from their bag a visitor keeps on their bar", () => {
  const thing = (d: string) => `37303:${"ab".repeat(32)}:${d}`;
  it("travel as items' addresses, six at most, each once, in the order they were pinned", () => {
    const seven = ["a", "b", "c", "d", "e", "f", "g"].map(thing);
    expect(cleanSettings({ pinnedItems: [thing("a"), thing("a"), thing("b")] })).toEqual({ pinnedItems: [thing("a"), thing("b")] });
    expect(cleanSettings({ pinnedItems: seven }).pinnedItems).toEqual(seven.slice(0, 6));
    expect(PINNED_ITEMS_MOST).toBe(6);
  });
  it("carry nothing that isn't an item's address", () => {
    expect(cleanSettings({ pinnedItems: ["people", `37300:${"ab".repeat(32)}:a-world`, "https://x.example", 7, null, thing("ok")] }).pinnedItems).toEqual([thing("ok")]);
    expect(cleanSettings({ pinnedItems: thing("a") })).toEqual({});
  });
  it("are the first thing left off a link too long to carry everything", () => {
    const all: TravelSettings = { sound: { off: false, effects: 0.8, music: 0.6, voices: 1, hum: true }, text: 1.2, motion: true, look: 0.75, fov: 80, pictures: true, models: true, chat: true, items: true, pins: ["people", "sound", "travel", "bag"], holding: { item: thing("blaster"), tints: { body: "#ff3b3b" }, script: "c".repeat(64) }, pinnedItems: ["a", "b", "c", "d", "e", "f"].map(thing) };
    const back = decodeSettings(encodeSettings(all));
    expect(back.pinnedItems).toBeUndefined();
    expect(back.pins).toEqual(["people", "sound", "travel", "bag"]);
    expect(back.holding).toMatchObject({ item: thing("blaster") });
    // Two fit with everything else.
    expect(decodeSettings(encodeSettings({ ...all, pinnedItems: [thing("a"), thing("b")] })).pinnedItems).toEqual([thing("a"), thing("b")]);
  });
});

describe("a visitor's nudge to their sound (\"Sound comes late? Nudge\")", () => {
  it("travels in milliseconds, on its nearest step from the least to the most, and nothing that isn't a number", () => {
    expect(SOUND_NUDGE).toEqual({ least: -100, most: 400, step: 50 });
    expect(cleanSettings({ sound: { nudge: 150 } })).toEqual({ sound: { nudge: 150 } });
    expect([63, 74, 76, -24, -26, 437, -1000, 0, -0].map((v) => cleanSettings({ sound: { nudge: v } }).sound?.nudge)).toEqual([50, 50, 100, 0, -50, 400, -100, 0, 0]);
    expect(Object.is(cleanSoundNudge(-10), 0)).toBe(true);
    expect([cleanSoundNudge("200"), cleanSoundNudge(NaN), cleanSoundNudge(Infinity), cleanSoundNudge(null)]).toEqual([undefined, undefined, undefined, undefined]);
    expect(cleanSettings({ sound: { nudge: "200" } })).toEqual({});
    expect(decodeSettings(encodeSettings({ sound: { music: 0.35, nudge: 250 } }))).toEqual({ sound: { music: 0.35, nudge: 250 } });
  });
});

describe("the tabs a visitor keeps on their bar", () => {
  it("travel as short plain names, four at most, each once, in the order they were pinned", () => {
    expect(cleanSettings({ pins: ["people", "sound"] })).toEqual({ pins: ["people", "sound"] });
    expect(cleanSettings({ pins: ["people", "people", "sound", "display", "camera", "help"] }).pins).toEqual(["people", "sound", "display", "camera"]);
    expect(PINS_MOST).toBe(4);
  });
  it("carry nothing that isn't a tab's name: no sentences, no addresses, nothing long", () => {
    expect(cleanSettings({ pins: ["People", "two words", "https://x.example", "a".repeat(13), "", 7, null, { id: "room" }, "<b>", "room"] }).pins).toEqual(["room"]);
    expect(cleanSettings({ pins: "people" })).toEqual({});
    expect(cleanSettings({ pins: { 0: "people" } })).toEqual({});
  });
  it("say so when they took every tab off: none is a choice, and it travels", () => {
    expect(cleanSettings({ pins: [] })).toEqual({ pins: [] });
    expect(decodeSettings(encodeSettings({ pins: [] }))).toEqual({ pins: [] });
  });
  it("go on a link with everything else, and come off it the same", () => {
    const all: TravelSettings = { ...mine, pictures: true, chat: true, items: false, pins: ["people", "sound", "display", "camera"] };
    const sent = encodeSettings(all);
    expect(sent.length).toBeGreaterThan(0);
    expect(sent.length).toBeLessThanOrEqual(SETTINGS_LINK_LIMIT);
    expect(decodeSettings(sent)).toEqual(all);
  });
  it("carry what was in their hand: an item's address, its colours, the mark of its logic, and nothing else", () => {
    const item = `37303:${"a".repeat(64)}:dart-blaster`;
    const script = "b".repeat(64);
    expect(cleanSettings({ holding: { item, tints: { accent: "#F2691C", dart: "#35f0e0", "bad slot": "#000000", glow: "red" }, script, more: "x" } })).toEqual({ holding: { item, tints: { accent: "#f2691c", dart: "#35f0e0" }, script } });
    // They put it away themselves: that is said too, so it isn't taken out for them in the next world.
    expect(cleanSettings({ holding: "" })).toEqual({ holding: "" });
    // Anything that isn't an item's address is as if nothing had been said.
    for (const bad of [{ item: "37300:" + "a".repeat(64) + ":a-world" }, { item: "https://evil.example/x" }, { item: 7 }, "something", 5, [], { tints: {} }]) expect(cleanSettings({ holding: bad })).toEqual({});
    expect(cleanSettings({ holding: { item, script: "not-a-hash" } })).toEqual({ holding: { item } });
    // It goes on a link and comes off it the same, with everything else.
    const all: TravelSettings = { ...mine, pins: ["bag", "people"], holding: { item, tints: { accent: "#8b5cf6" }, script } };
    const sent = encodeSettings(all);
    expect(sent.length).toBeLessThanOrEqual(SETTINGS_LINK_LIMIT);
    expect(decodeSettings(sent)).toEqual(cleanSettings(all));
  });
  it("carry what was on their head: a hat's address and its colours, and nothing else", () => {
    const item = `37303:${"a".repeat(64)}:party`;
    expect(cleanSettings({ wearing: { item, tints: { cone: "#FF5FA2", pom: "#ffe14d", "bad slot": "#000000" }, script: "b".repeat(64) } })).toEqual({ wearing: { item, tints: { cone: "#ff5fa2", pom: "#ffe14d" } } });
    // They took it off themselves: said, so it isn't put on for them in the next world.
    expect(cleanSettings({ wearing: "" })).toEqual({ wearing: "" });
    for (const bad of [{ item: "https://evil.example/x" }, "party", 5, [], { tints: {} }]) expect(cleanSettings({ wearing: bad })).toEqual({});
    const all: TravelSettings = { ...mine, holding: { item: `37303:${"a".repeat(64)}:dart-blaster` }, wearing: { item, tints: { cone: "#8b5cf6" } } };
    expect(decodeSettings(encodeSettings(all))).toEqual(cleanSettings(all));
  });
  it("are the first thing left behind if a link would be too long, so the rest still travels", () => {
    // The longest names there can be, with every other setting said: more than a link holds.
    const most: TravelSettings = { ...mine, sound: { off: false, effects: 0.77, music: 0.33, voices: 0.99, hum: false }, look: 1.25, text: 1.15, pictures: false, chat: false, items: false, pins: ["abcdefghijkl", "bcdefghijklm", "cdefghijklmn", "defghijklmno"] };
    const whole = JSON.stringify(cleanSettings(most));
    const sent = encodeSettings(most);
    expect(sent.length).toBeGreaterThan(0);
    expect(sent.length).toBeLessThanOrEqual(SETTINGS_LINK_LIMIT);
    const got = decodeSettings(sent);
    // Either it all fitted, or the pins are what was left out and nothing else.
    if (Math.ceil((whole.length * 4) / 3) > SETTINGS_LINK_LIMIT) expect(got).toEqual({ ...cleanSettings(most), pins: undefined });
    else expect(got).toEqual(cleanSettings(most));
    expect(got.text).toBe(1.15);
  });
});
