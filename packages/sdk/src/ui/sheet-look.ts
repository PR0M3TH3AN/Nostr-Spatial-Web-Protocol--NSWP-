/**
 * The menu's look in numbers: its sheet, its rows and its bar, read by both of the menu's drawings. The flat menu's
 * styles are written from these (ui/hud.ts), and the headset draws the same menu on a canvas from them
 * (menu-drawing.ts). A measure changed here is changed in both, so the two can't drift apart as the headset's console
 * once did from the flat menu (docs/plans/headset-menu.md, "How the two are kept the same").
 *
 * Lengths are CSS pixels at the visitor's own text size of 1. Sizes of words are in the menu's ems (`text.size`).
 * Alphas are of the theme's colours: accent, ink, glass, warn. `trials/headset-menu-same.mjs` holds the two drawings
 * to each other, tab by tab, within 2 px.
 */
export const SHEET_LOOK = {
  /** The menu's words: 13 px, 1.35 lines apart. An icon is 1.55 times the words, drawn with lines 1.6 wide (of 24). */
  text: { size: 13, line: 1.35, icon: 1.55, iconLine: 1.6, family: 'ui-sans-serif, system-ui, "Segoe UI", Roboto, "Helvetica Neue", sans-serif', mono: 'ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace' },
  /** Glass: its fill and its edge. */
  glass: { fill: 0.7, edge: 0.34 },
  /**
   * The sheet. At a desk (`desk`, at least that wide and high) it is `wide` across, in two columns; else `narrow`,
   * in one. It is at most `tall` high, or that share of the screen. Its top edge is lit by a line, glowing.
   */
  sheet: { wide: 780, narrow: 480, desk: { width: 900, height: 560 }, side: 20, deskSide: 40, tall: { desk: 780, deskShare: 74, narrow: 640, narrowShare: 70 }, corners: [22, 22, 12, 12], top: { line: 2, glow: 16 } },
  /** The strip of tabs: its room, and each tab. A tab brought into sight is kept `clear` of the arrows at the ends. */
  tabs: { pad: [12, 12, 0], gap: 4, clear: 46, more: { width: 40, inset: 9, fade: 45 }, tab: { pad: [9, 13, 8], gap: 7, corners: 14, under: 2, ink: 0.72, on: 0.1 } },
  /** The list of rows under the strip: its gap, its room, and the line over it. */
  /** The list of rows; where more of it is above or below what shows, that edge fades into the glass over `fade`. */
  rows: { gap: 6, pad: 12, line: 0.22, fade: 28 },
  /**
   * What a hand points at in a headset, whatever it is (a tab, a row, a key): a light in the colour of the words, round
   * it and over it, as the pointer's own dot is. Never in the accent, which says what is open or on.
   */
  aimed: { fill: 0.2, edge: 0.95, line: 2 },
  /** A row to press. */
  row: { height: 46, pad: [8, 12], corners: 10, gap: 12, edge: 0.12, fill: 0.03, hoverFill: 0.13, hoverEdge: 0.7, onEdge: 0.8, primaryFill: 0.26, primaryEdge: 0.85, primaryWeight: 650, state: 0.86, stateInk: 0.6, detail: 0.82, detailAt: 2, detailInk: 0.68 },
  /**
   * A row that waits, or says what came of it (row-now.ts): its words closer to its edges, so that two lines and two
   * buttons fit the height the row had. The buttons go under the words where less than `words` is left for those.
   */
  now: { pad: 5, words: 140, weight: 650, line: 0.45, done: "#4fd18b", unknown: "#ffb454", off: 0.4, button: { height: 32, padX: 10, gap: 6, under: 6, corners: 9 } },
  /** A line to read. */
  line: { pad: [4, 12], gap: 12, dim: 0.55, iconDim: 0.55, iconAt: 1 },
  /** The bar under a line that says how far something is: `gap` under its words, `bar` high, its unlit part in `track` of the ink. */
  far: { gap: 6, bar: 4, track: 0.2, dash: [8, 8], still: 0.7 },
  /** A row typed into: a box and its button, and a line under them. */
  field: { pad: [8, 12], gap: [6, 8], box: 40, boxPad: [6, 10], boxCorners: 8, boxEdge: 0.25, boxGlass: 0.6, buttonPad: [6, 14], to: 0.86, toInk: 0.6 },
  /**
   * A field while it is written in, in a headset: what it is for and two small buttons over it (`head`), then its box
   * across the whole row, its words `text` large, `most` lines of them.
   */
  writing: { head: 30, gap: 6, says: 0.8, text: 1.4, pad: [9, 12], most: 4, button: { height: 28, padX: 11, corners: 8, text: 0.93 } },
  /** The keys under it, on the same sheet: eleven across, each a row to press; `letter` for a single letter or sign. */
  keys: { pad: [10, 10, 12], gap: 5, across: 11, height: 40, corners: 9, letter: 1.5, word: 1, second: 0.86 },
  /** A song's bar: its words, the bar, and where it is. */
  slide: { pad: [8, 12], gap: [4, 12], bar: 28, time: 0.86, timeInk: 0.7, onEdge: 0.5 },
  /** A row that takes a file, and the line under it. */
  takes: { gap: 4, to: 0.86, toInk: 0.6 },
  /** Choices of colour: small doorways in a row. */
  swatches: { gap: [6, 4], pad: [4, 2, 8] },
  swatch: { width: 66, gap: 6, text: 0.86, ink: 0.8, arch: [38, 44], corners: [19, 5], sill: [46, 2], sillAt: -3, sillInk: 0.25 },
  /** Things with pictures, side by side: each at least `min` wide at a desk, `narrowMin` on a phone. */
  tiles: { min: 112, narrowMin: 104, gap: 8, pad: [2, 0, 4] },
  tile: { pad: [8, 6, 9], gap: 4, corners: [14, 8], text: 0.9, line: 1.2, ink: 0.85, glow: 0.13, letter: 1.9, mark: { size: 24, inset: 6, corners: 8, icon: 15, glass: 0.85, edge: 0.55 } },
  /** A card at the head of a tab: who, or what, it is about. */
  card: { pad: 12, corners: [16, 8], face: 56, gap: [3, 12], edge: 0.45, fill: 0.07, title: 1.15, tag: 0.76, keyline: 0.9, quote: 7, thing: 200 },
  /** A world's own part of a tab, under its name. */
  from: { top: 6, padX: 12, text: 0.82, ink: 0.55 },
  /** A tab's note. */
  note: { pad: [4, 12, 0, 12], inset: 12, text: 0.95, edge: 0.6, ink: 0.78 },
  /** The strip a said line has in the sheet, above its foot: `before`, one line high and `pad` more, then `after`. */
  says: { before: 6, pad: 18, after: 8 },
  /** The foot: keep this tab on the bar, and Close. */
  foot: { pad: [0, 12, 12], gap: 10, pin: { pad: [7, 12], corners: 10, text: 0.93, icon: 16, gap: 7, edge: 0.22, ink: 0.82 }, close: { height: 38, padX: 14, corners: 10, edge: 0.22 } },
  /**
   * The clock (ui/clock.ts): a plate `gap` over the sheet, its right edge the sheet's, with the date and the time
   * `between` apart. A flat sheet gives it that room while `keeps` is left to it; with less, the clock stands in the
   * foot beside Close, its time at `inside`.
   */
  clock: { gap: 8, pad: [6, 14], corners: 14, between: 10, day: 1.08, dayInk: 0.72, time: 1.7, weight: 700, line: 1.25, keeps: 360, inside: 1.38 },
  /** The bar of things at hand: its keys, each a small doorway on a sill. */
  bar: { corners: [20, 10], pad: [12, 14, 8], gap: 10, more: 30, theirs: 0.2 },
  key: { width: 62, gap: 7, arch: [52, 54], corners: [26, 7], sill: [60, 2], sillAt: -4, name: 0.84, line: 1.2, ink: 0.82, fill: 0.08, edge: 0.42, sillInk: 0.28, hoverFill: 0.2, onFill: 0.26 },
} as const;

/** An alpha as the styles write it: ".7", not "0.7". */
export const alpha = (a: number): string => String(a).replace(/^0\./, ".");

/** Lengths as the styles write them, nought as "0": `[4, 12, 0]` is "4px 12px 0". */
export const lengths = (p: readonly number[]): string => p.map((n) => (n ? `${n}px` : "0")).join(" ");

/**
 * How far a key that is there but waiting is dimmed, arch, picture and words alike (a kept thing that can't be held
 * here; the room's keys while it is joined): at a desk (hud.ts) and on a headset's bar (menu-drawing.ts) the same.
 */
export const FAINT_KEY = 0.45;

/**
 * Whether a list scrolled `scroll` into `content`, in a room `room` high, has more of it above and below what shows:
 * the edge where it has fades (`SHEET_LOOK.rows.fade`), in both drawings, so a tab longer than the sheet is seen to
 * go on. Half a pixel either way is nothing more: a browser's scroll stops a fraction short.
 */
export const scrollMore = (scroll: number, room: number, content: number): { above: boolean; below: boolean } => {
  const most = Math.max(0, content - room);
  return { above: most > 0.5 && scroll > 0.5, below: most > 0.5 && scroll < most - 0.5 };
};
