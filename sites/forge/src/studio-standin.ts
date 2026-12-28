// STAND-IN. Delete this file and its line in tools.ts when the branch with the
// new top bar (claude/forge-editor-cleanup-ug5p8o) is joined: that one has the
// real World | Studio switch and puts the world's panels away by itself.
// It lets the Studio be tried before then, without a change to those files.
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";

export function studioStandin(kit: WorldKit, f: Forge) {
  if (typeof document === "undefined") return () => {};
  const css = document.createElement("style");
  css.textContent = `
.studio-switch{display:flex;gap:2px;padding:2px;margin-right:8px;background:#121212;border-radius:8px}
.studio-switch button{min-height:28px!important;padding:0 12px!important;font-size:12px!important}
.studio-switch button[aria-pressed=true]{background:#eee!important;color:#181818!important}
:host([data-model]) :is(.rail,.options,.inspector,.where,output,[data-tool=View],[data-tool=Tilt],[data-tool=Walk],[data-tool=Fit],[data-tool=XYZ],[data-tool=HUD],[data-tool=Preview],[data-tool=Delete],[data-tool=Comments],[data-tool=Team],[data-tool=Explore]){display:none!important}
.rail [data-tool=Studio]{display:none!important}`;
  const box = document.createElement("div");
  box.className = "studio-switch";
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", "Work in a world or in a model");
  const [world, model] = ["World", "Studio"].map(name => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = name;
    box.append(b);
    return b;
  });
  world.onclick = () => f.closeStudio();
  model.onclick = () => { if (!f.bench?.active) kit.controls.run("fg-tab-studio"); };
  let bar: Element | null | undefined, host: HTMLElement | null = null, sheet: HTMLElement | null = null;
  return () => {
    host ??= document.querySelector<HTMLElement>('aside[aria-label="Forge workspace"]');
    sheet ??= document.querySelector<HTMLElement>('aside[aria-label="Forge inspector"]');
    if (!host?.shadowRoot) return;
    if (!css.parentNode) host.shadowRoot.append(css);
    if (!bar?.isConnected) {
      bar = host.shadowRoot.querySelector(".top");
      bar?.prepend(box);
    }
    const on = !!f.bench?.active && f.studioShell && !f.inXR;
    if (host.hasAttribute("data-model") !== on) {
      host.toggleAttribute("data-model", on);
      world.setAttribute("aria-pressed", String(!on));
      model.setAttribute("aria-pressed", String(on));
    }
    if (!model.hasAttribute("aria-pressed")) { world.setAttribute("aria-pressed", "true"); model.setAttribute("aria-pressed", "false"); }
    if (sheet) sheet.style.display = on ? "none" : "";
  };
}
