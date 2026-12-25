import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MOVE_NOTE } from "../src/comfort-controls.js";
import { BACK_STEP, CASUAL_COMFORT, deadzone, DEFAULT_COMFORT, FADE_S, INTENSE_COMFORT, Locomotion, STEP_REACH, type HeldPad, type PadState } from "../src/actions.js";
import { armPlace, FIND_ARM_LINE } from "../src/arm-up.js";
import { askHowTheyMove, hands, handsPresenting, meetHands, resetHands } from "../src/engine-hands.js";
import { resetSettings } from "../src/settings.js";
import { createControls } from "../src/ui/model.js";

/**
 * What the hands mean in a headset, for a world made with another engine (`NSWP.hands`,
 * docs/plans/godot-headset-controls.md). The engine script must answer exactly as the kit does for a Three.js world,
 * since it is the kit's own `Locomotion` that answers: an engine decides nothing.
 */
const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const kept = new Map<string, string>();
let t = 0;
beforeEach(() => {
  kept.clear();
  t = 0;
  (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
  resetSettings();
  resetHands(() => t);
});
afterEach(() => {
  resetHands();
  resetSettings();
  delete (globalThis as { localStorage?: unknown }).localStorage;
});

type Read = { index: number; hand: string; stick?: [number, number]; trigger?: number; squeeze?: number; primary?: boolean; secondary?: boolean; press?: boolean };
const ask = (pads: Read[], more: Record<string, unknown> = {}) => JSON.parse(hands(JSON.stringify({ dt: 1 / 72, pads, ...more }))) as Record<string, unknown>;
const left = (stick: [number, number] = [0, 0], more: Partial<Read> = {}): Read => ({ index: 0, hand: "left", stick, ...more });
const right = (stick: [number, number] = [0, 0], more: Partial<Read> = {}): Read => ({ index: 1, hand: "right", stick, ...more });
const pad = (stick: [number, number], more: Partial<PadState> = {}): PadState => ({ stick, from: "thumbstick", trigger: 0, squeeze: 0, primary: false, secondary: false, press: false, ...more });

describe("what the hands mean, asked by an engine", () => {
  it("is the intense way to start with, for someone who never chose: one stick walks, the other turns, no fade", () => {
    expect(ask([left(), right()])).toMatchObject({ fade: false, intense: true, stepping: false });
    expect((ask([left([0, 1]), right()]).walk as number[])[1]).toBeGreaterThan(0);
    expect(ask([left(), right([1, 0])]).turn).toBeLessThan(0);
  });

  it("is the casual way once chosen: a stick held forward chooses where to step, and letting go steps", () => {
    kept.set("nswp:comfort", JSON.stringify({ ...DEFAULT_COMFORT, ...CASUAL_COMFORT }));
    expect(ask([left(), right()])).toMatchObject({ turn: 0, walk: [0, 0], aiming: [], stepFrom: [], fade: true, mayStep: true, intense: false, narrow: 0 });
    expect(ask([left([0, 1]), right()])).toMatchObject({ aiming: [0], stepFrom: [] });
    expect(ask([left([0, 1]), right()])).toMatchObject({ aiming: [0], stepFrom: [] });
    expect(ask([left(), right()])).toMatchObject({ aiming: [], stepFrom: [0] });
    expect(ask([left(), right()])).toMatchObject({ aiming: [], stepFrom: [] });
  });

  it("turns a notch for each flick of the other stick, to the right for a push to the right", () => {
    kept.set("nswp:comfort", JSON.stringify({ ...DEFAULT_COMFORT, ...CASUAL_COMFORT }));
    expect(ask([left(), right([1, 0])]).turn).toBe(-DEFAULT_COMFORT.turnStep);
    // Held, it is still one notch.
    expect(ask([left(), right([1, 0])]).turn).toBe(0);
    ask([left(), right()]);
    expect(ask([left(), right([-1, 0])]).turn).toBe(DEFAULT_COMFORT.turnStep);
  });

  it("steps back a metre for a stick pulled back, once, and paces it like any other step", () => {
    kept.set("nswp:comfort", JSON.stringify({ ...DEFAULT_COMFORT, ...CASUAL_COMFORT }));
    expect(ask([left([0, -1]), right()]).walk).toEqual([0, -BACK_STEP]);
    expect(ask([left([0, -1]), right()]).walk).toEqual([0, 0]);
    // Let go and pulled again at once: too soon, as someone running would not have covered a metre yet.
    ask([left(), right()]);
    const again = ask([left([0, -1]), right()]);
    expect([again.walk, again.mayStep]).toEqual([[0, 0], false]);
    ask([left(), right()]);
    t += 1000;
    expect(ask([left([0, -1]), right()]).walk).toEqual([0, -BACK_STEP]);
  });

  it("is told how far a step went, and says a step may not be taken until that ground would have been run", () => {
    expect(ask([left(), right()]).mayStep).toBe(true);
    expect(ask([left(), right()], { stepped: STEP_REACH }).mayStep).toBe(false);
    t += 200;
    expect(ask([left(), right()]).mayStep).toBe(false);
    t += 5000;
    expect(ask([left(), right()]).mayStep).toBe(true);
  });

  it("answers exactly as the kit's own Locomotion does, frame for frame, casual and intense", () => {
    const frames: [number, number][][] = [[[0, 0], [0, 0]], [[0, 0.9], [0.8, 0]], [[0.3, 0.9], [0.8, 0]], [[0, 0.1], [0, 0]], [[0, -0.9], [-0.9, 0.1]], [[0, 0], [0, 0]], [[0.7, 0.7], [0.2, 0]], [[0, 0], [0, 0]]];
    for (const comfort of [DEFAULT_COMFORT, { ...DEFAULT_COMFORT, ...INTENSE_COMFORT }, { ...DEFAULT_COMFORT, moveHand: "right" as const, turnStep: 90 as const }]) {
      kept.set("nswp:comfort", JSON.stringify(comfort));
      resetHands(() => (t += 10_000));
      const own = new Locomotion();
      for (const [l, r] of frames) {
        // An engine hands the sticks over as it read them; the dead middle is taken out here, as `readPad` does
        // for a Three.js world before the same `Locomotion` sees them.
        const pads: HeldPad[] = [{ index: 0, hand: "left", pad: pad(deadzone(...l!)) }, { index: 1, hand: "right", pad: pad(deadzone(...r!)) }];
        const mine = own.frame(1 / 72, pads, comfort);
        const said = ask([left(l), right(r)]);
        expect({ turn: said.turn, walk: said.walk, aiming: said.aiming, stepFrom: said.stepFrom, menu: said.menu, jump: said.jump, running: said.running, narrow: said.narrow }, JSON.stringify([comfort.move, l, r])).toEqual({ turn: mine.turn, walk: mine.walk, aiming: mine.aiming, stepFrom: mine.stepFrom, menu: mine.menu, jump: mine.jump, running: mine.running, narrow: mine.narrow });
      }
    }
  });

  it("walks and turns smoothly for someone who moves the intense way, with no fade and no notches", () => {
    kept.set("nswp:comfort", JSON.stringify({ ...DEFAULT_COMFORT, ...INTENSE_COMFORT }));
    resetHands(() => t);
    const moving = ask([left([0, 1]), right([1, 0])]);
    expect(moving).toMatchObject({ intense: true, fade: false, aiming: [], stepFrom: [] });
    expect((moving.walk as number[])[1]).toBeCloseTo(1.8 / 72, 6);
    expect(moving.turn as number).toBeCloseTo(-110 / 72, 6);
  });

  it("says the menu button (B or Y) and the jump button (A or X) once for each press", () => {
    expect(ask([left(), right([0, 0], { secondary: true })])).toMatchObject({ menu: true, jump: false });
    expect(ask([left(), right([0, 0], { secondary: true })]).menu).toBe(false);
    ask([left(), right()]);
    expect(ask([left([0, 0], { primary: true }), right()])).toMatchObject({ menu: false, jump: true });
  });

  it("takes whatever an engine hands it without throwing, and means nothing by what it can't read", () => {
    kept.set("nswp:comfort", JSON.stringify({ ...DEFAULT_COMFORT, ...CASUAL_COMFORT }));
    const nothing = { turn: 0, walk: [0, 0], aiming: [], stepFrom: [], menu: false, jump: false };
    for (const bad of ["", "nothing", "[]", "null", '{"pads":"two"}', '{"dt":"fast","pads":[null,5,{"index":7},{"index":0,"stick":"up"}]}']) expect(JSON.parse(hands(bad)), bad).toMatchObject(nothing);
    // Out of range, and more than two: clamped, and the first in each slot is the one read.
    const wild = ask([left([0, 99]), left([0, -99]), right([Infinity as never, 0]), { index: 1, hand: "right", stick: [-1, 0] }]);
    expect(wild).toMatchObject({ aiming: [0], turn: 0 });
    // A stick barely off its middle is at rest.
    expect(ask([left([0.05, 0.1]), right([0.1, 0])])).toMatchObject({ turn: 0, walk: [0, 0] });
  });

  it("starts each session with nothing held over from the last", () => {
    handsPresenting(true);
    ask([left([0, 1]), right()]);
    handsPresenting(false);
    handsPresenting(true);
    expect(ask([left(), right()]).stepFrom).toEqual([]);
  });

  it("gives an engine world the same rows in Moving as every world, and what they choose is what the hands then mean", async () => {
    (globalThis as { navigator?: unknown }).navigator ??= {};
    const xr = { isSessionSupported: async () => true };
    Object.defineProperty(globalThis.navigator, "xr", { value: xr, configurable: true });
    try {
      const controls = createControls({ title: "A world made with another engine" });
      meetHands(controls);
      await new Promise((r) => setTimeout(r, 0));
      const moving = () => controls.view().sections.find((s) => s.id === "moving")!.items;
      // The default is intense, so the narrowing row is there too.
      expect(moving().map((i) => i.id)).toEqual(["move-style", "move-mode", "turn-mode", "move-hand", "move-narrow", "move-fade"]);
      expect(moving()[0]!.label).toBe("In a headset: intense");
      controls.run("move-style");
      await new Promise((r) => setTimeout(r, 0));
      expect(moving()[0]!.label).toBe("In a headset: casual");
      expect(ask([left([0, 1]), right()])).toMatchObject({ intense: false, fade: true, stepping: true });
      expect(JSON.parse(kept.get("nswp:comfort")!)).toMatchObject({ move: "steps", turn: "steps" });
      controls.run("move-style");
      await new Promise((r) => setTimeout(r, 0));
      expect(moving()[0]!.label).toBe("In a headset: intense");
      expect(ask([left([0, 1]), right()])).toMatchObject({ intense: true, fade: false });
      expect(JSON.parse(kept.get("nswp:comfort")!)).toMatchObject({ move: "smooth", turn: "smooth" });
    } finally {
      delete (globalThis.navigator as { xr?: unknown }).xr;
    }
  });
});

describe("the numbers a headset needs, beside the others", () => {
  it("are the kit's own: the fade, how far a step reaches, how far a step back goes", async () => {
    const { kit } = await import("../src/engine-menu.js");
    const k = JSON.parse(kit()) as Record<string, number>;
    expect([k.fadeSeconds, k.stepReach, k.backStep]).toEqual([FADE_S, STEP_REACH, BACK_STEP]);
    expect([FADE_S, STEP_REACH, BACK_STEP]).toEqual([0.12, 5, 1]);
    // The reference worlds step no further in a headset than the kit says an engine's world may.
    expect(readFileSync(join(root, "sites", "shared", "world.ts"), "utf8")).toMatch(new RegExp(`const STEP_MAX = ${STEP_REACH};`));
    // And a Three.js world's fade is the same one.
    expect(readFileSync(join(root, "packages", "sdk", "src", "input.ts"), "utf8")).toMatch(/dark \+ dt \/ FADE_S/);
  });

  it("ask which way they would like to move only once an engine shows it draws the console, and once", () => {
    const controls = createControls({ title: "The Foundry" });
    const shown: string[] = [];
    controls.onSignal((name) => void (name.startsWith("show:") && shown.push(name)));
    meetHands(controls);
    // A session starts in a world whose engine draws no console: nobody is asked where nobody could answer.
    handsPresenting(true);
    expect(shown).toEqual([]);
    // The engine draws the console (engine-console.ts calls this as it is first asked for it in a session).
    askHowTheyMove();
    expect(shown).toEqual(["show:how-you-move"]);
    askHowTheyMove();
    expect(shown).toHaveLength(1);
    // Answered, it is kept, and never asked again: not in the next session, nor by the next world's controls.
    controls.run("how-intense");
    return Promise.resolve().then(() => Promise.resolve()).then(() => {
      handsPresenting(false);
      handsPresenting(true);
      askHowTheyMove();
      const next = createControls({ title: "The next world" });
      next.onSignal((name) => void (name.startsWith("show:") && shown.push(name)));
      meetHands(next);
      askHowTheyMove();
      expect(shown).toHaveLength(1);
    });
  });

  it("tell them the first time that they move smoothly, with a press for steps; the press switches and puts it away", async () => {
    const controls = createControls({ title: "The Foundry" });
    const signals: string[] = [];
    controls.onSignal((name) => void signals.push(name));
    meetHands(controls);
    handsPresenting(true);
    askHowTheyMove();
    expect(signals).toContain("show:how-you-move");
    const note = controls.view().sections.find((x) => x.id === "how-you-move")!;
    expect(typeof note.note === "function" ? note.note() : note.note).toBe(MOVE_NOTE.says);
    expect(note.items.filter((i) => !(typeof i.hidden === "function" ? i.hidden() : i.hidden)).map((i) => i.label)).toEqual([MOVE_NOTE.steps, MOVE_NOTE.smooth]);
    controls.run("how-casual");
    await new Promise((r) => setTimeout(r, 0));
    expect(signals).toContain("hide:how-you-move");
    expect(ask([left(), right()])).toMatchObject({ intense: false, stepping: true, fade: true });
    expect(JSON.parse(kept.get("nswp:comfort")!)).toMatchObject({ move: "steps", turn: "steps" });
  });

  it("let the note go by itself after a while, keeping the smooth way, and never show it again", () => {
    vi.useFakeTimers();
    try {
      const controls = createControls({ title: "The Foundry" });
      const signals: string[] = [];
      controls.onSignal((name) => void signals.push(name));
      meetHands(controls);
      handsPresenting(true);
      askHowTheyMove();
      vi.advanceTimersByTime(MOVE_NOTE.stays * 1000 - 100);
      expect(signals).not.toContain("hide:how-you-move");
      vi.advanceTimersByTime(200);
      expect(signals).toContain("hide:how-you-move");
      expect(JSON.parse(kept.get("nswp:comfort")!)).toMatchObject({ move: "smooth", turn: "smooth" });
      // The next session, the next world: not shown again.
      handsPresenting(false);
      handsPresenting(true);
      const next = createControls({ title: "The next world" });
      const later: string[] = [];
      next.onSignal((name) => void later.push(name));
      meetHands(next);
      askHowTheyMove();
      expect(later).not.toContain("show:how-you-move");
    } finally {
      vi.useRealTimers();
    }
  });

  it("keep a visitor's own earlier choice: casual stays casual, and no note", () => {
    kept.set("nswp:comfort", JSON.stringify({ ...DEFAULT_COMFORT, ...CASUAL_COMFORT }));
    const controls = createControls({ title: "The Foundry" });
    const signals: string[] = [];
    controls.onSignal((name) => void signals.push(name));
    meetHands(controls);
    handsPresenting(true);
    askHowTheyMove();
    expect(signals).not.toContain("show:how-you-move");
    expect(ask([left(), right()])).toMatchObject({ intense: false, stepping: true });
  });

  it("come with a new version of the script, since an engine can see them", async () => {
    const engine = await import("../src/engine.js");
    expect([engine.VERSION, typeof engine.hands, typeof engine.armTiles]).toEqual([33, "function", "function"]);
  });
});

describe("the menu on the arm, for an engine that gives its grips", () => {
  const ask = (pads: unknown[], dt = 0.2) => JSON.parse(hands(JSON.stringify({ dt, pads, head: { at: [0, 1.6, 0], facing: [0, 0, -1] } })));
  const pad = (hand: "left" | "right", palmY: number, more: Record<string, unknown> = {}) => ({ index: hand === "left" ? 0 : 1, hand, stick: [0, 0], trigger: 0, squeeze: 0, primary: false, secondary: false, press: false, grip: { at: [0, 1.3, -0.35], palm: palmY === 0 ? [1, 0, 0] : [0, palmY, 0] }, ...more });

  it("answers which forearm is turned palm up, as the kit's own worlds decide it, and when it went", () => {
    expect(ask([pad("left", 1)]).arm).toBe("");
    expect(ask([pad("left", 1)]).arm).toBe("left");
    // A frame counts for at most a quarter second: turned aside (palm in, neither face to the eyes) for three of them
    // is past the half second.
    expect(ask([pad("left", 0)], 0.25).arm).toBe("left");
    expect(ask([pad("left", 0)], 0.25).arm).toBe("left");
    const gone = ask([pad("left", 0)], 0.25);
    expect(gone).toMatchObject({ arm: "", armDropped: true });
  });

  it("doesn't move the menu to a hand pointing at it or pressing it, its wrist turned up: the other palm down, it goes", () => {
    const rightUp = (more: Record<string, unknown>) => ({ ...pad("right", 1), grip: { at: [0.15, 1.35, -0.25], palm: [0, 1, 0] }, ...more });
    expect(ask([pad("left", 1)]).arm).toBe("");
    expect(ask([pad("left", 1)]).arm).toBe("left");
    // The right hand presses a row, then keeps its ray on the menu, its palm turned up; the left palm turns down.
    expect(ask([pad("left", 1), rightUp({ trigger: 1, pointing: true })]).arm).toBe("left");
    const seen = [1, 2, 3, 4].map(() => ask([pad("left", 0), rightUp({ pointing: true })], 0.2));
    expect(seen.map((s) => s.arm)).not.toContain("right");
    expect(seen.some((s) => s.armDropped)).toBe(true);
    // Pointing elsewhere, a moment later, that hand brings the arch up as before.
    const after = [1, 2, 3, 4, 5, 6, 7, 8].map(() => ask([pad("left", 0), rightUp({})], 0.2).arm);
    expect(after.at(-1)).toBe("right");
  });

  it("answers where the arch and the menu go on that forearm (`armPlace`), where the grip came with its `along`", () => {
    const along = [0, -Math.SQRT1_2, Math.SQRT1_2];
    const up = (more: Record<string, unknown> = {}) => {
      const p = pad("left", 1);
      return { ...p, grip: { ...p.grip, ...more } };
    };
    // Without its `along`: the arm, but no place for it (an engine places it as before).
    ask([up()]);
    expect(ask([up()])).toMatchObject({ arm: "left" });
    expect(ask([up()]).armPlace).toBeUndefined();
    const a = ask([up({ along })]);
    const grip = up({ along }).grip as { at: [number, number, number]; palm: [number, number, number] };
    // The same as the kit's own worlds work out, to a millionth of a metre.
    const round = (v: unknown) => JSON.stringify(v, (_k, n: unknown) => (typeof n === "number" ? Math.round(n * 1e6) / 1e6 : n));
    expect(round(a.armPlace)).toBe(round(armPlace({ at: grip.at, palm: grip.palm, z: [0, -Math.SQRT1_2, Math.SQRT1_2] }, "left", [0, 1.6, 0])));
    expect(Object.keys(a.armPlace.menu).sort()).toEqual(["face", "foot", "right", "up"]);
    // Turned aside, gone: no place either.
    ask([pad("left", 0)], 0.25);
    ask([pad("left", 0)], 0.25);
    expect(ask([pad("left", 0)], 0.25).armPlace).toBeUndefined();
  });

  it("answers no arm at all to an engine that gives no grips: there B opens the menu, as before", () => {
    const a = JSON.parse(hands(JSON.stringify({ dt: 0.2, pads: [{ index: 1, hand: "right", stick: [0, 0], trigger: 0, squeeze: 0, primary: false, secondary: true, press: false }], head: { at: [0, 1.6, 0], facing: [0, 0, -1] } })));
    expect("arm" in a).toBe(false);
    expect(a.menu).toBe(true);
  });

  it("says once, the first time, how to find the menu", () => {
    const controls = createControls({ title: "A world" });
    const lines: string[] = [];
    const say = controls.say.bind(controls);
    controls.say = (text: string, ...rest: unknown[]) => (lines.push(text), (say as (...a: unknown[]) => unknown)(text, ...rest)) as never;
    meetHands(controls);
    ask([pad("left", -1)]);
    ask([pad("left", -1)]);
    expect(lines).toEqual([FIND_ARM_LINE]);
  });

  it("waits with that while the menu is open", () => {
    const controls = createControls({ title: "A world" });
    const lines: string[] = [];
    controls.onSay((text) => void lines.push(text));
    meetHands(controls);
    controls.signal("menuOpen");
    ask([pad("left", -1)]);
    expect(lines).toEqual([]);
    controls.signal("menuClose");
    ask([pad("left", -1)]);
    expect(lines).toEqual([FIND_ARM_LINE]);
  });
});

