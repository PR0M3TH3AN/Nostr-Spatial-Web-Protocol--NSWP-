// Lazy Quest stop. The host supplies a fresh Forge and owns the tour controls,
// view and return path. Never open this stop by loading over an editor.
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { Builder } from "./builder.js";
import { campDrawing, campPlan } from "./agent-camp-plan.mjs";
import { checked } from "./library.js";
import { canonical } from "./voxel/canonical.js";
import type { Recipe } from "./voxel/recipe.js";
import type { Answer } from "./workshop.js";

const issued = new WeakMap<Recipe, string>();

/** Give this exact drawing to a new Forge and await build(false). */
export function builderTourDrawing(): Recipe {
  const drawing = checked(campDrawing());
  issued.set(drawing, canonical(drawing));
  return drawing;
}

export type BuilderTourView = {
  phase: "request" | "found" | "preview" | "built" | "restored" | "stopped";
  title: string;
  words: string;
  action?: string;
  busy: boolean;
  commands: string[];
};

const changed = "The drawing changed. Leave the stop and open a fresh clearing.";

/** Show view() on the tour card. One press advances one step. Keep ticking
 * Forge until close() settles, then discard this instance, including Redo. */
export async function startBuilderTour(f: Forge, kit: Pick<WorldKit, "sign" | "readable">) {
  let source = f.recipe();
  const root = f.root;
  const page = f.workshopPage();
  if (!root || !f.ready || f.landing || f.builder || page.kept() || f.published || f.bench?.active ||
      f.team?.active || f.team?.blocked || !issued.has(source) || issued.get(source) !== canonical(source))
    throw Error("Open a new, unsaved tour clearing first.");

  const pip = new Builder(f, kit, "Pip");
  pip.landing.keeps = false;
  issued.delete(source);
  let plan: Awaited<ReturnType<typeof campPlan>>;
  let placed: Recipe | undefined;
  let pending: Promise<void> | undefined, leaving: Promise<void> | undefined;
  let turn = 0;
  const log: string[] = [];
  let card: Omit<BuilderTourView, "commands" | "busy"> = {
    phase: "request", title: "Build with Pip · Offline demo",
    words: "“Make a camp at dusk, with a fire and seats.” Follow Pip’s scripted commands.",
    action: "Find the pieces",
  };

  const detach = () => { if (f.builder === pip) pip.gone(); };
  const owns = () => f.builder === pip && f.landing === pip.landing && !pip.landing.keeps && !page.kept();
  const current = () => owns() && f.recipe() === (placed ?? source);
  function check() {
    if (leaving || !current()) throw Error(changed);
  }
  async function run(command: string, input: object): Promise<Answer> {
    check();
    const answer = await pip.run(command, input);
    if (!answer.ok) throw Error(answer.error || "Pip couldn't complete that step.");
    log.push(command === "build" && "try" in input ? "build (try)" : command);
    return answer;
  }

  function restored() {
    placed = undefined;
    source = f.recipe();
    log.push("Undo");
    card = { phase: "restored", title: "One Undo",
      words: "The original clearing is back. Nothing was saved.", action: "Try again" };
  }
  // The ordinary Undo control also works. A stale press must never step
  // further back or accidentally begin a second demonstration.
  function manualUndo() {
    if (!pending && !leaving && placed && owns() && f.ready && f.root === root && f.recipe() !== placed) {
      restored();
      pip.figure.speak("Try again");
      return true;
    }
    return false;
  }
  async function undo() {
    if (!placed || !current() || !f.ready || page.busy() || f.bench?.active) throw Error(changed);
    await f.undoBuilt();
    if (f.root !== root || !owns()) throw Error("The camp could not be undone. Leave this clearing.");
    restored();
  }

  async function advance() {
    check();
    if (card.phase === "request" || card.phase === "restored") {
      log.length = 0;
      pip.figure.speak("Finding wood and stone", { x: 0, z: 0 });
      plan = await campPlan(run, 0, 0);
      check();
      card = { phase: "found", title: "A level clearing",
        words: "Pip found river rocks, oak seats, fire and smoke. Check the cost before placing anything.",
        action: "Check the plan" };
    } else if (card.phase === "found") {
      const trial = await run("build", { ...plan, try: true });
      check();
      const cost = trial.budget as { fits: boolean | null; draws: number; shadows: number };
      if (cost?.fits !== true || cost.shadows !== 1) throw Error("This plan needs another budget check.");
      card = { phase: "preview", title: "Fits a Quest · estimate",
        words: cost.draws + " draws. Only one lamp casts a shadow. All " + plan.steps.length + " steps undo together.",
        action: "Build the camp" };
    } else if (card.phase === "preview") {
      pip.figure.speak("Building the camp", { x: 0, z: 0 });
      // A hand edit can arrive between installation and the command reply.
      // Claim only Pip's own swap for Undo, never the page's latest drawing.
      pip.landing.rehearsed = drawing => { placed ??= drawing; };
      try {
        const answer = await run("build", { ...plan, id: "tour-" + ++turn });
        if (answer.kept !== false || !placed || !current() || f.root === root) throw Error(changed);
      } finally {
        pip.landing.rehearsed = undefined;
      }
      const near = await run("look", { x: 0, z: 0, within: 1 });
      check();
      const pieces = near.pieces as { burst?: string; kind: string }[];
      const lit = pieces.some(p => p.burst === "Fire") && pieces.some(p => p.burst === "Smoke") &&
        !pieces.some(p => p.kind === "plant");
      card = { phase: "built", title: lit ? "Camp at dusk" : "Check the fire ring",
        words: lit ? "Pip checked the fire and smoke. Undo to bring back the grass and daylight." :
          "Pip couldn't confirm the fire and smoke. Undo to restore the clearing.", action: "Undo" };
    } else if (card.phase === "built") {
      await undo();
    }
    if (!leaving) pip.figure.speak(card.action ?? "");
  }

  function view(): BuilderTourView {
    manualUndo();
    const busy = !!pending;
    return { ...card, action: busy || leaving ? undefined : card.action, busy, commands: [...log] };
  }
  function next(): Promise<void> {
    if (leaving || !card.action || manualUndo()) return Promise.resolve();
    if (pending) return pending;
    pending = Promise.resolve().then(advance).catch((error: unknown) => {
      if (leaving) return;
      const retryUndo = placed && current();
      card = { phase: retryUndo ? "built" : "stopped", title: "Pip paused",
        words: error instanceof Error ? error.message : changed, action: retryUndo ? "Undo" : undefined };
      if (owns()) pip.figure.say("");
    }).finally(() => { pending = undefined; });
    return pending;
  }
  function close(): Promise<void> {
    if (leaving) return leaving;
    pip.waits = false;
    pip.hold(true);
    // Abort a pending check while the original clearing still stands. Keep
    // the no-save guard attached through any swap already in progress and Undo.
    if (pending && !placed && current()) pip.landing.end();
    leaving = Promise.resolve().then(async () => {
      try {
        await pending;
        // Give way to a hand edit or a manual Undo. Never pop the next job.
        if (placed && current()) await undo();
      } finally {
        detach();
        card = { phase: "stopped", title: "Offline demo closed", words: "" };
      }
    });
    return leaving;
  }
  try {
    // Present Pip with the lantern and tour card ready on the first press.
    await pip.workshop.rehearse("tour");
    check();
    pip.figure.speak("Find the pieces", { x: 0, z: 0 });
    return { view, next, close };
  } catch (error) {
    detach();
    throw error;
  }
}
