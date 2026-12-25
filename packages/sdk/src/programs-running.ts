/**
 * Whether a program may be running in a terminal on this page (terminal.ts), and what becomes of it when the page goes.
 * A Bridge that keeps it says for how long as the terminal opens; an older one ends it with the page (unless it keeps
 * its sessions itself, `--tmux`). Either way a page that loads its latest build by itself doesn't do it then
 * (ui/fresh.ts): coming back may need a yes at the computer. Kept apart from the terminal, so that what asks loads
 * nothing of it.
 */
interface Program {
  running: () => boolean;
  keptSec: () => number | undefined;
}
const programs = new Set<Program>();

/**
 * `running` is asked each time, for as long as the terminal is open; `keptSec` is how long its computer lets the program
 * go on without this page, or nothing where it hasn't said so. Returns how to stop.
 */
export function addProgram(running: () => boolean, keptSec: () => number | undefined = () => undefined): () => void {
  const program = { running, keptSec };
  programs.add(program);
  return () => void programs.delete(program);
}

/** Whether one is running now, or being reached. */
export const programsRunning = (): boolean => [...programs].some((p) => p.running());

/** "30 minutes", "12 hours". */
export function keptFor(sec: number): string {
  const minutes = Math.max(1, Math.floor(sec / 60));
  return minutes >= 120 ? `${Math.floor(minutes / 60)} hours` : `${minutes} minute${minutes === 1 ? "" : "s"}`;
}

/**
 * What to tell them before this page goes, or "" where nothing runs. The better news only where it is true of every
 * terminal, with the shortest time of all. Neither may be longer than the first, or a headset's line cuts the question.
 */
export function programsAfterwards(): string {
  const running = [...programs].filter((p) => p.running());
  if (!running.length) return "";
  const kept = running.map((p) => p.keptSec() ?? 0);
  return kept.every((sec) => sec > 0) ? `Your terminal runs on for up to ${keptFor(Math.min(...kept))}.` : "Your terminal closes, and its program may stop.";
}
