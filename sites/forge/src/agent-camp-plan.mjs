// Shared by the offline tour and its sealed trial. Only the command replies
// supply the terrain height and the assets that the builder can place.
export async function campPlan(run, x, z) {
  const find = async (category, query) => {
    const answer = await run("search", { category, query });
    if (!answer.ok || !answer.results.length) throw Error("Missing " + query + ".");
    const { asset, size, cost, description } = answer.results[0];
    if (!asset || !size || !cost || !description) throw Error("Incomplete entry for " + query + ".");
    return asset;
  };
  const bench=(await run("world",{})).store.includes("store:bench");
  const rock = await find("library", "river rock"), seat = await find("library", bench?"store:bench":"oak seat");
  const fire = await find("effect", "flames"), smoke = await find("effect", "smoke");
  const sky = await find("effect", "sky"), clear = await find("plant", "clear grass"), light = await find("effect", "local light");
  const ground = await run("ground", { x, z, w: 5, d: 4 });
  if (!ground.ok || !ground.insideMap || ground.waterTo !== undefined || ground.highest - ground.lowest >= .1)
    throw Error("Choose a flat, dry clearing.");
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
  return { job: "campsite", steps };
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
