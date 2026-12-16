/** Closed, portable presentation data. All mutable values belong to the viewer. */
export const gameRoles = ["health", "stamina", "other", "toolbar", "inventory", "map", "craft", "menu"] as const;
export const corners = ["top left", "top right", "bottom left", "bottom right"] as const;
export const pigments = { mint: "#8ce2bb", ice: "#88dafa", honey: "#ffca74", rose: "#ffa291" };
export const gameActions = ["inventory", "map", "refill", "signal"] as const;
export type GameRole = (typeof gameRoles)[number];
export type GameRow = { label: string; action: (typeof gameActions)[number]; channel?: number };
export type GamePiece = {
  id: GameRole;
  label: string;
  slot: (typeof corners)[number];
  style: keyof typeof pigments;
  size: "small" | "regular" | "large";
  show: "always" | "diving" | "signal";
  channel: number;
  value?: "health" | "stamina" | "oxygen" | "signal" | "filters";
  low?: number;
  segments?: boolean;
  rows?: GameRow[];
};
export type GameLayout = { schema: "game-layout/1"; pieces: GamePiece[] };
export function gamePiece(id: GameRole): GamePiece {
  const meter = id === "health" || id === "stamina" || id === "other";
  return {
    id,
    label: id === "other" ? "Oxygen" : id === "craft" ? "Refill air" : id[0].toUpperCase() + id.slice(1),
    slot: id === "other" ? "top right" : meter ? "top left" : "bottom left",
    style: id === "health" ? "rose" : id === "other" ? "ice" : "mint",
    size: "regular",
    show: id === "other" ? "diving" : "always",
    channel: 1,
    ...(meter ? { value: id === "other" ? "oxygen" : id, low: 25, segments: false } : {}),
    ...(id === "menu" ? { rows: [{ label: "Open inventory", action: "inventory" }] } : {}),
  };
}
function valid(ok: unknown): asserts ok {
  if (!ok) throw Error("Unsupported game interface setting.");
}
function record(v: unknown, keys: string[]): asserts v is Record<string, unknown> {
  valid(
    typeof v === "object" &&
      v !== null &&
      !Array.isArray(v) &&
      Object.getPrototypeOf(v) === Object.prototype &&
      Object.keys(v).every((k) => keys.includes(k)),
  );
}
function choice<T extends string>(v: unknown, items: readonly T[]): T {
  valid(items.includes(v as T));
  return v as T;
}
function label(v: unknown) {
  valid(
    typeof v === "string" && v.length <= 28 && v.trim() && !/[\x00-\x1f<>\x7f-\x9f\u202a-\u202e\u2066-\u2069]/u.test(v),
  );
  return v;
}
function range(v: unknown, min = 1, max = 16) {
  valid(typeof v === "number" && Number.isSafeInteger(v) && v >= min && v <= max && !Object.is(v, -0));
  return v;
}
export function decodeGameLayout(data: unknown): GameLayout {
  record(data, ["schema", "pieces"]);
  valid(data.schema === "game-layout/1" && Array.isArray(data.pieces) && data.pieces.length <= gameRoles.length);
  const ids = new Set<string>();
  const pieces = data.pieces.map((p: unknown): GamePiece => {
    record(p, ["id", "slot", "style", "show", "size", "label", "channel", "value", "low", "segments", "rows"]);
    const id = choice(p.id, gameRoles);
    valid(!ids.has(id));
    ids.add(id);
    const piece: GamePiece = {
      id,
      label: label(p.label),
      slot: choice(p.slot, corners),
      style: choice(p.style, Object.keys(pigments) as (keyof typeof pigments)[]),
      size: choice(p.size, ["small", "regular", "large"] as const),
      show: choice(p.show, ["always", "diving", "signal"] as const),
      channel: range(p.channel),
    };
    if (id === "health" || id === "stamina" || id === "other") {
      piece.value = id === "other" ? choice(p.value, ["oxygen", "signal", "filters"] as const) : choice(p.value, [id]);
      piece.low = range(p.low, 0, 100);
      valid(typeof p.segments === "boolean");
      piece.segments = p.segments;
    } else valid(!("value" in p || "low" in p || "segments" in p));
    if (id === "menu") {
      valid(Array.isArray(p.rows) && p.rows.length <= 8);
      piece.rows = p.rows.map((r: unknown) => {
        record(r, ["label", "action", "channel"]);
        const action = choice(r.action, gameActions);
        valid(action === "signal" || !("channel" in r));
        return { action, label: label(r.label), ...(action === "signal" ? { channel: range(r.channel) } : {}) };
      });
    } else valid(!("rows" in p));
    return piece;
  });
  return { schema: data.schema, pieces };
}
export type GameReading = { current: number; maximum: number };
export type GameView = {
  diving: boolean;
  signal: (channel: number) => boolean;
  read: (value: NonNullable<GamePiece["value"]>, channel: number) => GameReading | undefined;
};
export function displayed(p: GamePiece, v: GameView) {
  return p.show === "always" || (p.show === "diving" ? v.diving : v.signal(p.channel));
}
export function gauge(p: GamePiece, v: GameView) {
  if (!p.value || !displayed(p, v)) return;
  const r = v.read(p.value, p.channel);
  if (
    !r ||
    !Number.isFinite(r.maximum) ||
    !(r.maximum > 0) ||
    !Number.isFinite(r.current) ||
    r.current < 0 ||
    r.current > r.maximum
  )
    return;
  const percent = Math.round((100 * r.current) / r.maximum);
  return {
    percent,
    low: percent <= (p.low ?? 0),
    text: p.value === "filters" ? r.current + " / " + r.maximum : percent + "%",
  };
}
