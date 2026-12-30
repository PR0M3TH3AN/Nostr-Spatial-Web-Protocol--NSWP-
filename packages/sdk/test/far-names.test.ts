// The names of far doors (far-names.ts): how large, how many, in what room, and never one over another.
import { describe, expect, it } from "vitest";
import { FAR_NAMES, farLetter, farNames, farWords, type FarDoor, type FarShows } from "../src/far-names.js";
import { DOOR_REACH, PORTAL_SIGN_HEIGHT } from "../src/gate-size.js";

/** Every letter 0.6 of its size wide. */
const measure = (text: string) => [...text].length * 0.6;
const EYES = 1.6;
/** A door by where it stands from the visitor: metres to the right, metres ahead. */
const door = (name: string, x: number, ahead: number, more: Partial<FarDoor> = {}): FarDoor => ({ x, y: PORTAL_SIGN_HEIGHT - EYES, z: -ahead, name, ...more });
const look = (...doors: FarDoor[]) => farNames(doors, measure);
const lines = (s: FarShows | undefined) => (s?.is === "name" ? s.words.lines : s?.is);
const span = (d: FarDoor, s: FarShows): [number, number] => {
  const at = (Math.atan2(d.x, -d.z) * 180) / Math.PI;
  const half = s.is === "name" ? (s.words.wide * farLetter(Math.hypot(d.x, d.y, d.z))) / 2 : (Math.atan(1.1 / Math.hypot(d.x, d.z)) * 180) / Math.PI;
  return [at - half, at + half];
};
/** Names and signs that show, none over a name. */
const clear = (doors: FarDoor[], shows: FarShows[]) => {
  for (const [i, a] of shows.entries())
    for (const [j, b] of shows.entries()) {
      if (i === j || a.is !== "name" || b.is === "none") continue;
      const [al, ah] = span(doors[i]!, a);
      const [bl, bh] = span(doors[j]!, b);
      expect(al < bh && bl < ah, `${doors[i]!.name} over ${doors[j]!.name}`).toBe(false);
    }
};

describe("how large a far name is", () => {
  it("is one size in the view from far off, and the sign's own letters where it hands over to the sign", () => {
    expect(farLetter(9)).toBeCloseTo(FAR_NAMES.letter);
    expect(farLetter(30)).toBeCloseTo(FAR_NAMES.letter);
    const own = (Math.atan(((56 / 1024) * 2.2) / FAR_NAMES.from) * 180) / Math.PI;
    expect(farLetter(FAR_NAMES.from)).toBeCloseTo(own);
  });
  it("changes by little at every step on the way", () => {
    for (let m = 14; m > 3; m -= 0.05) expect(Math.abs(farLetter(m - 0.05) / farLetter(m) - 1)).toBeLessThan(0.03);
  });
  it("gives the sign back well before a press can go through the door", () => {
    expect(FAR_NAMES.from - FAR_NAMES.hold).toBeGreaterThan(DOOR_REACH + 2);
  });
});

describe("a name in the room it has", () => {
  it("stands on one line where it fits, else on two, else a little smaller, else cut", () => {
    expect(farWords("Glass House", 11, measure)).toMatchObject({ lines: ["Glass House"], share: 1, cut: false });
    expect(farWords("Glass House", 5, measure)).toMatchObject({ lines: ["Glass", "House"], share: 1, cut: false });
    expect(farWords("Crowded Market", 4.5, measure)).toMatchObject({ lines: ["Crowded", "Market"], share: FAR_NAMES.smaller, cut: false });
    const long = farWords("A Very Long Name for a Quiet Place by the Sea", 7, measure);
    expect(long).toMatchObject({ lines: ["A Very", "Long Name…"], cut: true });
    expect(long.wide).toBeLessThanOrEqual(7);
  });
  it("leaves out its article before any of its name", () => {
    expect(farWords("The Clockmaker's Workshop", 7.5, measure)).toMatchObject({ lines: ["Clockmaker's", "Workshop"], cut: false });
    expect(farWords("The Observatory", 11, measure).lines).toEqual(["The Observatory"]);
  });
  it("cuts one long word whole, and never runs past its room", () => {
    for (let room = 4; room < 12; room += 0.3) expect(farWords("Donaudampfschiffahrtsgesellschaft", room, measure).wide).toBeLessThanOrEqual(room + 1e-9);
  });
});

describe("which doors show their name", () => {
  it("shows the nearest far ones, and leaves a near door its whole sign", () => {
    const shows = look(door("Near", 0, 4), door("Bellwater", 5, 9), door("Grove", -5, 9));
    expect(shows.map(lines)).toEqual(["sign", ["Bellwater"], ["Grove"]]);
  });
  it("shows two doors side by side at 13 and 14.4 m, as a phone meets them in Cyberspace", () => {
    // 67 px apart where 90° are 812 px high: 9.4°.
    const at = (deg: number, m: number, name: string) => door(name, Math.sin((deg * Math.PI) / 180) * m, Math.cos((deg * Math.PI) / 180) * m);
    const doors = [at(20, 14.4, "The Observatory"), at(29.4, 13, "Bellwater")];
    const shows = farNames(doors, measure);
    expect(shows.map((s) => s.is)).toEqual(["name", "name"]);
    clear(doors, shows);
  });
  it("shows at most three to one side, and never one over another, down a whole hall from anywhere in it", () => {
    const names = ["The Observatory", "Bellwater", "Grove", "The Clockmaker's Workshop", "Cathedral of Light", "Woodland", "Mika's Little Island", "COMBATRIG"];
    for (let along = -12; along < 20; along += 0.7) {
      const doors = Array.from({ length: 16 }, (_, i) => door(names[i % 8]!, i % 2 ? 2.2 : -2.2, 3 + Math.floor(i / 2) * 2.5 - along));
      const shows = farNames(doors, measure);
      clear(doors, shows);
      expect(shows.filter((s, i) => s.is === "name" && doors[i]!.z < 0).length).toBeLessThanOrEqual(2 * FAR_NAMES.most);
    }
  });
  it("keeps the door to the main place its sign, and names clear of it", () => {
    const doors = [door("Cyberspace", 0, 9, { keeps: true }), door("Bellwater", 1.5, 10)];
    expect(farNames(doors, measure).map(lines)).toEqual(["sign", "sign"]);
  });
  it("doesn't let two worlds read the same when they are cut", () => {
    const doors = [door("A Very Long Name for the Sea", -4, 12), door("A Very Long Name for the Moon", 4, 12.5)];
    const shows = farNames(doors, measure);
    const said = shows.map(lines).filter(Array.isArray).map((l) => l.join(" "));
    expect(new Set(said).size).toBe(said.length);
  });
  it("changes nothing for a step to and fro", () => {
    const at = (m: number) => door("Bellwater", 0, m);
    const first = look(at(6.3))[0]!;
    expect(first.is).toBe("name");
    const now = first.is === "name" ? first : null;
    expect(look({ ...at(5.7), now })[0]!.is).toBe("name");
    expect(look(at(5.7))[0]!.is).toBe("sign");
    expect(look({ ...at(5.2), now })[0]!.is).toBe("sign");
  });
});
