/**
 * What a player means, and how each meaning is given in each way of playing (docs/plans/intent-in-every-mode.md,
 * step 2). A game says what a player can mean, from this one list, and never names a key or a button; the kit turns
 * each meaning into each way of playing by one table, the same in every world, and a visitor's own changes go over
 * it (remapping, later, is that and nothing else). Data, in core, so another engine's world says the same words.
 *
 * The list is the backlog's (docs/backlog/intent-in-every-mode.md) with what the playground found missing (D156,
 * D167, D177): `fire`, `sight`, `run`, `place`, and the kind `release`. Each meaning is one word.
 */

/** How a meaning is given. */
export const MEANING_KINDS = ["press", "hold", "amount", "direction", "pointing", "hand-motion", "release"] as const;
export type MeaningKind = (typeof MEANING_KINDS)[number];

/** Every meaning a game may say, with its kind. */
export const MEANINGS = {
  aim: "pointing",
  use: "press",
  second: "press",
  fire: "hold",
  take: "press",
  "let-go": "press",
  throw: "release",
  strike: "hand-motion",
  block: "hold",
  reload: "press",
  swap: "press",
  interact: "press",
  jump: "press",
  crouch: "hold",
  run: "hold",
  sight: "hold",
  steer: "amount",
  speed: "amount",
  brake: "amount",
  pitch: "amount",
  roll: "amount",
  choose: "press",
  place: "amount",
} as const satisfies Record<string, MeaningKind>;
export type Meaning = keyof typeof MEANINGS;

/** Whether a word is one of the meanings. */
export const isMeaning = (word: unknown): word is Meaning => typeof word === "string" && Object.hasOwn(MEANINGS, word);

/** The four ways of playing, in the order they are designed: a headset's first, the others made from it. */
export const PLAYING_WAYS = ["headset", "intense", "casual", "touch"] as const;
export type PlayingWay = (typeof PLAYING_WAYS)[number];

/**
 * A meaning's input in one way of playing: the words a player reads ("Trigger", "F", "Click", "Tap"), and what the
 * kit listens to for it, where the kit does: on a keyboard the key's code (`KeyboardEvent.code`), a mouse's button
 * (0 the left, 2 the right), a controller's part (as `actions.ts` reads them). Held rather than pressed, `hold`.
 */
export interface MeaningBinding {
  say: string;
  code?: string;
  mouse?: 0 | 2;
  pad?: "trigger" | "squeeze" | "primary" | "secondary" | "press";
  hold?: boolean;
  /** Other keys that give it too, beside `code` (crouch: C and the right Ctrl, beside the left). */
  also?: readonly string[];
}

/**
 * The one table: each meaning's input in each way. `null` is "not bound": said on purpose, so nothing takes it.
 * A meaning missing from a way is not given that way yet. A game never names a key; this does.
 *
 * Checked against what the kit already takes: WASD and the arrows walk, Shift runs, Space jumps, M is the menu, T
 * the chat, 1 to 6 the bar, Escape the menu on an intense desk; R an item's second press; the mouse's buttons an
 * item's use and sight while the view is the mouse's. In a headset, A and X jump; B and Y are the menu (held, the
 * summons), except the holding hand's while it holds something with a second press, which is that press; the trigger
 * of the hand that holds a thing uses it, and the other hand's trigger selects.
 */
