/**
 * A press means the key it began on (docs/backlog/a-press-means-the-key-it-began-on.md): it counts where it goes down
 * and comes up on the same thing, and that thing still means the same. Otherwise nothing happens.
 *
 * The flat menu isn't drawn anew under a press, but only for 1.2 s (`PRESS_MS`, ui/hud.ts). Held longer, it is, and a
 * browser gives a finger's press to whatever stands there as it ends. This is heard before anything of the menu's own.
 * In a headset the same is menu-aim.ts's `up`, by the same `pressMeans`.
 */

/**
 * What a key does, from its words: those before the first figure or colon, which only say how it stands ("Chat: 2 new").
 * A sum is no count: it is part of what a key means, and the whole of its words count then.
 */
export function pressMeans(label: string): string {
  const words = label.replace(/\s+/g, " ").trim();
  return /\bsats?\b|[₿$€£]/i.test(words) ? words : /^[^\d:]*/.exec(words)![0].trim();
}

/** What a press is on: which element, which row or key (`data-press`, where it says), and its words. */
export interface PressedThing {
  on: unknown;
  id: string | null;
  label: string;
}

/** Whether two are one thing that still means the same. A row drawn anew is another element with the same id. */
export function samePressed(a: PressedThing | null, b: PressedThing | null): boolean {
  if (!a || !b) return a === b;
  if (a.on !== b.on && (a.id === null || b.id === null)) return a.id === b.id && a.label === b.label;
  return a.id === b.id && pressMeans(a.label) === pressMeans(b.label);
}

/** A click comes at once after its press; one that doesn't say whose it is belongs to the last only within this. */
const PRESS_THEN_CLICK_MS = 1000;

export interface PressKept {
  /** A finger or the mouse went down. `first`: none other is down. */
  down(pointer: number, on: PressedThing | null, first: boolean): void;
  up(pointer: number, now: number): void;
  cancel(pointer: number): void;
  spaceDown(on: PressedThing | null): void;
  /** The space bar is up, and its click, if one came, is over. */
  spaceOver(): void;
  /** Enter went down: the click it makes is its own, whatever a space before it, or one still held, is on. */
  enterDown(): void;
  /** Enter is up: a click it made has come. */
  enterOver(): void;
  /**
   * Whether a click there is a press that began there. `pointer`: whose it is, null for a click from the keyboard or a
   * script, undefined where the browser doesn't say. One that no press came before (a script, a screen reader) is one.
   */
  meant(pointer: number | null | undefined, on: PressedThing | null, now: number): boolean;
}

/** Each finger has a beginning of its own, so a second one elsewhere changes nothing for the first. */
export function pressKept(): PressKept {
  const from = new Map<number, PressedThing | null>();
  let last: { pointer: number; at: number } | null = null;
  let space: { on: PressedThing | null } | null = null;
  let enter = false;
  const take = (pointer: number): PressedThing | null | undefined => {
    const was = from.get(pointer);
    from.delete(pointer);
    return was;
  };
  return {
    down(pointer, on, first) {
      if (first) from.clear();
      from.set(pointer, on);
      last = null;
    },
    up(pointer, now) {
      if (from.has(pointer)) last = { pointer, at: now };
    },
    cancel: (pointer) => void from.delete(pointer),
    spaceDown(on) {
      space = { on };
      enter = false;
    },
    spaceOver: () => void (space = null),
    enterDown: () => void (enter = true),
    enterOver: () => void (enter = false),
    meant(pointer, on, now) {
      let was: PressedThing | null | undefined;
      if (pointer === null) {
        if (enter) {
          enter = false;
          return true;
        }
        was = space?.on;
        space = null;
      } else if (pointer !== undefined) was = take(pointer);
      else if (last && now - last.at <= PRESS_THEN_CLICK_MS) was = take(last.pointer);
      return was === undefined || samePressed(was, on);
    },
  };
}

const pressable = (e: Event): PressedThing | null => {
  const on = e.composedPath().find((n) => (n as Element).nodeType === 1 && (n as Element).matches("button, a, summary, [role=button]")) as HTMLElement | undefined;
  return on ? { on, id: on.dataset.press ?? null, label: on.dataset.means ?? on.getAttribute("aria-label") ?? on.textContent ?? "" } : null;
};

/** Where words are written: a space typed there is one of them, and no press. */
const written = (e: Event): boolean => {
  const on = e.composedPath()[0] as HTMLElement | undefined;
  return !!on && (on.tagName === "INPUT" || on.tagName === "TEXTAREA" || on.isContentEditable === true);
};

/** Ends what is no press in this menu before the menu hears it. Returns what stops it. */
export function keepPresses(root: ShadowRoot): () => void {
  const kept = pressKept();
  const now = () => performance.now();
  const heard: [on: EventTarget, type: string, fn: (e: never) => void][] = [
    [root, "pointerdown", (e: PointerEvent) => kept.down(e.pointerId, pressable(e), e.isPrimary)],
    [globalThis, "pointerup", (e: PointerEvent) => kept.up(e.pointerId, now())],
    [globalThis, "pointercancel", (e: PointerEvent) => kept.cancel(e.pointerId)],
    [root, "keydown", (e: KeyboardEvent) => {
      if (e.key === " " && !e.repeat && !written(e)) kept.spaceDown(pressable(e));
      else if (e.key === "Enter" && !e.repeat) kept.enterDown();
      // Held down, the browser presses a button again at each repeat of Enter.
      else if (e.key === "Enter" && pressable(e)) e.preventDefault();
    }],
    // A space's click comes with the key's coming up. Off a button, or where the key was somebody else's (a jump), none
    // does. Enter's comes as it goes down.
    [globalThis, "keyup", (e: KeyboardEvent) => {
      if (e.key === " ") setTimeout(kept.spaceOver, 0);
      else if (e.key === "Enter") kept.enterOver();
    }],
    [root, "click", (e: PointerEvent) => {
      // From the keyboard or a script, a click counts no presses.
      if (kept.meant(e.detail === 0 ? null : e.pointerId, pressable(e), now())) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    }],
  ];
  for (const [on, type, fn] of heard) on.addEventListener(type, fn as EventListener, true);
  return () => {
    for (const [on, type, fn] of heard) on.removeEventListener(type, fn as EventListener, true);
  };
}
