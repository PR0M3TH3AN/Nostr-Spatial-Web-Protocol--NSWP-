import { hudPreviewStyle, uxFixes } from "./ux-fixes.js";
import { addViewCover } from "nswp-sdk/three";

/** The Forge's own panels over the view: the tools, the inspector and My Worlds. */
const OWN = 'aside[aria-label^="Forge "]';

/**
 * On a phone the Forge's tools lie at the top, and what others say stands clear of them. The game's Health and Stamina begin
 * below them, however many rows the tools take: the kit's game HUD keeps a fixed distance from the top, which is less than the
 * tools and their hint need. And the kit is told of the panels, so that "Signed in as …" stands below them and only the newest
 * note lies over one. `playing`: nothing is told then, since what somebody holds would keep clear of the panels too.
 */
export function belowTools(tools: HTMLElement, wide: MediaQueryList, playing: () => boolean) {
  const style = document.createElement("style");
  style.textContent = `@media not all and ${wide.media}{aside[aria-label="Game HUD"]:not([data-preview]){top:var(--forge-tools-end,67px)}}`;
  if (uxFixes.open) style.textContent += hudPreviewStyle;
  document.head.append(style);
  let last = 0;
  new ResizeObserver(() => {
    const box = tools.getBoundingClientRect(), end = Math.ceil(box.bottom) + 6;
    if (!box.height || end === last) return;
    document.documentElement.style.setProperty("--forge-tools-end", (last = end) + "px");
  }).observe(tools);
  addViewCover(() => (wide.matches || playing() ? [] : [...document.querySelectorAll(OWN)].map((el) => el.getBoundingClientRect()).filter((r) => r.height > 0)));
}
