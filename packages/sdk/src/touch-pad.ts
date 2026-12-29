/**
 * The stick and buttons a touch screen gets where a place offers them and the visitor says yes (`controls.offer({ pad
 * })`; docs/plans/intent-in-every-mode.md, section 5, step 6). The owner chose from pictures, 2026-12-02: the bar
 * stepped aside while it is up, upright and on its side alike.
 *
 * - **The stick under the left thumb:** walk, the way it is pushed; pushed right out (`RUN_PAST`), run. A touch near
 *   its middle (`STICK_REST`) is nothing, so a thumb resting on it doesn't creep.
 * - **The buttons under the right:** Fire large, Reload and Crouch small, round the corner and up the right edge.
 *   Upright, Reload above Fire and Crouch below it; on its side, Crouch in the corner, Reload over it, Fire over that,
 *   so the held thing, low and right of the middle, has the buttons to its right and above, never over it.
 * - **The view between still drags to look,** and a tap on a target there still fires at it.
 *
 * What each button does is its meaning (`fire`, `reload`, `crouch`): the held item's own presses where something is
 * held, and a world's `means` hears them the same as any way of playing gives them. A button for a meaning nothing
 * here has isn't shown. The sizes are the playground's (nswp-agents D177).
 */
import { rgb, type UiTheme } from "./ui/theme.js";
import { addViewCover, keepAboveBars } from "./view-covers.js";
import { hypot } from "@nswp/core";

/** Pushed this far out of the stick's reach (0 to 1), a walk is a run. */
export const RUN_PAST = 0.85;
/** Nearer its middle than this (0 to 1), the stick is at rest. */
export const STICK_REST = 0.18;
/** The stick's ring and its knob, and the buttons, across, in CSS pixels. */
export const PAD_SIZES = { ring: 120, knob: 52, fire: 78, small: 54, gap: 12, edge: 18, foot: 18 } as const;

/** What the buttons are for now: their words, or "" where there is nothing to do with one. */
export interface PadButtons {
  fire: string;
  reload: string;
  crouch: string;
  /** What is on of the held thing's lamp and laser ("Light", "Off"), where it has one. */
  light?: string;
}

export interface TouchPad {
  /** Show it, with these buttons, in these colours; or put it away with null. */
  show(buttons: PadButtons | null, theme: UiTheme): void;
  /** Where the stick is pushed now: across (+ right) and ahead (+ up the screen), each -1 to 1, and whether to run. */
  readonly stick: { x: number; y: number; run: boolean };
  /** Whether it is showing. */
  readonly up: boolean;
  /** What is showing, for tests and for keeping a held thing clear of it: each part's words and box. */
  info(): { up: boolean; upright: boolean; parts: { part: "stick" | "fire" | "reload" | "crouch" | "light"; label: string; x: number; y: number; w: number; h: number }[] };
  dispose(): void;
}

const CSS = `
  .stick, button { position: absolute; pointer-events: auto; touch-action: none; -webkit-tap-highlight-color: transparent; user-select: none; -webkit-user-select: none; }
  .stick { left: max(${PAD_SIZES.edge}px, env(safe-area-inset-left)); bottom: calc(max(${PAD_SIZES.foot}px, env(safe-area-inset-bottom)) + 8px); width: ${PAD_SIZES.ring}px; height: ${PAD_SIZES.ring}px; border-radius: 50%;
    border: 2px solid rgba(var(--accent-rgb), 0.6); background: rgba(var(--glass-rgb), 0.35); box-sizing: border-box; }
  .knob { position: absolute; left: 50%; top: 50%; width: ${PAD_SIZES.knob}px; height: ${PAD_SIZES.knob}px; margin: -${PAD_SIZES.knob / 2}px 0 0 -${PAD_SIZES.knob / 2}px; border-radius: 50%;
    background: rgba(var(--accent-rgb), 0.35); border: 2px solid var(--accent); box-sizing: border-box; pointer-events: none; }
  button { border-radius: 50%; border: 2px solid var(--accent); color: var(--ink); background: rgba(var(--glass-rgb), 0.55); box-sizing: border-box;
    font: 650 15px system-ui, "Segoe UI", Roboto, sans-serif; text-shadow: 0 1px 2px rgba(0, 0, 0, 0.7); display: flex; align-items: center; justify-content: center; padding: 0;
    backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); }
  button.down { background: rgba(var(--accent-rgb), 0.45); }
  button:focus-visible { outline: 3px solid var(--ink); outline-offset: 2px; }
  .fire { width: ${PAD_SIZES.fire}px; height: ${PAD_SIZES.fire}px; background: rgba(var(--accent-rgb), 0.28); }
  .reload, .crouch, .light { width: ${PAD_SIZES.small}px; height: ${PAD_SIZES.small}px; font-size: 12px; }
  .sight { position: absolute; left: 50%; top: 50%; width: 34px; height: 34px; margin: -17px 0 0 -17px; border-radius: 50%;
    border: 2px solid var(--ink); box-shadow: 0 0 0 2px rgba(0, 0, 0, 0.45); box-sizing: border-box; pointer-events: none; }
  [hidden] { display: none !important; }
`;

