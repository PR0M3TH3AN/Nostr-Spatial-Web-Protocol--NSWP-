import { toolPaths, toolStroke } from "./tool-icons.js";
import type { Forge } from "./forge.js";
import type { Steer } from "./view-steer.js";

// The owner, 29 December 2026: "can we ... add the same three movement tools that the user can click on as cinema 4d? Its hard to navigate
// on laptop." Press one and drag, and the view follows for as long as it is held. Click one, and every drag in the view does it.

const all: readonly { kind: Steer; icon: keyof typeof toolPaths; name: string; how: string }[] = [
  { kind: "move", icon: "Pan", name: "Move the view", how: "Space and drag" },
  { kind: "zoom", icon: "Zoom", name: "Zoom", how: "wheel, or spread two fingers" },
  { kind: "turn", icon: "Orbit", name: "Turn the view", how: "right drag, or two fingers" },
];
export const steerWords: Record<Steer, string> = { move: "Drag to move the view", zoom: "Drag up to come nearer", turn: "Drag to turn the view" };
/** A press that moves less than this is a click. */
const slack = 4;

export const viewButtonStyle = (wide: string) => `
    .steer{display:none}
    @media ${wide}{
      .steer:not([hidden]){position:fixed;z-index:1;display:flex;gap:2px;padding:4px;box-sizing:border-box;pointer-events:auto;top:var(--below);right:var(--edge);
        border:1px solid var(--line);background:var(--panel);border-radius:10px;box-shadow:0 3px 10px #0003}
      .steer button{width:36px;min-width:36px;height:36px;min-height:36px;padding:0;justify-content:center;border-radius:7px;touch-action:none}
      .steer button svg{width:20px;height:20px}
      :host([data-beside]) .steer{right:calc(var(--edge) + var(--side) + var(--edge))}
      /* The panel of the ground's materials is wider than the others. */
      :host([data-layering]) .steer{right:calc(var(--edge) + 400px + var(--edge))}
      :host([data-agent]) .steer{top:calc(var(--below) + 58px)}
      :host([data-explore]) .steer,:host([data-expanded]) .steer{display:none}
      :host([data-steers]) .options{max-width:calc(100vw - var(--side) - 340px)}
    }`;

export function viewButtons(f: Forge) {
  const box = document.createElement("div");
  box.className = "steer";
  box.hidden = true;
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", "Move, zoom or turn the view");
  let held: { id: number; x: number; y: number; far: number } | undefined, dragged = false;
  const buttons = all.map(({ kind, icon, name, how }) => {
    const el = document.createElement("button"), svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"), shape = document.createElementNS("http://www.w3.org/2000/svg", "path");
    el.type = "button";
    el.dataset.steer = kind;
    el.title = name + " · " + how;
    el.setAttribute("aria-label", name);
    for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", stroke: "currentColor", "stroke-width": String(toolStroke), "stroke-linejoin": "round", "stroke-linecap": "round", fill: "none", "aria-hidden": "true" })) svg.setAttribute(k, v);
    shape.setAttribute("d", toolPaths[icon]);
    svg.append(shape);
    el.append(svg);
    el.addEventListener("pointerdown", (e) => {
      if (e.button || held) return;
      dragged = false;
      held = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0 };
      // The pointer may leave the button, and the window.
      el.setPointerCapture(e.pointerId);
      f.steering.begin();
    });
    el.addEventListener("pointermove", (e) => {
      if (held?.id !== e.pointerId) return;
      const dx = e.clientX - held.x, dy = e.clientY - held.y;
      if (!dragged) {
        if (Math.hypot(dx, dy) < slack) return;
        dragged = true;
      }
      held.x = e.clientX;
      held.y = e.clientY;
      f.steering.by(kind, dx, dy);
    });
    const end = (e: PointerEvent) => { if (held?.id === e.pointerId) held = undefined; };
    for (const over of ["pointerup", "pointercancel", "lostpointercapture"] as const) el.addEventListener(over, end);
    el.addEventListener("click", (e) => {
      // With a pointer the letters and the space bar go back to the view. From the keyboard the button keeps them.
      if (e.detail) el.blur();
      if (e.detail && dragged) { dragged = false; return; }
      f.steering.keep(f.steering.kept === kind ? undefined : kind);
    });
    box.append(el);
    return el;
  });
  return {
    box,
    update(shown: boolean) {
      if (box.hidden !== !shown) box.hidden = !shown;
      if (!shown) { held = undefined; return; }
      const kept = f.steering.kept;
      all.forEach(({ kind }, i) => {
        const pressed = String(kept === kind);
        if (buttons[i]!.getAttribute("aria-pressed") !== pressed) buttons[i]!.setAttribute("aria-pressed", pressed);
      });
    },
  };
}
