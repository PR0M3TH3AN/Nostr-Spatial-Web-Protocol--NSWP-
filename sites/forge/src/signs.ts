import { usual, type Heights } from "./heights.js";
// Pure recipe data. No script, URLs, remote fonts or markup in an imported sign.
export const fonts = ["sans-serif", "serif", "monospace", "cursive"] as const;
export const styles = ["Plaque", "Glass", "Letters"] as const;
export const actions = ["none", "toggle", "start", "stop", "wind", "level", "gate", "spawn", "remove", "benchmark"] as const;
/** What a sign can still be made into. A "benchmark" one, "Quest 3S test", keeps working where it stands. */
export const offered = actions.filter((a) => a !== "benchmark");
export const switches = ["Right", "Left", "Panel"] as const;
export type Sign = {
  input?: "aux" | "alt";
  hold?: true;
  switch?: (typeof switches)[number];
  idleLabel?: string;
  activeLabel?: string;
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  tilt: number;
  width: number;
  soil?: true;
  text: string;
  next: string;
  font: (typeof fonts)[number];
  style: (typeof styles)[number];
  color: number;
  action: (typeof actions)[number];
  channel: number;
  level?: string;
};
export const defaults: Sign = {
  id: "",
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  tilt: 0,
  width: 1600,
  text: "Welcome",
  next: "",
  font: "sans-serif",
  style: "Plaque",
  color: 0xffedc0,
  action: "none",
  channel: 1,
};
// This is only a prompt. A map cannot grant consent, choose a URL or supply measurements.
export const comparisonButton = {
  action: "benchmark", text: "Quest 3S test", idleLabel: "BitPulse", next: "",
  switch: "Right", style: "Glass", color: 0x9cf5e3, width: 1050,
} as const;
export function signs(list?: Sign[], at: Heights = usual) {
  if (list === undefined) return;
  if (!Array.isArray(list) || list.length > 16) throw Error("This scene supports up to 16 signs.");
  const ids = new Set<string>();
  const num = (v: number, min: number, max: number) => {
    if (!Number.isSafeInteger(v) || Object.is(v, -0) || v < min || v > max) throw Error("Sign setting out of range.");
    return v;
  };
  const label = (v: string) => {
    if (typeof v !== "string" || v.length > 96 || /[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/u.test(v))
      throw Error("Use up to 96 printable characters.");
    return v;
  };
  return list.length
    ? list.map((p): Sign => {
        if (
          !p ||
          Object.keys(p).some(
            (k) =>
              ![
                "id",
                "x",
                "y",
                "z",
                "yaw",
                "tilt",
                "width",
                "color",
                "soil",
                "text",
                "next",
                "font",
                "style",
                "action",
                "channel",
                "level",
                "switch",
                "input",
                "hold",
                "idleLabel",
                "activeLabel",
              ].includes(k),
          ) ||
          typeof p.id !== "string" ||
          !/^[a-f0-9]{12}$/.test(p.id) ||
          ids.has(p.id) ||
          !fonts.includes(p.font) ||
          !styles.includes(p.style) ||
          !actions.includes(p.action) ||
          (p.input !== undefined && ((!button(p) || p.action === "level") || !["aux", "alt"].includes(p.input))) ||
          (p.hold !== undefined && (p.hold !== true || p.action !== "toggle")) ||
          (p.switch !== undefined && !switches.includes(p.switch)) ||
          !label(p.text).trim() ||
          (p.soil !== undefined && p.soil !== true) ||
          (p.level !== undefined && p.action !== "level") ||
          (p.action === "level" && (typeof p.level !== "string" || !/^[a-z][a-z0-9-]{1,38}$/.test(p.level)))
        )
          throw Error("Invalid sign or button.");
        ids.add(p.id);
        return {
          id: p.id,
          x: num(p.x, -320000, 320000),
          z: num(p.z, -320000, 320000),
          y: num(p.y, at.low, at.high),
          yaw: num(p.yaw, 0, 359),
          tilt: num(p.tilt, -90, 90),
          width: num(p.width, 200, 8000),
          color: num(p.color, 0, 0xffffff),
          ...(p.soil ? { soil: true } : {}),
          text: p.text,
          next: label(p.next),
          font: p.font,
          style: p.style,
          action: p.action,
          ...(p.input ? { input: p.input } : {}),
          ...(p.hold ? { hold: true as const } : {}),
          ...(p.switch ? { switch: p.switch } : {}),
          ...(p.idleLabel !== undefined ? { idleLabel: label(p.idleLabel) } : {}),
          ...(p.activeLabel !== undefined ? { activeLabel: label(p.activeLabel) } : {}),
          channel: num(p.channel, 1, 16),
          ...(p.action === "level" ? { level: p.level } : {}),
        };
      })
    : undefined;
}
export const button = (p: Sign) => ["toggle", "start", "stop", "wind", "level", "benchmark"].includes(p.action);
export type Signal = { channel: number; on: boolean; source: string; action: Sign["action"] | "director" };
