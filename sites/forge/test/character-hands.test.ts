import { expect, it } from "vitest";
import { characterFitMatrix } from "../src/character-hands.js";

it("schedules every fit once and keeps both preview modes for each mirrored fixture", () => {
  const rows = characterFitMatrix();
  expect(rows).toHaveLength(48);
  expect(new Set(rows.map(r => JSON.stringify(r))).size).toBe(48);
  for (const look of ["work", "bare", "bulky"])
    for (const prop of ["Scanner", "Lamp", "Rail", "Box"])
      for (const side of ["left", "right"])
        expect(rows.filter(s => s.look === look && s.prop === prop && s.side === side).map(s => s.floating)).toEqual([false, true]);
});
