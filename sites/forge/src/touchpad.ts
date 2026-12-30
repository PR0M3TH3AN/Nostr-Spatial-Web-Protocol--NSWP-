// Two fingers on a laptop's touchpad and the wheel of a mouse reach a page as the same event. This tells them apart by how they scroll.
// The owner, 29 December 2026: "Its hard to navigate on laptop. The current method works great with a real mouse." So a mouse has to stay
// exactly as it is, and whatever isn't plainly a touchpad counts as a wheel.

type Scroll = Pick<WheelEvent, "deltaX" | "deltaY" | "deltaMode" | "timeStamp"> & { wheelDeltaX?: number; wheelDeltaY?: number };
/** Quiet for longer than this, and the next scroll is a new gesture. */
const pauseMs = 200;

const onMac = () => /mac/i.test(globalThis.navigator?.platform ?? "");
/** How one scroll looks by itself. */
export function looksLike(e: Omit<Scroll, "timeStamp">, mac = onMac()): "touchpad" | "wheel" {
  // Firefox gives a wheel in lines.
  if (e.deltaMode) return "wheel";
  const x = Math.abs(e.deltaX), y = Math.abs(e.deltaY);
  if (!x && !y) return "wheel";
  // No wheel turns both ways at once.
  if (x && y) return "touchpad";
  const delta = x || y, ticks = Math.abs((x ? e.wheelDeltaX : e.wheelDeltaY) ?? 0), 
    // The browser rounds the ticks to whole ones.
    thrice = Math.abs(ticks - 3 * delta) < 1.5;
  // A wheel's notch is 120 of them, and a fine wheel gives a half, a quarter or an eighth of that.
  if (ticks >= 15 && ticks % 15 === 0 && !thrice) return "wheel";
  // On a Mac both come as three times the distance. There a touchpad scrolls by whole points and a wheel doesn't.
  if (mac && thrice && !Number.isInteger(delta)) return "wheel";
  // Fingers begin slowly. A scroll that begins with a leap may be either.
  return delta < 40 ? "touchpad" : "wheel";
}

/** Two fingers spreading come as a wheel with Ctrl. The browser gives them a wheel's whole notch, but not its way. */
export const spreads = (e: Omit<Scroll, "timeStamp"> & { ctrlKey?: boolean }, mac = onMac()) =>
  !!e.ctrlKey && !e.deltaMode && Math.abs(e.deltaY) < 40 && (Math.abs(e.wheelDeltaY ?? 0) === 120 || looksLike(e, mac) === "touchpad");

/** Settled with the first scroll of a gesture, and kept until the fingers rest. */
export class ScrollKind {
  private at = -Infinity;
  kind: "touchpad" | "wheel" = "wheel";
  /** Whether the last scroll began a gesture. */
  fresh = false;
  told(e: Scroll & { ctrlKey?: boolean }) {
    this.fresh = !(e.timeStamp - this.at < pauseMs);
    this.at = e.timeStamp;
    // Fingers that spread and then slide on without resting are still fingers.
    if (spreads(e)) this.kind = "touchpad";
    else if (this.fresh) this.kind = looksLike(e);
    return this.kind;
  }
}

const key = "forge.touchpad";
let turns: boolean | undefined;
/** Whether two fingers turn the view, as they do unless somebody chose otherwise on this device. */
export function fingersTurn() {
  if (turns === undefined) try { turns = localStorage.getItem(key) !== "zoom"; } catch { turns = true; }
  return turns;
}
export function setFingersTurn(on: boolean) {
  turns = on;
  try { if (on) localStorage.removeItem(key); else localStorage.setItem(key, "zoom"); } catch { /* this visit only */ }
}
export const touchpadRow = (section: string, hidden: () => boolean) => ({
  id: "fg-access-touchpad", section, hidden, label: () => "Two fingers on a touchpad · " + (fingersTurn() ? "Turn" : "Zoom"),
  act() { setFingersTurn(!fingersTurn()); },
});
