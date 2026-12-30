import { railGroups, toolLabels } from "./workspace.js";
import type { toolPaths } from "./tool-icons.js";

// The tools at the left of a wide screen: one column, everything on one left edge, each group a dropdown. The owner, 27 December 2026:
// "Everything looks crowded and i dont like how its all center aligned." The wrist keeps its own two columns.

type Key = keyof typeof toolPaths;
/** Always in sight at the top, and at the foot. */
export const pinnedTop = "Tools", pinnedFoot: readonly Key[] = ["Particles", "Settings"];
/** One row of the column, in CSS pixels. Rows, headings and the pinned tools are all as high. */
export const ROW = 30, TIGHT_ROW = 26, FINGER_ROW = 44;

/** Which groups stand open: the newest first, as many as there is room for, and always the newest itself. */
export function openGroups(wanted: readonly string[], sizes: Readonly<Record<string, number>>, rows: number): string[] {
  const open: string[] = [];
  let left = rows;
  for (const name of wanted) {
    const n = sizes[name];
    if (!n || open.includes(name) || (open.length && n > left)) continue;
    open.push(name);
    left -= n;
  }
  return open;
}

/** The first tools of a shut group: whole names, as many as fit beside its own. */
export function contents(keys: readonly string[]) {
  // Raise and Plant say more about what is inside than two ways of moving earth.
  if (keys.includes("Raise") && keys.includes("Plant")) return "Raise, Plant …";
  let n = 1;
  while (n < keys.length && keys.slice(0, n + 1).join(", ").length <= 11) n++;
  return keys.slice(0, n).join(", ") + (n < keys.length ? " …" : "");
}

export const railStyle = `
      .rail{left:var(--edge);top:var(--below);width:var(--rail);max-height:calc(100dvh - var(--below) - var(--edge));padding:6px;
        overflow-y:auto;scrollbar-width:thin;scrollbar-color:#555 transparent}
      .rail section{display:block}
      .rail section+section{margin-top:6px;padding-top:6px;border-top:1px solid #383838}
      .rail button{width:100%;min-height:${ROW}px;padding:0 10px;gap:10px;justify-content:flex-start;text-align:left;font-size:13px;font-weight:500;border-radius:6px}
      .rail[data-tight] button{min-height:${TIGHT_ROW}px}
      .rail[data-tight] section+section{margin-top:4px;padding-top:4px}
      .rail button svg{width:17px;height:17px;opacity:.85}
      .rail button[aria-pressed=true] svg{opacity:1}
      .rail button[aria-pressed=true]:disabled{opacity:1}
      .rail .fold{color:#e0e0e0;font-size:12px;font-weight:600;gap:6px}
      .rail .fold small{flex:1;min-width:0;overflow:hidden;font-size:11px;font-weight:400;color:#a9a9a9}
      .rail .fold[aria-expanded=true] small{visibility:hidden}
      .rail .fold::after{content:"";width:6px;height:6px;flex:none;margin:0 3px 0 auto;border:solid currentColor;border-width:0 1.5px 1.5px 0;transform:rotate(-45deg);opacity:.8}
      .rail .fold[aria-expanded=true]::after{transform:rotate(45deg) translate(-1px,-1px)}
      .rail .fold[aria-expanded=true]{color:#f4f4f4}
      .rail section[data-shut] .editing{display:none}
      @media(pointer:coarse){.rail button,.rail[data-tight] button{min-height:${FINGER_ROW}px}}`;

const KEEP = "forge.tools";
const remembered = () => { try { const v: unknown = JSON.parse(localStorage.getItem(KEEP) ?? "null"); return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : undefined; } catch { return; } };

/** Builds the column out of the buttons that are there already. */
export function toolRail(rail: HTMLElement, button: (key: Key) => HTMLElement, high: () => number) {
  const sizes: Record<string, number> = {}, parts = new Map<string, { part: HTMLElement; fold: HTMLButtonElement }>(), home = new Map<HTMLElement, string>();
  for (const [name, keys] of railGroups) {
    const part = document.createElement("section"), own = keys.filter((k) => !pinnedFoot.includes(k));
    part.setAttribute("aria-label", name);
    if (name !== pinnedTop) {
      const fold = document.createElement("button");
      fold.type = "button";
      fold.className = "fold";
      // Shut, it says what is in it.
      const holds = document.createElement("small");
      holds.setAttribute("aria-hidden", "true");
      holds.textContent = contents(own.map((key) => toolLabels[key] ?? key));
      fold.append(name, holds);
      fold.onclick = () => { fold.blur(); toggle(name); };
      part.append(fold);
      parts.set(name, { part, fold });
      sizes[name] = own.length;
    }
    for (const key of own) { const el = button(key); part.append(el); home.set(el, name); }
    rail.append(part);
  }
  const foot = document.createElement("section");
  foot.append(...pinnedFoot.map(button));
  rail.append(foot);
  const names = [...parts.keys()];
  // Whoever hasn't chosen yet sees as much as fits, in the order things are usually made.
  let wanted = remembered() ?? names, chosen: string | undefined;
  const draw = () => {
    const fingers = matchMedia("(pointer:coarse)").matches, fixed = railGroups[0][1].length + pinnedFoot.length + names.length;
    // 13 px between two parts, and 14 px of frame around them all.
    const open = openGroups(wanted, sizes, Math.floor((high() - 14 - 13 * (names.length + 1)) / (fingers ? FINGER_ROW : ROW)) - fixed);
    // The newest group opens in any case. On a low screen the long ones then stand a little closer, so that Settings stays in sight.
    const rows = fixed + open.reduce((n, name) => n + sizes[name]!, 0);
    rail.toggleAttribute("data-tight", !fingers && rows * ROW + 14 + 13 * (names.length + 1) > high());
    for (const [name, { part, fold }] of parts) {
      part.toggleAttribute("data-shut", !open.includes(name));
      fold.setAttribute("aria-expanded", String(open.includes(name)));
    }
    return open;
  };
  function toggle(name: string) {
    const open = draw();
    wanted = open.includes(name) ? open.filter((n) => n !== name) : [name, ...open];
    try { localStorage.setItem(KEEP, JSON.stringify(wanted)); } catch { /* this visit only */ }
    draw();
  }
  draw();
  return {
    draw,
    /** The group of the tool in hand opens by itself, also when a key chose it. */
    follow() {
      const pressed = [...home].filter(([el]) => el.getAttribute("aria-pressed") === "true").map(([, name]) => name), at = pressed.find((name) => name !== pinnedTop) ?? pressed[0];
      if (at === chosen) return;
      chosen = at;
      if (at && parts.get(at)?.part.hasAttribute("data-shut")) { wanted = [at, ...wanted.filter((n) => n !== at)]; draw(); }
    },
  };
}
