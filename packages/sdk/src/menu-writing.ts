/**
 * A field of the menu's while it is written in, and the keys under it: laid out and drawn as the rest of the menu is
 * (menu-drawing.ts), in the same units and with the same look. Only a keyboard in a headset ever asks for it, so it comes
 * with the keyboard's file and hands itself over (`writeWith`), and a first visit doesn't carry it.
 */
import { corners, font, groundOf, iconAt, inPart, LH, lightAimed, S, skinNow, useSkin, wrapWords, type AskLayout, type DrawOptions, type G, type Measure, type MenuBox, type MenuPart, type Paint, type SheetLayout, type Writing, type WritingPlaces } from "./menu-drawing.js";
import { shifted } from "./keys.js";
import { SHEET_LOOK as LOOK } from "./ui/sheet-look.js";
import { rgb } from "./ui/theme.js";
import type { UiView } from "./ui/model.js";
import type { UiPiece } from "@nswp/core";

/** The field's words while it is written in, wrapped at any letter where a word is longer than the box, and its height. */
export function writingBox(m: Measure, scale: number, w: number, o: Writing): { lines: { from: number; text: string }[]; h: number } {
  const W = LOOK.writing;
  const f = font(scale, W.text);
  // Asked for several times for each letter: the last answer is kept.
  const most = o.most ?? W.most;
  const key = `${w} ${f} ${most} ${o.words}`;
  if (wrapped?.key === key && wrapped.m === m) return wrapped.box;
  const room = w - 2 - 2 * W.pad[1] - 4;
  const lines: { from: number; text: string }[] = [];
  let from = 0;
  let last = -1;
  for (let i = 0; i < o.words.length; i++) {
    if (o.words[i] === "\n") {
      lines.push({ from, text: o.words.slice(from, i) });
      from = i + 1;
      last = -1;
      continue;
    }
    if (o.words[i] === " ") last = i;
    if (m(o.words.slice(from, i + 1), f) <= room || i === from) continue;
    const to = last > from ? last + 1 : i;
    lines.push({ from, text: o.words.slice(from, to) });
    from = to;
    last = -1;
  }
  lines.push({ from, text: o.words.slice(from) });
  const box = { lines, h: 2 + 2 * W.pad[0] + Math.min(most, lines.length) * W.text * S * scale * LH };
  wrapped = { key, m, box };
  return box;
}
let wrapped: { key: string; m: Measure; box: { lines: { from: number; text: string }[]; h: number } } | null = null;

/** The line the caret is on, and the first line shown where there are more than the box takes. */
function writingLines(lines: readonly { from: number }[], o: Writing): { caret: number; at: number; from: number } {
  const caret = Math.max(0, Math.min(o.words.length, o.caret ?? o.words.length));
  const at = lines.reduce((n, l, i) => (l.from <= caret ? i : n), 0);
  const most = o.most ?? LOOK.writing.most;
  return { caret, at, from: Math.max(0, Math.min(lines.length - most, at - most + 1)) };
}

/** Where in the words a press on them lands, counted as a string is: between the two letters it is nearest to. */
export function caretAt(view: UiView, piece: UiPiece, m: Measure, words: MenuPart, o: Writing, x: number, y: number): number {
  useSkin(view, piece);
  const scale = (view.theme.scale || 1) * skinNow.size;
  const W = LOOK.writing;
  const { lines } = writingBox(m, scale, words.w, o);
  const shown = writingLines(lines, o).from;
  const line = lines[Math.max(0, Math.min(lines.length - 1, shown + Math.floor((y - words.y - 1 - W.pad[0]) / (W.text * S * scale * LH))))]!;
  const f = font(scale, W.text);
  let [near, off] = [0, Infinity];
  for (let i = 0; i <= line.text.length; i++) {
    const d = Math.abs(words.x + 1 + W.pad[1] + m(line.text.slice(0, i), f) - x);
    if (d < off) [near, off] = [i, d];
  }
  return line.from + near;
}

/** How many lines of it are shown: what of the words the sheet's own size hangs on. */
export const writingTall = (m: Measure, view: UiView, w: number, o: Writing): number => (useSkin(view, "console"), writingBox(m, (view.theme.scale || 1) * skinNow.size, w, o).h);

