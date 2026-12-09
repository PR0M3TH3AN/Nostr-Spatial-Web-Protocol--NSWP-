/**
 * A world's skin for the visitor's console (protocol/11-the-visitors-console.md, "A world's skin";
 * docs/plans/worlds-skin-their-ui.md). A world says how much of the client's HUD is drawn and how it looks, as plain
 * data, in its world.json as `ui` and from its page (`controls.setSkin`). The kit draws it at a desk, on a phone and in
 * a headset, and a client that keeps the screen draws its own bar and menu over the world in it (NSWP-02, "A client
 * that keeps the screen").
 *
 *   "ui": {
 *     "hud": "restyled",
 *     "skin": { "accent": "#7cf0c8", "corners": "square", "type": "mono", "bar": "top",
 *               "pieces": { "meters": { "accent": "#ff5a36" } } },
 *     "mark": { "corner": "top-right", "dim": 0.6 }
 *   }
 *
 * Nothing in it is run or fetched: the types are system font stacks (`UI_TYPE_STACKS`), and the icons the kit's own
 * sets. The visitor's own size, motion and contrast still apply on top of it, and the way back to the client (the
 * mark, the summons) is never the world's to take.
 */

/** How much of the client's HUD is drawn, and in what. */
export type UiHud = "full" | "restyled" | "own";
export type UiCorners = "round" | "soft" | "square";
export type UiType = "sans" | "mono" | "narrow" | "serif";
/** The kit's icons drawn as they are, or with a heavier line: one set of drawings, two weights. */
export type UiIcons = "line" | "bold";
export type UiBarSide = "bottom" | "top";
/** The client's pieces a skin may style one by one. */
export type UiPiece = "bar" | "console" | "panels" | "prompts" | "meters";
export type UiMarkCorner = "top-left" | "top-right" | "bottom-left" | "bottom-right";

/** What may be said of the whole HUD or of one piece of it. Each is left out where the world said nothing of it. */
export interface UiLook {
  accent?: string;
  ink?: string;
  glass?: string;
  warn?: string;
  corners?: UiCorners;
  type?: UiType;
  icons?: UiIcons;
  /** Multiplied by the visitor's own size, never in place of it. */
  size?: number;
}

export interface UiSkin extends UiLook {
  /** Where the bar sits at a desk and on a phone. In a headset it is on the wrist either way. */
  bar?: UiBarSide;
  /** Any of the look's fields for one piece only, over the skin's own. */
  pieces?: Partial<Record<UiPiece, UiLook>>;
}

/** A world's `ui`, as the kit takes it. */
export interface UiSpec {
  hud: UiHud;
  skin: UiSkin;
  /** The mark that always opens the client's console: where it sits while the HUD is the world's own, and how faint. */
  mark: { corner: UiMarkCorner; dim: number };
}

/** Every word and bound a world's `ui` is held to. */
export const UI_SKIN = {
  huds: ["full", "restyled", "own"] as readonly UiHud[],
  corners: ["round", "soft", "square"] as readonly UiCorners[],
  types: ["sans", "mono", "narrow", "serif"] as readonly UiType[],
  icons: ["line", "bold"] as readonly UiIcons[],
  bars: ["bottom", "top"] as readonly UiBarSide[],
  pieces: ["bar", "console", "panels", "prompts", "meters"] as readonly UiPiece[],
  markCorners: ["top-left", "top-right", "bottom-left", "bottom-right"] as readonly UiMarkCorner[],
  colours: ["accent", "ink", "glass", "warn"] as const,
  size: { least: 0.85, most: 1.25 },
  /** The mark is never fainter than this, and never gone: 0 would be a world taking the way back. */
  dim: { least: 0.4, most: 1 },
  /** What a client keeps each colour to against the glass, moving it only as far as it needs (NSWP-02). */
  contrast: { ink: 4.5, accent: 3, warn: 3 },
} as const;

/** Each type, as the font stack the kit draws it in: the visitor's own system fonts, nothing fetched. */
export const UI_TYPE_STACKS: Readonly<Record<UiType, string>> = {
  sans: 'ui-sans-serif, system-ui, "Segoe UI", Roboto, "Helvetica Neue", sans-serif',
  mono: 'ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace',
  narrow: '"Arial Narrow", "Roboto Condensed", "Helvetica Neue Condensed", "Liberation Sans Narrow", ui-sans-serif, sans-serif-condensed, sans-serif',
  serif: 'ui-serif, Georgia, Cambria, "Times New Roman", serif',
};

/** The `ui` of a world that says nothing: the client's HUD as it always was. */
export const UI_PLAIN: UiSpec = { hud: "full", skin: {}, mark: { corner: "top-right", dim: 1 } };

