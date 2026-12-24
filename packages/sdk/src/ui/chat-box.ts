/**
 * The one box of the chat panel, and the three sides it writes to: the room, the visitor's public feed, and a private
 * conversation. What is typed belongs to whoever would have read it when it was typed. Turned to another side, the box
 * holds that side's own words, and the first side's wait for it; a press sends only what the box was drawn for.
 *
 * It holds words in this page's memory alone, and nothing of the page: hud.ts has the box.
 */
import type { Controls } from "./model.js";

export type BoxSide = "room" | "feed" | "letters";

/** Who would read what is written on a side now: another word for another room, another feed, another conversation. */
export const readersOf = (controls: Pick<Controls, "chat" | "feed" | "letters">, side: BoxSide): string =>
  `${side} ${side === "letters" ? controls.letters.about() : side === "feed" ? controls.feed.about() : controls.chat.about()}`;

export interface ChatBox {
  /** Who the box is for, as it was last turned. */
  readonly for: string;
  /** Somebody else signs for what is typed than before (they signed in, or out): every word kept is forgotten, once. */
  anotherTypist(): boolean;
  /** Turn it to `readers`, with what it holds now. Returns what it is to hold there. */
  turn(readers: string, holds: string): string;
}

export function createChatBox(typist: () => string | null, controls: Pick<Controls, "chat" | "feed" | "letters">): ChatBox {
  const kept = new Map<string, string>();
  let by = typist();
  let now = readersOf(controls, "room");
  /** It may be turned to again: it is up now, or says for good who it is with. */
  const comesBack = (readers: string) => /^\w+ key /.test(readers) || (["room", "feed", "letters"] as const).some((side) => readersOf(controls, side) === readers);
  return {
    get for() {
      return now;
    },
    anotherTypist() {
      const is = typist();
      if (is === by) return false;
      by = is;
      kept.clear();
      return true;
    },
    turn(readers, holds) {
      if (readers === now) return holds;
      if (holds.trim()) kept.set(now, holds);
      else kept.delete(now);
      now = readers;
      for (const k of [...kept.keys()]) if (!comesBack(k)) kept.delete(k);
      const words = kept.get(now) ?? "";
      kept.delete(now);
      return words;
    },
  };
}