/** The keys on the sheet's lower part, from `top`: a number row, the letters or the signs, and Speak always in one place. */
export function layKeys(width: number, top: number, o: Pick<Writing, "does" | "layer" | "pad" | "shift" | "byHand" | "lines">): { keys: MenuBox[]; height: number } {
  const K = LOOK.keys;
  const unit = (width - 2 - 2 * K.pad[1] + K.gap) / K.across;
  const height = K.pad[0] + 5 * (K.height + K.gap) - K.gap + K.pad[2];
  if (o.layer === "number" || o.layer === "color") return { keys: layPad(unit, top, o.layer, o.does), height };
  type Row = [id: string, words: string, wide?: number][];
  const each = (s: string): Row => [...s].map((c) => [`kb:${c}`, o.shift ? shifted(c, o.byHand) : c]);
  const act: [string, string, number] = ["kb:done", o.does, 2];
  const last: Row = [["kb:layer", (o.layer ?? "letters") === "letters" ? "#+=" : o.pad ? PADS[o.pad].name : "ABC", 1.5], ["kb:mic", "Speak", 2.5], ["kb:space", "space", o.lines ? 3 : 4], ...(o.lines ? ([["kb:enter", "", 1]] as Row) : []), ["kb:left", ""], ["kb:right", ""], ["kb:close", ""]];
  const rows: Row[] =
    o.layer === "more"
      ? [[...each("1234567890"), ["kb:back", ""]], each("éèêëàâäáãåæ"), [...each("üùûúöôóòõ"), act], [["kb:more", "#+=", 2], ...each("çñß€£¥°…–")], last]
      : o.layer === "symbols"
      ? [[...each("1234567890"), ["kb:back", ""]], each("@#$%&*-+=/\\"), [...each("()[]{}<>|"), act], [["kb:more", "é ü €", 2], ...each(":;\"_~^`!?")], last]
      : [[...each("1234567890"), ["kb:back", ""]], each("qwertyuiop'"), [...each("asdfghjkl"), act], [["kb:shift", "", 2], ...each("zxcvbnm,.")], last];
  const keys = rows.flatMap((row, r) => {
    let x = 1 + K.pad[1];
    return row.map(([id, words, wide = 1]) => {
      const b: MenuBox = { id, kind: "typekey", x, y: top + K.pad[0] + r * (K.height + K.gap), w: wide * unit - K.gap, h: K.height, lines: [words] };
      x += wide * unit;
      return b;
    });
  });
  return { keys, height };
}

/** The pads of large keys, for a number and for a color: what is on them, and what the key back to one says. */
const PADS = {
  number: { name: "123", rows: ["789", "456", "123", ".0-"] },
  color: { name: "0–F", rows: ["cdef", "89ab", "4567", "0123"] },
} as const;

/** A pad: four rows as tall together as the five of the letters, so that the sheet keeps its size from one to the other. */
function layPad(unit: number, top: number, pad: "number" | "color", does: string): MenuBox[] {
  const K = LOOK.keys;
  const tall = (5 * K.height + 4 * K.gap - 3 * K.gap) / 4;
  const at = (id: string, words: string, x: number, wide: number, r: number, rows = 1): MenuBox => ({
    id, kind: "typekey", x: 1 + K.pad[1] + x * unit, y: top + K.pad[0] + r * (tall + K.gap), w: wide * unit - K.gap, h: rows * (tall + K.gap) - K.gap, lines: [words],
  });
  const { rows } = PADS[pad];
  const each = 6 / rows[0].length;
  return [
    ...(pad === "color" ? [at("kb:layer", "ABC", 0, 1.5, 0), at("kb:#", "#", 1.5, 1, 0)] : [at("kb:layer", "ABC", 0, 2.5, 0)]),
    at("kb:mic", "Speak", 0, 2.5, 1, 2),
    at("kb:close", "", 0, 2.5, 3),
    ...rows.flatMap((row, r) => [...row].map((c, i) => at(`kb:${c}`, c.toUpperCase(), 2.5 + i * each, each, r))),
    at("kb:back", "", 8.5, 2.5, 0),
    at("kb:done", does, 8.5, 2.5, 1, 2),
    at("kb:left", "", 8.5, 1.25, 3),
    at("kb:right", "", 9.75, 1.25, 3),
  ];
}

