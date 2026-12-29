// A made-up agent. Its only view of the world is the answers to these commands.
import assert from "node:assert/strict";

import { campPlan } from "../sites/forge/src/agent-camp-plan.mjs";
export { campDrawing } from "../sites/forge/src/agent-camp-plan.mjs";

export async function campsite(run, x, z) {
  const plan = await campPlan(run, x, z);
  const preview = await run("build", { ...plan, try: true });
  assert.ok(preview.ok, JSON.stringify(preview));
  assert.match(preview.notes?.[0] ?? "", /without a shadow/);
  const built = await run("build", { ...plan, id: "camp-1" });
  assert.ok(built.ok, JSON.stringify(built));
  assert.deepEqual(built.holds, preview.wouldHold);
  assert.equal(built.budget.fits,true);
  assert.equal(built.budget.shadows,1);
  // A rehearsal of the suggested saving, leaving the one real shadow for the pictures.
  const {command, ...proposal}=built.budget.apply;
  const cheaper=await run(command,{...proposal,try:true});
  assert.ok(cheaper.ok && cheaper.budget.shadows===0,JSON.stringify(cheaper));
  assert.equal(built.pieces.length, plan.steps.length);
  assert.deepEqual(await run("build", { ...plan, id: "camp-1" }), built);
  const near = await run("look", { x, z, within: 1 });
  assert.ok(near.ok && !near.pieces.some(p => p.kind === "plant"));
  for (const burst of ["Fire", "Smoke"]) assert.ok(near.pieces.some(p => p.burst === burst));
  return built;
}
