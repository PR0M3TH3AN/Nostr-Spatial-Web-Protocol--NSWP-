import { controlsOf, type Controls } from "./model.js";
import type { RowHandle } from "./row-now.js";

/**
 * The row being pressed, to say on it what its press came to. Asked for as the press runs, before anything is waited
 * for. `as`: another row that stands for it, where the one pressed goes (a tip's amount). `still`: whether that row is
 * still about the same thing.
 */
export function rowHere(controls: Controls, as?: string, still?: () => boolean): RowHandle {
  const rows = controlsOf(controls).rowsNow;
  if (rows) return rows.here(as, still);
  const both = (words: string, small = "") => [words, small].filter(Boolean).join(" ");
  return { working: (words) => words, done: (words, said = words) => said, no: (words) => words, failed: (small, _again, said) => said ?? both("That didn't work.", small), unknown: (small, _look, said) => said ?? both("We don't know yet.", small), clear: () => {} };
}

/**
 * Said once their sign-in address's window was asked for, where the row they pressed, or the line the menu speaks in,
 * doesn't already say that it is asking, or that the browser held it back.
 */
export function sayOfWindow(controls: Controls, words: string): void {
  if (!controlsOf(controls).rowsNow?.asks()) controls.say(words);
}
