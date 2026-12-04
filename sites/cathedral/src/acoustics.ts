/**
 * What the Cathedral sounds like as a room (docs/plans/worlds-cathedral.md, "The hall's numbers"). The nave's and
 * aisles' echo is the world's own, declared in its world.json; this is the one other: the front, from where the pews
 * end to the stage, where the choir itself is heard and the hall behind it.
 */
export const FRONT = { reverb: { decay: 4, wet: 0.26, predelay: 0.04, tone: 4500, way: "room" } } as const;
/** Where the front begins, going north (z), and where the nave begins again going back: apart, so it never flutters. */
export const FRONT_LINE = { into: -7.5, out: -6.5 } as const;