/** What there is over a field being written in, from the right. Nothing while a line is said there: it needs the room. */
const writingWords = (o: Writing): [id: string, words: string][] => (o.says ? [] : [["kb:clear", "Clear"], ...(o.paste === false ? [] : [["kb:paste", "Paste"] as [string, string]]), ...(o.system ? [["kb:system", "Headset's keys"] as [string, string]] : [])]);

function writingButtons(m: Measure, scale: number, x: number, y: number, w: number, o: Writing): MenuBox[] {
  const B = LOOK.writing.button;
  let right = x + w;
  return writingWords(o).map(([id, words]) => {
    const bw = 2 + 2 * B.padX + m(words, font(scale, B.text));
    right -= bw;
    const b: MenuBox = { id, kind: "typekey", x: right, y: y + (LOOK.writing.head - B.height) / 2 - 1, w: bw, h: B.height, lines: [words] };
    right -= LOOK.rows.gap;
    return b;
  });
}

/** The parts of a field being written in, whose small keys and words begin at `x`, `y` and are `w` wide. */
export function writingPlaces(m: Measure, scale: number, keys: MenuBox[], field: MenuPart, x: number, y: number, w: number, o: Writing): WritingPlaces {
  return { keys, field, buttons: writingButtons(m, scale, x, y, w, o), words: { x, y: y + LOOK.writing.head + LOOK.writing.gap, w, h: writingBox(m, scale, w, o).h } };
}

/** A field being written in: what it is for, and its words in a box as wide as the row, with the caret. */
export function drawWriting(g: G, label: string, o: Writing, p: Paint, x: number, y: number, w: number): void {
  const W = LOOK.writing;
  const { ink, acc, glass, textAt, scale } = p;
  const m: Measure = (t, f) => ((g.font = f), g.measureText(t).width);
  const spare = w - writingWords(o).reduce((n, [, t]) => n + 2 + 2 * W.button.padX + m(t, font(scale, W.button.text)) + LOOK.rows.gap, 0);
  const short = (words: string, f: string) => {
    while (words.length > 1 && m(words, f) > spare) words = `${words.replace(/…$/, "").slice(0, -1).trimEnd()}…`;
    return words;
  };
  if (o.says) {
    // Said in place of it, on one line or two.
    const small = font(scale, W.says);
    const said = wrapWords(m, o.says, small, spare);
    if (m(o.says, font(scale)) <= spare) textAt(o.says, x, y + W.head / 2 - 1, font(scale), ink(1));
    else [said[0] ?? "", short(said.slice(1).join(" "), small)].forEach((line, i) => textAt(line, x, y + W.head * (0.22 + 0.5 * i), small, ink(1)));
  } else textAt(short(label, font(scale)), x, y + W.head / 2 - 1, font(scale), ink(LOOK.row.detailInk));
  const { lines, h } = writingBox(m, scale, w, o);
  const top = y + W.head + W.gap;
  p.box(x, top, w, h, LOOK.field.boxCorners);
  g.fillStyle = glass(LOOK.field.boxGlass);
  g.fill();
  g.strokeStyle = acc(LOOK.row.onEdge);
  g.stroke();
  const f = font(scale, W.text);
  const each = W.text * S * scale * LH;
  // The lines about the caret, where there are more than it shows.
  const { caret, at, from } = writingLines(lines, o);
  lines.slice(from, from + (o.most ?? W.most)).forEach((l, i) => textAt(l.text, x + 1 + W.pad[1], top + 1 + W.pad[0] + (i + 0.5) * each, f, ink(1)));
  g.fillStyle = acc(1);
  g.fillRect(x + 1 + W.pad[1] + m(o.words.slice(lines[at]!.from, caret), f) + 0.5, top + 1 + W.pad[0] + (at - from) * each + 1.5, 2, each - 3);
}

