// The top bar in a narrow window: what stands in it changes (on foot or from above, with a headset, while a save needs a press), so a
// width alone doesn't say what fits. Word after word gives way to its picture until nothing has to scroll.

/** What gives way, the least missed first. `tight`, `least` and `bare` are of the whole bar. */
export const folds = ["Walk Fit", "Team HUD", "tight", "Preview", "Comments", "View VR", "least", "Explore", "bare"] as const;
export const foldStyle = `
      .top button[data-small]{font-size:0;gap:0;width:34px;padding:0;flex:none;justify-content:center}
      .top button[data-small][data-tool=Explore]{padding:0}
      .top[data-tight],.top[data-tight] section{gap:0}
      .top[data-tight] section+section{padding-left:3px}
      .top[data-tight] button:not([data-small]){padding:0 6px;gap:4px}
      .top[data-least] .mode button svg{display:none}
      .top[data-least] .where{min-width:120px}
      .top[data-bare] .brand{display:none}
      .top[data-bare] button[data-small],.top[data-bare] :is([data-tool=Worlds],[data-tool=Undo],[data-tool=Redo],[data-tool=Delete],[data-tool=Fullscreen],[data-tool=Tilt],[data-tool=XYZ]){width:29px;padding:0}`;

/** Folds as little as it can. `fits`: whether everything has its room as it stands. Returns how many went. */
export function fold(top: HTMLElement, button: (name: string) => HTMLElement | undefined, fits: () => boolean) {
  const put = (what: string, on: boolean) => {
    if (what === "tight" || what === "least" || what === "bare") top.toggleAttribute("data-" + what, on);
    else for (const name of what.split(" ")) button(name)?.toggleAttribute("data-small", on);
  };
  for (const what of folds) put(what, false);
  let n = 0;
  while (n < folds.length && !fits()) put(folds[n++]!, true);
  return n;
}

/** Below this, a save that needs a press takes the words of others before its own are cut. */
const SAID = 260;
/** Keeps the bar folded to its window and to what stands in it. Returns the way to end it. */
export function keepFolded(host: HTMLElement, top: HTMLElement, button: (name: string) => HTMLElement | undefined) {
  const where = top.querySelector<HTMLElement>(".where"), name = where?.querySelector("b"), now = where?.querySelector<HTMLElement>(".now");
  const fits = () => top.scrollWidth <= top.clientWidth &&
    !(now && !now.hidden && where!.offsetWidth < SAID && name!.scrollWidth > name!.clientWidth);
  const again = () => { if (top.clientWidth) fold(top, button, fits); };
  // Only the width: a scroll bar that came and went changes the height.
  let width = 0;
  const size = new ResizeObserver(() => { if (top.offsetWidth !== width) { width = top.offsetWidth; again(); } });
  // A button that comes or goes, and one whose word changes ("Overview").
  const inside = new MutationObserver(again), outside = new MutationObserver(again);
  size.observe(top);
  inside.observe(top, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["hidden"] });
  outside.observe(host, { attributes: true, attributeFilter: ["data-explore", "data-studio", "hidden"] });
  again();
  return () => { size.disconnect(); inside.disconnect(); outside.disconnect(); };
}