export const MEANING_TABLE: Readonly<Record<PlayingWay, Readonly<Partial<Record<Meaning, MeaningBinding | null>>>>> = {
  headset: {
    aim: { say: "Point your hand" },
    use: { say: "Trigger", pad: "trigger" },
    interact: { say: "Trigger", pad: "trigger" },
    fire: { say: "Trigger", pad: "trigger", hold: true },
    take: { say: "Grip", pad: "squeeze" },
    "let-go": { say: "Open your hand" },
    throw: { say: "Swing and open your hand", hold: true },
    // B or Y on the hand that holds it (the owner, 2026-12-01: "B or Y"), while what it holds has a second press;
    // the menu is then the free hand's B or Y. With nothing held, or the console open, B or Y is the menu.
    second: { say: "B or Y on the hand that holds it", pad: "secondary" },
    reload: { say: "B or Y on the hand that holds it", pad: "secondary" },
    crouch: { say: "Crouch down", hold: true },
    jump: { say: "A or X", pad: "primary" },
    run: { say: "Press the stick in", pad: "press", hold: true },
    sight: { say: "Raise it to your eye", hold: true },
    choose: { say: "Point and pull the trigger", pad: "trigger" },
    place: { say: "Walk there" },
  },
  intense: {
    aim: { say: "The mouse" },
    use: { say: "F", code: "KeyF" },
    interact: { say: "F", code: "KeyF" },
    take: { say: "F", code: "KeyF" },
    "let-go": { say: "G", code: "KeyG" },
    fire: { say: "Left mouse", mouse: 0, hold: true },
    second: { say: "R", code: "KeyR" },
    reload: { say: "R", code: "KeyR" },
    sight: { say: "Right mouse", mouse: 2, hold: true },
    throw: { say: "Hold F, let go", code: "KeyF", hold: true },
    strike: { say: "Left mouse", mouse: 0 },
    block: { say: "Right mouse, held", mouse: 2, hold: true },
    // Held by default; "toggle" is the visitor's to choose in their settings (the orchestrator, 2026-12-01).
    crouch: { say: "Ctrl or C", code: "ControlLeft", also: ["ControlRight", "KeyC"], hold: true },
    jump: { say: "Space", code: "Space" },
    run: { say: "Shift", code: "ShiftLeft", hold: true },
    // The number row is the bar's (1 to 6) unless a place means `choose`; then 1 to 9 choose.
    choose: { say: "1 to 9", code: "Digit1" },
    swap: { say: "Q", code: "KeyQ" },
  },
  casual: {
    aim: { say: "Click what you mean" },
    use: { say: "Click" },
    interact: { say: "Click" },
    take: { say: "Click" },
    "let-go": { say: "Click" },
    fire: { say: "Click a target" },
    second: { say: "R", code: "KeyR" },
    reload: { say: "R", code: "KeyR" },
    throw: { say: "Drag" },
    strike: { say: "Click a target" },
    crouch: { say: "Ctrl or C", code: "ControlLeft", also: ["ControlRight", "KeyC"], hold: true },
    jump: { say: "Space", code: "Space" },
    run: { say: "Shift", code: "ShiftLeft", hold: true },
    choose: { say: "Click" },
  },
  touch: {
    aim: { say: "Drag to look: the sight is in the middle" },
    use: { say: "Tap" },
    interact: { say: "Tap" },
    take: { say: "Tap" },
    "let-go": { say: "Tap" },
    fire: { say: "The Fire button, or tap a target", hold: true },
    second: { say: "The Reload button" },
    reload: { say: "The Reload button" },
    throw: { say: "Swipe" },
    strike: { say: "The Fire button" },
    crouch: { say: "The Crouch button" },
    jump: { say: "The Jump button" },
    run: { say: "Push the stick right out", hold: true },
    choose: { say: "Tap" },
  },
};

/** A key code that stands for every key of the number row, from 1 to 9: a `choose` is said by which. */
export const CHOOSE_KEYS = ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9"] as const;

/**
 * The bindings a visitor has in one way of playing: the table, with their own changes over it. A change to `null`
 * unbinds; anything that isn't a binding is left out.
 */
export function meaningBindings(way: PlayingWay, mine: Partial<Record<string, unknown>> = {}): Partial<Record<Meaning, MeaningBinding | null>> {
  const out: Partial<Record<Meaning, MeaningBinding | null>> = { ...MEANING_TABLE[way] };
  for (const [name, b] of Object.entries(mine ?? {})) {
    if (!isMeaning(name)) continue;
    if (b === null) out[name] = null;
    else if (b && typeof b === "object" && typeof (b as MeaningBinding).say === "string" && (b as MeaningBinding).say.length <= 40) out[name] = b as MeaningBinding;
  }
  return out;
}

/** The meanings, of those `wanted`, that a key gives in this way of playing (several may share one key: F). */
export function meaningsOfKey(code: string, way: PlayingWay, wanted: readonly Meaning[], mine: Partial<Record<string, unknown>> = {}): Meaning[] {
  const table = meaningBindings(way, mine);
  return wanted.filter((m) => {
    const b = table[m];
    if (!b?.code) return false;
    if (m === "choose") return (CHOOSE_KEYS as readonly string[]).includes(code);
    return b.code === code || (Array.isArray(b.also) && b.also.includes(code));
  });
}

/** How a meaning is given in this way, in words to show, or null where it isn't bound or isn't given that way yet. */
export function meaningSaid(meaning: Meaning, way: PlayingWay, mine: Partial<Record<string, unknown>> = {}): string | null {
  return meaningBindings(way, mine)[meaning]?.say ?? null;
}
