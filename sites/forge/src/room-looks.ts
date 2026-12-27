import type { FinishChange } from "./room-material.js";

// A shortcut writes the same four existing properties as separate edits.
export const roomLooks = {
  Plaster: { finish:"sidewalk", pattern:"plain", scale:145, tint:0xe1dccb },
  "Painted wood": { finish:"gray", pattern:"boards", scale:85, tint:0x789690 },
  "Bare wood": { finish:"gray", pattern:"boards", scale:110, tint:0xad8967 },
  Brick: { finish:"cobble", pattern:"stone", scale:55, tint:0xa45c46 },
  Concrete: { finish:"rock", pattern:"plain", scale:125, tint:0x989994 },
  Tile: { finish:"sidewalk", pattern:"panels", scale:50, tint:0xb2c9c9 },
  Stone: { finish:"cobble", pattern:"stone", scale:110, tint:0x777875 },
  Metal: { finish:"orange", pattern:"panels", scale:90, tint:0x58636c },
} as const satisfies Record<string, FinishChange>;
export const colors = { Chalk:0xeee8da, Clay:0xb6674b, Honey:0xcf9a61, Sage:0x849884, Sea:0x4e767e, Slate:0x556277, Walnut:0x584337, Ink:0x36363a };
