import { expect, it } from "vitest";
import { costsSomething, writes } from "../src/leaving.js";

const nothing = { drawing: false, unkept: false, saving: false, comment: false, model: false };

it("asks before leaving only while something would be lost", () => {
  expect(costsSomething(nothing)).toBe(false);
  for (const one of Object.keys(nothing)) expect([one, costsSomething({ ...nothing, [one]: true })]).toEqual([one, true]);
});
it("counts the jobs that write, not the ones that look or open", () => {
  for (const job of ["Saving on this device…", "Publishing…", "Packaging game…", "Preparing file…", "Preparing door…", "Waiting for Files…"]) expect([job, writes(job)]).toEqual([job, true]);
  for (const job of ["", "Checking My Worlds…", "Opening landscape…", "Looking through your saves…", "Preparing scenery…", "Measuring this revision…"]) expect([job, writes(job)]).toEqual([job, false]);
});
