/**
 * Whether a program may be running in a terminal on this page (terminal.ts). When the page goes, the terminal hangs up,
 * and the computer's Bridge ends the program in it (unless it keeps its sessions itself, `--tmux`). So a page that
 * loads its latest build by itself doesn't do it then (ui/fresh.ts). Kept apart from the terminal, so that what asks
 * loads nothing of it.
 */
const programs = new Set<() => boolean>();

/** `running` is asked each time, for as long as the terminal is open. Returns how to stop. */
export function addProgram(running: () => boolean): () => void {
  programs.add(running);
  return () => void programs.delete(running);
}

/** Whether one is running now, or being reached. */
export const programsRunning = (): boolean => [...programs].some((running) => running());
