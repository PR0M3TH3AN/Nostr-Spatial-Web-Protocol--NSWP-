// The Guard quarters show all of the engine: the rooms, the mountain and the gate, the way down, the machines, and the yard.
// Its page (quest-rooms.mjs) and its finished light (place-levels.ts) are both made of this one drawing.
import { previewLevel } from "./src/preview-levels.js";
import { guardLand } from "./src/guard-land.js";
import { guardDepths } from "./src/guard-depths.js";
import { guardThings } from "./src/guard-things.js";
import { guardYard } from "./src/guard-yard.js";

export const guardQuarters = async () => guardYard(guardThings(guardDepths(guardLand(await previewLevel("bunker")))));