/** The arrows and signs on the keys that have no words, in a square of 24. */
const KEY_SIGNS: Record<string, string> = {
  "kb:back": "M9 6h11v12H9l-6-6zM12 9.5l5 5M17 9.5l-5 5",
  "kb:shift": "M12 4l8 8h-4.5v7h-7v-7H4z",
  "kb:left": "M20 12H4M10 6l-6 6 6 6",
  "kb:right": "M4 12h16M14 6l6 6-6 6",
  "kb:enter": "M20 6v7H5M10 8l-5 5 5 5",
  "kb:close": "M5 9l7 7 7-7",
};

/** The keys, each drawn as the menu's rows are: the one that ends the writing as its main row, one that is on as such. */
export function drawKeys(g: G, L: WritingPlaces, draw: DrawOptions, p: Paint, width: number): void {
  const o = draw.writing!;
  const { ink, acc, box, textAt, scale } = p;
  const K = LOOK.keys;
  const R = LOOK.row;
  g.lineWidth = 1;
  g.fillStyle = acc(LOOK.rows.line);
  g.fillRect(1, L.keys[0]!.y - K.pad[0], width - 2, 1);
  g.textAlign = "center";
  for (const b of [...L.buttons, ...L.keys]) {
    if (!inPart(draw, b)) continue;
    const small = L.buttons.includes(b);
    const main = b.id === "kb:done";
    const on = (b.id === "kb:mic" && !!o.listening) || (b.id === "kb:shift" && !!o.shift);
    const round = small ? LOOK.writing.button.corners : K.corners;
    box(b.x, b.y, b.w, b.h, round);
    g.fillStyle = main ? acc(R.primaryFill) : on ? acc(R.hoverFill) : ink(small ? 0 : 0.06);
    g.fill();
    g.strokeStyle = main ? acc(R.primaryEdge) : on ? acc(R.onEdge) : ink(small ? LOOK.foot.close.edge : R.edge);
    g.stroke();
    if (o.aimed?.includes(b.id)) lightAimed(g, box, ink, b, round);
    const mid = b.y + b.h / 2;
    const words = b.id === "kb:mic" && o.listening ? "Listening" : (b.lines?.[0] ?? "");
    const color = on ? acc(1) : ink(b.id === "kb:mic" && o.deaf ? 0.4 : 1);
    const f = font(scale, small ? LOOK.writing.button.text : [...words].length === 1 ? K.letter : K.word, main ? R.primaryWeight : 500);
    if (KEY_SIGNS[b.id]) {
      const size = LOOK.text.icon * S * scale;
      g.save();
      g.translate(b.x + (b.w - size) / 2, mid - size / 2);
      g.scale(size / 24, size / 24);
      g.lineWidth = LOOK.text.iconLine * skinNow.iconWeight;
      g.lineCap = g.lineJoin = "round";
      g.strokeStyle = color;
      g.stroke(new Path2D(KEY_SIGNS[b.id]));
      g.restore();
    } else if (b.id === "kb:mic") {
      const size = LOOK.text.icon * S * scale;
      g.font = f;
      const wide = size + 6 + g.measureText(words).width;
      iconAt(g, "mic", b.x + (b.w - wide) / 2, mid - size / 2, size, color);
      g.textAlign = "left";
      textAt(words, b.x + (b.w - wide) / 2 + size + 6, mid, f, color);
      g.textAlign = "center";
    } else textAt(words, b.x + b.w / 2, mid, f, color);
    // What shift makes of the comma and the full stop, small in the corner.
    const second = !o.byHand && o.layer !== "number" && ({ "kb:,": "!", "kb:.": "?" } as Record<string, string>)[b.id];
    if (second) textAt(second, b.x + b.w - 9, b.y + 11, font(scale, K.second), ink(0.6));
  }
  g.textAlign = "left";
}

