// The comment panel on a flat screen in the kit's own colours, the visitor's choice of them included. In a headset the kit draws it.
import type { WorldKit } from "../../shared/world.js";

type Theme = WorldKit["controls"]["theme"];
export const commentLook = `
 :host([data-comments]){background:color-mix(in srgb,var(--kit-glass) 94%,transparent);border-color:color-mix(in srgb,var(--kit-accent) 45%,transparent);color:var(--kit-ink)}
 :host([data-comments]) header{border-color:color-mix(in srgb,var(--kit-accent) 30%,transparent)}
 :host([data-comments]) :is(b,p,label){color:color-mix(in srgb,var(--kit-ink) 78%,transparent)}
 :host([data-comments]) button{background:color-mix(in srgb,var(--kit-accent) 12%,transparent)}
 :host([data-comments]) button:hover{background:color-mix(in srgb,var(--kit-accent) 26%,transparent);color:var(--kit-ink)}
 :host([data-comments]) input{background:color-mix(in srgb,var(--kit-ink) 7%,transparent)}
 :host([data-comments]) :is(button,input):focus-visible{outline-color:var(--kit-ink)}
 :host([data-comments]) button[data-tone=primary],:host([data-comments]) button[data-tone=primary]:hover{background:var(--kit-accent);color:var(--kit-glass);font-weight:600}
 :host([data-comments]) button[data-tone=warn]{color:var(--kit-warn);border:1px solid color-mix(in srgb,var(--kit-warn) 55%,transparent)}
`;
export function kitColours(host: HTMLElement, on: boolean, theme: Theme) {
  host.toggleAttribute("data-comments", on);
  if (on) for (const k of ["accent", "ink", "glass", "warn"] as const) host.style.setProperty("--kit-" + k, theme[k]);
}
