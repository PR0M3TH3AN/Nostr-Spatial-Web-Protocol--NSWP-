/**
 * The last of what a program wrote, for a page that comes back to it. In memory only, never on disk.
 *
 * It is cut between lines, so nothing begins in the middle of a letter or a colour. What the program had set before the
 * cut and is still set (the whole screen being its own, how pasting works, whether the cursor shows) is said first.
 */
const TAIL_KEEPS = 256 * 1024;
const TAIL_SPARE = 64 * 1024;
const MODE = /\x1b\[\?([\d;]{1,40})([hl])|\x1bc/g;

export class Tail {
  private parts: Buffer[] = [];
  private size = 0;
  /** The settings said before the cut, oldest first. */
  private modes = new Map<string, string>();
  constructor(private readonly most = TAIL_KEEPS) {}

  add(data: Buffer): void {
    this.parts.push(data);
    this.size += data.length;
    if (this.size <= this.most + Math.min(TAIL_SPARE, this.most)) return;
    const all = Buffer.concat(this.parts);
    const from = all.length - this.most;
    const line = all.indexOf(10, from);
    // A program that has the whole screen writes no lines: from its next command, then.
    const cut = line >= 0 && line < from + 8192 ? line + 1 : Math.max(from, all.indexOf(27, from));
    for (const m of all.toString("latin1", 0, cut).matchAll(MODE)) {
      if (m[1] === undefined) this.modes.clear();
      else for (const mode of m[1].split(";")) {
        this.modes.delete(mode);
        this.modes.set(mode, m[2]!);
        if (this.modes.size > 40) this.modes.delete(this.modes.keys().next().value!);
      }
    }
    this.parts = [Buffer.from(all.subarray(cut))];
    this.size = this.parts[0]!.length;
  }

  read(): Buffer {
    const set = [...this.modes].map(([mode, how]) => `\x1b[?${mode}${how}`).join("");
    return Buffer.concat([Buffer.from(set, "latin1"), ...this.parts]);
  }

  clear(): void {
    this.parts = [];
    this.size = 0;
    this.modes.clear();
  }
}
