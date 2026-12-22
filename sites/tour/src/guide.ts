/**
 * The Tour's guide: a Docent by the start who answers a newcomer's first questions (`kit.talk`; docs/controls-kit.md,
 * "Talking with a character"). Its words follow the stops' signs. Once they have asked it anything, it greets them as
 * someone it has met, there and on any other device: the story is kept in their saves.
 */
import type { Conversation } from "nswp-sdk/dialogue";

const BACK = { say: "Something else...", to: "hello" };

export const GUIDE: Conversation = {
  id: "tour-guide",
  speaker: "Guide",
  start: "hello",
  nodes: {
    hello: {
      says: [
        { when: [{ flag: "met-guide" }], text: "Welcome back. The rings are where you left them." },
        { text: "Hello! I'm the guide. This path is your first minute on the spatial web." },
      ],
      options: [
        { say: "What do I do here?", to: "rings" },
        { say: "How do I move?", to: "move" },
        { say: "Where do the doors go?", to: "doors" },
      ],
    },
    rings: {
      says: "Walk along the path. Each ring teaches one thing: stand in it, and it lights up.",
      do: [{ set: "met-guide" }],
      options: [{ say: "And after all five?", to: "after" }, BACK],
    },
    move: {
      says: "Move the mouse to look, or drag on a touch screen. Walk with W A S D, or tap the floor. In a headset, use the stick.",
      do: [{ set: "met-guide" }],
      options: [BACK],
    },
    doors: {
      says: "To the Gallery and the Arcade, at the end. Each shows you the real address before anything loads.",
      do: [{ set: "met-guide" }],
      options: [BACK],
    },
    after: {
      says: "Then the doors ahead lead on. And the menu always has a way back home.",
      do: [{ set: "met-guide" }],
    },
  },
};
