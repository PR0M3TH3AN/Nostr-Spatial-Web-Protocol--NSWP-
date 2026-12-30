// Every name and field a kit world's debug log can hold: entering it, its
// frames, its doors and its room. Never which world, or who is in it.
import type { Schema } from "./debug-log.js";
import { drawCauses } from "./debug-frames.js";

const ms = 600_000;
export const worldEvents = {
  app: "world",
  causes: [...drawCauses, "model", "sound", "picture", "person", "world-code"],
  events: {
    // Entering, step by step: startWorld's own order.
    open: {
      step: [
        "page",
        "menu",
        "place",
        "world-code",
        "doors",
        "room",
        "headset",
        "shaders",
        "ready",
        "entrance",
      ],
      result: ["ok", "failed", "slow"],
      ms,
    },
    // How long the arrival took (arrival-time.ts), each figure as it is known.
    arrival: { drawn: ms, headset: ms, busy: 10_000 },
    view: {
      on: ["screen", "headset"],
      route: ["base", "projection"],
      width: 8192,
      height: 8192,
      samples: 16,
      // How finely the headset's picture tells near from far, in bits (24 as a rule).
      depth: 32,
      hz: 500,
    },
    headset: { state: ["started", "hidden", "visible", "ended"] },
    graphics: { state: ["lost", "restored"] },
    file: {
      kind: ["model", "sound", "picture", "music"],
      result: ["arrived", "refused", "failed"],
      ms,
    },
    // A part of the frame that threw. The world goes on without it.
    part: {
      stopped: [
        "world-code",
        "drawing",
        "hands",
        "menu",
        "panels",
        "crossing",
        "walking",
        "doors",
        "seats",
        "people",
        "place",
        "other",
      ],
    },
    // "stayed": they chose to, or their browser dealt with it.
    door: {
      how: ["chosen", "walked", "main", "home", "link"],
      result: [
        "went",
        "stayed",
        "unreachable",
        "failed",
        "unanswered",
        "walked-away",
      ],
      ms,
    },
    // One question the kit asked relays, once it settled. Never which relay, who
    // asked or what was found.
    asked: {
      for: [
        "names",
        "scores",
        "items",
        "listing",
        "saves",
        "bag",
        "lists",
        "other",
      ],
      result: ["found", "none", "unreached"],
      ms,
    },
    room: {
      state: ["connecting", "open", "no-relays", "full", "closed"],
      people: 99,
      ms,
    },
    // The line to one other person, never whose.
    line: { state: ["open", "never-opened", "dropped"], ms },
  },
} as const satisfies Schema;
