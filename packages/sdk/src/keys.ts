/**
 * A keyboard, as data: which keys there are, where each sits, and what
 * pressing one does to the words so far. No three.js and no page here, so it
 * is tested like arithmetic. `keyboard.ts` draws it in a headset.
 */

export type KeyKind = "char" | "shift" | "back" | "layer" | "space" | "enter" | "cancel" | "done" | "system" | "esc" | "tab" | "ctrl" | "up" | "down" | "left" | "right" | "pgup" | "pgdn" | "home" | "end" | "close" | "mic" | "paste" | "clear";

export interface Key {
  /** What a press of it is called: the character itself for a letter, a word for the rest. */
  id: string;
  /** What is written on it. */
  label: string;
  kind: KeyKind;
  /** How wide it is, in the width of one letter key. */
  w: number;
}

export interface PlacedKey extends Key {
  /** Its place on the board, each from 0 to 1: left edge, top edge, width, height. */
  x: number;
  y: number;
  width: number;
  height: number;
}

export type Layer = "letters" | "symbols" | "more" | "number" | "color";

/**
 * What a field is for, where that decides its keys: a number and a color open on a pad of large keys, and "plain" (an
 * address, a key, a search) on the letters. None of the three begins with a capital of its own accord.
 */
export type FieldFits = "number" | "color" | "plain";

/** The keys of the menu's sheet (menu-drawing.ts, `layKeys`) that aren't a letter or a sign, by their ids. */
const SHEET_KEYS: Record<string, KeyKind> = { back: "back", shift: "shift", layer: "layer", more: "layer", space: "space", enter: "enter", done: "done", close: "cancel", mic: "mic", paste: "paste", clear: "clear", system: "system", left: "left", right: "right" };
export const kindOfKey = (id: string): KeyKind => SHEET_KEYS[id] ?? "char";

/** A letter as shift makes it. The comma and the full stop have another sign there, for a shift pressed by hand. */
export const shifted = (c: string, byHand = false): string => (byHand && c === "," ? "!" : byHand && c === "." ? "?" : c === "ß" ? c : c.toUpperCase());

const chars = (row: string): Key[] => [...row].map((c) => ({ id: c, label: c, kind: "char" as const, w: 1 }));
const key = (id: string, label: string, kind: KeyKind, w: number): Key => ({ id, label, kind, w });

/** The rows of a layer, top to bottom. Every row is ten letter-widths across, or is centred if it is shorter. */
export function keyRows(layer: Layer, o: { system?: boolean; multiline?: boolean; mic?: boolean; paste?: boolean } = {}): Key[][] {
  const bottom = [key("layer", layer === "letters" ? "123" : "ABC", "layer", 1.5), ...chars(","), key("space", "space", "space", 4.5), ...chars("."), key("enter", o.multiline ? "new line" : "done", "enter", 2)];
  // Speak is there only where something can turn speech into words; Paste only where the page can ask for the clipboard.
  const actions = [key("cancel", "Cancel", "cancel", 3), ...(o.mic ? [key("mic", "Speak", "mic", 2.4)] : []), ...(o.paste ? [key("paste", "Paste", "paste", 2.4)] : []), ...(o.system ? [key("system", "Headset's keyboard", "system", 4)] : []), key("done", "Done", "done", 3)];
  if (layer === "letters") return [chars("qwertyuiop"), chars("asdfghjkl"), [key("shift", "shift", "shift", 1.5), ...chars("zxcvbnm"), key("back", "delete", "back", 1.5)], bottom, actions];
  return [chars("1234567890"), chars("-/:;()!?@"), [...chars("'\"_&#+=*"), key("back", "delete", "back", 2)], bottom, actions];
}

/** Where every key of a layer sits on a board ten letter-widths across. `rows` lays out other rows the same way. */
export function placeKeys(layer: Layer, o: { system?: boolean; multiline?: boolean; mic?: boolean; paste?: boolean } = {}, rows: Key[][] = keyRows(layer, o)): PlacedKey[] {
  const gap = 0.012;
  const height = 1 / rows.length;
  return rows.flatMap((row, r) => {
    const total = row.reduce((sum, k) => sum + k.w, 0);
    // The last row spreads to the edges; a short row of letters sits in the middle, as on any keyboard.
    const spread = r === rows.length - 1;
    const unit = spread ? 1 / total : 1 / 10;
    let x = spread ? 0 : (1 - total * unit) / 2;
    return row.map((k) => {
      const placed = { ...k, x: x + gap / 2, y: r * height + gap / 2, width: k.w * unit - gap, height: height - gap };
      x += k.w * unit;
      return placed;
    });
  });
}

/** The key under a point on the board (each from 0 to 1, y downwards), or null between keys. */
export function keyAt(keys: PlacedKey[], x: number, y: number): PlacedKey | null {
  return keys.find((k) => x >= k.x && x <= k.x + k.width && y >= k.y && y <= k.y + k.height) ?? null;
}

/** What ends the writing. It is pressed on itself: a press beside it is never it. */
export const endsWriting = (k: Pick<Key, "kind" | "label">): boolean => ["cancel", "close", "done"].includes(k.kind) || (k.kind === "enter" && k.label === "done");

/**
 * The key meant by a point on the board: the one under it, or beside every key the nearest, so that no place among the
 * keys types nothing. Beside one that ends the writing it is the next key if that is as good as there, else null.
 */
