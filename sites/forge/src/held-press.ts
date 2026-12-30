/**
 * A button held down stays the same button until it is let go: a panel drawn anew meanwhile would take the press with it,
 * and it would reach nobody. A slider too, for as long as it is dragged. `held()` says so; `redraw` is asked for once the press is over.
 */
export function heldPress(panel: EventTarget, page: EventTarget, redraw: () => void) {
  let held = false, after: ReturnType<typeof setTimeout> | undefined;
  const free = () => {
    clearTimeout(after);
    if (held) { held = false; queueMicrotask(redraw); }
  };
  // Let go elsewhere there is no click; under a finger the click may come a moment after.
  const letGo = () => { if (held) { clearTimeout(after); after = setTimeout(free, 100); } };
  panel.addEventListener("pointerdown", (e) => {
    clearTimeout(after);
    held = !!(e.composedPath()[0] as Element).closest?.("button,input[type=range]");
  });
  panel.addEventListener("click", free);
  page.addEventListener("pointerup", letGo, true);
  page.addEventListener("pointercancel", letGo, true);
  // The page's own blur only. A field left by this very press blurs too, and the button is still held.
  page.addEventListener("blur", (e) => { if (e.target === page) letGo(); }, true);
  return () => held;
}

/** A finger's click goes to whatever is under it by then, such as a sheet that its own tap opened. One that began on the canvas presses nothing else. */
export function tapStays(page: EventTarget, canvas: () => EventTarget | undefined) {
  let began = false;
  page.addEventListener("pointerdown", (e) => { began = (e as PointerEvent).pointerType === "touch" && e.target === canvas(); }, true);
  page.addEventListener("click", (e) => {
    const own = began;
    began = false;
    // A keyboard's or a screen reader's click has no detail, and no finger.
    if (own && (e as MouseEvent).detail && e.target !== canvas()) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
}