export function createTouchPad(o: { fire(down: boolean): void; reload(): void; crouch(down: boolean): void; light?(): void }): TouchPad {
  const empty: TouchPad = { show() {}, stick: { x: 0, y: 0, run: false }, up: false, info: () => ({ up: false, upright: true, parts: [] }), dispose() {} };
  if (typeof document === "undefined" || typeof document.createElement !== "function") return empty;
  const host = document.createElement("div");
  host.setAttribute("data-nswp", "touch-pad");
  // Over the controls' own layer, as the thumb buttons are, so a message never covers Fire.
  host.style.cssText = "position:fixed;inset:0;z-index:2147483001;pointer-events:none;display:none";
  const root = host.attachShadow({ mode: "open" });
  // A constructed stylesheet, not a <style> element: a strict content security policy refuses inline styles.
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    root.adoptedStyleSheets = [sheet];
  } catch {
    const style = document.createElement("style");
    style.textContent = CSS;
    root.appendChild(style);
  }
  const parts = document.createElement("div");
  parts.innerHTML = `<div class="sight" part="sight"></div><div class="stick" part="stick" role="slider" aria-label="Walk"><div class="knob"></div></div><button class="fire" type="button"></button><button class="reload" type="button"></button><button class="crouch" type="button"></button><button class="light" type="button" hidden></button>`;
  root.append(...parts.childNodes);
  const sightEl = root.querySelector(".sight") as HTMLElement;
  const stickEl = root.querySelector(".stick") as HTMLElement;
  const knob = root.querySelector(".knob") as HTMLElement;
  const fire = root.querySelector(".fire") as HTMLButtonElement;
  const reload = root.querySelector(".reload") as HTMLButtonElement;
  const crouch = root.querySelector(".crouch") as HTMLButtonElement;
  const light = root.querySelector(".light") as HTMLButtonElement;

  const stick = { x: 0, y: 0, run: false };
  let touching: number | null = null;
  const moveStick = (e: PointerEvent) => {
    const r = stickEl.getBoundingClientRect();
    const reach = r.width / 2;
    let dx = (e.clientX - (r.left + reach)) / reach;
    let dy = (e.clientY - (r.top + reach)) / reach;
    const far = hypot(dx, dy);
    if (far > 1) (dx /= far), (dy /= far);
    const out = Math.min(1, far);
    knob.style.transform = `translate(${dx * reach * 0.6}px, ${dy * reach * 0.6}px)`;
    if (out < STICK_REST) {
      stick.x = stick.y = 0;
      stick.run = false;
      return;
    }
    stick.x = dx;
    stick.y = -dy;
    stick.run = out >= RUN_PAST;
  };
  const letGo = () => {
    touching = null;
    stick.x = stick.y = 0;
    stick.run = false;
    knob.style.transform = "";
  };
  stickEl.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    e.stopPropagation();
    touching = e.pointerId;
    try {
      stickEl.setPointerCapture(e.pointerId);
    } catch {
      /* a stand-in pointer */
    }
    moveStick(e);
  });
  stickEl.addEventListener("pointermove", (e) => {
    if (e.pointerId === touching) moveStick(e);
  });
  for (const end of ["pointerup", "pointercancel", "lostpointercapture"]) stickEl.addEventListener(end, (e) => (e as PointerEvent).pointerId === touching && letGo());

  /** A button pressed as the finger goes down, and let up as it lifts: the press is the button's alone. */
  const press = (button: HTMLButtonElement, down: () => void, up?: () => void) => {
    let held = false;
    button.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      button.classList.add("down");
      held = true;
      down();
    });
    for (const end of ["pointerup", "pointercancel", "pointerleave"])
      button.addEventListener(end, () => {
        button.classList.remove("down");
        if (held) up?.();
        held = false;
      });
    button.addEventListener("click", (e) => {
      if (e.detail === 0) (down(), up?.());
    });
    button.addEventListener("contextmenu", (e) => e.preventDefault());
  };
  press(fire, () => o.fire(true), () => o.fire(false));
  press(reload, () => o.reload());
  press(crouch, () => o.crouch(true), () => o.crouch(false));
  press(light, () => o.light?.());

  /** Round the corner: upright, Reload above Fire and Crouch below it; on its side, up the right edge. */
  const layOut = () => {
    const upright = innerHeight >= innerWidth;
    const { fire: F, small: S, gap: G, edge: E, foot: B } = PAD_SIZES;
    const at = (b: HTMLElement, right: number, bottom: number) => {
      b.style.right = `calc(max(${E}px, env(safe-area-inset-right)) + ${right}px)`;
      b.style.bottom = `calc(max(${B}px, env(safe-area-inset-bottom), ${barFoot + 8}px) + ${bottom}px)`;
    };
    const inset = (F - S) / 2;
    stickEl.style.bottom = `calc(max(${B}px, env(safe-area-inset-bottom), ${barFoot + 8}px) + 8px)`;
    if (upright) {
      at(crouch, inset, 0);
      at(fire, 0, S + G);
      at(reload, inset, S + G + F + G);
      at(light, F + G, S + G + inset);
    } else {
      at(crouch, inset, 0);
      at(reload, inset, S + G);
      at(fire, 0, 2 * (S + G));
      at(light, F + G, 2 * (S + G) + inset);
    }
    return upright;
  };
  // The page makes one pad and keeps it; its listener goes with it all the same (`dispose`).
  const onResize = () => void (shown && layOut());
  addEventListener("resize", onResize);

  let shown = false;
  let attached = false;
  const label = (b: HTMLButtonElement, words: string) => {
    b.textContent = words;
    b.hidden = !words;
    b.setAttribute("aria-label", words);
  };
  // The stick and buttons over the view: the kit's own, so what the visitor holds keeps clear of them (view-covers.ts).
  const stopCover = addViewCover(() => pad.info().parts.map((b) => ({ x: b.x, y: b.y, width: b.w, height: b.h })), "buttons");
  // Above the bars at the foot of the view, whoever draws them: the kit's own, or a client's menu over this world,
  // which used to be drawn over the buttons (the owner, 2026-12-03: "hidden behind the HUB bar").
  let barFoot = 0;
  const stopAbove = keepAboveBars((foot) => {
    barFoot = foot;
    if (shown) layOut();
  });
  const pad: TouchPad = {
    show(buttons, theme) {
      if (!buttons) {
        host.style.display = "none";
        shown = false;
        letGo();
        return;
      }
      if (!attached) {
        document.body.appendChild(host);
        attached = true;
      }
      host.style.setProperty("--ink", theme.ink);
      host.style.setProperty("--accent", theme.accent);
      host.style.setProperty("--accent-rgb", rgb(theme.accent));
      host.style.setProperty("--glass-rgb", rgb(theme.glass));
      label(fire, buttons.fire);
      label(reload, buttons.reload);
      label(crouch, buttons.crouch);
      label(light, buttons.light ?? "");
      if (buttons.light) light.setAttribute("aria-label", `Light and laser: ${buttons.light}`);
      // The sight shows where Fire goes; with nothing to fire there is nothing to aim.
      sightEl.hidden = !buttons.fire;
      layOut();
      host.style.display = "block";
      shown = true;
    },
    get stick() {
      return stick;
    },
    get up() {
      return shown;
    },
    info() {
      if (!shown) return { up: false, upright: innerHeight >= innerWidth, parts: [] };
      const box = (part: "stick" | "fire" | "reload" | "crouch" | "light", el: HTMLElement) => {
        const r = el.getBoundingClientRect();
        return { part, label: el.textContent ?? "", x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
      };
      return {
        up: true,
        upright: innerHeight >= innerWidth,
        parts: [box("stick", stickEl), ...([["fire", fire], ["reload", reload], ["crouch", crouch], ["light", light]] as const).filter(([, b]) => !b.hidden).map(([p, b]) => box(p, b))],
      };
    },
    dispose() {
      removeEventListener("resize", onResize);
      stopCover();
      stopAbove();
      host.remove();
      attached = false;
      shown = false;
    },
  };
  return pad;
}
