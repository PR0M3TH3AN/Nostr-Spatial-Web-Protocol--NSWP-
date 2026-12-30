import bellwater from "./benchmark-route.json";
import palmBay from "./palm-bay-route.json";
import { defaultEntrance, type Spawn } from "./entities.js";

/** Where a view stands and which way it looks: name, x and z in metres, degrees. */
export type Stop = [name: string, x: number, z: number, yaw: number];
/**
 * The maps the speed test walks. Each is built into the site as pieces under `/<key>/` and opens at `/?example=<example>`.
 * A result names its map and its route, so two maps, or a map before and after a change, are never compared as one.
 */
export const testMaps = {
  // Route 2: from 30 December 2026 the ground is levelled under its houses. Route 1 is the map before that.
  bellwater640: { example: "stress640", name: "Bellwater 640 m", route: "bellwater640-2", stops: bellwater as Stop[], entrance: defaultEntrance },
  // The same address as the map before it, which had no river: its results are another map's.
  "palmbay640-2": { example: "palmbay640", name: "Palm Bay 640 m, with a river and a lake", route: "palmbay640-2", stops: palmBay as Stop[], entrance: { ...defaultEntrance, x: 131000, z: -78000, yaw: 290 } satisfies Spawn },
} as const;
export type TestMap = keyof typeof testMaps;
export const isTestMap = (test: unknown): test is TestMap => typeof test === "string" && Object.hasOwn(testMaps, test);
/** The test map this address opens, if it is one. */
export const testMapAt = ({ pathname, search }: Pick<Location, "pathname" | "search">): TestMap | undefined => {
  const example = pathname === "/" ? new URLSearchParams(search).get("example") : null;
  return (Object.keys(testMaps) as TestMap[]).find((key) => testMaps[key].example === example);
};
