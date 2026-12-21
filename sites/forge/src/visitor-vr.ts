import type { WorldKit } from "../../shared/world.js";

/**
 * A VR button a visitor can see, beside the menu's mark. Play puts the kit's bar away as soon as a world has loaded,
 * and Enter VR went with it into the menu: someone with a headset on had to find it there (the owner's Quest test of
 * Bellwater starts with it, 2026-12-21). Shown only where the browser offers VR, outside VR and with the menu shut.
 */
export function visitorVR(kit: WorldKit) {
  const c = kit.controls, host = document.querySelector("nswp-hud"), root = host?.shadowRoot;
  const mark = root?.querySelector<HTMLElement>(".quiet"), xr = kit.editorXR?.();
  if (!root || !mark) return;
  const rule = document.createElement("style");
  const markWidth = parseFloat(getComputedStyle(mark).width) || 56;
  const side = (at: string) => `calc(max(12px,env(safe-area-inset-${at})) + ${markWidth + 8}px)`;
  rule.textContent = `.forge-vr{display:none;position:absolute;pointer-events:auto;min-width:56px;height:44px;padding:0 14px;place-items:center;
      border-radius:12px;font:inherit;font-weight:600;cursor:pointer}
    :host([data-presence="quiet"]:not([data-up])) .forge-vr:not([hidden]){display:grid}
    :host([data-corner^="top"]) .forge-vr{top:max(12px,env(safe-area-inset-top))}
    :host([data-corner^="bottom"]) .forge-vr{bottom:max(12px,env(safe-area-inset-bottom))}
    :host([data-corner$="left"]) .forge-vr{left:${side("left")}}
    :host([data-corner$="right"]) .forge-vr{right:${side("right")}}`;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "forge-vr glass";
  button.textContent = "VR";
  button.title = "Enter VR";
  button.setAttribute("aria-label", button.title);
  button.hidden = true;
  button.addEventListener("click", () => {
    // Space is a jump in play, not another press of this.
    button.blur();
    c.run("vr");
  });
  root.append(rule, button);
  let offered = false;
  const show = () => { button.hidden = !offered || !!xr?.isPresenting; };
  xr?.addEventListener("sessionstart", show);
  xr?.addEventListener("sessionend", show);
  // The kit adds the action once the browser has said whether it has VR, and hides it where it has none.
  const read = () => {
    if (!c.has("vr")) return false;
    offered = !!c.view().sections.find((s) => s.id === "view")?.items.some((i) => i.id === "vr");
    show();
    return true;
  };
  if (!read()) { const stop = c.subscribe(() => { if (read()) stop(); }); }
}
