import { toolPaths, toolStroke } from "./tool-icons.js";
import { gripsFor, transformTools, type Operation, type Subject, type TransformTool } from "./transform-handles.js";
import type { Forge } from "./forge.js";

// The owner, 27 December 2026: no menu buttons that step a move, a turn or a size. Widgets in the scene, chosen on a small toolbar
// beside the axes. This is that toolbar. The wrist has the same three choices (tools.ts, arm-workspace.ts).

export const toolNames: Record<TransformTool, string> = { move: "Move", scale: "Scale", rotate: "Rotate" };
export const toolIcons = { move: "Move", scale: "Scale", rotate: "Rotate" } as const;
/** Letters that work while something is chosen. */
export const toolKeys: Record<string, TransformTool> = { KeyM: "move", KeyS: "scale", KeyR: "rotate" };

/** A piece just drawn is chosen too, though its drawing tool is still in hand. */
export const drawnPiece = (f: Pick<Forge, "blockout">) =>
  ["wall", "room", "floor", "path"].includes(f.blockout.tool ?? "") && !f.blockout.drawing && !!f.blockout.selectedBlock;
/** The grips the chosen thing has, or undefined where nothing is chosen. */
export const gripsNow = (f: Pick<Forge, "blockout" | "handles">) => f.handles.source?.axes ?? (drawnPiece(f) ? "xyzrs" : undefined);

export const transformStyle = (wide: string) => `
    .grips{position:fixed;z-index:1;display:flex;gap:3px;padding:4px;box-sizing:border-box;pointer-events:auto;
      border:1px solid var(--line);background:var(--panel);border-radius:10px;box-shadow:0 3px 10px #0003;right:84px;bottom:20px}
    .grips button{width:52px;min-width:52px;height:48px;min-height:48px;padding:0;justify-content:center;border-radius:7px}
    .grips button svg{width:21px;height:21px}
    .grips button[hidden]{display:none}
    .grips button[data-grip=edit]{width:auto;padding:0 14px;white-space:nowrap}
    :host([data-explore]) .grips,:host([data-expanded]) .grips{display:none}
    @media ${wide}{
      .grips{right:calc(var(--edge) + 6px);bottom:18px}
      :host([data-axes]) .grips{right:calc(var(--edge) + 104px)}
      .grips button{width:auto;min-width:0;height:36px;min-height:36px;padding:0 9px 0 7px}
      .grips button svg{width:19px;height:19px}
      /* The hint in the middle ends before them. */
      :host([data-grips]) output{max-width:max(218px,calc(100vw - 760px))}
    }
    @media ${wide} and (max-width:1240px){:host([data-grips]) output strong{border:0;padding:0}}`;

/** Move, scale, rotate, just left of the axes. It is there only while something is chosen. */
export function transformToolbar(f: Forge) {
  const box = document.createElement("div");
  box.className = "grips";
  box.hidden = true;
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", "Move, scale or rotate");
  const buttons = transformTools.map((tool) => {
    const el = document.createElement("button"), svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"),
      shape = document.createElementNS("http://www.w3.org/2000/svg", "path"), [key] = Object.entries(toolKeys).find(([, t]) => t === tool)!;
    el.type = "button";
    el.dataset.grip = tool;
    el.title = toolNames[tool] + " (" + key.slice(-1) + ")";
    el.setAttribute("aria-label", toolNames[tool]);
    el.setAttribute("aria-keyshortcuts", key.slice(-1));
    for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", stroke: "currentColor", "stroke-width": String(toolStroke), "stroke-linejoin": "round", "stroke-linecap": "round", fill: "none", "aria-hidden": "true" })) svg.setAttribute(k, v);
    shape.setAttribute("d", toolPaths[toolIcons[tool]]);
    svg.append(shape);
    el.append(svg, toolNames[tool]);
    el.onclick = () => {
      el.blur();
      if (!f.transitioning) f.setTransformTool(tool);
    };
    box.append(el);
    return el;
  });
  // A model of the world has no widgets here. It has its way to the Studio, in the same place.
  const edit = document.createElement("button");
  edit.type = "button";
  edit.dataset.grip = "edit";
  edit.textContent = "Edit copy";
  edit.hidden = true;
  edit.onclick = () => { edit.blur(); f.chosenModel.edit(); };
  box.append(edit);
  return {
    box,
    update(shown: boolean) {
      const model = shown ? f.chosenModel?.name : undefined, axes = shown && !model ? gripsNow(f) : undefined, none = !axes && !model;
      if (box.hidden !== none) box.hidden = none;
      if (edit.hidden !== !model) {
        edit.hidden = !model;
        for (const el of buttons) el.hidden = !!model;
        box.setAttribute("aria-label", model ? "The chosen model" : "Move, scale or rotate");
      }
      if (model) edit.title = "Edit a copy of " + model + " in the Studio (double-click)";
      if (!axes) return;
      // With a drawing tool in hand none is pressed: the next drag still draws.
      const on = f.handles.source ? f.handles.usable : undefined;
      transformTools.forEach((tool, i) => {
        const el = buttons[i]!, pressed = String(on === tool), off = !gripsFor(axes, tool);
        if (el.getAttribute("aria-pressed") !== pressed) el.setAttribute("aria-pressed", pressed);
        if (el.disabled !== off) el.disabled = off;
      });
    },
  };
}

/**
 * The arrow keys on the chosen thing, for whoever doesn't use a pointer: they move it, turn it or size it, by the tool that is
 * chosen. Left, right, up and down go the way they point on the screen. `right`: where the screen's right is on the map (x, z).
 */
export function keyStep(code: string, shift: boolean, tool: TransformTool, s: Pick<Subject, "axes" | "step" | "angle">, right: { x: number; z: number }): [Operation, number] | undefined {
  const step = shift ? 10 : s.step > 1 ? s.step : 100, side = code === "ArrowRight" ? 1 : code === "ArrowLeft" ? -1 : 0,
    up = code === "ArrowUp" ? 1 : code === "ArrowDown" ? -1 : 0, lift = code === "PageUp" ? 1 : code === "PageDown" ? -1 : 0;
  if (!side && !up && !lift) return;
  if (tool === "rotate") return s.axes.includes("r") && !lift ? ["turn", (up || -side) * (shift ? 1 : s.angle > 1 ? s.angle : 15)] : undefined;
  if (tool === "scale") return s.axes.includes("s") && !lift ? ["size", up + side > 0 ? (shift ? 1.01 : 1.1) : shift ? .99 : .9] : undefined;
  if (lift) return s.axes.includes("y") ? ["y", lift * step] : undefined;
  // The screen's right and its far side, each on the map's nearer axis.
  const alongX = Math.abs(right.x) >= Math.abs(right.z);
  const [axis, sign] = side ? (alongX ? ["x", Math.sign(right.x)] as const : ["z", Math.sign(right.z)] as const) :
    (alongX ? ["z", -Math.sign(right.x)] as const : ["x", Math.sign(right.z)] as const);
  return s.axes.includes(axis) ? [axis, (side || up) * sign * step] : undefined;
}
