/**
 * The card among the stars between two worlds, in a headset (docs/wormhole-crossing.md): where a door leads, as they leave,
 * and where they are arriving. BitBrowser draws one of its own between the two pages (its docs/design.md, wolvic patch 0163).
 * To the visitor it is one card, so its place, width, ground and corners are the same on the whole way: under the far end,
 * which it never covers. With no three.js, so the room held on arriving (arrive.ts) draws it too.
 */
import type { Measure } from "./menu-drawing.js";
import { wrapWhole } from "./wrap-whole.js";

/**
 * In metres: how far ahead of the eyes it stands, how far below them its upper edge is (9.5 degrees), and how wide it is (18
 * degrees). The rest in the pixels of its picture, 1024 to its width. The smallest words, 44 of them tall, have capitals of half
 * a degree: a line that doesn't fit at that size goes onto another, and the card grows downwards, never wider.
 */
export const CROSSING_SIGN = {
  away: 2.5, below: 0.418, wide: 0.792,
  px: 1024, across: 916, pad: 40, most: 1100, title: [64, 56, 50], address: [56, 50, 44], note: 44,
  ground: "#101e34", edge: "#6784a5", corner: 68, line: 5,
} as const;

export interface CrossingSignRow {
  text: string;
  px: number;
  bold: boolean;
  alpha: number;
  /** The middle of the line, from the top. */
  y: number;
}

const fontOf = (px: number, bold: boolean) => `${bold ? "600 " : ""}${px}px ui-sans-serif, system-ui, "Segoe UI", Roboto, "Helvetica Neue", sans-serif`;

/**
 * Lay its words: where the door leads (`lines[0]`), its address (`lines[1]`) and a note (`lines[2]`), each on one line at the
 * largest size it fits, or whole on more lines at its smallest. `foot`: pixels kept free under them. The note goes first where an
 * address takes all the room there is; past that the lines come closer together, every one of them still there.
 */
export function layCrossingSign(measure: Measure, lines: readonly string[], foot = 0): { rows: CrossingSignRow[]; tall: number } {
  const S = CROSSING_SIGN;
  const [title = "", address = "", note = ""] = lines;
  const rowsOf = (text: string, sizes: readonly number[], bold: boolean, alpha: number) => {
    if (!text) return [];
    const px = sizes.find((v) => measure(text, fontOf(v, bold)) <= S.across) ?? sizes[sizes.length - 1]!;
    return wrapWhole(measure, text, fontOf(px, bold), S.across).map((t) => ({ text: t, px, bold, alpha }));
  };
  const room = S.most - 2 * S.pad - foot;
  const high = (rs: { px: number }[]) => rs.reduce((h, r) => h + r.px, 0);
  const own = [...rowsOf(title, S.title, true, 1), ...rowsOf(address, S.address, false, 0.86)];
  const all = [...own, ...rowsOf(note, [S.note], false, 0.74)];
  const rows = high(all) * 1.25 <= room ? all : own;
  const step = Math.min(1.25, room / Math.max(1, high(rows)));
  let y: number = S.pad;
  return {
    rows: rows.map((r) => {
      const at = y + (r.px * step) / 2;
      y += r.px * step;
      return { ...r, y: at };
    }),
    tall: Math.min(S.most, Math.ceil(y + foot + S.pad)),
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

/** The card, drawn: its canvas, and how tall it stands in metres. */
export function drawCrossingSign(lines: readonly string[], ink: string, foot = 0): { canvas: HTMLCanvasElement; tall: number } {
  const S = CROSSING_SIGN;
  const canvas = document.createElement("canvas");
  const g = canvas.getContext("2d");
  const measure: Measure = (t, f) => {
    if (!g) return 0;
    g.font = f;
    return g.measureText(t).width;
  };
  const { rows, tall } = layCrossingSign(measure, lines, foot);
  canvas.width = S.px;
  canvas.height = tall;
  if (g) {
    crossingGround(g, S.px, tall);
    g.fillStyle = ink;
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (const r of rows) {
      g.font = fontOf(r.px, r.bold);
      g.globalAlpha = r.alpha;
      g.fillText(r.text, S.px / 2, r.y);
    }
  }
  return { canvas, tall: (tall * S.wide) / S.px };
}