export function layAsk(view: UiView, o: { measure: Measure; width: number; title: string; writing: Writing }): AskLayout {
  useSkin(view, "console");
  const scale = (view.theme.scale || 1) * skinNow.size;
  const pad = 1 + LOOK.rows.pad;
  const x = pad + LOOK.field.pad[1];
  const w = o.width - 2 * x;
  // Judged with the small keys there, so that a line said in their place moves nothing.
  const { says: _said, ...quiet } = o.writing;
  const beside = writingButtons(o.measure, scale, x, 0, w, quiet).reduce((n, b) => Math.min(n, b.x), x + w) - x - LOOK.rows.gap;
  const label = o.measure(o.title, font(scale)) <= beside ? o.title : "";
  const title = label ? [] : wrapWords(o.measure, o.title, font(scale, 1, 600), w).slice(0, 3);
  const y = pad + 4 + (title.length ? title.length * S * scale * LH + 4 : 0);
  const h = LOOK.writing.head + LOOK.writing.gap + writingBox(o.measure, scale, w, o.writing).h;
  const top = y + h + LOOK.rows.pad;
  const { keys, height } = layKeys(o.width, top, o.writing);
  return { width: o.width, height: Math.ceil(top + height + 1), title, label, writing: writingPlaces(o.measure, scale, keys, { x, y, w, h }, x, y, w, o.writing) };
}

/**
 * How wide the field and its keys are laid out over the foot of a page's own panel, in the flat menu's pixels. A panel 1120 units
 * wide is 39.5 cm on the arm: a key there is 4.1° across and 2.5° tall from 45 cm, and as much as can be stays free above.
 */
const ASK_ACROSS = 790;
export const layAsks = (view: UiView, panel: { width: number; height: number }, title: string, writing: Writing, measure: Measure): NonNullable<SheetLayout["asks"]> => {
  const L = layAsk(view, { measure, width: ASK_ACROSS, title, writing });
  const by = Math.min(panel.width / ASK_ACROSS, panel.height / L.height);
  return { y: Math.floor(panel.height - L.height * by), by, L };
};
/** Where that field and its keys are, in the panel's own units. */
export const placesOn = ({ y, by, L: { writing: w } }: NonNullable<SheetLayout["asks"]>): WritingPlaces => {
  const on = <B extends MenuPart>(b: B): B => ({ ...b, x: b.x * by, y: y + b.y * by, w: b.w * by, h: b.h * by });
  return { keys: w.keys.map(on), buttons: w.buttons.map(on), words: on(w.words), field: on(w.field) };
};

export function drawAsk(g: G, view: UiView, L: AskLayout, o: DrawOptions & { writing: Writing; joined?: boolean }): void {
  const C0 = useSkin(view, "console");
  const scale = (view.theme.scale || 1) * skinNow.size;
  const [A, I, Gl, Wn] = [C0.accent, C0.ink, C0.glass, C0.warn].map(rgb);
  const p: Paint = {
    acc: (a) => `rgba(${A}, ${a})`, ink: (a) => `rgba(${I}, ${a})`, glass: (a) => `rgba(${Gl}, ${a})`, warn: (a) => `rgba(${Wn}, ${a})`, scale,
    box(x, y, w, h, r) {
      g.beginPath();
      g.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, corners(r));
    },
    textAt(words, x, y, f, color, middle = true) {
      g.font = f;
      g.fillStyle = color;
      g.textBaseline = middle ? "middle" : "top";
      g.fillText(words, x, y);
    },
  };
  g.setTransform(o.scale, 0, 0, o.scale, -(o.part?.x ?? 0) * o.scale, -(o.part?.y ?? 0) * o.scale);
  g.clearRect(0, 0, L.width, L.height);
  g.textAlign = "left";
  // `joined`: under the panel it belongs to, with that one's edge at its sides and no corner between them.
  p.box(0, 0, L.width, L.height, o.joined ? [0, 0, LOOK.sheet.corners[2], LOOK.sheet.corners[3]] : LOOK.sheet.corners);
  g.fillStyle = p.glass(groundOf(o));
  g.fill();
  g.lineWidth = 1;
  g.strokeStyle = p.acc(LOOK.glass.edge);
  g.stroke();
  const { field } = L.writing;
  L.title.forEach((line, i) => p.textAt(line, field.x, field.y - 4 - (L.title.length - i - 0.5) * S * scale * LH, font(scale, 1, 600), p.ink(1)));
  drawWriting(g, L.label, o.writing, p, field.x, field.y, field.w);
  drawKeys(g, L.writing, o, p, L.width);
}
