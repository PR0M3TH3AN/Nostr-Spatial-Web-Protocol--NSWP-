/** Where a row lands that was taken out of a list and let go at `y`: the row it comes behind, or -1 for the first place. `mids`: the middle of each row. */
export function landing(mids: readonly number[], from: number, y: number): number {
  let after = -1;
  mids.forEach((mid, i) => { if (i !== from && mid < y) after = i; });
  return after;
}
/**
 * A grip on a row, for a mouse and for a finger: only it drags, so the sheet still scrolls under a finger everywhere else. With the
 * keyboard, and for whoever can't drag, the line's own page has Move up and Move down.
 */
export function grip(row: HTMLElement, list: () => HTMLElement[], scroller: HTMLElement, drop: (from: number, after: number) => void, holding: (on: boolean) => void) {
  const handle = document.createElement("span");
  handle.className = "grip";
  handle.textContent = "⠿";
  handle.setAttribute("aria-hidden", "true");
  // The browser takes no scroll or zoom from a finger here. 44 px to hit.
  handle.style.cssText = "touch-action:none;cursor:grab;flex:none;display:inline-flex;align-items:center;justify-content:center;width:44px;min-height:44px;margin:-8px 0 -8px -10px;font-size:20px;opacity:.75;user-select:none;-webkit-user-select:none";
  row.prepend(handle);
  let held: { id: number; from: number; y: number; top: number; at: number; mark: HTMLElement; rows: HTMLElement[]; timer: ReturnType<typeof setInterval> } | undefined;
  const mids = () => held!.rows.map((r) => (r === row ? 0 : r.getBoundingClientRect().top + r.offsetHeight / 2));
  const place = () => {
    if (!held) return;
    row.style.transform = `translateY(${held.at - held.y + scroller.scrollTop - held.top}px)`;
    const after = landing(mids(), held.from, held.at);
    if (after < 0) held.rows[0]!.before(held.mark); else held.rows[after]!.after(held.mark);
  };
  const end = (e?: PointerEvent) => {
    if (!held || (e && e.pointerId !== held.id)) return;
    const { from, at, mark, timer } = held, after = landing(mids(), from, at), let_go = e?.type === "pointerup";
    held = undefined;
    clearInterval(timer);
    mark.remove();
    row.style.cssText = row.dataset.look ?? "";
    delete row.dataset.look;
    window.removeEventListener("keydown", key, true);
    setTimeout(() => { holding(false); if (let_go) drop(from, after); }, 0);
  };
  const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); e.preventDefault(); end(); } };
  handle.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || held) return;
    e.preventDefault();
    e.stopPropagation();
    handle.setPointerCapture(e.pointerId);
    const rows = list(), mark = document.createElement("div");
    mark.style.cssText = "height:3px;margin:-2px 0 -1px;border-radius:2px;background:#ffd779;pointer-events:none";
    row.dataset.look = row.style.cssText;
    row.style.cssText += ";position:relative;z-index:2;opacity:.9;pointer-events:none;box-shadow:0 6px 18px #0008";
    held = { id: e.pointerId, from: rows.indexOf(row), y: e.clientY, top: scroller.scrollTop, at: e.clientY, mark, rows,
      // Held near an edge, the list goes on under it.
      timer: setInterval(() => {
        if (!held) return;
        const box = scroller.getBoundingClientRect(), by = held.at < box.top + 36 ? -7 : held.at > box.bottom - 36 ? 7 : 0;
        if (by) { scroller.scrollTop += by; place(); }
      }, 16) };
    holding(true);
    window.addEventListener("keydown", key, true);
    place();
  });
  handle.addEventListener("pointermove", (e) => { if (held?.id === e.pointerId) { held.at = e.clientY; place(); } });
  for (const over of ["pointerup", "pointercancel", "lostpointercapture"] as const) handle.addEventListener(over, end);
  // What the grip did is no press on the row.
  handle.addEventListener("click", (e) => { e.stopPropagation(); e.preventDefault(); });
}