export function keyMeant(keys: PlacedKey[], x: number, y: number): PlacedKey | null {
  const on = keyAt(keys, x, y);
  if (on) return on;
  if (x < 0 || x > 1 || y < 0 || y > 1) return null;
  let [near, off, open, openOff] = [null as PlacedKey | null, Infinity, null as PlacedKey | null, Infinity];
  for (const k of keys) {
    const d = Math.hypot(Math.max(k.x - x, 0, x - k.x - k.width), Math.max(k.y - y, 0, y - k.y - k.height));
    if (d < off) [near, off] = [k, d];
    if (d < openOff && !endsWriting(k)) [open, openOff] = [k, d];
  }
  return near && endsWriting(near) ? (openOff <= 0.015 ? open : null) : near;
}

export type Shift = "off" | "once" | "lock";
export type Pressed = "typing" | "done" | "cancel" | "system" | "mic" | "paste";

/** The words so far, and what each key does to them. */
export class TextEntry {
  value: string;
  /** Where the next letter goes, counted from the start as a string is. */
  caret: number;
  shift: Shift;
  /** Whether shift is on because a sentence begins here, and not by a press of it. */
  auto = false;
  layer: Layer = "letters";
  readonly multiline: boolean;
  readonly maxLength: number;
  readonly fits: FieldFits | undefined;

  constructor(o: { value?: string; multiline?: boolean; maxLength?: number; fits?: FieldFits } = {}) {
    this.multiline = o.multiline ?? false;
    this.fits = o.fits;
    if (this.pad) this.layer = this.pad;
    this.maxLength = o.maxLength ?? 2000;
    this.value = [...(o.value ?? "")].slice(0, this.maxLength).join("");
    this.caret = this.value.length;
    this.shift = "off";
    this.sentence();
  }

  /** The pad of large keys it opens on, where a number or a color is asked for. */
  get pad(): "number" | "color" | undefined {
    return this.fits === "plain" ? undefined : this.fits;
  }

  /** Whether the next letter begins a sentence, and so is a capital unless the visitor says otherwise. */
  private startsSentence(): boolean {
    return !this.fits && /(^|[.!?]\s|\n)$/.test(this.before);
  }

  private get before(): string {
    return this.value.slice(0, this.caret);
  }

  /** A capital where a sentence begins, unless shift is locked. */
  private sentence(): void {
    if (this.shift === "lock") return;
    this.auto = this.startsSentence();
    this.shift = this.auto ? "once" : "off";
  }

  /** What stands before the caret, changed; what stands after it stays. */
  private setBefore(text: string): void {
    this.value = text + this.value.slice(this.caret);
    this.caret = text.length;
    this.sentence();
  }

  /** All of it anew, from a text box that holds it. */
  set(text: string): void {
    this.value = "";
    this.caret = 0;
    this.type(text);
  }

  /** The caret somewhere else: never within a letter made of two. */
  moveTo(at: number): void {
    const to = Math.max(0, Math.min(this.value.length, Math.round(at)));
    this.caret = /[\udc00-\udfff]/.test(this.value[to] ?? "") ? to - 1 : to;
    this.sentence();
  }

  /** One letter to the left or the right. */
  step(by: -1 | 1): void {
    const next = by < 0 ? [...this.before].at(-1) : [...this.value.slice(this.caret)][0];
    if (next) this.moveTo(this.caret + by * next.length);
  }

  /** Add text as it is: from a real keyboard, or pasted. */
  type(text: string): void {
    const clean = this.multiline ? text.replace(/\r/g, "") : text.replace(/[\r\n]+/g, " ");
    const room = Math.max(0, this.maxLength - [...this.value].length);
    this.setBefore(this.before + [...clean].slice(0, room).join(""));
  }

  erase(): void {
    this.setBefore([...this.before].slice(0, -1).join(""));
  }

  /** The word before the caret, and the space after it: for a delete that is held down. */
  eraseWord(): void {
    this.setBefore(this.before.replace(/\S*\s*$/u, ""));
  }

  /** What a key shows now: a letter as a capital while shift is on. */
  label(k: Key): string {
    return k.kind === "char" && this.shift !== "off" ? k.label.toUpperCase() : k.label;
  }

  /** Press a key by its id. Returns what happened: still typing, finished, given up, or asked for the headset's own keyboard. */
  press(id: string, keys: Key[] = keyRows(this.layer, { multiline: this.multiline, system: true, paste: true }).flat()): Pressed {
    const k = keys.find((x) => x.id === id);
    if (!k) return "typing";
    switch (k.kind) {
      case "char": {
        const was = this.shift;
        // One capital, then back to small letters, even mid-sentence.
        this.type(was === "off" ? k.id : shifted(k.id, !this.auto));
        return "typing";
      }
      case "space":
        this.type(" ");
        return "typing";
      case "back":
        this.erase();
        return "typing";
      case "shift":
        this.shift = this.shift === "off" ? "once" : this.shift === "once" ? "lock" : "off";
        this.auto = false;
        return "typing";
      case "layer":
        this.layer = k.id === "more" ? (this.layer === "more" ? "symbols" : "more") : this.layer === "letters" ? "symbols" : this.layer === this.pad ? "letters" : (this.pad ?? "letters");
        return "typing";
      case "enter":
        if (!this.multiline) return "done";
        this.type("\n");
        return "typing";
      case "clear":
        this.set("");
        return "typing";
      case "left":
        this.step(-1);
        return "typing";
      case "right":
        this.step(1);
        return "typing";
      case "done":
        return "done";
      case "cancel":
        return "cancel";
      case "system":
        return "system";
      case "mic":
        return "mic";
      case "paste":
        return "paste";
      default:
        // A terminal's keys (term-keys.ts) are not on this board.
        return "typing";
    }
  }
}
