/**
 * On a phone the Forge's tools lie at the top, and the game's own Health and Stamina begin below them, however many rows the
 * tools take. The kit's game HUD keeps a fixed distance from the top, which is less than the tools and their hint need.
 */
export function belowTools(tools: HTMLElement, wide: string) {
  const style = document.createElement("style");
  style.textContent = `@media not all and ${wide}{aside[aria-label="Game HUD"]:not([data-preview]){top:var(--forge-tools-end,67px)}}`;
  document.head.append(style);
  let last = 0;
  new ResizeObserver(() => {
    const box = tools.getBoundingClientRect(), end = Math.ceil(box.bottom) + 6;
    if (!box.height || end === last) return;
    document.documentElement.style.setProperty("--forge-tools-end", (last = end) + "px");
  }).observe(tools);
}
