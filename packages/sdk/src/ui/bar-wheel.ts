/** Reduce a trackpad gesture or a physical wheel notch to one direction. Never send raw input to a frame. */
export function barWheel() {
  let amount = 0, last = -Infinity;
  return (e: WheelEvent) => {
    if (e.defaultPrevented || e.buttons || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey ||
        Math.abs(e.deltaY) <= Math.abs(e.deltaX) || !Number.isFinite(e.deltaY)) return 0;
    if (e.timeStamp - last > 180 || amount * e.deltaY < 0) amount = 0;
    last = e.timeStamp;
    amount += e.deltaMode === 0 ? e.deltaY : Math.sign(e.deltaY) * 48;
    if (Math.abs(amount) < 40) return 0;
    amount = 0;
    return e.deltaY < 0 ? -1 : 1;
  };
}
export const overWorld = (e: WheelEvent) => {
  const el = e.composedPath()[0] as HTMLElement | undefined;
  return el?.tagName === "CANVAS" || el?.tagName === "BODY";
};
