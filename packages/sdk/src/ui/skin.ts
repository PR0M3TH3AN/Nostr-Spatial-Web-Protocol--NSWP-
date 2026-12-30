/**
 * A world's skin, drawn (protocol/11-the-visitors-console.md, "A world's skin"): what of it the controls draw now
 * (`UiView.looks`) as the few values every piece is drawn from. The flat HUD takes them as CSS variables, each piece's
 * on its own elements; the headset console reads the same values for its canvas (`skinOf`).
 *
 * - `--r`: how round corners are, 1 round, 0.5 soft, 0 square. Every corner of the HUD is a length times it, but a
 *   person's picture, which stays round.
 * - `--font`: the type, a system font stack (core `UI_TYPE_STACKS`): nothing is fetched.
 * - `--icon-w`: how heavy the icons' lines are, 1 as drawn, more for "bold".
 * - `--s`: size, the visitor's own times the skin's.
 * - colours, each kept readable on its glass as the world's four are (`LOOK_CONTRAST`).
 */
import { UI_TYPE_STACKS, type UiCorners, type UiIcons, type UiLook, type UiPiece } from "@nswp/core";
import type { UiLooks } from "./model.js";
import { LOOK_CONTRAST, readableOn, rgb, type UiTheme } from "./theme.js";

/**
 * Every corner of the HUD as its length times `--r`, the skin's roundness (ui/skin.ts): 1 round, 0.5 soft, 0
 * square. A person's picture (50%) and a corner taken from its parent stay as they are.
 */
export const skinnable = (css: string): string =>
  css.replace(/(border(?:-[a-z]+)*-radius:\s*)([^;}]+)/g, (_all, at: string, value: string) =>
    /%|inherit/.test(value) ? at + value : at + value.replace(/(\d+(?:\.\d+)?)px/g, (_px, n: string) => (n === "0" ? "0px" : `calc(${n}px * var(--r, 1))`)),
  );

/** How round each corner style is, times every corner's own length. */
export const CORNER_ROUNDNESS: Readonly<Record<UiCorners, number>> = { round: 1, soft: 0.5, square: 0 };
/** How heavy each icon style's lines are, times the kit's own. */
export const ICON_WEIGHT: Readonly<Record<UiIcons, number>> = { line: 1, bold: 1.6 };

/** Where each of the client's pieces is in the flat HUD: the elements its look is set on. */
export const PIECE_SELECTORS: Readonly<Record<UiPiece, string>> = {
  bar: ".bar, .hotbar, .id, .menu, .quiet, .full",
  console: ".sheet, .clock",
  panels: ".chat",
  prompts: ".says, .as",
  meters: ".loading, .target",
};

/** One look as the values it is drawn with: the colours readable on the glass they stand on. */
export function skinValues(look: UiLook, theme: UiTheme): { roundness?: number; font?: string; iconWeight?: number; size?: number; colours: Partial<Record<"accent" | "ink" | "glass" | "warn", string>> } {
  const glass = look.glass ?? theme.glass;
  const colours: Partial<Record<"accent" | "ink" | "glass" | "warn", string>> = {};
  if (look.glass) colours.glass = look.glass;
  for (const k of ["accent", "ink", "warn"] as const) if (look[k]) colours[k] = readableOn(look[k]!, glass, LOOK_CONTRAST[k]);
  // A glass of its own under the whole skin's ink: the ink is kept readable on it too.
  if (look.glass && !look.ink) colours.ink = readableOn(theme.ink, glass, LOOK_CONTRAST.ink);
  return {
    ...(look.corners ? { roundness: CORNER_ROUNDNESS[look.corners] } : {}),
    ...(look.type ? { font: UI_TYPE_STACKS[look.type] } : {}),
    ...(look.icons ? { iconWeight: ICON_WEIGHT[look.icons] } : {}),
    ...(look.size !== undefined ? { size: look.size } : {}),
    colours,
  };
}

/** One look as CSS declarations of the variables. */
function declarations(look: UiLook, theme: UiTheme): string {
  const v = skinValues(look, theme);
  const out: string[] = [];
  if (v.roundness !== undefined) out.push(`--r: ${v.roundness}`);
  if (v.font) out.push(`--font: ${v.font}`);
  if (v.iconWeight !== undefined) out.push(`--icon-w: ${v.iconWeight}`);
  if (v.size !== undefined) out.push(`--s: ${Math.round(theme.scale * v.size * 1000) / 1000}`);
  for (const [k, c] of Object.entries(v.colours)) out.push(`--${k}: ${rgb(c)}`);
  return out.join("; ");
}

/**
 * The flat HUD's stylesheet for a skin: the whole look on the host (its size multiplied into `--s` there by the
 * HUD itself), and each piece's own on that piece's elements. Empty for a world with no skin, or a visitor who keeps
 * their client's own look.
 */
export function skinCss(looks: UiLooks, theme: UiTheme): string {
  const { size: _size, ...whole } = looks.whole;
  const rules: string[] = [];
  const host = declarations(whole, theme);
  if (host) rules.push(`:host { ${host}; }`);
  for (const [piece, look] of Object.entries(looks.pieces) as [UiPiece, UiLook][]) {
    const d = declarations(look, theme);
    if (d) rules.push(`:is(${PIECE_SELECTORS[piece]}) { ${d}; }`);
  }
  return rules.join("\n");
}

/** The values one piece is drawn with: the whole look and that piece's own over it, for a canvas (the headset's console). */
export function skinOf(looks: UiLooks, piece: UiPiece, theme: UiTheme): ReturnType<typeof skinValues> {
  return skinValues({ ...looks.whole, ...(looks.pieces[piece] ?? {}) }, theme);
}
