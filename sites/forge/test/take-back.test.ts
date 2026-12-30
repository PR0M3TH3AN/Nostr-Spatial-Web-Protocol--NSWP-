// Which of somebody's edits can go back (take-back.ts): only what still stands as they left it, and what nothing else holds on to.
import { expect, it } from "vitest";
import { goesBack, goingBack, takeBackLabel, takeBackWords } from "../src/take-back.js";
import { standing, pressWords, type Standing } from "../src/standing.js";
import { copied, put, type EditRecord, type Lists, type RecordStep, whats } from "../src/workshop-records.js";
import type { Content } from "../src/workshop-names.js";

const none = () => Object.fromEntries(whats.map((w) => [w, new Map()])) as Lists;
const c = (v: unknown) => v as Content;
let n = 0;
const edit = (...steps: RecordStep[]): EditRecord => ({ v: 1, n: "b-" + ++n, by: "b", at: 0, on: "", steps });
const after = (l: Lists, steps: RecordStep[]) => { const out = copied(l); for (const s of steps) put(out, s); return out; };

it("the person's paint on their crate: the crate stays, and what else they did goes", () => {
  const crate = c({ kind: "Crate" }), lamp = c({ x: 1 }), theirs = [edit(["add", "effect", "b-1", crate], ["add", "light", "b-2", lamp])];
  let now = after(none(), theirs[0]!.steps);
  now = after(now, [["add", "effect", "a-1", c({ kind: "Paint", support: "b-1" })]]);
  expect(goesBack(now, theirs)).toEqual({ steps: [["cut", "light", "b-2", lamp]], count: 1, stay: 1 });
});
it("their paint on their crate goes with it", () => {
  const theirs = [edit(["add", "effect", "b-1", c({ kind: "Crate" })]), edit(["add", "effect", "b-2", c({ kind: "Paint", support: "b-1" })])];
  const now = theirs.reduce((l, e) => after(l, e.steps), none()), back = goesBack(now, theirs);
  expect([back.count, back.stay, after(now, back.steps).effect.size]).toEqual([2, 0, 0]);
});
it("paint they took off a crate that is gone by now stays off", () => {
  const paint = c({ kind: "Paint", support: "a-1" });
  expect(goesBack(none(), [edit(["cut", "effect", "a-2", paint])])).toEqual({ steps: [], count: 0, stay: 1 });
});
it("a room the person joined theirs to stays", () => {
  const theirs = [edit(["add", "block", "b-1", c({ x: 0 })])];
  const now = after(after(none(), theirs[0]!.steps), [["add", "block", "a-1", c({ x: 5 })], ["add", "joint", "a-1+b-1", c(["a-1", "b-1"])]]);
  expect(goesBack(now, theirs)).toMatchObject({ count: 0, stay: 1 });
});
it("a thing they threw away comes back with its model", () => {
  const model = c({ parts: [] }), pose = c({ hash: "h", x: 1 });
  expect(goesBack(none(), [edit(["cut", "thing", "a-1", pose], ["cut", "model", "h", model])]).steps).toEqual([["add", "model", "h", model], ["add", "thing", "a-1", pose]]);
});
it("changed by the person between two of theirs: back to what the person had made of it", () => {
  const theirs = [edit(["set", "rest", "sun", c({ is: 2 }), c({ is: 1 })]), edit(["set", "rest", "sun", c({ is: 4 }), c({ is: 3 })])];
  expect(goesBack(after(none(), [["add", "rest", "sun", c({ is: 4 })]]), theirs).steps).toEqual([["set", "rest", "sun", c({ is: 3 }), c({ is: 4 })]]);
});
it("put there and taken away again: nothing to take back", () => {
  const v = c({ x: 1 });
  expect(goesBack(none(), [edit(["add", "light", "b-1", v]), edit(["cut", "light", "b-1", v])])).toEqual({ steps: [], count: 0, stay: 0 });
});

