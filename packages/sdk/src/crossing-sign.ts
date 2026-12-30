/**
 * The card among the stars between two worlds, in a headset (docs/wormhole-crossing.md): where a door leads, as they leave,
 * and where they are arriving. BitBrowser draws one of its own between the two pages (its docs/design.md, wolvic patch 0163).
 * To the visitor it is one card, so its place, width, ground and corners are the same on the whole way: under the far end,
 * which it never covers. With no three.js, so the room held on arriving (arrive.ts) draws it too.
 */
import type { Measure } from "./menu-drawing.js";
import { wrapWhole } from "./wrap-whole.js";

/**
 * In metres: how far ahead of the eyes it stands, how far below them its upper edge is (10 degrees), and how wide it is (18
 * degrees). The rest in the pixels of its picture, 1024 to its width. It is 0.36 m tall (`least`) whatever it says, its middle
 * 0.63 m below the eyes. The smallest words, 44 pixels tall, have capitals of half a degree: a line that doesn't fit at that
 * size goes onto another, and a card with more than it holds grows downwards, never wider.
 */
export const CROSSING_SIGN = {
  away: 2.5, below: 0.45, wide: 0.82,
  px: 1024, across: 916, pad: 54, under: 62, least: 450, most: 1100, title: [64, 56, 50], address: [56, 50, 44],
  ground: "#101e34", edge: "#6784a5", soft: "#b2c7df", corner: 66, line: 4,
} as const;

/** The words of the button that leads back to where they came from: whole in the headset's menu, short on the bar of a screen. */
export const HOME_ROW = { label: "Go home", short: "Home" } as const;
/** The sign over a place that can't be opened. `homeRow`: what that button is called where they are now, if there is one. */
export const unableToOpen = (homeRow?: string): string[] => ["Unable to open this place", "", homeRow ? `Press ${homeRow} on your menu` : "Use Back to return"];

export interface CrossingSignRow {
  text: string;
  px: number;
  bold: boolean;
  /** The world's own ink, or the softer one of an address and a note. */
  soft: boolean;
  /** The middle of the line, from the top. */
  y: number;
}

const fontOf = (px: number, bold: boolean) => `${bold ? "600 " : ""}${px}px ui-sans-serif, system-ui, "Segoe UI", Roboto, "Helvetica Neue", sans-serif`;

/**
 * Lay its words: where the door leads (`lines[0]`), its address (`lines[1]`) and a note (`lines[2]`), each on one line at the
 * largest size it fits, or whole on more lines at its smallest. `foot`: pixels kept free under them, from `end`. The note goes first where an
 * address takes all the room there is; past that the lines come closer together, every one of them still there.
 */
export function layCrossingSign(measure: Measure, lines: readonly string[], foot = 0): { rows: CrossingSignRow[]; tall: number; end: number } {
  const S = CROSSING_SIGN;
  const [title = "", address = "", note = ""] = lines;
  const rowsOf = (text: string, sizes: readonly number[], bold: boolean) => {
    if (!text) return [];
    const px = sizes.find((v) => measure(text, fontOf(v, bold)) <= S.across) ?? sizes[sizes.length - 1]!;
    return wrapWhole(measure, text, fontOf(px, bold), S.across).map((t) => ({ text: t, px, bold, soft: !bold }));
  };
  const room = S.most - S.pad - S.under - foot;
  const high = (rs: { px: number }[]) => rs.reduce((h, r) => h + r.px, 0);
  const own = [...rowsOf(title, S.title, true), ...rowsOf(address, S.address, false)];
  const all = [...own, ...rowsOf(note, S.address, false)];
  const rows = high(all) * 1.25 <= room ? all : own;
  const step = Math.min(1.25, room / Math.max(1, high(rows)));
  let y: number = S.pad;
  return {
    rows: rows.map((r) => {
      const at = y + (r.px * step) / 2;
      y += r.px * step;
      return { ...r, y: at };
    }),
    tall: Math.max(S.least, Math.min(S.most, Math.ceil(y + foot + S.under))),
    end: y,
  };
}

/** The card's ground, edge and round corners, over the whole of a canvas. */
export function crossingGround(g: CanvasRenderingContext2D, w: number, h: number): void {
  const S = CROSSING_SIGN;
  g.beginPath();
  g.roundRect(S.line / 2, S.line / 2, w - S.line, h - S.line, S.corner);
  g.fillStyle = S.ground;
  g.fill();
  g.lineWidth = S.line;
  g.strokeStyle = S.edge;
  g.stroke();
}

/** The card, drawn: its canvas, how tall it stands in metres, and where its words end, in pixels from its top. */
export function drawCrossingSign(lines: readonly string[], ink: string, foot = 0): { canvas: HTMLCanvasElement; tall: number; end: number } {
  const S = CROSSING_SIGN;
  const canvas = document.createElement("canvas");
  const g = canvas.getContext("2d");
  const measure: Measure = (t, f) => {
    if (!g) return 0;
    g.font = f;
    return g.measureText(t).width;
  };
  const { rows, tall, end } = layCrossingSign(measure, lines, foot);
  canvas.width = S.px;
  canvas.height = tall;
  if (g) {
    crossingGround(g, S.px, tall);
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (const r of rows) {
      g.font = fontOf(r.px, r.bold);
      g.fillStyle = r.soft ? S.soft : ink;
      g.fillText(r.text, S.px / 2, r.y);
    }
  }
  return { canvas, tall: (tall * S.wide) / S.px, end };
}
