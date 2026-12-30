// Recipe data only. A destination is a reviewed Forge slug or a signed world coordinate.
import { decodeNaddr, WORLD_KIND } from "@nswp/core";
import { usual, type Heights } from "./heights.js";
export const kinds = ["boundary", "trigger", "sound", "door", "portal", "travel", "bitportal"] as const;
export const cues = ["notice", "press", "grab", "drop", "land", "chimes", "pulse", "next track"] as const;
export type Cue = (typeof cues)[number];
export type Zone = {
  id: string;
  kind: (typeof kinds)[number];
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  h: number;
  yaw: number;
  channel: number;
  cue?: Cue;
  level?: string;
};
export const isPanel = (kind: Zone["kind"]) => kind === "door" || kind === "portal" || kind === "bitportal";
export const isExit = (kind: Zone["kind"]) => isPanel(kind) || kind === "travel";
export function destination(s: string) {
  if (typeof s !== "string" || s.length > 512) return false;
  if (!s.startsWith("naddr1")) return /^[a-z][a-z0-9-]{1,38}$/.test(s);
  try {
    const a = decodeNaddr(s);
    return a.kind === WORLD_KIND && !!a.identifier;
  } catch {
    return false;
  }
}
export function zones(input?: Zone[], at: Heights = usual) {
  if (input === undefined) return;
  if (!Array.isArray(input) || input.length > 32) throw Error("Use at most 32 volumes.");
  const ids = new Set<string>();
  let windows = 0;
  const num = (n: number, a: number, b: number) => {
    if (!Number.isSafeInteger(n) || n < a || n > b) throw Error("Volume outside editor limits.");
    return n || 0;
  };
  return input.length
    ? input.map((p) => {
        if (
          !p ||
          !kinds.includes(p.kind) ||
          typeof p.id !== "string" ||
          !/^[a-f0-9]{12}$/.test(p.id) ||
          ids.has(p.id) ||
          Object.keys(p).some(
            (k) => !["id", "kind", "x", "y", "z", "w", "h", "d", "yaw", "channel", "level", "cue"].includes(k),
          ) ||
          (p.kind === "sound" ? !cues.includes(p.cue!) : p.cue !== undefined) ||
          (isExit(p.kind) ? !destination(p.level!) : p.level !== undefined)
        )
          throw Error("Invalid volume or door.");
        ids.add(p.id);
        if (p.kind === "portal" && ++windows > 4) throw Error("Use at most four water portals.");
        const h = num(p.h, 200, 24000);
        return {
          id: p.id,
          kind: p.kind,
          x: num(p.x, -320000, 320000),
          y: num(p.y, at.low, at.high - h),
          z: num(p.z, -320000, 320000),
          w: num(p.w, 100, 64000),
          d: num(p.d, 100, 64000),
          h,
          yaw: num(p.yaw, 0, 359),
          channel: num(p.channel, 1, 16),
          ...(p.level ? { level: p.level } : {}),
          ...(p.cue ? { cue: p.cue } : {}),
        };
      })
    : undefined;
}
export function drawZone(
  kind: Zone["kind"],
  a: number[],
  end: number[],
  step: number,
  channel: number,
  level: string,
  cue: Cue,
  id: string,
): Zone {
  const snap = (n: number) => Math.round((n * 1000) / step) * step;
  const x = snap(a[0]),
    z = snap(a[2]),
    dx = snap(end[0]) - x,
    dz = snap(end[2]) - z;
  const flat = isPanel(kind);
  const angle = flat && (dx || dz) ? (360 + Math.round((Math.atan2(-dz, dx) * 180) / Math.PI)) % 360 : 0;
  return {
    kind,
    id,
    x: Math.round(x + dx / 2) || 0,
    z: Math.round(z + dz / 2) || 0,
    y: Math.round(a[1] * 1000) || 0,
    w: flat ? Math.max(800, Math.round(Math.hypot(dx, dz)) || 1500) : Math.abs(dx) || 250,
    d: flat ? 140 : Math.abs(dz) || 250,
    h: flat ? 2400 : 3000,
    yaw: angle,
    channel,
    ...(isExit(kind) ? { level } : {}),
    ...(kind === "sound" ? { cue } : {}),
  };
}
// Cache inverse yaw once per committed edit. A visitor is a vertical capsule footprint.
export function bounds(p: Zone) {
  const c = Math.cos((p.yaw * Math.PI) / 180),
    s = Math.sin((p.yaw * Math.PI) / 180);
  return (x: number, y: number, z: number, height: number, radius = 0) => {
    if (y * 1000 >= p.y + p.h || (y + height) * 1000 <= p.y) return false;
    const dx = x * 1000 - p.x,
      dz = z * 1000 - p.z;
    return Math.abs(dx * c - dz * s) <= p.w / 2 + radius * 1000 && Math.abs(dx * s + dz * c) <= p.d / 2 + radius * 1000;
  };
}
