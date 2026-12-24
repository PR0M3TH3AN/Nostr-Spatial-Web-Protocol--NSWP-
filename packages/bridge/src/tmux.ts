/** Ending a lasting terminal for good. Letting go of tmux ends only the hold on it: what runs there runs on. */
import { execFile } from "node:child_process";

/** `=` is tmux's word for that very name: without it, it would take one that only begins so. `tmux`: how to call it. */
export function endTmux(name: string, tmux: readonly string[] = ["tmux"]): Promise<void> {
  return new Promise((done, no) =>
    execFile(tmux[0]!, [...tmux.slice(1), "kill-session", "-t", `=${name}`], { timeout: 5000 }, (e, _out, err) => (e ? no(new Error(err.trim() || e.message)) : done())),
  );
}
