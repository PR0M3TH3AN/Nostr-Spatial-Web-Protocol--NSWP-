/**
 * The look of the controls kit: a handful of values every part of it draws
 * from, on a flat screen and in a headset alike.
 *
 * Three sources, weakest first: the kit's defaults, what a world asks for
 * (its own accent, say), and what the visitor chose. The visitor wins, because
 * the controls are theirs to read. Their choice is kept in this browser, for
 * this site. The size of their text, whether things move and which wrist
 * also go with them to the next world (settings.ts); the colours don't,
 * since those belong to each place.
 */
export interface UiTheme {
  /** The light the controls are drawn in. */
  accent: string;
  /** Text. */
  ink: string;
  /** What panels are made of. Drawn part see-through. */
  glass: string;
  /** For things that end or leave. */
  warn: string;
  /** Whether things move when they open and close. */
  motion: boolean;
  /** Size of text and controls, 1 being normal. */
  scale: number;
  /** Which wrist carries the console in a headset, where a hand is tracked. */
  wrist: "left" | "right" | "off";
}

export const DEFAULT_THEME: UiTheme = { accent: "#ffb65c", ink: "#eef5fb", glass: "#0a1018", warn: "#ff7566", motion: true, scale: 1, wrist: "left" };

/** Ready-made accents a visitor can pick from. The first is the default. */
export const UI_PRESETS: { id: string; label: string; accent: string }[] = [
  { id: "lantern", label: "Lantern", accent: "#ffb65c" },
  { id: "ion", label: "Ion", accent: "#62d9ff" },
  { id: "verdant", label: "Verdant", accent: "#4fd08b" },
  { id: "rose", label: "Rose", accent: "#ff8fb1" },
  { id: "paper", label: "Paper", accent: "#f2f3f6" },
];

const KEY = "nswp:ui";
const HEX = /^#[0-9a-f]{6}$/i;

/** Keep only values that are what they claim to be: this is read back from storage, and from a world's own settings. */
export function cleanTheme(input: unknown): Partial<UiTheme> {
  const out: Partial<UiTheme> = {};
  if (!input || typeof input !== "object") return out;
  const t = input as Record<string, unknown>;
  for (const k of ["accent", "ink", "glass", "warn"] as const) if (typeof t[k] === "string" && HEX.test(t[k])) out[k] = t[k].toLowerCase();
  if (typeof t.motion === "boolean") out.motion = t.motion;
  if (typeof t.scale === "number" && Number.isFinite(t.scale)) out.scale = Math.min(1.5, Math.max(0.85, t.scale));
  if (t.wrist === "left" || t.wrist === "right" || t.wrist === "off") out.wrist = t.wrist;
  return out;
}

export function loadVisitorTheme(): Partial<UiTheme> {
  try {
    return cleanTheme(JSON.parse(globalThis.localStorage?.getItem(KEY) ?? "{}"));
  } catch {
    return {};
  }
}

export function saveVisitorTheme(theme: Partial<UiTheme>): void {
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(cleanTheme(theme)));
  } catch {
    /* storage unavailable: the choice lasts for this visit */
  }
}

/** Someone who has asked their device for less motion gets less, unless they say otherwise here. */
function prefersStill(): boolean {
  try {
    return globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  } catch {
    return false;
  }
}

export function resolveTheme(world: Partial<UiTheme> = {}, visitor: Partial<UiTheme> = loadVisitorTheme()): UiTheme {
  return { ...DEFAULT_THEME, ...(prefersStill() ? { motion: false } : {}), ...cleanTheme(world), ...cleanTheme(visitor) };
}

/** "#rrggbb" as "r, g, b", for building see-through colours. */
export function rgb(hex: string): string {
  const n = Number.parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
}

/** The four colours a world asks of the kit: what it says to a client above it (`{ nswp: "look" }`). */
export type WorldColours = Pick<UiTheme, "accent" | "ink" | "glass" | "warn">;

/** How far apart text and the glass behind it must be (WCAG's contrast ratio): ink 4.5, the accent and warn 3. */
export const LOOK_CONTRAST = { ink: 4.5, accent: 3, warn: 3 } as const;

const channel = (v: number): number => {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const parts = (hex: string): [number, number, number] => {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const luminance = (hex: string): number => {
  const [r, g, b] = parts(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};
/** WCAG's contrast ratio between two six-digit hex colours, 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}
/** `a` mixed `t` of the way to `b`, as six-digit hex. */
export function mixHex(a: string, b: string, t: number): string {
  const p = parts(a);
  const q = parts(b);
  return `#${p.map((v, i) => Math.round(v + (q[i]! - v) * t).toString(16).padStart(2, "0")).join("")}`;
}
/** `colour` moved toward white or black, whichever the glass is farther from, until it reads on the glass. */
export function readableOn(colour: string, glass: string, floor: number): string {
  return readable(colour, glass, floor);
}
function readable(colour: string, glass: string, floor: number): string {
  if (contrastRatio(colour, glass) >= floor) return colour;
  const away = contrastRatio("#ffffff", glass) >= contrastRatio("#000000", glass) ? "#ffffff" : "#000000";
  for (let t = 0.05; t < 1; t += 0.05) {
    const moved = mixHex(colour, away, t);
    if (contrastRatio(moved, glass) >= floor) return moved;
  }
  return away;
}

/**
 * A world's `{ nswp: "look", accent, ink, glass, warn }` (protocol/02-doors.md, "A client that keeps the screen")
 * as the colours a client draws its own bar, menu and panels in while that world is shown: each six-digit hex or
 * the word is refused whole (null), and each is kept readable on the glass (`LOOK_CONTRAST`: too dark an accent on
 * dark glass is lightened). Only those four: nothing else of the world's is taken. Hand them to the client's
 * controls as the world's ask (`controls.setTheme(colours)`, not kept), under which the visitor's own choice of
 * colours still wins.
 */
export function coloursFromLook(word: unknown): WorldColours | null {
  if (!word || typeof word !== "object") return null;
  const w = word as Record<string, unknown>;
  const said: Partial<WorldColours> = {};
  for (const k of ["accent", "ink", "glass", "warn"] as const) {
    const v = w[k];
    if (typeof v !== "string" || !HEX.test(v)) return null;
    said[k] = v.toLowerCase();
  }
  const glass = said.glass!;
  return { glass, ink: readable(said.ink!, glass, LOOK_CONTRAST.ink), accent: readable(said.accent!, glass, LOOK_CONTRAST.accent), warn: readable(said.warn!, glass, LOOK_CONTRAST.warn) };
}
