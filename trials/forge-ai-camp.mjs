// A made-up agent. Its only view of the world is the answers to these commands.
import assert from "node:assert/strict";

export async function campsite(run, x, z) {
  const find = async (category, query) => {
    const answer = await run("search", { category, query });
    assert.ok(answer.ok && answer.results.length, JSON.stringify(answer));
    const { asset, size, cost, description } = answer.results[0];
    assert.ok(asset && size && cost && description);
    return asset;
  };
  const bench=(await run("world",{})).store.includes("store:bench");
  const rock = await find("library", "river rock"), seat = await find("library", bench?"store:bench":"oak seat");
  const fire = await find("effect", "flames"), smoke = await find("effect", "smoke");
  const sky = await find("effect", "sky"), clear = await find("plant", "clear grass"), light = await find("effect", "local light");
  const ground = await run("ground", { x, z, w: 5, d: 4 });
  assert.ok(ground.insideMap && ground.highest - ground.lowest < 0.1);
  const use = (asset, set) => ({ do: "use", asset, set });
  const steps = [use(clear, { x, z, radius: 1.05 })];
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5;
    steps.push(use(rock, { x: x + .58 * Math.cos(a), z: z + .58 * Math.sin(a), turn: 90 - i * 36, size: 92 + (i * 7) % 22 }));
  }
  for (const side of [-1, 1]) for (const offset of bench?[0]:[-.38, .38]) {
    steps.push(use(seat, { x: x + side * 1.55, z: z + offset, turn: 90, solid: true }));
  }
  steps.push(use(fire, { x, z, firelight: 125 }), use(smoke, { x, y: ground.highest + .36, z }),
    use(sky, { hour: 18.25, clouds: 35, haze: 20, shadows: false }));
  for (const side of [-1, 1]) steps.push(use(light, {
    x: x + 1.6 * side, z: z - .7, y: ground.highest + 2.35, color: "#ffb462", power: 32, range: 4, shadow: true,
  }));
  const plan = { job: "campsite", steps };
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
  assert.equal(built.pieces.length, steps.length);
  assert.deepEqual(await run("build", { ...plan, id: "camp-1" }), built);
  const near = await run("look", { x, z, within: 1 });
  assert.ok(near.ok && !near.pieces.some(p => p.kind === "plant"));
  for (const burst of ["Fire", "Smoke"]) assert.ok(near.pieces.some(p => p.burst === burst));
  return built;
}

export function campDrawing() {
  const plants = [{ kind: "grass", x: 0, z: 0 }, { kind: "longgrass", x: 300, z: -200 }];
  for (let i = 0; i < 44; i++) {
    const angle = 2 * Math.PI * i / 44, radius = 3000 + i % 4 * 390;
    plants.push({ kind: i % 5 ? "grass" : "fern", x: Math.round(Math.cos(angle) * radius), z: Math.round(Math.sin(angle) * radius) });
  }
  return { seed: 1, terrain: { heightMm: 0 }, edits: [], studio: { blocks: [], lights: [], sky: 0x637184,
    fill: 115, sun: 195, azimuth: 45, elevation: 50, surface: "natural", plants } };
}
