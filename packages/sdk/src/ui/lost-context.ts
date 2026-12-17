/**
 * The world's picture lost, and back (docs/backlog/headset-lost-context.md). A phone or a headset can take a page's
 * WebGL context away (another app wanted the memory, the GPU was reset); the browser may give it back a moment
 * later. three.js draws again by itself once it does. Until then the page behind the canvas showed: a white screen
 * with nothing said, the worst thing a stranger can meet. Now, while it is lost, the canvas wears the world's own
 * background colour and says so in words, over it; still lost after a while, it says so and offers a reload.
 *
 * In a headset nothing at all can be drawn without the context, and the session's layer is made from the old one: the
 * kit ends the session (three.ts), so the visitor is back on the page, reading why, with one press back into VR once
 * the picture is back. It is never started while the context is lost.
 */

/** What is said while the picture is lost, and when it hasn't come back by itself. */
export const LOST_SAYS = {
  lost: "The world stopped drawing for a moment. It will come back.",
  stuck: "The world couldn't start drawing again by itself.",
  reload: "Reload",
  /** On the way back into VR, while it waits. */
  vr: "Back into VR as soon as the world draws again.",
  /** Enter VR pressed while it is lost. */
  vrHeld: "VR can start once the world draws again.",
} as const;

/** How long the picture is waited for before a reload is offered. */
export const LOST_STUCK_MS = 10_000;

export interface LostContext {
  /** Lost now. */
  lost(): boolean;
  /** Lost at some time on this page: a session started now must make the context XR-compatible again. */
  everLost(): boolean;
  /** Resolves once the picture is back (at once while it isn't lost). */
  back(): Promise<void>;
  /**
   * Its words kept quiet while something over it says the same (the offer to go back into VR), so the two never cross;
   * the colour stays. Said again once that has gone.
   */
  hush(quiet: boolean): void;
  dispose(): void;
}

/**
 * Watch `canvas`'s context. `color` is the world's background, as a CSS colour, read at each loss. `onLost` and
 * `onBack` are told as it goes and comes.
 */
export function watchLostContext(canvas: HTMLCanvasElement | undefined, o: { color?: () => string; onLost?: () => void; onBack?: () => void; stuckMs?: number } = {}): LostContext {
  // A renderer with no canvas of its own (a test's stand-in): nothing to watch, never lost.
  if (!canvas?.style || typeof canvas.addEventListener !== "function")
    return { lost: () => false, everLost: () => false, back: () => Promise.resolve(), hush: () => {}, dispose: () => {} };
  let lostNow = false;
  let ever = false;
  let waiters: (() => void)[] = [];
  let veil: HTMLDivElement | null = null;
  let said: HTMLParagraphElement | null = null;
  let quiet = false;
  let stuck: ReturnType<typeof setTimeout> | undefined;
  const wasBackground = canvas.style.backgroundColor;
  const place = () => {
    if (!veil) return;
    const r = canvas.getBoundingClientRect();
    Object.assign(veil.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  };
  const show = () => {
    const color = o.color?.() ?? "#05080c";
    // The canvas shows the colour where it has nothing drawn, so no white flashes through at its edges either.
    canvas.style.backgroundColor = color;
    veil = document.createElement("div");
    veil.id = "nswp-lost";
    veil.setAttribute("role", "status");
    veil.setAttribute("aria-live", "polite");
    // Under the offer to go back into VR (z 50) and the menu, over the world.
    Object.assign(veil.style, { position: "fixed", zIndex: "40", display: "grid", placeContent: "center", justifyItems: "center", gap: "16px", padding: "24px", boxSizing: "border-box", background: color, color: "#eef5fb", textAlign: "center", font: "600 clamp(18px, 3vw, 26px)/1.35 system-ui, sans-serif", pointerEvents: "none" });
    const words = document.createElement("p");
    words.style.margin = "0";
    words.style.maxWidth = "32em";
    words.textContent = LOST_SAYS.lost;
    words.style.visibility = quiet ? "hidden" : "visible";
    said = words;
    veil.append(words);
    document.body.append(veil);
    place();
    addEventListener("resize", place);
    stuck = setTimeout(() => {
      if (!veil) return;
      words.textContent = LOST_SAYS.stuck;
      // Over whatever waits on the picture (the offer to go back into VR): it isn't coming back by itself.
      words.style.visibility = "visible";
      veil.style.zIndex = "60";
      const again = document.createElement("button");
      again.type = "button";
      again.id = "nswp-lost-reload";
      again.textContent = LOST_SAYS.reload;
      Object.assign(again.style, { pointerEvents: "auto", font: "700 20px/1 system-ui, sans-serif", padding: "14px 28px", border: "0", borderRadius: "12px", background: "#eef5fb", color: "#04070b", cursor: "pointer" });
      again.addEventListener("click", () => location.reload());
      veil.append(again);
    }, o.stuckMs ?? LOST_STUCK_MS);
  };
  const hide = () => {
    clearTimeout(stuck);
    removeEventListener("resize", place);
    veil?.remove();
    veil = null;
    said = null;
    canvas.style.backgroundColor = wasBackground;
  };
  const onLost = () => {
    if (lostNow) return;
    lostNow = true;
    ever = true;
    show();
    o.onLost?.();
  };
  const onBack = () => {
    if (!lostNow) return;
    lostNow = false;
    hide();
    const now = waiters;
    waiters = [];
    for (const fn of now) fn();
    o.onBack?.();
  };
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onBack);
  return {
    lost: () => lostNow,
    everLost: () => ever,
    back: () => (lostNow ? new Promise<void>((done) => waiters.push(done)) : Promise.resolve()),
    hush(on) {
      quiet = on;
      // Only the words: the veil's colour stays over the page, so nothing white shows through what is over it.
      if (said && said.textContent === LOST_SAYS.lost) said.style.visibility = on ? "hidden" : "visible";
    },
    dispose() {
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onBack);
      hide();
    },
  };
}

/**
 * For trying it on a real headset (the owner's Quest check): with `?lose-picture` in the address, the world's picture
 * is lost on purpose `afterMs` into a session, and given back `forMs` later, as a phone or a headset might. Nothing
 * happens without it. Returns whether it was asked for.
 */
export function practiceLostPicture(gl: WebGLRenderingContext | WebGL2RenderingContext, o: { afterMs?: number; forMs?: number } = {}): boolean {
  if (typeof location === "undefined" || !new URLSearchParams(location.search).has("lose-picture")) return false;
  const lose = gl.getExtension("WEBGL_lose_context");
  if (!lose) return false;
  setTimeout(() => {
    lose.loseContext();
    setTimeout(() => lose.restoreContext(), o.forMs ?? 4000);
  }, o.afterMs ?? 8000);
  return true;
}
