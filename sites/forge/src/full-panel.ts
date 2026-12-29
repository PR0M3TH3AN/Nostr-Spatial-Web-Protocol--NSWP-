import { addViewCover } from "nswp-sdk/three";
import type { Forge } from "./forge.js";
import { desktop, panelLayout } from "./panel-layout.js";

// Two pieces of frame that every panel at a desk can share. A dropdown for what is seldom needed (the owner, 27 December 2026:
// "Everything in this … should be a dropdown. Most of the time we will not need this."), and a full-size panel with a preview on
// the left and its settings on the right.

export const sectionStyle = `
 .drop{border-top:1px solid #3a3a3a;margin:0}
 .drop>summary{display:flex;align-items:center;gap:8px;min-height:34px;padding:0 4px;cursor:pointer;list-style:none;font-size:13px;font-weight:560;color:#e6e6e6;border-radius:6px}
 .drop>summary::-webkit-details-marker{display:none}
 .drop>summary:hover{background:#2e2e2e}
 .drop>summary:focus-visible{outline:2px solid #fff;outline-offset:-2px}
 .drop>summary::after{content:"";flex:none;width:6px;height:6px;margin:0 4px 0 auto;border:solid #a9a9a9;border-width:0 1.5px 1.5px 0;transform:rotate(-45deg)}
 .drop[open]>summary::after{transform:rotate(45deg) translate(-1px,-1px)}
 .drop>summary small{margin-left:auto;font-size:12px;font-weight:450;color:#a9a9a9;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
 .drop>summary:has(small)::after{margin-left:0}
 .drop>div{padding:2px 4px 10px}
 @media(pointer:coarse){.drop>summary{min-height:44px}}`;

/** Which dropdowns stand open. A panel is drawn anew after every change, and what was opened stays open for the visit. */
const opened = new Map<string, boolean>();

/** A dropdown, closed until it is pressed. Its contents go in `body`. `note`: a few words at its right end. */
export function section(title: string, open = false, note = "") {
  const el = document.createElement("details"), head = document.createElement("summary"), body = document.createElement("div");
  el.className = "drop";
  el.dataset.section = title;
  head.append(title);
  if (note) {
    const small = document.createElement("small");
    small.textContent = note;
    head.append(small);
  }
  el.open = opened.get(title) ?? open;
  el.ontoggle = () => { opened.set(title, el.open); };
  el.append(head, body);
  return { el, body };
}

/** Puts what stands under each of these headings into a dropdown of that name. */
export function foldHeadings(main: HTMLElement, titles: readonly string[]) {
  for (const h of [...main.querySelectorAll("h3")]) {
    const title = h.textContent ?? "";
    if (!titles.includes(title) || h.parentNode !== main) continue;
    const { el, body } = section(title);
    for (let next = h.nextSibling; next && next.nodeName !== "H3"; next = h.nextSibling) body.append(next);
    h.replaceWith(el);
  }
}

export interface FullPanel {
  readonly preview: HTMLElement; readonly settings: HTMLElement; readonly footer: HTMLElement;
  readonly shown: boolean;
  open(): void; close(): void;
}

/**
 * On a small screen a note would lie on a large panel's buttons. The kit is told of all from here to the screen's foot, and puts
 * what it says above that: `edge` "top" for a panel that has the world above it, "bottom" for a preview with the rest below it.
 * Where that would be near the top of the screen, the note stays at the foot, and the panel makes room (`--notice-space`).
 */
export function notesAbove(el: HTMLElement, edge: "top" | "bottom") {
  const wide = matchMedia(desktop);
  addViewCover(() => {
    const r = el.getBoundingClientRect(), y = r[edge];
    return wide.matches || !r.height ? [] : [{ x: r.x, y, width: r.width, height: innerHeight - y }];
  }, "card");
}

/** Preview on the left, settings on the right, under the top bar and beside the tools. One at a time; Escape and Done close it. */
export function fullPanel(f: Pick<Forge, "fullPanel" | "refreshActions">, o: { title: string; onClose?(): void }): FullPanel {
  const host = document.createElement("aside"), root = host.attachShadow({ mode: "open" }), style = document.createElement("style"),
    header = document.createElement("header"), title = document.createElement("strong"), done = document.createElement("button"),
    preview = document.createElement("section"), settings = document.createElement("section"), footer = document.createElement("footer");
  host.setAttribute("aria-label", o.title);
  host.setAttribute("role", "dialog");
  host.toggleAttribute("data-expanded", true);
  host.hidden = true;
  style.textContent = `
 :host{position:fixed;inset:8px;z-index:12;display:grid;grid-template:auto minmax(0,38%) minmax(0,1fr) auto/minmax(0,1fr);overflow:hidden;box-sizing:border-box;
   color:#f4f4f4;background:#202020;border:1px solid #484848;border-radius:12px;box-shadow:0 3px 10px #0004;font:500 13px/1.4 system-ui,sans-serif;pointer-events:auto}
 :host([hidden]){display:none}
 header{grid-column:1/-1;display:flex;align-items:center;gap:8px;padding:6px 8px 6px 14px;border-bottom:1px solid #3a3a3a}
 header strong{flex:1;font-size:14px;font-weight:600}
 button{font:inherit;color:inherit;min-height:34px;padding:0 12px;border:1px solid transparent;border-radius:7px;background:#323232;cursor:pointer;text-align:left}
 button:hover{background:#414141}button:focus-visible{outline:2px solid #fff;outline-offset:-2px}
 .preview{position:relative;min-width:0;min-height:0;overflow:hidden;background:#151515}
 .preview>canvas{display:block;width:100%;height:100%}
 .settings{min-width:0;min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#666 transparent;padding:10px 12px}
 footer{display:flex;gap:6px;padding:8px 12px;border-top:1px solid #3a3a3a}
 footer:empty{display:none}
 @media(pointer:coarse){button{min-height:44px}}
 ${sectionStyle}
 ${panelLayout}
 @media ${desktop}{
   :host([data-expanded]){grid-template:auto minmax(0,1fr) auto/minmax(0,1fr) clamp(280px,30vw,400px)}
   .preview{grid-row:2/4}
   .settings{border-left:1px solid #3a3a3a}
   footer{border-left:1px solid #3a3a3a;grid-column:2}
 }`;
  title.textContent = o.title;
  done.type = "button";
  done.textContent = "Done";
  preview.className = "preview";
  settings.className = "settings";
  header.append(title, done);
  root.append(style, header, preview, settings, footer);
  document.body.append(host);
  notesAbove(preview, "bottom");
  const self: FullPanel = {
    preview, settings, footer,
    get shown() { return !host.hidden; },
    open() {
      if (f.fullPanel !== self) f.fullPanel?.close();
      f.fullPanel = self;
      host.hidden = false;
      f.refreshActions();
    },
    close() {
      if (host.hidden) return;
      host.hidden = true;
      if (f.fullPanel === self) f.fullPanel = undefined;
      o.onClose?.();
      f.refreshActions();
    },
  };
  done.onclick = () => self.close();
  addEventListener("keydown", (e) => {
    if (host.hidden || e.code !== "Escape" || e.defaultPrevented) return;
    e.preventDefault();
    e.stopPropagation();
    self.close();
  }, true);
  return self;
}
