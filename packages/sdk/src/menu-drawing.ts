/**
 * The menu drawn on a canvas, the same as the flat menu: for a headset, where a page's own elements can't be seen
 * (docs/plans/headset-menu.md). It lays out what the controls hold (`controls.view()`) by the flat menu's own rules,
 * with the flat menu's own measures (`SHEET_LOOK`, ui/sheet-look.ts), and draws it: the sheet (its tabs, its rows in
 * two columns, a card, notes, the strip for a said line, the foot) and the bar of things at hand.
 *
 * Laying out and drawing are apart. `laySheet` and `layBar` say where everything is, from the view and a way to
 * measure words, and nothing else: the gate's test holds them to known numbers without a browser
 * (test/menu-drawing.test.ts), and `trials/headset-menu-same.mjs` holds them to the flat menu as a browser lays it
 * out, tab by tab, within 2 px. `drawSheet` and `drawBar` paint a layout.
 *
 * Lengths are the flat menu's CSS pixels. A caller draws them at any scale (`scale`): a headset's sheet is 1.0 m
 * for the flat menu's 780.
 */
import { shifted, type Layer } from "./keys.js";
import { createListHold, type RowNowView } from "./ui/row-now.js";
import { carefulRow, type PressBox } from "./press-boxes.js";
import { ICONS, type IconName } from "./ui/icons.js";
import { pressMeans } from "./ui/same-press.js";
import { chatParts } from "./ui/chat.js";
import { sayStays, sayWhole, type Controls, type UiCard, type UiItemView, type UiSectionView, type UiView } from "./ui/model.js";
import { litProgress } from "./ui/how-far.js";
import type { ClockSays } from "./ui/clock.js";
import { FAINT_KEY, scrollMore, SHEET_LOOK as LOOK } from "./ui/sheet-look.js";
import { rgb } from "./ui/theme.js";
import { tabMovedAway, type TabStands, wholeTabShown, wholeTabsBand } from "./ui/tabs-whole.js";
import { skinOf } from "./ui/skin.js";
import type { UiPiece } from "@nswp/core";

/** How wide words are, in CSS pixels, in a CSS font (`"500 13px …"`). A browser's canvas measures; a test counts. */
export type Measure = (text: string, font: string) => number;

/** A thing on the menu, where it is, in the flat menu's CSS pixels from the sheet's (or the bar's) own top left. */
export interface MenuBox {
  /** What pressing it does: "tab:<id>", "act:<item id>", "pin", "close", "tabs-left", "tabs-right"; or what it is. */
  id: string;
  /** What it is: "tab", "row", "line", "field", "slider", "file", "swatch", "tile", "card", "from", "note", "said", "pin", "close", "key", "more"; "now" a row that waits (ui/row-now.ts), "nowkey" a button of it. */
  kind: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Its words, as drawn: wrapped into lines where it wraps. */
  lines?: string[];
  /** A row's few words under its label (`UiItemView.detail`), as wrapped. */
  detail?: string[];
  item?: UiItemView;
  card?: UiCard;
  /** What a button on a page's own sheet says of itself (`WorldButton`). */
  careful?: boolean;
  off?: boolean;
}

/** The sheet, laid out for one tab. */
export interface SheetLayout {
  local?: import("./ui/model.js").ConsolePanel;
  workspace?: true;
  workspacePanels?: readonly {x:number;y:number;w:number;h:number}[];
  width: number;
  /** One size on every tab: what the tallest of them needs, as the flat menu's is (`sizeSheet`, ui/hud.ts). */
  height: number;
  section: UiSectionView | null;
  tabs: MenuBox[];
  /** How far the strip of tabs is slid along, and whether there is more to either side. */
  tabsScroll: number;
  more: { left: boolean; right: boolean };
  /** Where the list of rows is, and how tall what is in it is (it scrolls inside its room where that is taller). */
  rowsAt: { y: number; h: number } | null;
  rowsContent: number;
  /** The rows, cards, tiles and the rest, where they are with the list scrolled to its top. */
  rows: MenuBox[];
  note: MenuBox | null;
  said: MenuBox | null;
  /** The strip a said line has, above the foot. */
  says: MenuBox;
  pin: MenuBox | null;
  close: MenuBox;
  /** Being written in: the keys, where the foot was, and the two small buttons over the field. */
  writing?: WritingPlaces;
  /** The field and its keys over the foot of a page's own panel: from where down, how many of its units one of theirs is, and what is there. */
  asks?: { y: number; by: number; L: AskLayout };
}

/** Where the parts of a field being written in are: the keys under it, the small ones over it, its words, and all of the field. */
export interface WritingPlaces {
  keys: MenuBox[];
  buttons: MenuBox[];
  words: MenuPart;
  field: MenuPart;
}

/** A field being written in, in a headset: the menu's own, with the keys under it on the same sheet. */
export interface Writing {
  /** The field: a row's box id ("act:<item id>"), or "chat-write". */
  id: string;
  words: string;
  /** Where the next letter goes, in characters from the start. Left out, at the end. */
  caret?: number;
  /** What the key that ends it says: "Search", "Send", "Save". */
  does: string;
  layer?: Layer;
  /** The pad this field opened on: the way back to it from the signs. */
  pad?: "number" | "color";
  shift?: boolean;
  /** Shift was pressed by hand: the comma and the full stop have their other signs too. */
  byHand?: boolean;
  /** What the page can offer over the field, beside Clear. */
  paste?: boolean;
  system?: boolean;
  /** More than one line: a key for a new one. */
  lines?: boolean;
  /** So many lines of it are shown at the most, and it scrolls from there. Left out, the menu's own four. */
  most?: number;
  /** Somebody is speaking to it. */
  listening?: boolean;
  /** Nothing here can turn speech into words: Speak is dim, in its place, and says so when it is pressed. */
  deaf?: boolean;
  /** A line in place of what the field is for, while it matters more: "The room can't hear you now." */
  says?: string;
  /** The keys the hands are on. */
  aimed?: readonly string[];
}

const S = LOOK.text.size;
const LH = LOOK.text.line;
/**
 * The world's skin for the piece being laid out or drawn now (ui/skin.ts): how round, the type, how heavy the icons,
 * and its size. Set at the start of each lay and draw (`useSkin`), as the flat HUD sets its variables.
 */
let skinNow = { roundness: 1, font: LOOK.text.family as string, iconWeight: 1, size: 1, typed: false };
/** Take a piece's skin from the view, and give its colours (each readable on its glass), the theme's where it has none. */
function useSkin(view: UiView, piece: UiPiece): { accent: string; ink: string; glass: string; warn: string } {
  const v = view.looks ? skinOf(view.looks, piece, view.theme) : { colours: {} as Partial<Record<"accent" | "ink" | "glass" | "warn", string>> };
  skinNow = { roundness: v.roundness ?? 1, font: v.font ?? LOOK.text.family, iconWeight: v.iconWeight ?? 1, size: v.size ?? 1, typed: v.font !== undefined };
  return { accent: v.colours.accent ?? view.theme.accent, ink: v.colours.ink ?? view.theme.ink, glass: v.colours.glass ?? view.theme.glass, warn: v.colours.warn ?? view.theme.warn };
}
/**
 * A world's type is drawn at least semi-bold in a headset: the system's mono, narrow and serif faces are thinner than
 * the kit's, and thin strokes on a canvas seen through a headset lose their contrast (measured on a pale console in
 * the made-up Quest 3: 2.7 to 1 at the regular weight, against 8.7 for the kit's own type).
 */
const font = (scale: number, size = 1, weight = 500, mono = false): string => `${skinNow.typed && !mono ? Math.max(weight, 600) : weight} ${size * S * scale}px ${mono ? LOOK.text.mono : skinNow.font}`;

/** Words wrapped into lines no wider than `width`, at spaces, as a browser does where nothing says otherwise. */
export function wrapWords(measure: Measure, text: string, f: string, width: number): string[] {
  const out: string[] = [];
  for (const para of String(text).split("\n")) {
    let line = "";
    for (const word of para.split(/ +/)) {
      const next = line ? `${line} ${word}` : word;
      if (!line || measure(next, f) <= width + 0.01) line = next;
      else {
        out.push(line);
        line = word;
      }
    }
    out.push(line);
  }
  return out;
}

const unreachable = (kind: never): never => {
  throw new Error(`the headset's menu doesn't draw a row of kind ${String(kind)}`);
};

/**
 * How each kind of row is laid out: across the whole width, or in a column (`half`), or one of a run laid side by
 * side. A kind added to ui/model.ts fails the type check here until it is drawn (and in ui/hud.ts, `kindLaid`).
 */
export function kindLaid(item: UiItemView): "half" | "full" | "run" {
  switch (item.kind) {
    case "button":
    case "copy":
    case "save":
      return item.tone === "primary" ? "full" : "half";
    case "swatch":
    case "tile":
      return "run";
    case "line":
    case "field":
    case "file":
    case "slider":
      return "full";
    default:
      return unreachable(item.kind);
  }
}

export interface LayOptions {
  measure: Measure;
  /** The sheet's width: `SHEET_LOOK.sheet.wide` (two columns, a desk's) or `.narrow` (one column, a phone's). */
  width?: number;
  /** The most the sheet may be tall, in CSS pixels. */
  most?: number;
  /** The world's name, for the line under a row that sends something to it. */
  title?: string;
  /** How far the strip of tabs was slid along before (from its start, 0, where left out). */
  tabsScroll?: number;
  /**
   * Bring the open tab into sight, as the flat menu does when a tab is chosen or the menu comes up: from where the
   * strip was, slid only as far as it takes, clear of the arrows. Left out, so; false keeps it where it was.
   */
  bring?: boolean;
  /**
   * Whether the bar is shown, and with it the foot's "Keep this tab on your bar": as at a desk, only where the
   * world's presence is "full" (a quiet world, a game, keeps the bar away). Left out, so.
   */
  bar?: boolean;
  /**
   * The line said just now, as the flat sheet's strip shows it (its newest), or nothing. The strip is as tall as the
   * line wraps, to four lines (`line-clamp: 4` in ui/hud.ts), and the rows give it the room, as the flat sheet's do:
   * the sheet's own height is still found with the strip one line high, so it stays the size it was as lines come
   * and go. Left out, the strip is one line high.
   */
  says?: string;
  /**
   * The line said has the rest of its words behind More, not yet pressed: the strip is pressable, as `says-more`
   * (`sheetAt`, `boxAt`), and a press shows the rest in place (`said:more`). Opened, `says` is the whole, and the strip
   * takes the room it wraps to, as the flat strip's does.
   */
  saysMore?: boolean;
  /** One of this tab's fields is being written in: the list ends with it, and the keys take the foot's place. */
  writing?: Writing;
}

