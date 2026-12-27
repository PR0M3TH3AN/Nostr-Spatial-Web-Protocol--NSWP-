import { it, expect } from "vitest";
import { ChrCompany, type ChrOrder } from "../src/character-company.js";
import { chrExample } from "../src/character-examples.js";
import { chrPoint } from "../../../packages/sdk/src/characters/index.js";

const chrHere = { x: 0, y: 0, z: 0, yaw: 0 };
const chrGuest = { session: "a", head: chrPoint(0, 1.6, 4) };
const chrOther = { session: "b", head: chrPoint(-1.5, 1.6, 0) };
const chrPeople = [chrGuest, chrOther];
const chrDog: ChrOrder = { do: "put", name: "dog", at: chrHere };
it("walks into place, stays, wanders and rolls one compound job back", () => {
  const room = new ChrCompany();
  expect(room.run([chrDog], "a", chrPeople).ok).toBe(true);
  for (let i = 0; i < 150; i++) room.advance(chrPeople);
  const m = room.members[0];
  expect(m.at.z).toBeCloseTo(0.65);
  expect(room.actors[0].input.look).toBe(chrOther.head);
  const old = structuredClone(m.at);
  for (let i = 0; i < 150; i++) room.advance(chrPeople);
  expect(m.at.z).toBe(old.z);
  expect(
    room.run(
      [
        { do: "mode", id: 1, mode: "roam" },
        { do: "put", name: "child", at: { ...chrHere, x: 2 } },
      ],
      "a",
      chrPeople,
    ).ok,
  ).toBe(true);
  for (let i = 0; i < 180; i++) room.advance(chrPeople);
  expect(room.members[0].at.z).not.toBe(old.z);
  expect(room.undo()).toBe(true);
  expect(room.members.length).toBe(1);
  expect(room.members[0].mode).toBe("stay");
});
it("follows the presser, keeps an arm clear of either visitor and stops on departure", () => {
  const room = new ChrCompany();
  expect(room.run([chrDog, { do: "mode", id: 1, mode: "follow" }], "a", chrPeople).ok).toBe(true);
  const m = room.members[0];
  for (let i = 0; i < 400; i++) room.advance(chrPeople);
  expect(m.owner).toBe("a");
  expect(m.at.z).toBeGreaterThan(2.4);
  expect(4 - m.at.z - m.radius).toBeCloseTo(0.805);
  const z = m.at.z;
  for (let i = 0; i < 200; i++) room.advance([chrOther]);
  expect(m.mode).toBe("stay");
  expect(m.owner).toBeNull();
  expect(m.at.z).toBe(z);
  const blocker = { session: "b", head: chrPoint(0, 1.65, 2) };
  const wall = new ChrCompany();
  wall.run([chrDog, { do: "mode", id: 1, mode: "follow" }], "a", [chrGuest, blocker]);
  for (let i = 0; i < 250; i++) wall.advance([chrGuest, blocker]);
  expect(2 - wall.members[0].at.z).toBeGreaterThanOrEqual(m.radius + 0.78);
});
it("refuses injected ownership, stale visitors, overlaps and partial jobs", () => {
  const room = new ChrCompany();
  expect(room.run([chrDog], "departed", chrPeople).ok).toBe(false);
  expect(room.run([chrDog, { do: "mode", id: 1, mode: "follow", owner: "b" } as ChrOrder], "a", chrPeople).ok).toBe(false);
  expect(room.run([chrDog, chrDog], "a", chrPeople).ok).toBe(false);
  expect(room.members).toHaveLength(0);
});
it("lets a person check one guessed joint, mirror it and keep the model", () => {
  const room = new ChrCompany();
  const model = chrExample("dog").model;
  model.parts.forEach((p) => {
    if (p.name === "Shin") p.name = "Part";
  });
  expect(room.run([{ do: "bring", at: chrHere, model }], "a", chrPeople).ok).toBe(true);
  expect(room.members[0].question).toBe("knee");
  expect(room.run([{ do: "keep", id: 1 }], "a", chrPeople).ok).toBe(false);
  const p = room.members[0].draft.rig.bones[5].rest;
  expect(
    room.run(
      [
        { do: "knee", at: { ...p, y: p.y + 0.01 }, mirror: true, id: 1 },
        { do: "accept", id: 1 },
        { do: "keep", id: 1 },
      ],
      "a",
      chrPeople,
    ).ok,
  ).toBe(true);
  const m = room.members[0];
  expect(m.draft.rig.bones[8].rest.y).toBeCloseTo(p.y + 0.01);
  expect(m.preview).toBe(false);
});

import { chrResidents, chrYard } from "../src/character-yard.js";
import { ChrCast } from "../src/character-cast.js";
it("starts all six on the lawn with one follower and draws their live poses", () => {
  const yard = chrYard(),
    company = new ChrCompany();
  expect(yard.mesh.receiveShadow).toBe(true);
  chrResidents(company, [chrGuest]);
  const cast = new ChrCast(company.members.length, company.actors);
  for (let i = 0; i < 360; i++) {
    company.advance([chrGuest]);
    cast.frame(chrGuest.head);
  }
  expect(company.members.map((m) => m.mode)).toEqual(["stay", "roam", "roam", "follow", "roam", "roam"]);
  expect(company.members.every((m) => Math.abs(m.at.x) < 5.7 && Math.abs(m.at.z) < 5.7)).toBe(true);
  expect(cast.batch.draws).toBeGreaterThan(1);
  expect(company.members[3].at.z).toBeGreaterThan(2.15);
  cast.dispose();
  yard.dispose();
});
