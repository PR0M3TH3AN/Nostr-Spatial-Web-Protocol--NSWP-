/**
 * On a phone a panel opens where the finger is that asked for it, and the click that ends this very tap would press whatever has come
 * to lie there. So for a moment only a click counts whose press began in the panel. Keys and the Forge's own calls have no press.
 */
export function ownPresses(host: EventTarget, now = () => performance.now()) {
  let until = 0;
  host.addEventListener("pointerdown", () => { until = 0; }, true);
  host.addEventListener("click", (e) => {
    if (now() > until || !(e as MouseEvent).detail) return;
    e.stopImmediatePropagation();
    e.preventDefault();
  }, true);
  return { opened() { until = now() + 700; } };
}
