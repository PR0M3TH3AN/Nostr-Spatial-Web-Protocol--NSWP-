// A world's own values said to its room, for an engine that isn't JavaScript's (engine-room-values.ts): the engine's
// calls reach the one presence's `say` and `heard`, a name heard before the presence is made is heard once it is, and
// what is heard waits for the engine as the latest of each name and member. The presence is a stand-in.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Fn = (who: string, value: unknown) => void;
let presence: { say: ReturnType<typeof vi.fn>; heard: ReturnType<typeof vi.fn>; hearers: Map<string, Set<Fn>> } | null;
const made = () => {
  const hearers = new Map<string, Set<Fn>>();
  return {
    hearers,
    say: vi.fn((_name: string, _value: unknown) => true),
    heard: vi.fn((name: string, fn: Fn) => {
      if (!hearers.has(name)) hearers.set(name, new Set());
      hearers.get(name)!.add(fn);
      return () => hearers.get(name)!.delete(fn);
    }),
  };
};
const tell = (name: string, who: string, value: unknown) => {
  for (const fn of presence?.hearers.get(name) ?? []) fn(who, value);
};
vi.mock("../src/engine-presence.js", () => ({ enginePresence: () => presence }));

let v: typeof import("../src/engine-room-values.js");
beforeEach(async () => {
  presence = made();
  v = await import("../src/engine-room-values.js");
});
afterEach(() => vi.resetModules());

describe("roomSay", () => {
  it("says the value, read from its JSON, through the presence", () => {
    expect(v.roomSay("cyberspace:in", JSON.stringify({ hall: 3 }))).toBe(true);
    expect(presence!.say).toHaveBeenCalledWith("cyberspace:in", { hall: 3 });
    expect(v.roomSay("cyberspace:in", "null")).toBe(true);
    expect(presence!.say).toHaveBeenLastCalledWith("cyberspace:in", null);
  });
  it("says nothing for a name that isn't one, a value that isn't JSON, or before there is a presence", () => {
    expect(v.roomSay("no colon", "1")).toBe(false);
    expect(v.roomSay("cyberspace:in", "{not json")).toBe(false);
    expect(v.roomSay("cyberspace:in", 3)).toBe(false);
    expect(presence!.say).not.toHaveBeenCalled();
    presence = null;
    expect(v.roomSay("cyberspace:in", "1")).toBe(false);
  });
  it("gives what the presence gives: false where it refused", () => {
    presence!.say.mockReturnValue(false);
    expect(v.roomSay("juke:x", "1")).toBe(false);
  });
});

describe("roomHear and roomHeard", () => {
  it("keeps what is heard for the engine, the latest of each name and member, in the order it changed", () => {
    expect(v.roomHear("cyberspace:in")).toBe(true);
    expect(v.roomHeard()).toBe("[]");
    tell("cyberspace:in", "ada", 1);
    tell("cyberspace:in", "ben", { hall: 2 });
    tell("cyberspace:in", "ada", 3);
    expect(JSON.parse(v.roomHeard())).toEqual([
      ["cyberspace:in", "ben", { hall: 2 }],
      ["cyberspace:in", "ada", 3],
    ]);
    expect(v.roomHeard()).toBe("[]");
    tell("cyberspace:in", "ben", null);
    expect(JSON.parse(v.roomHeard())).toEqual([["cyberspace:in", "ben", null]]);
  });
  it("hears each name once, however often it is asked", () => {
    v.roomHear("cyberspace:in");
    v.roomHear("cyberspace:in");
    expect(presence!.heard).toHaveBeenCalledTimes(1);
  });
  it("hears a name asked for before the presence is made, once it is", () => {
    const later = presence;
    presence = null;
    expect(v.roomHear("cyberspace:hall")).toBe(true);
    expect(v.roomHeard()).toBe("[]");
    presence = later;
    expect(v.roomHeard()).toBe("[]");
    expect(presence!.heard).toHaveBeenCalledTimes(1);
    tell("cyberspace:hall", "ada", "north");
    expect(JSON.parse(v.roomHeard())).toEqual([["cyberspace:hall", "ada", "north"]]);
  });
  it("hears nothing for a name that isn't one", () => {
    expect(v.roomHear("Cyberspace:In")).toBe(false);
    expect(v.roomHear(7)).toBe(false);
    expect(presence!.heard).not.toHaveBeenCalled();
  });
  it("stops hearing a name, and what waited of it goes", () => {
    v.roomHear("cyberspace:in");
    v.roomHear("cyberspace:hall");
    tell("cyberspace:in", "ada", 1);
    tell("cyberspace:hall", "ada", "north");
    v.roomUnhear("cyberspace:in");
    expect(presence!.hearers.get("cyberspace:in")!.size).toBe(0);
    expect(JSON.parse(v.roomHeard())).toEqual([["cyberspace:hall", "ada", "north"]]);
    tell("cyberspace:in", "ada", 2);
    expect(v.roomHeard()).toBe("[]");
  });
  it("keeps at most ENGINE_HEARD_MOST waiting, the oldest going first", () => {
    v.roomHear("cyberspace:in");
    for (let i = 0; i <= v.ENGINE_HEARD_MOST; i++) tell("cyberspace:in", `m${i}`, i);
    const got = JSON.parse(v.roomHeard());
    expect(got.length).toBe(v.ENGINE_HEARD_MOST);
    expect(got[0]).toEqual(["cyberspace:in", "m1", 1]);
  });
});