it("the settings a world gets with its first piece aren't something they did, and stay", () => {
  const lamp = c({ x: 1 }), theirs = [edit(...Object.entries({ sky: 0x637184, fill: 115, sun: 195, azimuth: 45, elevation: 50, surface: "gray" }).map(([k, is]): RecordStep => ["add", "rest", k, c({ is })]), ["add", "light", "b-1", lamp])];
  expect(goesBack(after(none(), theirs[0]!.steps), theirs)).toEqual({ steps: [["cut", "light", "b-1", lamp]], count: 1, stay: 0 });
  const dark = [edit(["add", "rest", "sun", c({ is: 20 })])];
  expect(goesBack(after(none(), dark[0]!.steps), dark).steps).toEqual([["set", "rest", "sun", c({ is: 195 }), c({ is: 20 })]]);
});

const base = { name: "Island", account: true, built: true, kept: true, self: { waits: false, at: 1 } } as Standing;
it("says whose it is, how many go and why others stay, and has no dead button", () => {
  const who = { name: "Claude", kind: "agent" as const }, goes = { who, key: "agent Claude", is: "goes" as const, count: 3, stay: 2, steps: [] };
  expect(takeBackWords(goes)).toBe("Take back 3 changes by Claude. Undo brings them back. 2 stay, since they were changed or built on afterwards.");
  const said = standing({ ...base, came: { ...goes, new: true } });
  expect([said.since, said.presses.at(-1), pressWords("take-back", said)]).toEqual(["New from Claude", "take-back", "Take back what Claude did"]);
  expect(takeBackLabel({ name: "You", kind: "person" })).toBe("Take back what your other device did");
  expect(standing({ ...base, came: { who, key: "", is: "older" } }).presses).toEqual(["older"]);
  // Where work may be lost, or a choice waits, that comes alone.
  expect(standing({ ...base, kept: false, came: goes }).presses).not.toContain("take-back");
});

const dig = (id: number, x: number, r = 1000) => c({ id, op: "dig", radiusMm: r, pointsMm: [[x, 4000, 0]] });
it("ground goes only from the top: what the person did on it keeps all that lies under it, and the rest goes", () => {
  // Theirs at 0, 1.5 and 3 m, each over the one before; the person's on the last. And theirs far off, with nothing on it.
  const theirs = [0, 1500, 3000, 50000].map((x, i) => edit(["add", "stroke", "b-" + x, dig(i + 1, x)]));
  let now = none();
  for (const e of theirs) now = after(now, e.steps);
  now = after(now, [["add", "stroke", "a-1", dig(5, 4500)]]);
  expect(goesBack(now, theirs)).toEqual({ steps: [["cut", "stroke", "b-50000", dig(4, 50000)]], count: 1, stay: 3 });
  // Without it they all go, and in the order they were made.
  expect(goesBack(after(now, [["cut", "stroke", "a-1", dig(5, 4500)]]), theirs).steps.map((s) => s[2])).toEqual(["b-0", "b-1500", "b-3000", "b-50000"]);
});
it("a very large world is looked through in many small pieces, and each stroke is only measured once", () => {
  let now = none(), read = 0;
  const all = Array.from({ length: 2000 }, (_, i) => {
    const s = { id: i + 1, op: "dig", radiusMm: 1000, get pointsMm() { read++; return [[i * 100, 4000, 0]]; } };
    return ["add", "stroke", (i < 1000 ? "a-" : "b-") + i, c(s)] as RecordStep;
  });
  for (const s of all) now.stroke.set(s[2], s[3] as Content);
  const theirs = all.slice(1000).map((s) => edit(s)), work = goingBack(now, theirs);
  let pieces = 0, got = work.next();
  while (!got.done) { pieces++; got = work.next(); }
  expect(got.value).toMatchObject({ count: 1000, stay: 0 });
  expect(pieces).toBeGreaterThan(200);
  expect(read).toBeLessThan(20000);
});