/** The field's words while it is written in, wrapped at any letter where a word is longer than the box, and its height. */
function writingBox(m: Measure, scale: number, w: number, o: Writing): { lines: { from: number; text: string }[]; h: number } {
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
const writingTall = (m: Measure, view: UiView, w: number, o: Writing): number => (useSkin(view, "console"), writingBox(m, (view.theme.scale || 1) * skinNow.size, w, o).h);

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

/** The most lines a said line takes in the sheet's strip, as the flat strip's `line-clamp`. */
export const SAYS_MOST_LINES = 4;

/** A row's words and what is beside them: its icon, its On or Off, its key. */
function rowParts(measure: Measure, scale: number, item: UiItemView, w: number) {
  const P = LOOK.row;
  const icon = item.icon ? LOOK.text.icon * S * scale : 0;
  const state = item.on === null ? 0 : measure(item.on ? "On" : "Off", font(scale, P.state));
  const key = item.key ? Math.max(1.6 * 0.82 * S * scale, measure(item.key, font(scale, 0.82, 400, true)) + 10) : 0;
  const room = w - 2 - 2 * P.pad[1] - (icon ? icon + P.gap : 0) - (state ? state + P.gap : 0) - (key ? key + P.gap : 0);
  const lines = wrapWords(measure, item.label, item.tone === "primary" ? font(scale, 1, P.primaryWeight) : font(scale), room);
  const detail = item.detail ? wrapWords(measure, item.detail, font(scale, P.detail), room) : [];
  const h = Math.max(P.height, 2 + 2 * P.pad[0] + Math.max(icon, lines.length * S * scale * LH + (detail.length ? P.detailAt : 0) + detail.length * P.detail * S * scale * LH));
  return { lines, detail, h, icon, state, key };
}

/** The buttons of a row that waits: how wide each is, and all of them. */
function nowKeys(measure: Measure, scale: number, now: RowNowView) {
  const B = LOOK.now.button;
  const wide = now.buttons.map((b) => 2 + 2 * B.padX + measure(b.label, font(scale, 1, b.main && now.is !== "asking" ? LOOK.row.primaryWeight : 400)));
  return { wide, all: wide.reduce((a, b) => a + b + B.gap, -B.gap), h: Math.max(B.height, 2 + S * scale * LH) };
}

/** A row that waits, or says what came of it (ui/row-now.ts), in a row `w` wide: as tall as the row was, or as it needs. */
function nowParts(measure: Measure, scale: number, item: UiItemView, now: RowNowView, w: number) {
  const N = LOOK.now;
  const keys = nowKeys(measure, scale, now);
  const icon = LOOK.text.icon * S * scale;
  const inside = w - 2 - 2 * LOOK.row.pad[1] - icon - LOOK.row.gap;
  const beside = inside - (now.buttons.length ? keys.all + LOOK.row.gap : 0);
  const under = now.buttons.length > 0 && beside < N.words * scale;
  const room = under ? inside : beside;
  const lines = wrapWords(measure, now.words, font(scale, 1, now.small ? N.weight : 400), room);
  const detail = now.small ? wrapWords(measure, now.small, font(scale, LOOK.row.detail), room) : [];
  const words = Math.max(icon, lines.length * S * scale * LH + detail.length * LOOK.row.detail * S * scale * LH);
  const was = item.kind === "field" ? 2 + 2 * LOOK.field.pad[0] + LOOK.field.box : rowParts(measure, scale, { ...item, label: now.was, now: undefined } as UiItemView, w).h;
  const h = Math.max(was, LOOK.row.height, 2 + 2 * N.pad + (under ? words + N.button.under + keys.h : Math.max(words, now.buttons.length ? keys.h : 0)));
  return { lines, detail, h, words, under };
}

/** Its buttons, on the right: beside its words, or under them. */
function nowBoxes(measure: Measure, scale: number, b: MenuBox): MenuBox[] {
  const now = b.item!.now!;
  const keys = nowKeys(measure, scale, now);
  const { under } = nowParts(measure, scale, b.item!, now, b.w);
  let x = b.x + b.w - 1 - LOOK.row.pad[1] - keys.all;
  return now.buttons.map((button, n) => {
    const box: MenuBox = { id: `now:${b.item!.id}:${n}`, kind: "nowkey", item: b.item!, x, y: under ? b.y + b.h - 1 - LOOK.now.pad - keys.h : b.y + (b.h - keys.h) / 2, w: keys.wide[n]!, h: keys.h, lines: [button.label], careful: true, ...(now.ready ? {} : { off: true }) };
    x += keys.wide[n]! + LOOK.now.button.gap;
    return box;
  });
}

/** A row's own box takes no press where it is a line to read, or waits: its buttons do then. */
const takesPress = (b: MenuBox): boolean => !!b.item && b.kind !== "line" && b.kind !== "now";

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
function writingPlaces(m: Measure, scale: number, keys: MenuBox[], field: MenuPart, x: number, y: number, w: number, o: Writing): WritingPlaces {
  return { keys, field, buttons: writingButtons(m, scale, x, y, w, o), words: { x, y: y + LOOK.writing.head + LOOK.writing.gap, w, h: writingBox(m, scale, w, o).h } };
}

/** One tab's rows, cards and the rest, by the flat menu's grid, from the list's top; and how tall they are. */
function layRows(o: LayOptions, s: UiSectionView, scale: number, inner: number): { boxes: MenuBox[]; height: number } {
  const m = o.measure;
  const two = (o.width ?? LOOK.sheet.wide) >= LOOK.sheet.wide;
  const gap = LOOK.rows.gap;
  // One texture and one scroll position. Row coordinates also drive ray hits.
  if (s.world && s.toolRail && inner >= 444 && scale <= 1.25) {
    const tools = s.items.filter(i => i.kind === "tile");
    const fields = s.items.filter(i => i.kind !== "tile");
    if (tools.length && fields.some(i => i.kind === "slider")) {
      const rail = tools.length > 4 || inner >= 600 ? 216 : 110;
      const column = (items: UiItemView[], width: number) =>
        layRows({ ...o, width }, { ...s, items, toolRail: false }, scale, width);
      const left = column(tools, rail);
      const right = column(fields, inner - rail - gap);
      for (const b of right.boxes) b.x += rail + gap;
      return { boxes: [...left.boxes, ...right.boxes], height: Math.max(left.height, right.height) };
    }
  }
  const colW = two ? (inner - gap) / 2 : inner;
  const boxes: MenuBox[] = [];
  // The grid's rows: each is as tall as the tallest thing in it. A full-width thing starts a row of its own.
  let y = 0;
  let open: MenuBox[] = [];
  const close = () => {
    if (!open.length) return;
    // Things side by side are as tall as the taller, as a grid stretches them.
    const h = Math.max(...open.map((b) => b.h));
    for (const b of open) b.h = h;
    y += h + gap;
    open = [];
  };
  const full = (b: Omit<MenuBox, "x" | "y" | "w"> & { w?: number }) => {
    close();
    const box = { ...b, x: 0, y, w: inner } as MenuBox;
    boxes.push(box);
    open = [box];
    close();
    return box;
  };
  const half = (b: Omit<MenuBox, "x" | "y" | "w">) => {
    if (!two) return full(b);
    const box = { ...b, x: open.length ? colW + gap : 0, y, w: colW } as MenuBox;
    boxes.push(box);
    open.push(box);
    if (open.length === 2) close();
    return box;
  };
  if (s.card) full(layCard(m, scale, s.card, inner, two));
  let whose = "";
  let run: { kind: string; items: UiItemView[] } | null = null;
  const flushRun = () => {
    if (!run) return;
    const r = run;
    run = null;
    if (r.kind === "swatch") {
      const W = LOOK.swatch;
      const pad = LOOK.swatches.pad;
      const per = Math.max(1, Math.floor((inner - pad[1] * 2 + LOOK.swatches.gap[1]) / (W.width + LOOK.swatches.gap[1])));
      const each = W.arch[1] + W.gap + Math.max(0, W.sill[1] + W.sillAt) + W.gap + W.text * S * scale * LH;
      const rows = Math.ceil(r.items.length / per);
      const box = full({ id: `swatches:${r.items[0]!.id}`, kind: "swatches", h: pad[0] + rows * each + (rows - 1) * LOOK.swatches.gap[0] + pad[2] });
      r.items.forEach((item, i) => boxes.push({ id: `act:${item.id}`, kind: "swatch", item, x: box.x + pad[1] + (i % per) * (W.width + LOOK.swatches.gap[1]), y: box.y + pad[0] + Math.floor(i / per) * (each + LOOK.swatches.gap[0]), w: W.width, h: each, lines: [item.label] }));
    } else {
      const T = LOOK.tile;
      const min = two ? LOOK.tiles.min : LOOK.tiles.narrowMin;
      const per = Math.max(1, Math.floor((inner + LOOK.tiles.gap) / (min + LOOK.tiles.gap)));
      const tw = (inner - (per - 1) * LOOK.tiles.gap) / per;
      const words = (item: UiItemView) => wrapWords(m, item.label, font(scale, T.text), tw - 2 - 2 * T.pad[1]);
      const pic = tw - 2 - 2 * T.pad[1];
      const heights = r.items.map((item) => 2 + T.pad[0] + T.pad[2] + pic + T.gap + words(item).length * T.text * S * scale * T.line);
      const rows = Math.ceil(r.items.length / per);
      const rowH = Array.from({ length: rows }, (_, k) => Math.max(...heights.slice(k * per, k * per + per)));
      const box = full({ id: `tiles:${r.items[0]!.id}`, kind: "tiles", h: LOOK.tiles.pad[0] + rowH.reduce((a, b) => a + b, 0) + (rows - 1) * LOOK.tiles.gap + LOOK.tiles.pad[2] });
      let ty = box.y + LOOK.tiles.pad[0];
      for (let k = 0; k < rows; k++) {
        r.items.slice(k * per, k * per + per).forEach((item, i) => boxes.push({ id: `act:${item.id}`, kind: "tile", item, x: i * (tw + LOOK.tiles.gap), y: ty, w: tw, h: rowH[k]!, lines: words(item) }));
        ty += rowH[k]! + LOOK.tiles.gap;
      }
    }
  };
  for (const item of s.items) {
    if ((item.from ?? "") !== whose) {
      flushRun();
      whose = item.from ?? "";
      if (whose) full({ id: `from:${whose}`, kind: "from", h: LOOK.from.top + LOOK.from.text * S * scale * LH, lines: [whose.toUpperCase()] });
    }
    const laid = kindLaid(item);
    if (laid === "run") {
      if (run && run.kind !== item.kind) flushRun();
      run ??= { kind: item.kind, items: [] };
      run.items.push(item);
      continue;
    }
    flushRun();
    if (item.now && item.kind !== "slider" && item.kind !== "line") {
      const parts = nowParts(m, scale, item, item.now, laid === "full" ? inner : colW);
      (laid === "full" ? full : half)({ id: `act:${item.id}`, kind: "now", item, lines: parts.lines, detail: parts.detail, h: parts.h });
    } else if (item.kind === "line") {
      // One with no icon starts at the edge, and is as tall as its words.
      const icon = item.icon ? LOOK.text.icon * S * scale : 0;
      const lines = wrapWords(m, item.label, font(scale), inner - 2 * LOOK.line.pad[1] - (icon ? icon + LOOK.line.gap : 0));
      full({ id: `line:${item.id}`, kind: "line", item, lines, h: 2 * LOOK.line.pad[0] + Math.max(lines.length * S * scale * LH, icon ? LOOK.line.iconAt + icon : 0) + (item.progress !== undefined ? LOOK.far.gap + LOOK.far.bar : 0) });
    } else if (item.kind === "field" && o.writing?.id === `act:${item.id}`) {
      const F = LOOK.field;
      full({ id: `act:${item.id}`, kind: "field", item, h: 2 + 2 * F.pad[0] + LOOK.writing.head + LOOK.writing.gap + writingBox(m, scale, inner - 2 - 2 * F.pad[1], o.writing).h });
    } else if (item.kind === "field") {
      const F = LOOK.field;
      const to = o.title ? [`What you type here goes to ${o.title}.`] : [];
      full({ id: `act:${item.id}`, kind: "field", item, lines: to, h: 2 + 2 * F.pad[0] + F.box + (to.length ? F.gap[0] + F.to * S * scale * LH : 0) });
    } else if (item.kind === "slider") {
      const D = LOOK.slide;
      full({ id: `act:${item.id}`, kind: "slider", item, h: 2 + 2 * D.pad[0] + Math.max(LOOK.text.icon * S * scale, S * scale * LH) + D.gap[0] + D.bar });
    } else if (item.kind === "file") {
      const parts = rowParts(m, scale, item, inner);
      const to = o.title ? [`The file you choose goes to ${o.title}.`] : [];
      full({ id: `act:${item.id}`, kind: "file", item, lines: parts.lines, h: parts.h + (to.length ? LOOK.takes.gap + LOOK.takes.to * S * scale * LH : 0) });
    } else {
      const parts = rowParts(m, scale, item, laid === "full" ? inner : colW);
      (laid === "full" ? full : half)({ id: `act:${item.id}`, kind: "row", item, lines: parts.lines, ...(parts.detail.length ? { detail: parts.detail } : {}), h: parts.h });
    }
  }
  flushRun();
  close();
  // Laid once each row is as tall as the one beside it.
  boxes.push(...boxes.filter((b) => b.kind === "now").flatMap((b) => nowBoxes(m, scale, b)));
  return { boxes, height: Math.max(0, y - gap) };
}

/**
 * A card at the head of a tab: a person's (a face, a name, how they are known, their words) or a thing's (its
 * picture large, its words beside it). By the flat menu's grid: a gap between each of its rows, its words in a quote.
 */
function layCard(m: Measure, scale: number, card: UiCard, inner: number, two: boolean): Omit<MenuBox, "x" | "y" | "w"> {
  const C = LOOK.card;
  const line = S * scale * LH;
  const head = C.title * S * scale * LH;
  const keyline = Math.max(C.keyline * S * scale * LH, card.copy ? 2 + 4 + C.keyline * S * scale * LH : 0);
  const content = inner - 2 - 2 * C.pad;
  if (card.draw) {
    // A thing: its picture in a column of its own (200 at a desk, 30% and at least 112 on a phone), its words beside.
    const face = two ? C.thing : Math.max(112, content * 0.3);
    const words = content - face - 14;
    const text = card.text ? wrapWords(m, card.text, font(scale), words - 12) : [];
    const about = head + 5 + keyline + (text.length ? 5 + 3 + 2 + text.length * line : 0) + (card.now.length ? 5 + 5 + 0.9 * S * scale * LH : 0);
    // Under it a row for what to do with the thing, empty here, with the grid's gap of 10 above it.
    const h = two ? Math.max(face, about + 10) : Math.max(face, about) + 10;
    return { id: "card", kind: "card", card, h: 2 + 2 * C.pad + h, lines: text };
  }
  const text = card.text ? wrapWords(m, card.text, font(scale), content - 12) : [];
  const top = Math.max(C.face, head + C.gap[0] + keyline);
  const quote = text.length ? C.gap[0] + C.quote + 2 + text.length * line : 0;
  const now = card.now.length ? C.gap[0] + 5 + 0.9 * S * scale * LH : 0;
  return { id: "card", kind: "card", card, h: 2 + 2 * C.pad + top + quote + now, lines: text };
}

/** The sheet laid out for the tab `section` (its id), with every tab measured for the sheet's one size. */
/** A said line's padding in the flat strip (`.say`: 8 px above and below, 12 at each side) and its accent edge. */
const SAY_PAD = [8, 12] as const;
const SAY_EDGE = 2;

export function laySheet(view: UiView, sectionId: string, o: LayOptions): SheetLayout {
  useSkin(view, "console");
  const scale = (view.theme.scale || 1) * skinNow.size;
  const m = o.measure;
  const width = o.width ?? LOOK.sheet.wide;
  const section = view.sections.find((x) => x.id === sectionId) ?? view.sections[0] ?? null;
  const inner = width - 2 - 2 * LOOK.rows.pad;
  // The strip of tabs.
  const T = LOOK.tabs.tab;
  const icon = LOOK.text.icon * S * scale;
  const tabH = T.pad[0] + Math.max(icon, S * scale * LH) + T.pad[2] + T.under;
  const tabs: MenuBox[] = [];
  let tx = 1 + LOOK.tabs.pad[1];
  for (const t of view.sections) {
    const w = T.pad[1] + (t.icon ? icon + T.gap : 0) + m(t.label, font(scale)) + T.pad[1];
    tabs.push({ id: `tab:${t.id}`, kind: "tab", x: tx, y: 1 + LOOK.tabs.pad[0], w, h: tabH, lines: [t.label] });
    tx += w + LOOK.tabs.gap;
  }
  const stripEnd = tx - LOOK.tabs.gap + LOOK.tabs.pad[1];
  const over = stripEnd > width - 2;
  const chosen = tabs.find((t) => t.id === `tab:${section?.id}`);
  let tabsScroll = 0;
  if (over) {
    const most = stripEnd - (width - 2);
    tabsScroll = o.tabsScroll ?? 0;
    if ((o.bring ?? true) && chosen) {
      // The flat menu's rule (ui/hud.ts): past the tab's left, back to it; short of its right, on to it; else still.
      const clear = LOOK.tabs.clear;
      const left = chosen.x - 1 - clear;
      const right = chosen.x - 1 + chosen.w + clear - (width - 2);
      if (tabsScroll > left) tabsScroll = Math.max(0, left);
      else if (tabsScroll < right) tabsScroll = right;
    }
    tabsScroll = Math.max(0, Math.min(most, tabsScroll));
  }
  const more = { left: over && tabsScroll > 0.5, right: over && tabsScroll < stripEnd - (width - 2) - 0.5 };
  // Each tab's rows, note and said line: the sheet is as tall as the tallest needs.
  const stripBottom = 1 + LOOK.tabs.pad[0] + tabH;
  // A note stands in from the left only, by its edge and room: its words are as wide as what is left.
  const noteW = width - 2 - LOOK.note.inset;
  const noteText = noteW - 2 - LOOK.note.pad[1] - LOOK.note.pad[3];
  const noteLines = (s: UiSectionView) => (s.note ? wrapWords(m, s.note, font(scale, LOOK.note.text), noteText) : []);
  const noteH = (lines: string[]) => (lines.length ? LOOK.note.pad[0] + lines.length * LOOK.note.text * S * scale * LH : 0);
  const saidLines = (s: UiSectionView) => (s.said ? wrapWords(m, `${s.said.from} ${s.said.note}`, font(scale, LOOK.note.text), noteText) : []);
  // The list is always there, an empty tab's too: the flat menu's `hidden` on it is outweighed by its own display.
  const needs = (s: UiSectionView) => {
    const r = layRows(o, s, scale, inner);
    return { r, h: 1 + 2 * LOOK.rows.pad + r.height + noteH(noteLines(s)) + noteH(saidLines(s)) };
  };
  // The strip for a said line: one line high to find the sheet's height (`around`), as tall as the line said now
  // wraps where it stands (`saysNow`). The flat line: 8 px above and below it, 12 at each side, its edge 2 wide.
  const saysH = S * scale * LH + LOOK.says.pad;
  const saysW = width - 2 - 2 * LOOK.rows.pad;
  const sayRoom = saysW - 2 * SAY_PAD[1] - SAY_EDGE;
  const saysLines = o.says ? wrapWords(m, o.says, font(scale), sayRoom).slice(0, SAYS_MOST_LINES) : [];
  // With the rest behind More, More stands after the words on their last line, as the flat strip's button does (a space,
  // then bold "More" with 0.35 em before it and 0.25 em at each side, `.say-more`), or on a line of its own where it
  // doesn't fit there: a line the flat strip grows by, and the rows above it give up.
  const moreW = m(" ", font(scale)) + 0.85 * S * scale + m("More", font(scale, 1, 600));
  const moreLine = !!o.saysMore && saysLines.length > 0 && saysLines.length < SAYS_MOST_LINES && m(saysLines[saysLines.length - 1]!, font(scale)) + moreW > sayRoom;
  const saysNow = Math.max(saysH, 2 * SAY_PAD[0] + (saysLines.length + (moreLine ? 1 : 0)) * S * scale * LH);
  const footH = Math.max(LOOK.foot.close.height, 2 + 2 * LOOK.foot.pin.pad[0] + Math.max(LOOK.foot.pin.icon, LOOK.foot.pin.text * S * scale * LH)) + LOOK.foot.pad[2];
  const around = stripBottom + LOOK.says.before + saysH + LOOK.says.after + footH + 1;
  const tallest = Math.max(0, ...view.sections.map((s) => needs(s).h));
  const height = Math.min(o.most ?? LOOK.sheet.tall.desk, Math.ceil(around + tallest));
  const written = o.writing && section ? layRows(o, section, scale, inner) : null;
  const field = written?.boxes.find((b) => b.id === o.writing!.id);
  if (o.writing && written && field && section) {
    // Written in: the tabs, the list as far as the field, and the keys where the note and the foot were. What is over
    // the field stays in sight as far as there is room, and the field stands right over the keys.
    const content = 1 + 2 * LOOK.rows.pad + field.y + field.h;
    const { height: keysH } = layKeys(width, 0, o.writing);
    const rowsH = Math.min(content, Math.max(field.h + 2 * LOOK.rows.pad, (o.most ?? LOOK.sheet.tall.narrow) - stripBottom - keysH - 2));
    const top = stripBottom + rowsH;
    const slid = content - rowsH;
    const rows = written.boxes.slice(0, written.boxes.indexOf(field) + 1).map((b) => ({ ...b, x: b.x + 1 + LOOK.rows.pad, y: b.y + stripBottom + 1 + LOOK.rows.pad }));
    const at = rows.at(-1)!;
    const none = (id: string): MenuBox => ({ id, kind: id, x: 0, y: top, w: 0, h: 0 });
    return {
      width, height: Math.ceil(top + keysH + 1), section, tabs, tabsScroll, more,
      rowsAt: { y: stripBottom, h: rowsH }, rowsContent: content, rows,
      note: null, said: null, says: none("says"), pin: null, close: none("close"),
      writing: writingPlaces(m, scale, layKeys(width, top, o.writing).keys, { x: at.x, y: at.y - slid, w: at.w, h: at.h }, at.x + 1 + LOOK.field.pad[1], at.y - slid + 1 + LOOK.field.pad[0], at.w - 2 - 2 * LOOK.field.pad[1], o.writing),
    };
  }
  // This tab, in that height.
  const here = section ? needs(section) : { r: { boxes: [], height: 0 }, h: 0 };
  const nLines = section ? noteLines(section) : [];
  const sLines = section ? saidLines(section) : [];
  const footTop = height - 1 - footH;
  const saysTop = footTop - LOOK.says.after - saysNow;
  const room = saysTop - LOOK.says.before - stripBottom - noteH(nLines) - noteH(sLines);
  const rowsH = Math.max(0, Math.min(1 + 2 * LOOK.rows.pad + here.r.height, room));
  const rowsAt = { y: stripBottom, h: rowsH };
  const rows = here.r.boxes.map((b) => ({ ...b, x: b.x + 1 + LOOK.rows.pad, y: b.y + stripBottom + 1 + LOOK.rows.pad }));
  let y = stripBottom + rowsH;
  const noteX = 1 + LOOK.note.inset;
  const note = nLines.length ? { id: "note", kind: "note", x: noteX, y, w: noteW, h: noteH(nLines), lines: nLines } : null;
  if (note) y += note.h;
  const said = sLines.length ? { id: "said", kind: "said", x: noteX, y, w: noteW, h: noteH(sLines), lines: sLines } : null;
  // The foot.
  const F = LOOK.foot;
  const pinWords = section?.pinned ? "On your bar. Take it off" : view.pinsFull ? "Your bar is full" : "Keep this tab on your bar";
  const pinH = 2 + 2 * F.pin.pad[0] + Math.max(F.pin.icon, F.pin.text * S * scale * LH);
  const pinW = 2 + 2 * F.pin.pad[1] + F.pin.icon + F.pin.gap + m(pinWords, font(scale, F.pin.text));
  const closeW = 2 + 2 * F.close.padX + m("Close", font(scale));
  const footRow = footH - F.pad[2];
  const pin = section && (o.bar ?? view.presence === "full") ? { id: "pin", kind: "pin", x: 1 + F.pad[1], y: footTop + (footRow - pinH) / 2, w: pinW, h: pinH, lines: [pinWords] } : null;
  const close = { id: "close", kind: "close", x: width - 1 - F.pad[1] - closeW, y: footTop + (footRow - F.close.height) / 2, w: closeW, h: F.close.height, lines: ["Close"] };
  return {
    width,
    height,
    section,
    tabs,
    tabsScroll,
    more,
    rowsAt,
    rowsContent: 1 + 2 * LOOK.rows.pad + here.r.height,
    rows,
    note,
    said,
    says: { id: o.saysMore && saysLines.length ? "says-more" : "says", kind: "says", x: 1 + LOOK.rows.pad, y: saysTop, w: saysW, h: saysNow, ...(saysLines.length ? { lines: saysLines } : {}) },
    pin,
    close,
  };
}

/** The bar laid out: the place's own keys, then the tabs kept on it, as at a desk. */
/**
 * The headset's bar: what is in the hand (`lead`: Fire, Reload) first, while something that does something is held
 * (the owner, 2026-12-09: "The dart guns reload also seems missing from the buttons"; the orchestrator: "Fire and
 * Reload leading the headset bar while something is held"). At a desk the place's own first keys lead, and the number
 * keys say so; in a headset there is no keyboard to press them on, so while the held keys lead their numbers are left
 * off rather than shown out of order. Nothing held, the bar is the desk's.
 */
export function headsetBar(view: UiView): UiView {
  if (!view.hotbar.some((h) => h.lead)) return view;
  const hotbar = [...view.hotbar.filter((h) => h.lead), ...view.hotbar.filter((h) => !h.lead)].map((h) => ({ ...h, key: "" }));
  return { ...view, hotbar, pins: view.pins.map((p) => ({ ...p, key: "" })) };
}

export function layBar(view: UiView, o: { measure: Measure }): { width: number; height: number; keys: MenuBox[]; theirs: number | null } {
  useSkin(view, "bar");
  const scale = (view.theme.scale || 1) * skinNow.size;
  const B = LOOK.bar;
  const K = LOOK.key;
  const keys: MenuBox[] = [];
  let x = B.pad[1];
  const name = font(scale, K.name);
  // As wide as the flat key (`width: 62px; min-width: min-content`): wider where one of its words is, as with larger
  // text; its words wrapped at that width. Kept at 62 it was 62 against the flat 74.1, and every key after it stood
  // left of the flat one's (Worlds' headset-menu-same with larger text, 2026-12-11).
  const wide = (words: string) => Math.max(K.width, K.arch[0], K.sill[0], ...words.split(/\s+/).map((w) => o.measure(w, name)));
  const all = [...view.hotbar.map((h) => ({ id: `act:${h.id}`, words: h.short || h.label, item: h as UiItemView | undefined })), ...view.pins.map((p) => ({ id: `tab:${p.id}`, words: p.label, item: undefined }))];
  let theirs: number | null = null;
  all.forEach((k, i) => {
    if (i === view.hotbar.length && view.hotbar.length && view.pins.length) {
      theirs = x + 2;
      x += 1 + 4 + B.gap;
    }
    const w = wide(k.words);
    const l = wrapWords(o.measure, k.words, name, w);
    keys.push({ id: k.id, kind: "key", x, y: B.pad[0], w, h: K.arch[1] + K.gap + Math.max(0, K.sill[1] + K.sillAt) + K.gap + l.length * K.name * S * scale * K.line, lines: l, ...(k.item ? { item: k.item } : {}) });
    x += w + B.gap;
  });
  const width = x - B.gap + B.pad[1];
  const height = B.pad[0] + Math.max(0, ...keys.map((k) => k.h)) + B.pad[2];
  return { width: Math.max(width, 2 * B.pad[1]), height, keys, theirs };
}

/**
 * Where tabs are shown along the strip as it is slid (ui/tabs-whole.ts): only whole ones, clear of the arrows. A tab
 * half under an arrow is neither drawn nor offered until the strip is slid on (BitPortal's 18th tab, Lists, 2026-12-09;
 * its stranger walk, 2026-12-16: "Pe…" by the arrow read as broken). Whole, its middle is half a tab clear of the arrow,
 * so a press aimed there, wobbling as a hand does, lands on the tab.
 */
export function tabsBand(L: Pick<SheetLayout, "tabs" | "tabsScroll" | "width" | "more">): { from: number; to: number } {
  return wholeTabsBand(L.tabs, L.tabsScroll, L.width, L.more, 1 + LOOK.tabs.more.width);
}

/** Where the sheet's open tab stands, and whether it shows. */
function openTabStands(L: SheetLayout): TabStands | null {
  const t = L.tabs.find((x) => x.id === `tab:${L.section?.id}`);
  return t ? { id: t.id, x: t.x, w: t.w, wide: L.width, at: L.tabsScroll, end: !L.more.right, seen: wholeTabShown(t, L.tabsScroll, tabsBand(L)) } : null;
}

/**
 * Where a pressable thing is on the sheet just now, by its id: with the strip of tabs and the list as they are slid.
 * Null where it isn't on the sheet, or is slid out of sight.
 */
export function boxAt(L: SheetLayout, id: string, rowsScroll: number): MenuBox | null {
  const tab = L.tabs.find((t) => t.id === id);
  if (tab) {
    const x = tab.x - L.tabsScroll;
    // Slid out of sight along the strip, or not wholly clear of an arrow: not drawn, and not where a ray can press it.
    if (x < 1 - 0.5 || x + tab.w > L.width - 1 + 0.5 || !wholeTabShown(tab, L.tabsScroll, tabsBand(L))) return null;
    return { ...tab, x };
  }
  if (id === "tabs-left" || id === "tabs-right") {
    const side = id === "tabs-left" ? "left" : "right";
    if (!L.more[side]) return null;
    const M = LOOK.tabs.more;
    const t0 = L.tabs[0];
    return { id, kind: "more", x: side === "left" ? 1 : L.width - 1 - M.width, y: t0?.y ?? 13, w: M.width, h: t0?.h ?? 39 };
  }
  if (L.pin?.id === id) return L.pin;
  if (L.close.id === id) return L.close;
  if (id === "says-more" && L.says.id === id) return L.says;
  const row = L.rows.find((b) => b.id === id && b.kind !== "line");
  if (!row || !L.rowsAt) return null;
  const scroll = Math.max(0, Math.min(rowsScroll, L.rowsContent - L.rowsAt.h));
  const y = row.y - scroll;
  if (y + row.h < L.rowsAt.y + 1 || y > L.rowsAt.y + L.rowsAt.h) return null;
  return { ...row, y };
}

// ------------------------------------------------------------------------------------------------ drawing

/** How the menu is drawn: its scale, its glass, what is pointed at, and what has come forward off it. */
export interface DrawOptions {
  /** Canvas pixels to each of the flat menu's CSS pixels. */
  scale: number;
  /** The glass's fill: darker than a desk's, since nothing is blurred behind it in a headset. */
  glass?: number;
  /** What is pointed at: lit, as the flat menu lights what is under the mouse. */
  hot?: string | null;
  /** What has come forward off the sheet: its place is left an empty slot, so its words aren't seen twice. */
  hollow?: string | null;
  /** How far the list of rows is scrolled. */
  rowsScroll?: number;
  /** Pictures for tiles and a thing's card, by item id or "card". */
  picture?: (id: string) => CanvasImageSource | null;
  /** The field being written in, as it was laid out with. */
  writing?: Writing;
  /** Only this part of it, in the flat menu's pixels, on a canvas the part's size times the scale: one row, not the sheet. */
  part?: MenuPart;
}

/** A part of the sheet or the bar, in the flat menu's CSS pixels. */
export interface MenuPart {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Whether a thing, or its light a little outside it, is in the part that is drawn. */
const inPart = (o: DrawOptions, b: MenuPart, dx = 0, dy = 0): boolean => !o.part || (b.x + dx - 8 < o.part.x + o.part.w && b.x + dx + b.w + 8 > o.part.x && b.y + dy - 8 < o.part.y + o.part.h && b.y + dy + b.h + 8 > o.part.y);

type G = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

function iconAt(g: G, name: IconName | null, x: number, y: number, size: number, color: string): void {
  if (!name || !ICONS[name]) return;
  g.save();
  g.translate(x, y);
  g.scale(size / 24, size / 24);
  g.lineWidth = LOOK.text.iconLine * skinNow.iconWeight;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.strokeStyle = color;
  g.stroke(new Path2D(ICONS[name]));
  g.restore();
}

const corners = (r: number | readonly number[]): number[] => (typeof r === "number" ? [r, r, r, r] : [...r]).map((n) => n * skinNow.roundness);

/**
 * The light on what a hand points at (`LOOK.aimed`), over its own fill and edge and under its words. Its line keeps
 * inside the thing: come forward, a thing is cut out along its edge (console-sheet.ts).
 */
function lightAimed(g: G, box: Paint["box"], ink: Paint["ink"], b: { x: number; y: number; w: number; h: number }, r: number | readonly number[], fill: number = LOOK.aimed.fill): void {
  const A = LOOK.aimed;
  box(b.x, b.y, b.w, b.h, r);
  g.fillStyle = ink(fill);
  g.fill();
  const inset = (A.line - 1) / 2;
  box(b.x + inset, b.y + inset, b.w - 2 * inset, b.h - 2 * inset, r);
  g.lineWidth = A.line;
  g.strokeStyle = ink(A.edge);
  g.stroke();
  g.lineWidth = 1;
}

/**
 * How dense the ground under it all is. Written on, it lets nothing through: in a headset light is added up as light, and
 * a twentieth of a white wall or a lit sign behind it is a grey one can read through the words.
 */
const groundOf = (o: DrawOptions): number => (o.writing ? 1 : (o.glass ?? 0.95));

/** Paint a laid-out sheet onto `g`, at `o.scale`. The canvas is the layout's size times the scale. */
/** The clock's plate (ui/clock.ts), in the flat menu's pixels. */
export interface ClockLayout {
  width: number;
  height: number;
  day: { words: string; font: number; x: number };
  time: { words: string; font: number; x: number };
}
export function layClock(view: UiView, says: ClockSays, measure: Measure): ClockLayout {
  useSkin(view, "console");
  const C = LOOK.clock;
  const scale = (view.theme.scale || 1) * skinNow.size;
  const across = 1 + C.pad[1]!;
  const day = measure(says.day, font(scale, C.day));
  const time = measure(says.time, font(scale, C.time, C.weight));
  return {
    width: Math.ceil(2 * across + day + C.between + time),
    height: Math.ceil(2 + 2 * C.pad[0]! + C.time * S * scale * C.line),
    day: { words: says.day, font: C.day, x: across },
    time: { words: says.time, font: C.time, x: across + day + C.between },
  };
}
/** Draw it, `at` so many of the canvas's own pixels in from its top left. */
export function drawClock(g: G, view: UiView, L: ClockLayout, o: { scale: number; glass?: number; at?: readonly [number, number] }): void {
  const C0 = useSkin(view, "console");
  const scale = (view.theme.scale || 1) * skinNow.size;
  const C = LOOK.clock;
  g.setTransform(o.scale, 0, 0, o.scale, o.at?.[0] ?? 0, o.at?.[1] ?? 0);
  g.clearRect(0, 0, L.width, L.height);
  g.beginPath();
  g.roundRect(0.5, 0.5, L.width - 1, L.height - 1, corners(C.corners));
  g.fillStyle = `rgba(${rgb(C0.glass)}, ${groundOf(o)})`;
  g.fill();
  g.lineWidth = 1;
  g.strokeStyle = `rgba(${rgb(C0.accent)}, ${LOOK.glass.edge})`;
  g.stroke();
  // Both on the line the time's letters stand on.
  g.textAlign = "left";
  g.textBaseline = "alphabetic";
  const base = L.height / 2 + C.time * S * scale * 0.36;
  g.font = font(scale, C.day);
  g.fillStyle = `rgba(${rgb(C0.ink)}, ${C.dayInk})`;
  g.fillText(L.day.words, L.day.x, base);
  g.font = font(scale, C.time, C.weight);
  g.fillStyle = `rgba(${rgb(C0.ink)}, 1)`;
  g.fillText(L.time.words, L.time.x, base);
}

export function drawSheet(g: G, view: UiView, L: SheetLayout, o: DrawOptions): void {
  const C0 = useSkin(view, "console");
  const k = o.scale;
  const scale = (view.theme.scale || 1) * skinNow.size;
  const A = rgb(C0.accent);
  const I = rgb(C0.ink);
  const Gl = rgb(C0.glass);
  const Wn = rgb(C0.warn);
  const acc = (a: number) => `rgba(${A}, ${a})`;
  const ink = (a: number) => `rgba(${I}, ${a})`;
  const glass = (a: number) => `rgba(${Gl}, ${a})`;
  const box = (x: number, y: number, w: number, h: number, r: number | readonly number[]) => {
    g.beginPath();
    g.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, corners(r));
  };
  g.setTransform(k, 0, 0, k, -(o.part?.x ?? 0) * k, -(o.part?.y ?? 0) * k);
  g.clearRect(0, 0, L.width, L.height);
  g.textAlign = "left";
  // The glass, its edge, and its lit top.
  box(0, 0, L.width, L.height, LOOK.sheet.corners);
  g.fillStyle = glass(groundOf(o));
  g.fill();
  g.lineWidth = 1;
  g.strokeStyle = acc(LOOK.glass.edge);
  g.stroke();
  const top = g.createLinearGradient(0, 0, L.width, 0);
  top.addColorStop(0, acc(0));
  top.addColorStop(0.5, acc(1));
  top.addColorStop(1, acc(0));
  g.save();
  g.shadowColor = acc(1);
  g.shadowBlur = LOOK.sheet.top.glow * k;
  g.fillStyle = top;
  g.fillRect(LOOK.sheet.corners[0], 0, L.width - 2 * LOOK.sheet.corners[0], LOOK.sheet.top.line);
  g.restore();
  const textAt = (words: string, x: number, y: number, f: string, color: string, middle = true) => {
    g.font = f;
    g.fillStyle = color;
    g.textBaseline = middle ? "middle" : "top";
    g.fillText(words, x, y);
  };
  const icon = LOOK.text.icon * S * scale;
  // The strip of tabs, slid along, under its own edge.
  const stripBottom = L.tabs[0] ? L.tabs[0].y + L.tabs[0].h : 1 + LOOK.tabs.pad[0];
  g.save();
  g.beginPath();
  g.rect(1, 1, L.width - 2, stripBottom - 1);
  g.clip();
  // Only whole tabs, clear of the arrows (`tabsBand`).
  const band = tabsBand(L);
  g.save();
  g.beginPath();
  g.rect(band.from, 1, Math.max(0, band.to - band.from), stripBottom - 1);
  g.clip();
  for (const t of L.tabs) {
    if (o.hollow === t.id || !inPart(o, t, -L.tabsScroll)) continue;
    const x = t.x - L.tabsScroll;
    const on = t.id === `tab:${L.section?.id}`;
    const hot = o.hot === t.id;
    const T = LOOK.tabs.tab;
    if (on) {
      box(x, t.y, t.w, t.h, [T.corners, T.corners, 0, 0]);
      g.fillStyle = acc(T.on);
      g.fill();
    }
    if (hot) lightAimed(g, box, ink, { ...t, x }, [T.corners, T.corners, 0, 0]);
    if (on) {
      g.fillStyle = acc(1);
      g.fillRect(x, t.y + t.h - T.under, t.w, T.under);
    }
    const color = on ? acc(1) : hot ? ink(1) : ink(T.ink);
    const sec = view.sections.find((s) => `tab:${s.id}` === t.id);
    const mid = t.y + T.pad[0] + (t.h - T.pad[0] - T.pad[2] - T.under) / 2;
    let left = x + T.pad[1];
    if (sec?.icon) {
      iconAt(g, sec.icon, left, mid - icon / 2, icon, color);
      left += icon + T.gap;
    }
    textAt(t.lines?.[0] ?? "", left, mid, font(scale), color);
  }
  g.restore();
  for (const side of ["left", "right"] as const) {
    if (!L.more[side]) continue;
    const M = LOOK.tabs.more;
    const x = side === "left" ? 1 : L.width - 1 - M.width;
    const fade = g.createLinearGradient(x, 0, x + M.width, 0);
    const solid = glass(1);
    const clear = glass(0);
    if (side === "left") {
      fade.addColorStop(0, solid);
      fade.addColorStop(M.fade / 100, solid);
      fade.addColorStop(1, clear);
    } else {
      fade.addColorStop(0, clear);
      fade.addColorStop(1 - M.fade / 100, solid);
      fade.addColorStop(1, solid);
    }
    g.fillStyle = fade;
    g.fillRect(x, 1 + 2, M.width, stripBottom - 3);
    // Come forward, only the fade stays: what is behind it is still under it.
    if (o.hollow === `tabs-${side}`) continue;
    const key = o.hot === `tabs-${side}` ? boxAt(L, `tabs-${side}`, 0) : null;
    if (key) lightAimed(g, box, ink, key, LOOK.tabs.tab.corners);
    g.textAlign = side === "left" ? "left" : "right";
    textAt(side === "left" ? "‹" : "›", side === "left" ? x + M.inset : x + M.width - M.inset, (1 + 2 + stripBottom) / 2, font(scale, LOOK.text.icon), o.hot === `tabs-${side}` ? ink(1) : acc(1));
    g.textAlign = "left";
  }
  g.restore();
  // The list of rows, scrolled inside its room, under its line.
  if (L.rowsAt) {
    g.fillStyle = acc(LOOK.rows.line);
    g.fillRect(1, L.rowsAt.y, L.width - 2, 1);
    const scroll = Math.max(0, Math.min(o.rowsScroll ?? 0, L.rowsContent - L.rowsAt.h));
    g.save();
    g.beginPath();
    g.rect(1, L.rowsAt.y + 1, L.width - 2, L.rowsAt.h - 1);
    g.clip();
    g.translate(0, -scroll);
    for (const b of L.rows) if (inPart(o, b, 0, -scroll)) drawBox(g, view, b, o, { acc, ink, glass, warn: (a: number) => `rgba(${Wn}, ${a})`, box, textAt, scale });
    g.restore();
    // More of the list above or below what shows: that edge fades into the glass, as the flat list's does, and as
    // the tab strip's ends do here. A thumbstick's scroll isn't a thing a visitor looks for; a list cut off is.
    const more = scrollMore(scroll, L.rowsAt.h, L.rowsContent);
    const F = Math.min(LOOK.rows.fade, (L.rowsAt.h - 1) / 2);
    for (const edge of ["above", "below"] as const) {
      if (!more[edge]) continue;
      const y0 = edge === "above" ? L.rowsAt.y + 1 : L.rowsAt.y + L.rowsAt.h - F;
      const fade = g.createLinearGradient(0, y0, 0, y0 + F);
      fade.addColorStop(0, glass(edge === "above" ? 1 : 0));
      fade.addColorStop(1, glass(edge === "above" ? 0 : 1));
      g.fillStyle = fade;
      g.fillRect(1, y0, L.width - 2, F);
    }
    if (L.rowsContent > L.rowsAt.h + 0.5) {
      // A longer tab: a thin bar at the right says where in it they are, as the flat list's does.
      const room = L.rowsAt.h - 2;
      const bh = Math.max(24, (room * room) / L.rowsContent);
      const by = L.rowsAt.y + 1 + (scroll / (L.rowsContent - L.rowsAt.h)) * (room - bh);
      box(L.width - 7, by, 4, bh, 2);
      g.fillStyle = acc(0.5);
      g.fill();
    }
  }
  if (L.writing && o.writing) {
    drawKeys(g, L.writing, o, { acc, ink, glass, warn: (a: number) => `rgba(${Wn}, ${a})`, box, textAt, scale }, L.width);
    return;
  }
  // The note, and what the world says.
  for (const n of [L.note, L.said]) {
    if (!n?.lines) continue;
    const said = n.kind === "said";
    g.fillStyle = said ? ink(0.3) : acc(LOOK.note.edge);
    g.fillRect(n.x, n.y, 2, n.h);
    n.lines.forEach((line, i) => textAt(line, n.x + 2 + LOOK.note.pad[3], n.y + LOOK.note.pad[0] + i * LOOK.note.text * S * scale * LH, font(scale, LOOK.note.text), ink(LOOK.note.ink), false));
  }
  // The foot: keep this tab on the bar, and Close.
  const P = LOOK.foot.pin;
  if (L.pin && o.hollow !== "pin") {
    const on = !!L.section?.pinned;
    const hot = o.hot === "pin";
    box(L.pin.x, L.pin.y, L.pin.w, L.pin.h, P.corners);
    if (on) {
      g.fillStyle = acc(0.12);
      g.fill();
    }
    g.lineWidth = 1;
    g.strokeStyle = on ? acc(0.8) : ink(P.edge);
    g.stroke();
    if (hot) lightAimed(g, box, ink, L.pin, P.corners);
    const color = on ? acc(1) : ink(hot ? 1 : P.ink);
    iconAt(g, "pin", L.pin.x + 1 + P.pad[1], L.pin.y + (L.pin.h - P.icon) / 2, P.icon, color);
    textAt(L.pin.lines?.[0] ?? "", L.pin.x + 1 + P.pad[1] + P.icon + P.gap, L.pin.y + L.pin.h / 2, font(scale, P.text), color);
  }
  if (o.hollow === "close") return;
  const C = LOOK.foot.close;
  box(L.close.x, L.close.y, L.close.w, L.close.h, C.corners);
  g.strokeStyle = ink(C.edge);
  g.stroke();
  if (o.hot === "close") lightAimed(g, box, ink, L.close, C.corners);
  textAt("Close", L.close.x + 1 + C.padX, L.close.y + L.close.h / 2, font(scale), ink(1));
}

interface Paint {
  acc(a: number): string;
  ink(a: number): string;
  glass(a: number): string;
  warn(a: number): string;
  box(x: number, y: number, w: number, h: number, r: number | readonly number[]): void;
  textAt(words: string, x: number, y: number, f: string, color: string, middle?: boolean): void;
  scale: number;
}

/** A field being written in: what it is for, and its words in a box as wide as the row, with the caret. */
function drawWriting(g: G, label: string, o: Writing, p: Paint, x: number, y: number, w: number): void {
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
function drawKeys(g: G, L: WritingPlaces, draw: DrawOptions, p: Paint, width: number): void {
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

/** A part of a colour's strength, as the last two figures of a hex colour. */
const hexOf = (n: number): string => Math.round(Math.max(0, Math.min(1, n)) * 255).toString(16).padStart(2, "0");

/** The sign at the head of a row that waits: a ring, a tick, "!" or "?", or the row's own icon. The ring stands still: a picture drawn anew each frame costs a headset too much. */
const signEdge = (is: RowNowView["is"] | "ask", p: Pick<Paint, "acc" | "warn">) => (n: number): string => (is === "done" ? `${LOOK.now.done}${hexOf(n)}` : is === "unknown" ? `${LOOK.now.unknown}${hexOf(n)}` : is === "failed" ? p.warn(n) : p.acc(n));
function drawSign(g: G, is: RowNowView["is"], own: IconName | null, x: number, y: number, size: number, p: Pick<Paint, "ink" | "glass" | "textAt" | "scale"> & { edge: (n: number) => string }): void {
  if (is === "held" || is === "no") return iconAt(g, own, x, y, size, p.ink(1));
  const waits = is === "asking" || is === "working";
  const [cx, cy, r] = [x + size / 2, y + size / 2, size / 2 - 1.5];
  g.save();
  g.lineWidth = 2;
  g.lineCap = "round";
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.strokeStyle = waits ? p.ink(0.25) : p.edge(1);
  g.fillStyle = p.edge(1);
  if (is === "done") g.fill();
  g.stroke();
  if (waits) {
    g.beginPath();
    g.arc(cx, cy, r, -Math.PI / 2, Math.PI / 4);
    g.strokeStyle = p.edge(1);
    g.stroke();
  }
  g.restore();
  if (is === "done") iconAt(g, "check", cx - size * 0.32, cy - size * 0.32, size * 0.64, p.glass(1));
  if (is !== "failed" && is !== "unknown") return;
  g.save();
  g.textAlign = "center";
  p.textAt(is === "failed" ? "!" : "?", cx, cy + 0.5, font(p.scale, 1, 800), p.edge(1));
  g.restore();
}

/** One thing in the list: a row, a line, a box to type in, a song's bar, a colour, a tile, a card, a world's name. */
function drawBox(g: G, view: UiView, b: MenuBox, o: DrawOptions, p: Paint): void {
  const { acc, ink, glass, box, textAt, scale } = p;
  const R = LOOK.row;
  const icon = LOOK.text.icon * S * scale;
  const hot = o.hot === b.id;
  const slot = (h: number, r: number | readonly number[]) => {
    box(b.x, b.y, b.w, h, r);
    g.fillStyle = glass(0.6);
    g.fill();
    g.setLineDash([4, 4]);
    g.strokeStyle = acc(0.35);
    g.lineWidth = 1;
    g.stroke();
    g.setLineDash([]);
  };
  /** A row's frame and words, `h` tall, from `b`'s top. */
  const row = (item: UiItemView, h: number) => {
    const primary = item.tone === "primary";
    // It takes no press yet.
    if (item.waits) g.globalAlpha = LOOK.now.off;
    box(b.x, b.y, b.w, h, R.corners);
    g.fillStyle = primary ? acc(R.primaryFill) : ink(R.fill);
    g.fill();
    g.lineWidth = 1;
    g.strokeStyle = primary ? acc(R.primaryEdge) : item.on ? acc(R.onEdge) : ink(R.edge);
    g.stroke();
    if (hot && !item.waits) lightAimed(g, box, ink, { ...b, h }, R.corners);
    const color = item.tone === "warn" ? p.warn(1) : ink(1);
    const parts = { lines: b.lines ?? [item.label], detail: b.detail ?? [] };
    const detailLH = R.detail * S * scale * LH;
    const detailAt = parts.detail.length ? R.detailAt : 0;
    const textH = parts.lines.length * S * scale * LH + detailAt + parts.detail.length * detailLH;
    const mid = b.y + h / 2;
    let left = b.x + 1 + R.pad[1];
    if (item.icon) {
      iconAt(g, item.icon, left, mid - icon / 2, icon, color);
      left += icon + R.gap;
    }
    let right = b.x + b.w - 1 - R.pad[1];
    if (item.key) {
      const f = font(scale, 0.82, 400, true);
      g.font = f;
      const kw = Math.max(1.6 * 0.82 * S * scale, g.measureText(item.key).width + 10);
      right -= kw;
      box(right, mid - 10, kw, 20, 5);
      g.strokeStyle = ink(0.3);
      g.stroke();
      g.textAlign = "center";
      textAt(item.key, right + kw / 2, mid + 0.5, f, ink(0.8));
      g.textAlign = "left";
      right -= R.gap;
    }
    if (item.on !== null) {
      const f = font(scale, R.state);
      g.font = f;
      const word = item.on ? "On" : "Off";
      const ww = g.measureText(word).width;
      textAt(word, right - ww, mid + 0.5, f, item.on ? acc(1) : ink(R.stateInk));
    }
    parts.lines.forEach((line, i) => textAt(line, left, mid - textH / 2 + (i + 0.5) * S * scale * LH, primary ? font(scale, 1, R.primaryWeight) : font(scale), color));
    const under = mid - textH / 2 + parts.lines.length * S * scale * LH + detailAt;
    parts.detail.forEach((line, i) => textAt(line, left, under + (i + 0.5) * detailLH, font(scale, R.detail), ink(R.detailInk)));
    g.globalAlpha = 1;
  };
  switch (b.kind) {
    case "now": {
      const now = b.item!.now!;
      const N = LOOK.now;
      const edge = signEdge(now.is, p);
      box(b.x, b.y, b.w, b.h, R.corners);
      g.fillStyle = ink(R.fill);
      g.fill();
      g.lineWidth = 1;
      g.strokeStyle = now.is === "working" || now.is === "no" ? ink(R.edge) : edge(R.hoverEdge);
      g.stroke();
      const lines = b.lines ?? [];
      const detail = b.detail ?? [];
      const wordsH = Math.max(icon, lines.length * S * scale * LH + detail.length * R.detail * S * scale * LH);
      const g2: Measure = (t, f) => ((g.font = f), g.measureText(t).width);
      const { under } = nowParts(g2, scale, b.item!, now, b.w);
      const top = under ? b.y + 1 + N.pad : b.y + (b.h - wordsH) / 2;
      const left = b.x + 1 + R.pad[1];
      drawSign(g, now.is, b.item!.icon, left, top + (wordsH - icon) / 2, icon, { ink, edge, glass, textAt, scale });
      const at = left + icon + R.gap;
      let y = top + (wordsH - (lines.length * S * scale * LH + detail.length * R.detail * S * scale * LH)) / 2;
      for (const line of lines) {
        textAt(line, at, y + (S * scale * LH) / 2, font(scale, 1, now.small ? N.weight : 400), ink(1));
        y += S * scale * LH;
      }
      for (const line of detail) {
        textAt(line, at, y + (R.detail * S * scale * LH) / 2, font(scale, R.detail), ink(R.detailInk));
        y += R.detail * S * scale * LH;
      }
      return;
    }
    case "nowkey": {
      const now = b.item!.now!;
      const button = now.buttons[Number(b.id.slice(b.id.lastIndexOf(":") + 1))];
      if (!button) return;
      if (o.hollow === b.id) return slot(b.h, LOOK.now.button.corners);
      const main = button.main && now.is !== "asking";
      g.save();
      if (!now.ready) g.globalAlpha *= LOOK.now.off;
      box(b.x, b.y, b.w, b.h, LOOK.now.button.corners);
      g.fillStyle = main ? acc(R.primaryFill) : ink(R.fill);
      g.fill();
      g.lineWidth = 1;
      g.strokeStyle = main ? acc(R.primaryEdge) : ink(LOOK.foot.close.edge);
      g.stroke();
      if (hot && now.ready) lightAimed(g, box, ink, b, LOOK.now.button.corners);
      textAt(button.label, b.x + 1 + LOOK.now.button.padX, b.y + b.h / 2, font(scale, 1, main ? R.primaryWeight : 400), ink(1));
      g.restore();
      return;
    }
    case "row":
      if (o.hollow === b.id) return slot(b.h, R.corners);
      return row(b.item!, b.h);
    case "file": {
      const rowH = b.h - LOOK.takes.gap - LOOK.takes.to * S * scale * LH;
      if (o.hollow === b.id) slot(rowH, R.corners);
      else row(b.item!, rowH);
      textAt(`The file you choose goes to ${view.title}.`, b.x + R.pad[1], b.y + rowH + LOOK.takes.gap, font(scale, LOOK.takes.to), ink(LOOK.takes.toInk), false);
      return;
    }
    case "line": {
      const item = b.item!;
      const on = item.on === true;
      const L = LOOK.line;
      const left = b.x + L.pad[1] + (item.icon ? icon + L.gap : 0);
      if (item.icon) iconAt(g, item.icon, b.x + L.pad[1], b.y + L.pad[0] + L.iconAt, icon, on ? acc(1) : ink(L.iconDim * L.dim));
      (b.lines ?? []).forEach((line, i) => textAt(line, left, b.y + L.pad[0] + i * S * scale * LH, font(scale), on ? ink(1) : ink(L.dim), false));
      if (item.progress === undefined) return;
      const wide = b.w - 2 * L.pad[1];
      const y = b.y + b.h - L.pad[0] - LOOK.far.bar;
      box(b.x + L.pad[1], y, wide, LOOK.far.bar, LOOK.far.bar / 2);
      g.fillStyle = ink(LOOK.far.track);
      g.fill();
      const lit = litProgress(item.progress, view.theme.motion);
      if (lit.to <= lit.from) return;
      if (lit.dashed) {
        const [dash, apart] = LOOK.far.dash;
        g.fillStyle = acc(lit.strength);
        for (let x = 0; x < wide; x += dash + apart) g.fillRect(b.x + L.pad[1] + x, y, Math.min(dash, wide - x), LOOK.far.bar);
        return;
      }
      box(b.x + L.pad[1] + wide * lit.from, y, Math.max(LOOK.far.bar, wide * (lit.to - lit.from)), LOOK.far.bar, LOOK.far.bar / 2);
      g.fillStyle = acc(lit.strength);
      g.fill();
      return;
    }
    case "field": {
      const F = LOOK.field;
      if (o.writing?.id === b.id) return drawWriting(g, b.item!.label, o.writing, { acc, ink, glass, warn: p.warn, box, textAt, scale }, b.x + 1 + F.pad[1], b.y + 1 + F.pad[0], b.w - 2 - 2 * F.pad[1]);
      box(b.x, b.y, b.w, b.h, R.corners);
      g.fillStyle = ink(R.fill);
      g.fill();
      g.strokeStyle = ink(R.edge);
      g.stroke();
      const f = font(scale);
      g.font = f;
      const bw = 2 + 2 * F.buttonPad[1] + g.measureText(b.item!.label).width;
      const inside = b.y + 1 + F.pad[0];
      box(b.x + 1 + F.pad[1], inside, b.w - 2 - 2 * F.pad[1] - bw - F.gap[1], F.box, F.boxCorners);
      g.fillStyle = glass(F.boxGlass);
      g.fill();
      g.strokeStyle = ink(F.boxEdge);
      g.stroke();
      textAt("Press to type", b.x + 1 + F.pad[1] + 1 + F.boxPad[1], inside + F.box / 2, f, ink(0.4));
      const bx = b.x + b.w - 1 - F.pad[1] - bw;
      box(bx, inside, bw, F.box, F.boxCorners);
      g.fillStyle = acc(R.hoverFill);
      g.fill();
      g.strokeStyle = acc(R.hoverEdge);
      g.stroke();
      if (hot) lightAimed(g, box, ink, { x: bx, y: inside, w: bw, h: F.box }, F.boxCorners);
      textAt(b.item!.label, bx + 1 + F.buttonPad[1], inside + F.box / 2, f, ink(1));
      if (b.lines?.[0]) textAt(b.lines[0], b.x + 1 + F.pad[1], inside + F.box + F.gap[0], font(scale, F.to), ink(F.toInk), false);
      return;
    }
    case "slider": {
      const D = LOOK.slide;
      const item = b.item!;
      box(b.x, b.y, b.w, b.h, R.corners);
      g.fillStyle = ink(R.fill);
      g.fill();
      g.strokeStyle = item.on ? acc(D.onEdge) : ink(R.edge);
      g.stroke();
      if (hot) lightAimed(g, box, ink, b, R.corners);
      const top = b.y + 1 + D.pad[0];
      const rowH = Math.max(icon, S * scale * LH);
      iconAt(g, item.icon, b.x + 1 + D.pad[1], top + (rowH - icon) / 2, icon, item.on ? acc(1) : ink(1));
      textAt(item.label, b.x + 1 + D.pad[1] + icon + D.gap[1], top + rowH / 2, font(scale), ink(1));
      const at = item.slider ? Math.max(0, Math.min(1, item.slider.value() / Math.max(1, item.slider.max()))) : 0;
      const words = item.slider?.text?.() ?? "";
      const tf = font(scale, D.time, 400, true);
      g.font = tf;
      const tw = g.measureText(words).width;
      const left = b.x + 1 + D.pad[1];
      const wide = b.w - 2 - 2 * D.pad[1] - tw - D.gap[1];
      const ty = top + rowH + D.gap[0] + D.bar / 2;
      box(left, ty - 2, wide, 4, 2);
      g.fillStyle = ink(0.2);
      g.fill();
      box(left, ty - 2, Math.max(4, wide * at), 4, 2);
      g.fillStyle = acc(1);
      g.fill();
      g.beginPath();
      g.arc(left + wide * at, ty, hot ? 9 : 7, 0, Math.PI * 2);
      g.fill();
      textAt(words, left + wide + D.gap[1], ty, tf, ink(D.timeInk));
      return;
    }
    case "swatch": {
      const W = LOOK.swatch;
      const item = b.item!;
      if (o.hollow === b.id) return;
      const color = item.color || "#888888";
      const ax = b.x + (W.width - W.arch[0]) / 2;
      const ay = b.y - (hot ? 2 : 0);
      const fill = g.createLinearGradient(0, ay, 0, ay + W.arch[1]);
      fill.addColorStop(0, color);
      fill.addColorStop(1, `${color}4d`);
      box(ax, ay, W.arch[0], W.arch[1], [W.corners[0], W.corners[0], W.corners[1], W.corners[1]]);
      g.fillStyle = fill;
      g.fill();
      g.strokeStyle = color;
      g.lineWidth = 1;
      if (item.on) {
        g.save();
        g.shadowColor = color;
        g.shadowBlur = 16 * o.scale;
        g.stroke();
        g.restore();
      } else g.stroke();
      // Round it only: its colour is what is being chosen.
      if (hot) lightAimed(g, box, ink, { x: ax, y: ay, w: W.arch[0], h: W.arch[1] }, [W.corners[0], W.corners[0], W.corners[1], W.corners[1]], 0);
      g.fillStyle = item.on ? color : ink(W.sillInk);
      g.fillRect(b.x + (W.width - W.sill[0]) / 2, b.y + W.arch[1] + W.gap + W.sillAt, W.sill[0], W.sill[1]);
      g.textAlign = "center";
      textAt(item.label, b.x + W.width / 2, b.y + W.arch[1] + W.gap + Math.max(0, W.sill[1] + W.sillAt) + W.gap, font(scale, W.text), item.on ? ink(1) : ink(W.ink), false);
      g.textAlign = "left";
      return;
    }
    case "tile": {
      const T = LOOK.tile;
      const item = b.item!;
      if (o.hollow === b.id) return slot(b.h, [T.corners[0], T.corners[0], T.corners[1], T.corners[1]]);
      box(b.x, b.y, b.w, b.h, [T.corners[0], T.corners[0], T.corners[1], T.corners[1]]);
      if (item.faint) g.fillStyle = ink(R.fill);
      else {
        const glow = g.createRadialGradient(b.x + b.w / 2, b.y + b.h, 0, b.x + b.w / 2, b.y + b.h, b.w * 1.2);
        glow.addColorStop(0, acc(T.glow));
        glow.addColorStop(0.7, ink(R.fill));
        g.fillStyle = glow;
      }
      g.fill();
      g.setLineDash(item.faint ? [5, 4] : []);
      g.lineWidth = item.on ? 2 : 1;
      g.strokeStyle = item.on ? acc(1) : ink(R.edge);
      g.stroke();
      g.setLineDash([]);
      g.lineWidth = 1;
      if (hot) lightAimed(g, box, ink, b, [T.corners[0], T.corners[0], T.corners[1], T.corners[1]]);
      const pic = b.w - 2 - 2 * T.pad[1];
      const px = b.x + 1 + T.pad[1];
      const py = b.y + 1 + T.pad[0];
      const shown = o.picture?.(item.id) ?? item.picture?.() ?? null;
      if (shown) {
        g.save();
        if (item.faint) {
          g.globalAlpha = 0.5;
          g.filter = "grayscale(1)";
        }
        g.drawImage(shown, px, py, pic, pic);
        g.restore();
      } else {
        g.textAlign = "center";
        textAt([...item.short][0]?.toUpperCase() ?? "", px + pic / 2, py + pic / 2, font(scale, T.letter, 700), ink(0.35));
        g.textAlign = "left";
      }
      // A tile stretched to its row (a neighbour's longer name) keeps its name at its foot, as the flat menu's does.
      const natural = 2 + T.pad[0] + T.pad[2] + pic + T.gap + (b.lines?.length ?? 0) * T.text * S * scale * T.line;
      const extra = Math.max(0, b.h - natural);
      g.textAlign = "center";
      (b.lines ?? []).forEach((line, i) => textAt(line, b.x + b.w / 2, py + pic + extra + T.gap + i * T.text * S * scale * T.line, font(scale, T.text), item.faint ? ink(0.55) : ink(T.ink), false));
      g.textAlign = "left";
      if (item.mark) {
        const M = T.mark;
        const mx = b.x + b.w - 1 - M.inset - M.size;
        const my = b.y + 1 + M.inset;
        box(mx, my, M.size, M.size, M.corners);
        g.fillStyle = glass(M.glass);
        g.fill();
        g.strokeStyle = acc(M.edge);
        g.stroke();
        iconAt(g, item.mark, mx + (M.size - M.icon) / 2, my + (M.size - M.icon) / 2, M.icon, acc(1));
      }
      return;
    }
    case "from":
      textAt(b.lines?.[0] ?? "", b.x + LOOK.from.padX, b.y + LOOK.from.top, font(scale, LOOK.from.text, 650), ink(LOOK.from.ink), false);
      return;
    case "card":
      return drawCard(g, view, b, o, p);
    case "swatches":
    case "tiles":
      return;
    default:
      return;
  }
}

function drawCard(g: G, view: UiView, b: MenuBox, o: DrawOptions, p: Paint): void {
  const { acc, ink, glass, box, textAt, scale } = p;
  const C = LOOK.card;
  const card = b.card;
  if (!card) return;
  box(b.x, b.y, b.w, b.h, [C.corners[0], C.corners[0], C.corners[1], C.corners[1]]);
  g.fillStyle = acc(C.fill);
  g.fill();
  g.strokeStyle = acc(C.edge);
  g.stroke();
  const left = b.x + 1 + C.pad;
  const top = b.y + 1 + C.pad;
  let words = left + C.face + C.gap[1];
  if (card.draw) {
    const face = b.h - 2 - 2 * C.pad;
    const size = Math.min(face, C.thing);
    box(left, top, size, size, 14);
    const glow = g.createRadialGradient(left + size / 2, top + size * 0.92, 0, left + size / 2, top + size * 0.92, size * 0.7);
    glow.addColorStop(0, acc(0.3));
    glow.addColorStop(1, ink(0.05));
    g.fillStyle = glow;
    g.fill();
    const shown = o.picture?.("card") ?? card.draw();
    if (shown) g.drawImage(shown, left + 8, top + 8, size - 16, size - 16);
    words = left + size + 14;
  } else if (card.sign) {
    // BitLogin's mark on a question, and the same signs as a row that waits has on what came of it.
    const edge = signEdge(card.sign, p);
    g.beginPath();
    g.arc(left + C.face / 2, top + C.face / 2, C.face / 2, 0, Math.PI * 2);
    g.fillStyle = edge(0.16);
    g.fill();
    const size = C.face * 0.62;
    const [sx, sy] = [left + (C.face - size) / 2, top + (C.face - size) / 2];
    if (card.sign === "ask") iconAt(g, "key", sx, sy, size, edge(1));
    else drawSign(g, card.sign, null, sx, sy, size, { ink, edge, glass, textAt, scale: scale * 1.4 });
  } else {
    g.beginPath();
    g.arc(left + C.face / 2, top + C.face / 2, C.face / 2, 0, Math.PI * 2);
    g.fillStyle = card.color || ink(0.2);
    g.fill();
    const face = o.picture?.("card") ?? (card.face as CanvasImageSource | undefined) ?? null;
    if (face) {
      g.save();
      g.clip();
      g.drawImage(face, left, top, C.face, C.face);
      g.restore();
    } else {
      g.textAlign = "center";
      textAt([...card.title][0]?.toUpperCase() ?? "", left + C.face / 2, top + C.face / 2, font(scale, 1.5, 700), glass(1));
      g.textAlign = "left";
    }
  }
  const head = C.title * S * scale * LH;
  const keylineH = Math.max(C.keyline * S * scale * LH, card.copy ? 2 + 4 + C.keyline * S * scale * LH : 0);
  // A person's face is taller than their name and key line: the grid shares what is over between those two rows,
  // and each is centred in its own.
  const over = card.draw ? 0 : Math.max(0, C.face - (head + C.gap[0] + keylineH)) / 2;
  const tf = font(scale, C.title, 650);
  g.font = tf;
  const tw = g.measureText(card.title).width;
  const nameMid = top + (head + over) / 2;
  textAt(card.title, words, nameMid, tf, ink(1));
  if (card.tag) {
    const f = font(scale, C.tag);
    g.font = f;
    const w = g.measureText(card.tag).width + 16;
    const h = C.tag * S * scale * LH + 2;
    box(words + tw + 8, nameMid - h / 2, w, h, h / 2);
    g.strokeStyle = card.proven ? acc(0.8) : ink(0.3);
    g.stroke();
    textAt(card.tag, words + tw + 16, nameMid, f, card.proven ? acc(1) : ink(0.75));
  }
  const subMid = card.draw ? top + head + 5 + keylineH / 2 : top + head + over + C.gap[0] + (keylineH + over) / 2;
  textAt(card.sub, words, subMid, font(scale, C.keyline, card.copy ? 400 : 500, !!card.copy), ink(0.7));
  const lines = b.lines ?? [];
  if (lines.length) {
    const keyline = Math.max(C.keyline * S * scale * LH, card.copy ? 2 + 4 + C.keyline * S * scale * LH : 0);
    const qy = card.draw ? top + head + 5 + keyline + 5 + 3 : top + Math.max(C.face, head + C.gap[0] + keyline) + C.gap[0] + C.quote;
    const qx = card.draw ? words : left;
    g.fillStyle = acc(0.6);
    g.fillRect(qx, qy, 2, lines.length * S * scale * LH + 2);
    lines.forEach((line, i) => textAt(line, qx + 12, qy + 1 + i * S * scale * LH, font(scale), ink(0.95), false));
  }
}

/** Paint a laid-out bar onto `g`, at `o.scale`. */
export function drawBar(g: G, view: UiView, L: ReturnType<typeof layBar>, o: DrawOptions & { open?: string | null }): void {
  const C0 = useSkin(view, "bar");
  const k = o.scale;
  const scale = (view.theme.scale || 1) * skinNow.size;
  const A = rgb(C0.accent);
  const I = rgb(C0.ink);
  const Gl = rgb(C0.glass);
  const Wn = rgb(C0.warn);
  const acc = (a: number) => `rgba(${A}, ${a})`;
  const ink = (a: number) => `rgba(${I}, ${a})`;
  const box = (x: number, y: number, w: number, h: number, r: readonly number[]) => {
    g.beginPath();
    g.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, corners(r));
  };
  const B = LOOK.bar;
  const K = LOOK.key;
  g.setTransform(k, 0, 0, k, -(o.part?.x ?? 0) * k, -(o.part?.y ?? 0) * k);
  g.clearRect(0, 0, L.width, L.height);
  box(0, 0, L.width, L.height, [B.corners[0], B.corners[0], B.corners[1], B.corners[1]]);
  g.fillStyle = `rgba(${Gl}, ${groundOf(o)})`;
  g.fill();
  g.lineWidth = 1;
  g.strokeStyle = acc(LOOK.glass.edge);
  g.stroke();
  if (L.theirs !== null) {
    g.fillStyle = ink(B.theirs);
    g.fillRect(L.theirs, B.pad[0] + 2, 1, L.height - B.pad[0] - B.pad[2] - 10);
  }
  const icon = LOOK.text.icon * S * scale;
  for (const key of L.keys) {
    if (o.hollow === key.id || !inPart(o, key)) continue;
    const pin = key.id.startsWith("tab:");
    const item = key.item;
    // A key that is there but waiting: dimmed, as at a desk (hud.ts, `.key.faint`).
    g.globalAlpha = item?.faint ? FAINT_KEY : 1;
    const on = pin ? o.open === key.id.slice(4) : item?.on === true;
    const hot = o.hot === key.id;
    const primary = item?.tone === "primary";
    const warn = item?.tone === "warn";
    const ax = key.x + (key.w - K.arch[0]) / 2;
    const ay = key.y - (hot ? 2 : 0);
    box(ax, ay, K.arch[0], K.arch[1], [K.corners[0], K.corners[0], K.corners[1], K.corners[1]]);
    g.fillStyle = primary ? acc(1) : on ? acc(K.onFill) : warn ? `rgba(${Wn}, 0.08)` : acc(K.fill);
    g.fill();
    g.setLineDash(pin ? [4, 3] : []);
    g.strokeStyle = primary || on ? acc(1) : warn ? `rgba(${Wn}, 0.7)` : acc(K.edge);
    g.stroke();
    g.setLineDash([]);
    if (hot) lightAimed(g, box, ink, { x: ax, y: ay, w: K.arch[0], h: K.arch[1] }, [K.corners[0], K.corners[0], K.corners[1], K.corners[1]]);
    const name = pin ? (view.pins.find((p) => `tab:${p.id}` === key.id)?.icon ?? "menu") : (item?.icon ?? null);
    iconAt(g, name, ax + (K.arch[0] - icon) / 2, ay + (K.arch[1] - icon) / 2, icon, primary ? `rgba(${Gl}, 1)` : on ? acc(1) : warn ? `rgba(${Wn}, 1)` : ink(1));
    g.fillStyle = on ? acc(1) : ink(hot ? 1 : K.sillInk);
    g.fillRect(key.x + (key.w - K.sill[0]) / 2, key.y + K.arch[1] + K.gap + K.sillAt, K.sill[0], K.sill[1]);
    g.textAlign = "center";
    g.textBaseline = "top";
    g.font = font(scale, K.name);
    g.fillStyle = ink(K.ink);
    (key.lines ?? []).forEach((line, i) => g.fillText(line, key.x + key.w / 2, key.y + K.arch[1] + K.gap + Math.max(0, K.sill[1] + K.sillAt) + K.gap + i * K.name * S * scale * K.line));
    g.textAlign = "left";
    const num = item?.key ?? view.pins.find((p) => `tab:${p.id}` === key.id)?.key ?? "";
    if (num) {
      const f = font(scale, 0.82, 400, true);
      g.font = f;
      const nw = Math.max(1.6 * 0.82 * S * scale, g.measureText(num).width + 10);
      box(key.x + key.w + 2 - nw, key.y - 6, nw, 18, [5, 5, 5, 5]);
      g.fillStyle = `rgba(${Gl}, 1)`;
      g.fill();
      g.strokeStyle = ink(0.3);
      g.stroke();
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillStyle = ink(0.85);
      g.fillText(num, key.x + key.w + 2 - nw / 2, key.y + 3 + 0.5);
      g.textAlign = "left";
    }
  }
  g.globalAlpha = 1;
}

// --------------------------------------------------------------------------------------------- the drawing

export interface MenuDrawingOptions {
  /** The sheet's width: two columns (`SHEET_LOOK.sheet.wide`) or one (`.narrow`, on the wrist). */
  width?: number;
  /** Canvas pixels to each of the flat menu's CSS pixels. */
  scale?: number;
  /** The glass's fill. */
  glass?: number;
  /** The most the sheet may be tall. */
  most?: number;
  /** Whether it can be seen just now: nothing is drawn that nobody sees. */
  shown?: () => boolean;
  /** Local XR console only. Never draw a world's workspace on a client tab. */
  localPanel?: (section: string) => import("./ui/model.js").ConsolePanel | undefined;
  workspace?: boolean;
  /**
   * What is pointed at is shown by the caller, over the pictures (console-sheet.ts): they stay as they are while a hand
   * goes from row to row. A world's workspace still draws its own.
   */
  aimedApart?: boolean;
  /** Told each time a picture has been drawn anew. */
  painted?: (what: "sheet" | "bar") => void;
}

/** The menu's two pictures, the sheet and the bar, kept drawn as the controls change. */
export interface MenuDrawing {
  readonly sheet: HTMLCanvasElement;
  readonly bar: HTMLCanvasElement;
  /** The tab that is up. */
  section: string;
  /** What is pointed at, by a box's id, or null. */
  aimed: string | null;
  /** What has come forward off the sheet, left an empty slot where it was. */
  hollow: string | null;
  /** The field of this tab that is being written in, with the keys under it on the sheet, or null. */
  writing: Writing | null;
  /**
   * What is written in isn't a row of the tab but was asked for by the page, or by the panel a page draws itself (`PanelKit`):
   * what is asked, or null. A panel keeps its place, with the field and its keys over its lower part.
   */
  asked: string | null;
  /** How tall the sheet may be while a field of it is written in, where that isn't `most`. */
  writtenMost: number | null;
  /** The same for the bar: what is pointed at on it, and what has come forward off it. */
  barAimed: string | null;
  barHollow: string | null;
  /** How far the list of rows, and the strip of tabs, are slid along. The strip is slid to the open tab as it opens. */
  rowsScroll: number;
  tabsScroll: number;
  /** The layouts last drawn: where every pressable thing is, in the flat menu's CSS pixels. */
  readonly sheetLayout: SheetLayout | null;
  readonly barLayout: ReturnType<typeof layBar> | null;
  /** Draw both, where what they show has changed. True where either was drawn anew. */
  paint(): boolean;
  /** Whatever they show, the next `paint` draws them anew. */
  again(): void;
  /**
   * The menu comes up on this tab ("" for the first): its rows from the top, and the strip from its start, slid only as
   * far as that tab needs. So Travel and BitAgents are in sight as it opens, however far along the strip was left.
   */
  openOn(section: string): void;
  /** What is at a point of the sheet (in CSS pixels from its top left): a pressable box's id, or null. */
  sheetAt(x: number, y: number): string | null;
  barAt(x: number, y: number): string | null;
  /** A row that waits has just moved the list (ui/row-now.ts, `createListHold`): nothing in it takes a press yet. */
  readonly held: boolean;
  /** Their own press puts such a row away: the list moves as they meant it to. */
  pressedNow(): void;
}

/**
 * The menu on two canvases, from `controls.view()`: the sheet and the bar, drawn as the flat menu is. Where each
 * thing is comes with them (`sheetLayout`, `sheetAt`), for a ray to find. Pressing is the caller's.
 */
export function createMenuDrawing(controls: Controls, opts: MenuDrawingOptions = {}): MenuDrawing {
  const sheet = document.createElement("canvas");
  const bar = document.createElement("canvas");
  const gs = sheet.getContext("2d")!;
  const gb = bar.getContext("2d")!;
  const measureG = document.createElement("canvas").getContext("2d")!;
  const hold = createListHold();
  /** What waits in the list as last laid out, how tall that was, and whether their own press changes it. */
  let waitsFor = "[]";
  let contentWas = 0;
  let nowPressed = false;
  const measure: Measure = (text, f) => {
    measureG.font = f;
    return measureG.measureText(text).width;
  };
  const k = opts.scale ?? 2;
  let sheetDrawn = "";
  let barDrawn = "";
  let sheetLayout: SheetLayout | null = null;
  /** The tab last drawn: a tab newly up has the strip slid to it, as the flat menu's is. */
  let shownTab = "";
  let barLayout: ReturnType<typeof layBar> | null = null;
  // The line said now, as the flat strip keeps it: the newest, for as long as `sayStays` (ui/hud.ts). The sheet's
  // strip is as tall as it wraps (`laySheet`), so the rows and the note stand where the flat sheet's do.
  let says = "";
  let saysUntil = 0;
  // The rest behind More, and whether More was pressed (here, or on the headset's said line: `said:more`).
  let saysRest = "";
  let saysOpened = false;
  controls.onSay((text, rest) => {
    says = String(text ?? "");
    saysRest = String(rest ?? "").trim();
    saysOpened = false;
    saysUntil = performance.now() + sayStays(sayWhole(says, saysRest));
  });
  controls.onUnsay?.((text) => {
    if (text === says) saysUntil = 0;
  });
  controls.onSignal((name) => {
    if (name !== "said:more" || !saysRest || saysOpened || !saidNow()) return;
    saysOpened = true;
    saysUntil = performance.now() + sayStays(sayWhole(says, saysRest));
  });
  const saidNow = () => (says && performance.now() < saysUntil ? (saysOpened ? sayWhole(says, saysRest) : says) : "");
  const saysMore = () => !!saysRest && !saysOpened && !!saidNow();
  /** The page's own panel that was last told how much of it is in sight (`ConsolePanel.room`). */
  let roomed: { of: import("./ui/model.js").ConsolePanel; section: string; height: number } | null = null;
  const d: MenuDrawing = {
    sheet,
    bar,
    section: "",
    aimed: null,
    hollow: null,
    writing: null,
    asked: null,
    writtenMost: null,
    barAimed: null,
    barHollow: null,
    rowsScroll: 0,
    tabsScroll: 0,
    get sheetLayout() {
      return sheetLayout;
    },
    get barLayout() {
      return barLayout;
    },
    paint() {
      if (opts.shown && !opts.shown()) return false;
      // This drawing is a headset's (the console, and an engine's): its bar leads with what is in the hand.
      let view = headsetBar(controls.view());
      if (!view.sections.some((s) => s.id === d.section)) d.section = view.sections[0]?.id ?? "";
      const slid = (s: UiSectionView) => ({ ...s, items: s.items.map((i) => (i.slider ? { ...i, at: [i.slider.value(), i.slider.max(), i.slider.text?.() ?? ""] } : i.progress === null ? { ...i, at: litProgress(null, view.theme.motion).from } : i)) });
      const now = saidNow();
      let section = view.sections.find(s => s.id === d.section);
      // A field written in is shown on the kit's own list, on a world's workspace too. A page's own panel stays, where it asked.
      const w = d.writing;
      const local = (!w || d.asked !== null) && opts.workspace && section && !section.world ? opts.localPanel?.(section.id) : undefined;
      if (w && d.asked !== null && !local && section) {
        // Asked for by the page: a field at the end of the tab that is up, with what is asked in full over it.
        const row = { icon: null, on: null, tone: "normal", key: "", short: "", color: "", mark: null, faint: false } as const;
        const items: UiItemView[] = [{ ...row, id: "nswp-asks", label: d.asked, kind: "line" }, { ...row, id: ASKED_ID, label: "", kind: "field" }];
        section = { ...section, items: [...section.items, ...items] };
        view = { ...view, sections: view.sections.map((s) => (s.id === d.section ? section! : s)) };
      }
      const typed = w;
      const asks = local && w ? layAsks(view, local, d.asked ?? "", w, measure) : undefined;
      const free = asks ? asks.y : null;
      if (roomed && (free === null || roomed.section !== d.section)) {
        roomed.of.room?.(null);
        roomed = null;
      }
      if (local && free !== null && roomed?.height !== free) {
        roomed = { of: local, section: d.section, height: free };
        local.room?.(free);
      }
      const desk = local ?? (!w && opts.workspace && section?.world && view.theme.scale <= 1 ? section.workspace?.() : undefined);
      // What the pictures show of what is pointed at: nothing where the caller shows it over them.
      const [hot, hollow] = opts.aimedApart && !(desk && section) ? [null, null] : [d.aimed, d.hollow];
      const [barHot, barHollow] = opts.aimedApart ? [null, null] : [d.barAimed, d.barHollow];
      const look = { aimed: hot, hollow, rows: d.rowsScroll, tabs: d.tabsScroll, section: d.section };
      const sig = JSON.stringify([desk?.key, view.title, view.theme, view.looks, view.pins, view.pinsFull, (desk && section ? [section] : view.sections).map(slid), look, desk ? null : now, w && [w.id, w.does, w.layer, w.pad, w.shift, w.byHand, w.lines, w.listening, w.deaf, w.paste, w.system, !!w.says, writingTall(measure, view, (opts.width ?? LOOK.sheet.wide) - 2 - 2 * LOOK.rows.pad - 2 - 2 * LOOK.field.pad[1], w), d.asked, d.writtenMost, free]]);
      let drew = false;
      if (sig !== sheetDrawn) {
        sheetDrawn = sig;
        if (desk && section) {
          // Keep one transparent plane. Fixed tools never move as the property list scrolls.
          const {width, height} = desk;
          const ratio = Math.min(k, 1536 / width, 1536 / height);
          const w = Math.round(width * ratio), h = Math.round(height * ratio);
          if (sheet.width !== w) sheet.width = w;
          if (sheet.height !== h) sheet.height = h;
          gs.save();
          gs.setTransform(w / width, 0, 0, h / height, 0, 0);
          gs.clearRect(0,0,width,height);
          useSkin(view,"console");
          const out = desk.draw(gs, section, d.aimed, d.rowsScroll, (box,text) => sliderTrack(box,text,measure,view.theme.scale || 1));
          gs.restore();
          // The field and its keys over its lower part, as one sheet with it. The part drawn is the whole sheet's, from its top:
          // as tall as the question alone, the lowest rows of keys were left out.
          if (asks && typed) drawAsk(gs, view, asks.L, { scale: (sheet.width / width) * asks.by, writing: typed, joined: true, part: { x: 0, y: -asks.y / asks.by, w: asks.L.width, h: height / asks.by } });
          const seen = <B extends { y: number; h: number }>(list: readonly B[]) => (asks ? list.filter((b) => b.y + b.h <= asks.y) : [...list]);
          const items = new Map(section.items.map(i => ["act:" + i.id, i]));
          const box = (b: import("./ui/model.js").WorldButton): MenuBox => {
            const item = items.get(b.id);
            return {...b, item, kind: item?.kind ?? "tab", lines: b.label ? [b.label] : []};
          };
          const fixed = seen(out.fixed).map(box);
          const blank = {id:"",kind:"line",x:0,y:0,w:0,h:0};
          sheetLayout = {workspace:true, ...(local && {local}),workspacePanels:asks && out.panels ? [...out.panels, { x: 0, y: asks.y, w: width, h: height - asks.y }] : out.panels,width,height,section,tabs:fixed,tabsScroll:0,more:{left:false,right:false},
            ...(asks && { asks, writing: placesOn(asks) }),
            rowsAt:asks ? { y: out.viewport.y, h: Math.max(0, Math.min(out.viewport.h, asks.y - out.viewport.y)) } : out.viewport,rowsContent:out.content,rows:out.rows.map(box),note:null,said:null,says:blank,pin:null,
            close:fixed.find(b=>b.id==="close") ?? blank};
          if (!asks) d.rowsScroll = Math.max(0, Math.min(d.rowsScroll, out.content - out.viewport.h));
          shownTab = d.section;
        } else {
          const lay = (bring: boolean) => laySheet(view, d.section, { measure, width: opts.width ?? LOOK.sheet.wide, most: (w && d.writtenMost) || (opts.most ?? LOOK.sheet.tall.desk), title: view.title, tabsScroll: d.tabsScroll, bring, ...(w ? { writing: w } : {}), ...(now ? { says: now, ...(saysMore() ? { saysMore: true } : {}) } : {}) });
          const stood = shownTab === d.section && sheetLayout && !sheetLayout.workspace ? openTabStands(sheetLayout) : null;
          sheetLayout = lay(d.section !== shownTab);
          const stands = openTabStands(sheetLayout);
          if (stands && tabMovedAway(stood, stands)) sheetLayout = lay(true);
          const waits = JSON.stringify((section?.items ?? []).flatMap((i) => (i.now ? [i.id, i.now.is] : [])));
          if (waits !== waitsFor && d.section === shownTab && !nowPressed && Math.abs(sheetLayout.rowsContent - contentWas) > 1) hold.moved();
          if (waits !== waitsFor) nowPressed = false;
          waitsFor = waits;
          contentWas = sheetLayout.rowsContent;
          shownTab = d.section;
          d.tabsScroll = sheetLayout.tabsScroll;
          if (sheetLayout.writing) d.rowsScroll = sheetLayout.rowsContent - sheetLayout.rowsAt!.h;
          sheet.width = Math.round(sheetLayout.width * k);
          sheet.height = Math.round(sheetLayout.height * k);
          drawSheet(gs, view, sheetLayout, { scale: k, glass: opts.glass ?? 0.95, hot, hollow, rowsScroll: d.rowsScroll, ...(w ? { writing: w } : {}) });
        }
        opts.painted?.("sheet");
        drew = true;
      }
      const barSig = JSON.stringify([view.theme, view.looks, view.hotbar, view.pins, d.section, barHot, barHollow]);
      if (barSig !== barDrawn) {
        barDrawn = barSig;
        barLayout = layBar(view, { measure });
        bar.width = Math.max(1, Math.round(barLayout.width * k));
        bar.height = Math.max(1, Math.round(barLayout.height * k));
        drawBar(gb, view, barLayout, { scale: k, glass: opts.glass ?? 0.95, hot: barHot, hollow: barHollow, open: d.section });
        opts.painted?.("bar");
        drew = true;
      }
      return drew;
    },
    again() {
      sheetDrawn = "";
      barDrawn = "";
    },
    openOn(section) {
      d.section = section;
      d.rowsScroll = d.tabsScroll = 0;
      shownTab = "";
    },
    sheetAt(x, y) {
      const L = sheetLayout;
      if (!L) return null;
      const within = (b: MenuBox, dx = 0, dy = 0) => x >= b.x - dx && x < b.x - dx + b.w && y >= b.y - dy && y < b.y - dy + b.h;
      for (const side of ["left", "right"] as const) {
        const M = LOOK.tabs.more;
        if (L.more[side] && y < (L.tabs[0]?.y ?? 0) + (L.tabs[0]?.h ?? 0) && (side === "left" ? x < 1 + M.width : x >= L.width - 1 - M.width)) return `tabs-${side}`;
      }
      const band = tabsBand(L);
      for (const t of L.tabs) if (within(t, L.tabsScroll) && (L.local || wholeTabShown(t, L.tabsScroll, band))) return t.id;
      if (L.rowsAt && y >= L.rowsAt.y + 1 && y < L.rowsAt.y + L.rowsAt.h) {
        const scroll = Math.max(0, Math.min(d.rowsScroll, L.rowsContent - L.rowsAt.h));
        for (const b of L.rows) if (takesPress(b) && within(b, 0, scroll)) return b.id;
        return null;
      }
      for (const b of [L.pin, L.close]) if (b && within(b)) return b.id;
      // A said line with the rest behind More: the strip is More.
      if (L.says.id === "says-more" && within(L.says)) return L.says.id;
      return null;
    },
    get held() {
      return hold.held;
    },
    pressedNow() {
      nowPressed = true;
    },
    barAt(x, y) {
      for (const key of barLayout?.keys ?? []) if (x >= key.x && x < key.x + key.w && y >= key.y - 6 && y < key.y + key.h) return key.id;
      return null;
    },
  };
  return d;
}

// ------------------------------------------------------------------------------ words asked for without a menu

/** A field and its keys on a sheet of their own, for a scene that asks for words with no menu up: the menu's look. */
export interface AskLayout {
  width: number;
  height: number;
  /** The lines over the field; none where it is short enough to stand beside the small keys, as a menu's field has it. */
  title: string[];
  label: string;
  writing: WritingPlaces;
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

/** The field a page asks words for (`MenuDrawing.asked`): its row's id, and its box's. */
const ASKED_ID = "nswp-asked";
export const ASKED_BOX = `act:${ASKED_ID}`;
/**
 * How wide the field and its keys are laid out over the foot of a page's own panel, in the flat menu's pixels. A panel 1120 units
 * wide is 39.5 cm on the arm: a key there is 4.1° across and 2.5° tall from 45 cm, and as much as can be stays free above.
 */
const ASK_ACROSS = 790;
const layAsks = (view: UiView, panel: { width: number; height: number }, title: string, writing: Writing, measure: Measure): NonNullable<SheetLayout["asks"]> => {
  const L = layAsk(view, { measure, width: ASK_ACROSS, title, writing });
  const by = Math.min(panel.width / ASK_ACROSS, panel.height / L.height);
  return { y: Math.floor(panel.height - L.height * by), by, L };
};
/** Where that field and its keys are, in the panel's own units. */
const placesOn = ({ y, by, L: { writing: w } }: NonNullable<SheetLayout["asks"]>): WritingPlaces => {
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

/** How round a key is with this menu's look, in the flat menu's pixels. */
export const keyRound = (view: UiView): number => (useSkin(view, "console"), LOOK.keys.corners * skinNow.roundness);

// ----------------------------------------------------------------------------------- chat, posts and letters

/** Which side of the panel is up: what the room writes, the visitor's own posts, or a private conversation. */
export type ChatSide = "room" | "feed" | "letters";

/** The flat menu's panel at the side (ui/hud.ts, `.chat`): its measures, from its styles. */
export const CHAT_LOOK = { width: 340, header: { pad: [9, 8, 8, 14], tab: 30, gap: 8 }, list: { pad: [10, 14], gap: 7 }, form: { pad: 8, gap: 6, box: 16 * 1.35 + 16 + 2 }, corners: [14, 6, 6, 14], edge: 2 } as const;

export interface ChatLayout {
  width: number;
  height: number;
  side: ChatSide;
  /** The sides there are, as tabs, where more than one is there; else the one side's name. */
  tabs: MenuBox[];
  title: string;
  close: MenuBox;
  /**
   * The box to write in and its button, pressed together: the kit's keyboard asks for the words. Where a
   * conversation has a suggestion, the box shows it faded and the button is "Send it" (`chat-suggestion`), which
   * sends it with one press; the box still asks for other words.
   */
  write: MenuBox;
  /** Display copy fitted to the field. Keep the complete recipient prompt on the control. */
  writeLabel: string;
  send: MenuBox;
  /** The box shows a suggestion, not what to write. */
  suggested: boolean;
  /** Words over the list (the feed's and a conversation's own), and what was last said about sending. */
  lead: string[];
  said: string[];
  /**
   * The lines that fit, newest at the foot (the feed's newest at the top, under where to write). A room's line with a
   * link in it has `parts` too: each of its rows in runs, a link's run naming its place in `links`.
   */
  lines: { y: number; who: string; text: string[]; parts?: { text: string; link?: number }[][]; small: string; mine: boolean; note: boolean; color: string; faint: boolean }[];
  /** Each run of a link that is drawn, where a press on it lands, and where it leads: pressed, `chat-link:<n>`. */
  links: { box: MenuBox; url: string }[];
  /** Nothing written yet: what it says instead. */
  empty: string[];
  /** Being written in: the keys at the foot, and the two small buttons over the box. */
  writing?: WritingPlaces;
}

const ago = (at: number): string => {
  // Feed posts and private letters both carry Unix seconds.
  if (!Number.isFinite(at) || at <= 0) return "";
  const s = Math.max(0, Date.now() / 1000 - at);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
};

/**
 * A line with links in it, broken into rows as `wrapWords` breaks one, in runs: plain words, or a link (`link`, its
 * place in `urls`). An address too long for a row of its own is broken where it must be, each piece still the link.
 */
function wrapRuns(m: Measure, text: string, f: string, first: number, width: number, urls: string[]): { text: string; link?: number }[][] {
  type Run = { text: string; link?: number };
  const words: Run[][] = [[]];
  for (const p of chatParts(text)) {
    const link = p.link !== undefined ? urls.push(p.link) - 1 : undefined;
    p.text.split(/( +)/).forEach((bit, i) => {
      if (i % 2) words.push([]);
      else if (bit) words.at(-1)!.push(link !== undefined ? { text: bit, link } : { text: bit });
    });
  }
  const rows: Run[][] = [];
  let row: Run[] = [];
  const said = (runs: Run[]) => runs.map((r) => r.text).join("");
  const room = () => (rows.length ? width : first);
  for (const word of words.filter((w) => w.length)) {
    const tried = row.length ? [...row, { text: " " }, ...word] : word;
    if (m(said(tried), f) <= room() + 0.01) row = tried;
    else {
      if (row.length) rows.push(row);
      row = [];
      if (m(said(word), f) <= room() + 0.01) row = [...word];
      else
        for (const run of word)
          for (const ch of [...run.text]) {
            const last = row.at(-1);
            const next = last && last.link === run.link ? [...row.slice(0, -1), { ...last, text: last.text + ch }] : [...row, { ...run, text: ch }];
            if (row.length && m(said(next), f) > room() + 0.01) {
              rows.push(row);
              row = [{ ...run, text: ch }];
            } else row = next;
          }
    }
  }
  if (row.length || !rows.length) rows.push(row);
  return rows;
}

/** Which sides are there now, in the flat panel's order. */
export function chatSides(view: UiView): ChatSide[] {
  return (["room", "letters", "feed"] as const).filter((s) => (s === "room" ? view.chat.ready : s === "feed" ? view.feed.ready : view.letters.ready));
}

/** The panel laid out for one side, `height` tall, as the flat one is at the side of a screen. */
export function layChat(view: UiView, side: ChatSide, o: { measure: Measure; height: number; width?: number; writing?: Writing }): ChatLayout {
  useSkin(view, "panels");
  const scale = (view.theme.scale || 1) * skinNow.size;
  const m = o.measure;
  const C = CHAT_LOOK;
  const width = o.width ?? C.width;
  const H = C.header;
  const headH = H.pad[0] + H.tab + H.pad[2] + 1;
  const sides = chatSides(view);
  const tabs: MenuBox[] = [];
  const bold = font(scale, 1, 650);
  const names: Record<ChatSide, string> = { room: view.chat.unread && side !== "room" ? `Room chat: ${view.chat.unread} new` : "Room chat", letters: view.letters.title, feed: "My public feed" };
  let tx = 1 + H.pad[3];
  const close = { id: "chat-close", kind: "close", x: width - 2 - H.pad[1] - 30, y: H.pad[0], w: 30, h: 30 };
  // Bound both the painted text and the hit boxes. A long private thread title
  // must never steal the public feed tab, Close, or Send. Keep full labels in the model.
  const fitted = (words: string, f: string, room: number): string => {
    if (m(words,f) <= room) return words;
    const chars = [...words];
    let lo = 0, hi = chars.length;
    while (lo < hi) {
      const n = Math.ceil((lo+hi)/2);
      if (m(chars.slice(0,n).join("")+"…",f) <= room) lo=n;
      else hi=n-1;
    }
    return chars.slice(0,lo).join("").trimEnd()+"…";
  };
  const title = fitted(side === "feed" ? view.feed.title : side === "letters" ? view.letters.title : view.chat.title,
    bold,close.x-tx-4);
  if (sides.length > 1) {
    // Share the spare width after reserving space for the shorter tabs.
    const widths = sides.map(s => 20 + m(names[s],bold));
    let room = close.x - tx - 4*sides.length;
    const shortest = widths.map((_,i)=>i).sort((a,b)=>widths[a]-widths[b]);
    shortest.forEach((i,n)=>{
      widths[i] = Math.min(widths[i],room/(sides.length-n));
      room -= widths[i];
    });
    sides.forEach((s,i)=>{
      const w = widths[i];
      tabs.push({ id: `chat-tab:${s}`, kind: "tab", x: tx, y: H.pad[0], w, h: H.tab, lines: [fitted(names[s],bold,w-20)] });
      tx += w + 4;
    });
  }
  const inner = width - 2 - 2 * C.list.pad[1];
  const small = font(scale, 0.9);
  const lead = side !== "room" ? wrapWords(m, side === "feed" ? view.feed.lead : view.letters.lead, small, width - 2 - 28) .filter(Boolean) : [];
  const saidText = side === "feed" ? view.feed.said : side === "letters" ? view.letters.said : "";
  const said = saidText ? wrapWords(m, saidText, small, width - 2 - 24) : [];
  const leadH = lead.length ? 8 + lead.length * 0.9 * S * scale * LH : 0;
  const saidH = said.length ? said.length * 0.9 * S * scale * LH + 8 : 0;
  // Written in: the box across the whole panel with its two small buttons over it, and the keys under it.
  const typed = o.writing ? writingBox(m, scale, width - 2 - 2 * C.form.pad, o.writing) : null;
  const keysH = o.writing ? layKeys(width, 0, o.writing).height : 0;
  const formH = 2 * C.form.pad + (typed ? LOOK.writing.head + LOOK.writing.gap + typed.h : C.form.box) + 1;
  // Where to write: at the foot for the room and a conversation, at the top for the feed, as the flat panel has it.
  const feed = side === "feed";
  const suggestion = side === "letters" ? view.letters.suggestion : "";
  const sendWords = feed ? "Send out a post" : suggestion ? "Send it" : "Send";
  const sendW = 26 + m(sendWords, font(scale, 1, feed ? 650 : 500)) + 2;
  const formY = feed && !typed ? headH + leadH : o.height - 1 - formH - keysH;
  const writeW = width - 2 - 2 * C.form.pad - C.form.gap - sendW;
  const placeholder = feed ? "Write a post" : suggestion ? suggestion.replace(/\s+/g, " ") :
    side === "letters" ? `Write to ${view.letters.with}, privately` : "Write to the room";
  const writeLabel = fitted(placeholder,font(scale, 16 / (S * scale) * scale),writeW-22);
  const write = { id: "chat-write", kind: "field", x: 1 + C.form.pad, y: formY + 1 + C.form.pad, w: writeW, h: C.form.box,
    lines: [suggestion ? writeLabel : placeholder] };
  const send = { id: suggestion ? "chat-suggestion" : "chat-write", kind: "row", x: write.x + write.w + C.form.gap, y: write.y, w: sendW, h: C.form.box, lines: [sendWords] };
  // The list: as many of the newest as fit.
  const listTop = feed ? formY + formH + saidH : headH + leadH;
  const listBottom = feed ? o.height - 1 : formY - saidH;
  const LHpx = S * scale * LH;
  const raw = side === "room"
    ? view.chat.lines.map((l) => ({ who: l.note ? "" : l.who, text: l.text, small: "", mine: l.mine, note: l.note, color: l.color, faint: false }))
    : side === "feed"
      ? [...view.feed.posts].map((p) => ({ who: "", text: p.text, small: p.state === "sending" ? "Sending…" : p.state === "failed" ? "Not sent" : p.state === "removing" ? "Taking it back…" : ago(p.at), mine: true, note: false, color: "", faint: p.state !== "out" }))
      : view.letters.lines.map((l) => ({ who: l.mine ? "" : l.who, text: l.text, small: l.state === "sending" ? "Sending…" : l.state === "failed" ? "Not sent" : ago(l.at), mine: l.mine, note: false, color: "", faint: l.state === "sending" }));
  const urls: string[] = [];
  const laid = raw.map((r) => {
    const f = r.note ? font(scale, 0.93) : font(scale);
    const nameW = r.who ? m(r.who, bold) + 0.45 * S * scale : 0;
    // A room's line with a link in it: laid in runs, so the link is drawn and pressed where it is.
    if (side === "room" && !r.note && chatParts(r.text).some((p) => p.link)) {
      const parts = wrapRuns(m, r.text, f, inner - nameW, inner, urls);
      const text = parts.map((row) => row.map((run) => run.text).join(""));
      const h = text.length * LHpx + (r.small ? 3 + 0.86 * S * scale * LH : 0);
      return { ...r, text, parts, h };
    }
    // The name runs into the words, as inline text does: the first line is shorter by it.
    const words = wrapWords(m, `${" ".repeat(0)}${r.text}`, f, inner - nameW);
    const rest = words.length > 1 ? wrapWords(m, words.slice(1).join(" "), f, inner) : [];
    const text = words.length ? [words[0]!, ...rest] : [""];
    const h = text.length * (r.note ? 0.93 : 1) * LHpx + (r.small ? 3 + 0.86 * S * scale * LH : 0) + (feed ? 20 : 0);
    return { ...r, text, h };
  });
  const lines: ChatLayout["lines"] = [];
  const gap = feed ? 0 : C.list.gap;
  if (feed) {
    let y = listTop + 1;
    for (const l of [...laid].reverse()) {
      if (y + l.h > listBottom) break;
      lines.push({ ...l, y: y + 10 });
      y += l.h + gap;
    }
  } else {
    let y = listBottom - C.list.pad[0];
    for (const l of [...laid].reverse()) {
      if (y - l.h < listTop + C.list.pad[0]) break;
      y -= l.h;
      lines.unshift({ ...l, y });
      y -= gap;
    }
  }
  // Where each link's runs are drawn, now the lines have their places: pressable where the page has a way through.
  const links: ChatLayout["links"] = [];
  if (view.chat.follows)
    for (const l of lines) {
      if (!l.parts) continue;
      const f = font(scale);
      l.parts.forEach((row, i) => {
        let x = 1 + C.list.pad[1] + (i === 0 && l.who ? m(l.who, bold) + 0.45 * S * scale : 0);
        for (const run of row) {
          const w = m(run.text, f);
          if (run.link !== undefined) links.push({ box: { id: `chat-link:${links.length}`, kind: "row", x, y: l.y + i * LHpx, w, h: LHpx }, url: urls[run.link]! });
          x += w;
        }
      });
    }
  const emptyWords = side === "room" ? "Nobody has written anything yet. What is written here goes to the people in this room, and is kept nowhere." : side === "feed" ? (view.feed.loading ? "Finding your posts." : "You haven't sent out a post yet.") : "Nothing written yet.";
  const empty = raw.length ? [] : wrapWords(m, emptyWords, font(scale), width - 2 - 28);
  const across = width - 2 - 2 * C.form.pad;
  const writing = o.writing ? writingPlaces(m, scale, layKeys(width, o.height - 1 - keysH, o.writing).keys, { x: write.x, y: write.y, w: across, h: LOOK.writing.head + LOOK.writing.gap + typed!.h }, write.x, write.y, across, o.writing) : undefined;
  return { ...(writing ? { writing } : {}), width, height: o.height, side, tabs, title, close, write, writeLabel, send, suggested: !!suggestion, lead, said, lines, links, empty };
}

/** Paint a laid-out panel onto `g`, at `o.scale`. */
export function drawChat(g: G, view: UiView, L: ChatLayout, o: DrawOptions): void {
  const C0 = useSkin(view, "panels");
  const k = o.scale;
  const scale = (view.theme.scale || 1) * skinNow.size;
  const A = rgb(C0.accent);
  const I = rgb(C0.ink);
  const Gl = rgb(C0.glass);
  const acc = (a: number) => `rgba(${A}, ${a})`;
  const ink = (a: number) => `rgba(${I}, ${a})`;
  const C = CHAT_LOOK;
  const box = (x: number, y: number, w: number, h: number, r: readonly number[] | number) => {
    g.beginPath();
    g.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, corners(r));
  };
  const text = (words: string, x: number, y: number, f: string, color: string) => {
    g.font = f;
    g.fillStyle = color;
    g.textBaseline = "top";
    g.fillText(words, x, y);
  };
  const LHpx = S * scale * LH;
  g.setTransform(k, 0, 0, k, -(o.part?.x ?? 0) * k, -(o.part?.y ?? 0) * k);
  g.clearRect(0, 0, L.width, L.height);
  // Written in, it is a sheet of the menu's like any other: the same corners, and no edge in the menu's colour.
  box(0, 0, L.width, L.height, o.writing ? LOOK.sheet.corners : C.corners);
  g.fillStyle = `rgba(${Gl}, ${groundOf(o)})`;
  g.fill();
  g.lineWidth = 1;
  g.strokeStyle = acc(LOOK.glass.edge);
  g.stroke();
  g.fillStyle = acc(o.writing ? 0 : 1);
  g.fillRect(L.width - C.edge, C.corners[1], C.edge, L.height - C.corners[1] - C.corners[2]);
  // The header: the sides as tabs, or the one side's name; and the press that puts it away.
  const H = C.header;
  const headH = H.pad[0] + H.tab + H.pad[2];
  const bold = font(scale, 1, 650);
  if (L.tabs.length) {
    for (const t of L.tabs) {
      const on = t.id === `chat-tab:${L.side}`;
      if (o.hot === t.id) lightAimed(g, box, ink, t, [8, 8, 0, 0]);
      if (on) {
        g.fillStyle = acc(1);
        g.fillRect(t.x, t.y + t.h - 2, t.w, 2);
      }
      g.textBaseline = "middle";
      g.font = bold;
      g.fillStyle = on ? ink(1) : ink(0.75);
      g.fillText(t.lines?.[0] ?? "", t.x + 10, t.y + t.h / 2);
    }
  } else {
    g.textBaseline = "middle";
    g.font = bold;
    g.fillStyle = ink(1);
    g.fillText(L.title, 1 + H.pad[3], H.pad[0] + H.tab / 2);
  }
  if (o.hot === L.close.id) lightAimed(g, box, ink, L.close, 8);
  iconAt(g, "close", L.close.x + (30 - 1.2 * S * scale) / 2, L.close.y + (30 - 1.2 * S * scale) / 2, 1.2 * S * scale, o.hot === L.close.id ? ink(1) : ink(0.7));
  g.fillStyle = acc(LOOK.rows.line);
  g.fillRect(1, headH, L.width - 2, 1);
  const small = font(scale, 0.9);
  L.lead.forEach((line, i) => text(line, 1 + 14, headH + 1 + 8 + i * 0.9 * LHpx, small, ink(0.7)));
  // Where to write: pressed, the kit's keyboard asks for the words.
  if (L.writing && o.writing) {
    const middle = (words: string, x: number, y: number, f: string, color: string, mid = true) => {
      g.font = f;
      g.fillStyle = color;
      g.textBaseline = mid ? "middle" : "top";
      g.fillText(words, x, y);
    };
    const glass = (a: number) => `rgba(${Gl}, ${a})`;
    const p: Paint = { acc, ink, glass, warn: acc, box, textAt: middle, scale };
    drawWriting(g, L.write.lines?.[0] ?? "", o.writing, p, L.write.x, L.write.y, L.width - 2 - 2 * C.form.pad);
    drawKeys(g, L.writing, o, p, L.width);
  } else {
  box(L.write.x, L.write.y, L.write.w, L.write.h, 9);
  g.fillStyle = ink(0.07);
  g.fill();
  g.strokeStyle = ink(0.22);
  g.stroke();
  if (o.hot === L.write.id) lightAimed(g, box, ink, L.write, 9);
  g.textBaseline = "middle";
  g.font = font(scale, 16 / (S * scale) * scale);
  g.fillStyle = ink(0.5);
  g.fillText(L.writeLabel, L.write.x + 11, L.write.y + L.write.h / 2, L.write.w - 22);
  box(L.send.x, L.send.y, L.send.w, L.send.h, 9);
  g.fillStyle = acc(0.18);
  g.fill();
  g.strokeStyle = acc(0.7);
  g.stroke();
  if (o.hot === L.send.id) lightAimed(g, box, ink, L.send, 9);
  g.font = font(scale, 1, L.side === "feed" ? 650 : 500);
  g.fillStyle = ink(1);
  g.fillText(L.send.lines?.[0] ?? "", L.send.x + 13, L.send.y + L.send.h / 2);
  }
  const formTop = L.write.y - 1 - C.form.pad;
  g.fillStyle = acc(LOOK.rows.line);
  if (L.side === "feed") g.fillRect(1, L.write.y + L.write.h + C.form.pad, L.width - 2, 1);
  else g.fillRect(1, formTop, L.width - 2, 1);
  const saidTop = L.side === "feed" ? L.write.y + L.write.h + C.form.pad + 1 : formTop - L.said.length * 0.9 * LHpx - 8;
  L.said.forEach((line, i) => text(line, 1 + 12, saidTop + i * 0.9 * LHpx, small, ink(0.7)));
  // The lines.
  const x0 = 1 + C.list.pad[1];
  for (const l of L.lines) {
    g.globalAlpha = l.faint ? 0.65 : 1;
    let y = l.y;
    l.text.forEach((line, i) => {
      let x = x0;
      if (i === 0 && l.who) {
        g.font = bold;
        g.fillStyle = l.mine ? ink(0.62) : l.color || acc(1);
        g.textBaseline = "top";
        g.fillText(l.who, x, y);
        x += g.measureText(l.who).width + 0.45 * S * scale;
      }
      const runs = l.parts?.[i];
      if (runs) {
        // A link in its own colour, underlined, and lit where it is pointed at: the whole address, as written.
        g.font = font(scale);
        for (const run of runs) {
          const w = g.measureText(run.text).width;
          if (run.link !== undefined) {
            const hot = L.links.some((k) => k.box.id === o.hot && Math.abs(k.box.x - x) < 0.5 && Math.abs(k.box.y - y) < 0.5);
            if (hot) {
              box(x - 2, y - 1, w + 4, LHpx, 4);
              g.fillStyle = acc(0.18);
              g.fill();
            }
            text(run.text, x, y, font(scale), acc(1));
            g.fillStyle = acc(0.8);
            g.fillRect(x, y + S * scale * 1.12, w, 1);
          } else text(run.text, x, y, font(scale), ink(1));
          x += w;
        }
      } else text(line, x, y, l.note ? font(scale, 0.93) : font(scale), l.note ? ink(0.6) : ink(1));
      y += (l.note ? 0.93 : 1) * LHpx;
    });
    if (l.small) text(l.small, x0, y + 3, font(scale, 0.86), ink(0.55));
    g.globalAlpha = 1;
    if (L.side === "feed") {
      g.fillStyle = ink(0.12);
      g.fillRect(x0, l.y + (l.text.length * LHpx + (l.small ? 3 + 0.86 * LHpx : 0)) + 10, L.width - 2 - 2 * C.list.pad[1], 1);
    }
  }
  if (L.empty.length) {
    const top = L.side === "feed" ? L.write.y + L.write.h + C.form.pad + 14 : headH + 1 + 14 + L.lead.length * 0.9 * LHpx;
    L.empty.forEach((line, i) => text(line, 1 + 14, top + i * LHpx, font(scale), ink(0.7)));
  }
}

/** Where a song's bar runs along its row, in the same pixels: where a press along it lands. */
export function sliderTrack(b: Pick<MenuBox, "x" | "w">, words: string, measure: Measure, scale: number): { left: number; wide: number } {
  const D = LOOK.slide;
  const tw = measure(words, font(scale, D.time, 400, true));
  return { left: b.x + 1 + D.pad[1], wide: b.w - 2 - 2 * D.pad[1] - tw - D.gap[1] };
}

/** What a press on it does, for a trigger held while its words change (menu-aim.ts, `up`): a button's own words, or its row's. */
const meansOf = (b: MenuBox): { means?: string } => {
  const words = b.kind === "nowkey" ? b.lines?.[0] : b.item?.label;
  return words ? { means: pressMeans(words) } : {};
};

/**
 * Everything on the sheet that can be pressed as it is slid now, where `sheetAt` finds it: for a hand pointing beside
 * one, and the way to it (menu-aim.ts). Something new to press belongs here as well as in `sheetAt`; menu-aim.test.ts
 * goes over the whole sheet and fails where the two differ.
 */
export function sheetPresses(L: SheetLayout, rowsScroll: number): PressBox[] {
  const out: PressBox[] = [];
  // On a sheet a page draws itself, a button may have no row behind it: it is careful until it says it isn't (BitAgents'
  // "Allow" runs a command on somebody's computer). The tabs, Close and the pin are the menu's own.
  const plain = (id: string) => ["close", "pin", "tabs-left", "tabs-right"].includes(id) || id.startsWith("tab:");
  const careful = (b: MenuBox) => b.careful ?? (b.item ? carefulRow(b.item) : !!L.workspace && !plain(b.id));
  const add = (b: MenuBox | null) => {
    if (b && b.w > 0 && b.h > 0) out.push({ id: b.id, x: b.x, y: b.y, w: b.w, h: b.h, ...(careful(b) ? { careful: true } : {}), ...(b.off ? { off: true } : {}), ...meansOf(b) });
  };
  for (const t of L.tabs) add(L.local ? { ...t, x: t.x - L.tabsScroll } : boxAt(L, t.id, rowsScroll));
  for (const id of ["tabs-left", "tabs-right"]) add(boxAt(L, id, rowsScroll));
  if (L.rowsAt) {
    const [top, foot] = [L.rowsAt.y + 1, L.rowsAt.y + L.rowsAt.h];
    const scroll = Math.max(0, Math.min(rowsScroll, L.rowsContent - L.rowsAt.h));
    for (const b of L.rows) {
      if (!takesPress(b)) continue;
      // Only what of it is in the list's window.
      const y = Math.max(top, b.y - scroll);
      const h = Math.min(foot, b.y - scroll + b.h) - y;
      if (h > 0) add({ ...b, y, h });
    }
  }
  add(L.pin);
  add(L.close);
  if (L.says.id === "says-more") add(L.says);
  return out;
}

/** The same for the bar: a key takes a press a little above it too, as `barAt` does. */
export const barPresses = (B: { keys: MenuBox[] }): PressBox[] => B.keys.map((k) => ({ id: k.id, x: k.x, y: k.y - 6, w: k.w, h: k.h + 6, ...(carefulRow(k.item) ? { careful: true } : {}), ...meansOf(k) }));

/**
 * And for the panel of chat, posts and letters. Its suggestion is sent with one press, and a link somebody wrote leads away:
 * only a press on them is one. With no suggestion its Send only asks the keyboard for the words, as the box beside it does.
 */
export const chatPresses = (L: ChatLayout): PressBox[] => {
  const links = L.links.map((k) => k.box);
  return [...L.tabs, L.close, L.write, L.send, ...links].map((b) => ({ id: b.id, x: b.x, y: b.y, w: b.w, h: b.h, ...(b.id === "chat-suggestion" || links.includes(b) ? { careful: true } : {}) }));
};

/** What is at a point of the panel: a tab, the press that puts it away, where to write, or a link in a line. */
export function chatAt(L: ChatLayout, x: number, y: number): string | null {
  for (const b of [...L.tabs, L.close, L.write, L.send, ...L.links.map((k) => k.box)]) if (x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h) return b.id;
  return null;
}
