import type { Spawn } from "./entities.js";
import type { QuestStop } from "./quest-stops.js";
import type { Page } from "./workshop.js";
import { castShadows } from "./solar.js";

const spawn: Spawn = { id: "main-entrance", kind: "spawn", x: 0, z: 4400, yaw: 0 };

// Quest visits are published, so Pip cannot build in the visitor's Forge.
// Run only the bundled plan on a new in-memory page and return its result.
async function makeCamp() {
  const { campDrawing, campPlan } = await import("./agent-camp-plan.mjs");
  const { checked } = await import("./library.js");
  const { AgentWorkshop } = await import("./workshop.js");
  const { fieldReader } = await import("./voxel/field.js");
  const { validateClearance } = await import("./voxel/architecture.js");
  let drawing = checked(campDrawing());
  const field = fieldReader(drawing);
  let changed: Parameters<Page["watch"]>[0] = () => {};
  const workshop = new AgentWorkshop({
    recipe: () => drawing,
    ground: (x, z) => field.top(Math.round(x * 1000), Math.round(z * 1000)) / 1000,
    busy: () => undefined,
    kept: () => false,
    rehearsing: () => true,
    watch(fn) { changed = fn; },
    async take(studio, _, beforeSwap) {
      const reason = beforeSwap?.();
      if (reason) return reason;
      validateClearance(studio, drawing.studio!);
      drawing = checked({ ...drawing, studio });
      changed(drawing.studio, false);
      return undefined;
    }
  });
  await workshop.rehearse("tour");
  const pip = workshop.author({ name: "Pip", kind: "agent" });
  async function run(command: string, input: object) {
    const answer = await workshop.run(pip, command, input);
    if (!answer.ok) throw Error(answer.error || "Pip could not prepare the clearing.");
    return answer;
  }
  const plan = await campPlan(run, 0, 0);
  const preview = await run("build", { ...plan, try: true });
  const cost = preview.budget as { fits: boolean | null; draws: number; shadows: number };
  if (cost?.fits !== true || cost.shadows !== 1) throw Error("The camp needs a new budget check.");
  const built = await run("build", { ...plan, id: "camp-tour" });
  if (built.kept !== false || workshop.records().length !== 1) throw Error("The camp rehearsal did not finish.");
  // An agent's own plan counts shadows and leaves the sun's out. The level has them, as every level does (Decision 525).
  const studio = { ...drawing.studio!, entities: [spawn] };
  castShadows(studio, true);
  const recipe = checked({ ...drawing, studio });
  return { recipe, draws: cost.draws, steps: plan.steps.length };
}

export const campStop: QuestStop = {
  id: "camp", group: "Games", name: "Pip’s camp at dusk", spawn,
  detail: "Visit a firelit camp built by an offline script",
  async load() {
    const { recipe, draws, steps } = await makeCamp();
    return { recipe, enter(kit) {
      const section = "my-worlds";
      kit.controls.add(
        { id: "fg-camp-plan", section, kind: "line", label: "Pip’s plan · " + steps + " steps",
          detail: "Check level ground, clear grass, place rocks and seats, light the fire", act() {} },
        { id: "fg-camp-cost", section, kind: "line", label: "Quest estimate · " + draws + " draws",
          detail: "One shadow-casting light · No edits saved", act() {} }
      );
    } };
  }
};
