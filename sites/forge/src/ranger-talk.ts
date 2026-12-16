import { checkConversation, type Conversation } from "nswp-sdk/dialogue";
import type { StationActor } from "./ranger.js";

export function stationTalk(a: StationActor, greeting: string): Conversation {
  const phase = (is: string) => ({ state: { thing: "station", key: "phase", is } });
  const conversation: Conversation = {
    id: "ranger-" + a.id,
    speaker: a.name,
    start: "hello",
    nodes: {
      hello: {
        says: [
          { when: [phase("marked")], text: "You can switch the marker in your journal. Need directions?" },
          { when: [phase("ready")], text: "Your tank is full. Shall I mark the ridge trail?" },
          { when: [phase("return")], text: "Welcome back. How can I help?" },
          { text: greeting },
        ],
        options: [
          { say: "Show the ridge trail.", when: [phase("ready")], do: [{ play: "reveal-trail" }], to: "trail" },
          { say: "Which way is the ridge?", to: "directions" },
          { say: "How do I refill?", to: "air" },
        ],
      },
      air: {
        says: "After your dive, surface beside this station. Each refill takes one filter.",
        options: [{ say: "Another question.", to: "hello" }],
      },
      trail: {
        says: [{ when: [phase("marked")], text: a.directions }, { text: "Come back to the station after a refill." }],
        options: [{ say: "Another question.", to: "hello" }],
      },
      directions: { says: a.directions, options: [{ say: "Another question.", to: "hello" }] },
    },
  };
  const errors = checkConversation(conversation, { things: ["station"], scenes: ["reveal-trail"] });
  if (errors.length) throw Error(errors.join(", "));
  return conversation;
}

// Recheck the world on selection. An option might have been drawn before a teleport or a mode switch.
export function trailChoice(near: () => boolean, refilled: () => boolean, reveal: () => void) {
  let accepted = false;
  return {
    phase: () => (accepted ? "marked" : near() && refilled() ? "ready" : "return"),
    play(scene: string) {
      if (scene !== "reveal-trail" || accepted || !near() || !refilled()) return;
      accepted = true;
      reveal();
    },
    get accepted() {
      return accepted;
    },
  };
}