const SIX_HEX = /^#[0-9a-f]{6}$/;
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const oneOf = <T extends string>(list: readonly T[], v: unknown): T | undefined => (typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : undefined);
const colour = (v: unknown): string | undefined => {
  const c = typeof v === "string" ? v.toLowerCase() : "";
  return SIX_HEX.test(c) ? c : undefined;
};
const within = (v: unknown, least: number, most: number): number | undefined => (typeof v === "number" && Number.isFinite(v) ? Math.round(Math.min(most, Math.max(least, v)) * 100) / 100 : undefined);

/** One look, its fields each kept only where they are right. */
function cleanLook(raw: Record<string, unknown>): UiLook {
  const look: UiLook = {};
  for (const k of UI_SKIN.colours) {
    const c = colour(raw[k]);
    if (c) look[k] = c;
  }
  const corners = oneOf(UI_SKIN.corners, raw.corners);
  if (corners) look.corners = corners;
  const type = oneOf(UI_SKIN.types, raw.type);
  if (type) look.type = type;
  const icons = oneOf(UI_SKIN.icons, raw.icons);
  if (icons) look.icons = icons;
  const size = within(raw.size, UI_SKIN.size.least, UI_SKIN.size.most);
  if (size !== undefined) look.size = size;
  return look;
}

/**
 * A world's `ui` as the kit takes it, from its world.json, its page or the word it says to a client above it. Each
 * field is kept by itself where it is right and left out where it isn't, so one wrong field never costs the rest:
 * an unknown `hud` is "full", a size or a dim is held to its bounds, a colour that isn't six-digit hex is left out,
 * and an unknown piece or field is dropped. The mark is never gone: its dim is at least `UI_SKIN.dim.least`. Never
 * throws.
 */
export function cleanUi(input: unknown): UiSpec {
  if (!isObject(input)) return { ...UI_PLAIN, skin: {}, mark: { ...UI_PLAIN.mark } };
  const hud = oneOf(UI_SKIN.huds, input.hud) ?? "full";
  const raw = isObject(input.skin) ? input.skin : {};
  const skin: UiSkin = cleanLook(raw);
  const bar = oneOf(UI_SKIN.bars, raw.bar);
  if (bar) skin.bar = bar;
  if (isObject(raw.pieces)) {
    const pieces: Partial<Record<UiPiece, UiLook>> = {};
    for (const p of UI_SKIN.pieces) {
      const one = raw.pieces[p];
      if (!isObject(one)) continue;
      const look = cleanLook(one);
      if (Object.keys(look).length) pieces[p] = look;
    }
    if (Object.keys(pieces).length) skin.pieces = pieces;
  }
  const m = isObject(input.mark) ? input.mark : {};
  return {
    hud,
    skin,
    mark: {
      corner: oneOf(UI_SKIN.markCorners, m.corner) ?? UI_PLAIN.mark.corner,
      dim: within(m.dim, UI_SKIN.dim.least, UI_SKIN.dim.most) ?? UI_PLAIN.mark.dim,
    },
  };
}

/**
 * The HUD drawn now: a world whose HUD is its own (`"own"`) keeps the client's bar, drawn in its skin, while it means
 * no action at all (`controls.means`), since the bar is then the only place a visitor finds its keys
 * (docs/plans/worlds-skin-their-ui.md, D1). The kit's movement stick is the kit's at every level, whatever this says.
 */
export function uiHudNow(ui: Pick<UiSpec, "hud">, actionsMeant: number): UiHud {
  return ui.hud === "own" && !(actionsMeant > 0) ? "restyled" : ui.hud;
}

/**
 * A piece's look: the skin's own fields with that piece's over them. At the "full" level only the colours are the
 * world's; the shapes, type, icons and size are the client's own.
 */
export function uiLookOf(ui: UiSpec, piece: UiPiece): UiLook {
  const { pieces: _pieces, bar: _bar, ...whole } = ui.skin;
  const look: UiLook = { ...whole, ...(ui.skin.pieces?.[piece] ?? {}) };
  if (ui.hud === "full") {
    const colours: UiLook = {};
    for (const k of UI_SKIN.colours) if (look[k]) colours[k] = look[k];
    return colours;
  }
  return look;
}

