import type { Forge } from "./forge.js";
import { wallMaterials } from "./new-kinds.js";
import type { Focus } from "./workspace.js";

export const buildStyle = `
 :host([data-build]){width:min(490px,48vw);border-radius:18px;max-height:calc(100dvh - 108px);bottom:22px}
 :host([data-build]) main{padding:0 14px 14px}
 .build-tabs{position:sticky;top:0;z-index:1;background:#202020;display:flex;gap:5px;padding:10px 0}
 .build-tabs button{flex:1;text-align:center;font-weight:600}
 .build-label{margin:6px 0;font-size:13px;color:#d0d6d4}
 .build-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin-bottom:12px}
 .build-grid button{padding:5px;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:5px;font-size:12px;text-align:center;min-width:0}
 .build-grid canvas{width:100%;height:auto;aspect-ratio:1.55;object-fit:cover;margin:0;border-radius:6px}
 .build-grid button[aria-pressed=true]{background:#c9f5e6;color:#112a23}
 .build-side{grid-template-columns:repeat(3,minmax(0,1fr))}
 .build-face{grid-template-columns:repeat(6,minmax(0,1fr))}
 :host([data-build]) main>button[data-id=fg-skin-line]{text-align:center;border:1px solid #699c8d}
 :host([data-build]) .slider-steps input{padding:0}
 @media(max-width:940px){
   :host([data-build]){left:8px;right:8px;top:8px;width:auto;max-height:calc(100dvh - 32px);bottom:16px}
   .build-face{grid-template-columns:repeat(3,minmax(0,1fr))}
   .build-grid{gap:4px}
   .build-grid button,.build-tabs button{min-height:44px;font-size:12px;padding:4px}
   .build-grid canvas{aspect-ratio:1.18}
   :host([data-build]) main{padding:0 9px 12px}
 }
`;

export function buildPanel(f: Forge, host: HTMLElement, main: HTMLElement, heading: HTMLElement, render: () => void) {
  const pages = ["Room", "Openings", "Materials"] as const;
  let page: typeof pages[number] = "Room", active = false;
  let hit: typeof f.blockout.materialTarget, resetScroll = false;
  function begin(focus: Focus | undefined, same: boolean) {
    const b = f.blockout;
    resetScroll = false;
    active = f.panel === "build" && (!focus || focus === "Surfaces") && b.tool === "select" && b.selectedBlock?.type === "room";
    host.toggleAttribute("data-build", active);
    if (!active) { hit = undefined; return; }
    if (!same || hit !== b.materialTarget) {
      resetScroll = true;
      page = wallMaterials.open && (focus === "Surfaces" || b.materialTarget || b.wallTarget) ? "Materials" : "Room";
      hit = b.materialTarget;
    }
    heading.textContent = "Build";
    const tabs = document.createElement("div");
    tabs.className = "build-tabs";
    for (const name of pages) {
      if (name === "Materials" && !wallMaterials.open) continue;
      const button = document.createElement("button");
      button.textContent = name;
      button.setAttribute("aria-pressed", String(page === name));
      button.onclick = () => { page = name; main.scrollTop = 0; render(); };
      tabs.append(button);
    }
    main.append(tabs);
  }
  function show(id: string) {
    const tab = id.startsWith("fg-skin-") ? "Materials" : id.startsWith("fg-room-wall-") ? "Openings" : "Room";
    return active ? page === tab : tab !== "Materials";
  }
  function arrange() {
    if (!active || page !== "Materials") return;
    const selected = ["Build"];
    for (const kind of ["face", "side", "pattern", "use"] as const) {
      const buttons = main.querySelectorAll<HTMLButtonElement>('button[data-id^="fg-skin-' + kind + '-"]');
      if (!buttons.length) continue;
      const grid = document.createElement("div");
      grid.className = "build-grid build-" + kind;
      grid.setAttribute("role", "group");
      const title = { face: "Surface", side: "Side", pattern: "Pattern", use: "Finish" }[kind];
      grid.setAttribute("aria-label", title);
      if (kind === "pattern" || kind === "use") {
        const label = document.createElement("div");
        label.className = "build-label";
        label.textContent = title;
        buttons[0].before(label);
      } else {
        const picked = [...buttons].find(b => b.getAttribute("aria-pressed") === "true");
        if (picked?.textContent) selected.push(picked.textContent);
      }
      buttons[0].before(grid);
      grid.append(...buttons);
    }
    heading.textContent = selected.join(" · ");
  }
  return { begin, show, arrange, get active() { return active; },
    get compactPage() { return active && page !== "Room"; }, get resetScroll() { return resetScroll; } };
}
