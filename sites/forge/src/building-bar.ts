// "Claude is building", with Stop beside it, for as long as somebody builds, and what became of it until they have looked: at a desk and on a phone, whatever panel is open. One
// line, handed from one panel to the next. In a headset the wrist has Stop on each of its pages (wrist.ts).
import type { AgentGuest } from "./agent-guest.js";

const look = `
  :host{display:flex;align-items:center;gap:8px;flex:none;box-sizing:border-box;padding:6px 8px 6px 12px;background:#2b2b2b;color:#f4f4f4;
    border-bottom:1px solid #464646;font:560 13px/1.3 system-ui,sans-serif;pointer-events:auto}
  :host([hidden]){display:none}
  :host([data-apart]){position:fixed;top:69px;right:calc(var(--side,300px) + 24px);z-index:2;border:1px solid #484848;border-radius:10px;
    background:#202020;box-shadow:0 3px 10px #0002}
  button{all:unset;box-sizing:border-box;min-height:44px;display:flex;align-items:center;cursor:pointer;border-radius:8px}
  .words{flex:1;min-width:0;text-decoration:underline #8a8a8a;text-underline-offset:3px}
  .stop{padding:0 18px;background:#eee;color:#181818;font-weight:650}
  button:focus-visible{outline:2px solid #fff;outline-offset:2px}
  [hidden]{display:none}
  :host([data-apart]) button{min-height:34px}`;

export interface BarPlace {
  /** The line stands right behind this. */
  after: Element;
  /** At a desk it has a place of its own beside the panels, always the same. */
  apart?: boolean;
}

/** `open`: to the comments, where everything else about them stands. */
export function buildingBar(guest: () => AgentGuest | undefined, open: () => void) {
  const host = document.createElement("div"), shadow = host.attachShadow({ mode: "open" }), style = document.createElement("style"),
    words = document.createElement("button"), stop = document.createElement("button");
  host.dataset.id = "forge-building";
  host.hidden = true;
  host.setAttribute("role", "status");
  style.textContent = look;
  for (const b of [words, stop]) b.type = "button";
  words.className = "words";
  words.title = "Open Comments";
  words.onclick = () => { words.blur(); guest()?.look(); open(); };
  stop.className = "stop";
  stop.textContent = "Stop";
  stop.title = "What it built stays.";
  stop.onclick = () => { stop.blur(); guest()?.pause(); };
  shadow.append(style, words, stop);
  return {
    host,
    /** With every picture. Nowhere: a headset, or a page that covers everything. */
    update(at?: BarPlace) {
      const it = guest(), line = at ? it?.atWork ?? "" : "";
      if (host.hidden !== !line) host.hidden = !line;
      if (!line || !at) return false;
      if (at.after.nextSibling !== host) at.after.after(host);
      host.toggleAttribute("data-apart", !!at.apart);
      if (words.textContent !== line) words.textContent = line;
      if (stop.hidden !== !it!.building) stop.hidden = !it!.building;
      return true;
    },
  };
}