const channel = (v: number): number => {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex: string): number => {
  const n = Number.parseInt(hex.slice(1), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
};
/** WCAG's contrast ratio between two six-digit hex colours, 1 to 21. */
export function contrastOf(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

/**
 * What a world's `ui` gets wrong, in plain words, for a builder's check: `errors` for what the kit leaves out or holds
 * to its bounds (said rather than quietly fixed), `warnings` for what it draws but changes (a colour too faint on the
 * glass is moved until it reads). Both empty where `ui` is right or left out.
 */
export function uiProblems(input: unknown): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (input === undefined) return { errors, warnings };
  if (!isObject(input)) return { errors: ['ui must be an object, such as { "hud": "restyled", "skin": { "corners": "square" } }'], warnings };
  const words = (list: readonly string[]) => list.map((w) => `"${w}"`).join(", ");
  if (input.hud !== undefined && !oneOf(UI_SKIN.huds, input.hud)) errors.push(`ui.hud must be one of ${words(UI_SKIN.huds)}`);
  const lookProblems = (raw: Record<string, unknown>, at: string, allowed: readonly string[]) => {
    for (const k of Object.keys(raw)) if (!allowed.includes(k)) errors.push(`${at}.${k} is not something a skin says (it says ${allowed.join(", ")})`);
    for (const k of UI_SKIN.colours) if (raw[k] !== undefined && !colour(raw[k])) errors.push(`${at}.${k} must be a colour as #rrggbb`);
    if (raw.corners !== undefined && !oneOf(UI_SKIN.corners, raw.corners)) errors.push(`${at}.corners must be one of ${words(UI_SKIN.corners)}`);
    if (raw.type !== undefined && !oneOf(UI_SKIN.types, raw.type)) errors.push(`${at}.type must be one of ${words(UI_SKIN.types)} (system fonts only: no font file is fetched)`);
    if (raw.icons !== undefined && !oneOf(UI_SKIN.icons, raw.icons)) errors.push(`${at}.icons must be one of ${words(UI_SKIN.icons)}`);
    const s = raw.size;
    if (s !== undefined && (typeof s !== "number" || !Number.isFinite(s) || s < UI_SKIN.size.least || s > UI_SKIN.size.most)) errors.push(`${at}.size must be a number from ${UI_SKIN.size.least} to ${UI_SKIN.size.most} (it is multiplied by the visitor's own size)`);
  };
  const LOOK_FIELDS = [...UI_SKIN.colours, "corners", "type", "icons", "size"];
  if (input.skin !== undefined) {
    if (!isObject(input.skin)) errors.push("ui.skin must be an object");
    else {
      const skin = input.skin;
      lookProblems(skin, "ui.skin", [...LOOK_FIELDS, "bar", "pieces"]);
      if (skin.bar !== undefined && !oneOf(UI_SKIN.bars, skin.bar)) errors.push(`ui.skin.bar must be one of ${words(UI_SKIN.bars)}`);
      if (skin.pieces !== undefined) {
        if (!isObject(skin.pieces)) errors.push(`ui.skin.pieces must be an object of ${words(UI_SKIN.pieces)}`);
        else
          for (const [p, one] of Object.entries(skin.pieces)) {
            if (!oneOf(UI_SKIN.pieces, p)) errors.push(`ui.skin.pieces.${p} is not one of the client's pieces (${words(UI_SKIN.pieces)})`);
            else if (!isObject(one)) errors.push(`ui.skin.pieces.${p} must be an object`);
            else lookProblems(one, `ui.skin.pieces.${p}`, LOOK_FIELDS);
          }
      }
      // Colours the client draws but moves: what is said, against the glass said (or the piece's own).
      const faint = (look: Record<string, unknown>, at: string, glassOf: unknown) => {
        const glass = colour(look.glass) ?? colour(glassOf);
        if (!glass) return;
        for (const k of ["ink", "accent", "warn"] as const) {
          const c = colour(look[k]);
          if (c && contrastOf(c, glass) < UI_SKIN.contrast[k]) warnings.push(`${at}.${k} ${c} is only ${contrastOf(c, glass).toFixed(1)} to 1 against the glass ${glass}: the client draws it at least ${UI_SKIN.contrast[k]} to 1, moved toward white or black`);
        }
      };
      faint(skin, "ui.skin", undefined);
      // A piece is looked at only where it says a colour of its own: otherwise it is the skin's, said once above.
      if (isObject(skin.pieces))
        for (const p of UI_SKIN.pieces) {
          const one = skin.pieces[p];
          if (isObject(one) && UI_SKIN.colours.some((k) => one[k] !== undefined)) faint(one, `ui.skin.pieces.${p}`, skin.glass);
        }
    }
  }
  if (input.mark !== undefined) {
    if (!isObject(input.mark)) errors.push("ui.mark must be an object");
    else {
      if (input.mark.corner !== undefined && !oneOf(UI_SKIN.markCorners, input.mark.corner)) errors.push(`ui.mark.corner must be one of ${words(UI_SKIN.markCorners)}`);
      const d = input.mark.dim;
      if (d !== undefined && (typeof d !== "number" || !Number.isFinite(d) || d < UI_SKIN.dim.least || d > UI_SKIN.dim.most)) errors.push(`ui.mark.dim must be a number from ${UI_SKIN.dim.least} to ${UI_SKIN.dim.most}: the mark can be faint, never gone`);
    }
  }
  return { errors, warnings: [...new Set(warnings)] };
}
