import { sceneryMesh } from "../src/scenery.js";
// The page as the workshop sees it, without a browser: the editor's own checks, a history like the Forge's, and Adam's hands.
import { checked } from "../src/library.js";
import { AgentWorkshop, type Answer, type Page } from "../src/workshop.js";
import { validateClearance } from "../src/voxel/architecture.js";
import { fieldReader } from "../src/voxel/field.js";
import { newRecipe, type Recipe } from "../src/voxel/recipe.js";
import { studio, type Studio } from "../src/voxel/studio.js";

export function made(recipe: Recipe = newRecipe(7)) {
  let r = recipe, at = 0, seen: Parameters<Page["watch"]>[0] = () => {}, slow = Promise.resolve();
  const history: (Studio | undefined)[] = [r.studio];
  const visits: (((redo:boolean)=>void)|undefined)[] = [undefined];
  const show = (s: Studio | undefined, restored?: Studio) => { r = checked({ ...r, studio: s }); seen(r.studio, false, restored); };
  const page: Page & { why?: string; stop?: string } = {
    recipe: () => r,
    ground: (x, z) => fieldReader(r).top(Math.round(x * 1000), Math.round(z * 1000)) / 1000,
    busy: () => page.stop,
    async prepareScenery(source) { return sceneryMesh(source).indices.length / 3; },
    async take(s, _by, guard, visit, removeLayout) {
      if (page.why) return page.why;
      validateClearance(s, r.studio ?? studio());
      await slow;
      const stop = guard?.(); if (stop) return stop;
      if (!visit || s !== r.studio) show(removeLayout ? undefined : s);
      visits.splice(at + 1, Infinity, visit);
      visit?.(true);
      history.splice(++at, Infinity, r.studio);
    },
    kept: () => true,
    watch: (f) => { seen = f; },
  };
  const w = new AgentWorkshop(page, undefined, "Adam"), claude = w.author({ name: "Claude", kind: "agent" });
  let id = 0;
  return {
    page, w, claude,
    state: () => r.studio ?? studio(),
    wait: (p: Promise<void>) => { slow = p; },
    run: (command: string, input: object = {}, by = claude): Promise<Answer> => w.run(by, command, input),
    build: (job: string, steps: object[], more: object = {}) => w.run(claude, "build", { id: "b" + ++id, job, steps, ...more }) as Promise<Answer & { pieces: string[] }>,
    back: (job: string, more: object = {}) => w.run(claude, "take_back", { id: "t" + ++id, job, ...more }),
    /** A change by hand: every piece is made anew, as in the Forge. */
    adam: (edit: (s: Studio) => void) => { const s = structuredClone(r.studio ?? studio()); edit(s); show(s); visits.splice(at + 1, Infinity, undefined); history.splice(++at, Infinity, r.studio); },
    undo: () => { show(structuredClone(history[--at]), history[at]); visits[at + 1]?.(false); },
    redo: () => { show(structuredClone(history[++at]), history[at]); visits[at]?.(true); },
    open: (other: Recipe) => { r = other; seen(r.studio, true); },
  };
}
