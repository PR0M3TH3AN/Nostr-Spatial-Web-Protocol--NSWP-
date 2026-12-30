// Optional editable sample. The standalone site serves the resolved positions.
// No external files or editor state are needed to generate it.
export function orchard() {
  const room = {
    type: "room",
    profile: "timber",
    finish: "gray",
    windows: true,
    trim: true,
    roof: true,
    base: 800,
    steps: 800,
    thickness: 220,
    x: -5400,
    y: 4800,
    z: -4000,
    h: 3100,
    w: 10800,
    d: 8000,
    sketch: {
      points: [
        [0, 0],
        [10800, 0],
        [10800, 5350],
        [6700, 5350],
        [6700, 8000],
        [0, 8000],
      ],
      entrance: 4,
    },
  };
  const plants = [];
  for (const [x, z] of [
    [8, -3],
    [-9, 2],
    [6, 5],
    [-7, 6],
    [-8, -3],
    [8, 8],
    [2, -8],
    [6, -7],
    [11, 6],
  ])
    plants.push({ x: x * 1000, z: z * 1000, kind: x > 3 || z < 0 ? "pine" : "oak" });
  for (let i = 0; i < 220; i++) {
    const x = Math.round(7500 * Math.sin(i * 243)),
      z = Math.round(4000 + 6000 * Math.sin(i * 214));
    if ((x < -3400 || x > 0) && (z > 4200 || x > 5700 || x < -5700 || (x > 1800 && z > 1600)))
      plants.push({ x, z, kind: "grass" });
  }
  const path = {
    type: "floor",
    finish: "orange",
    cladding: "stone",
    thickness: 200,
    x: -3000,
    y: 3840,
    z: 4500,
    w: 4400,
    d: 10200,
    h: 200,
    sketch: {
      points: [
        [900, 900],
        [900, 3500],
        [3500, 6500],
        [900, 9300],
      ],
      width: 1800,
    },
  };
  const recipe = { seed: 7, terrain: { heightMm: 0 } };
  recipe.studio = {
    surface: "natural",
    sun: 240,
    fill: 144,
    // A mild early afternoon. Its sun stands where the flat light of old stood.
    azimuth: 106,
    elevation: 50,
    sky: 0xbad7f4,
    atmosphere: { minutes: 860, clouds: 28, scale: 60, speed: 20, haze: 14, shadows: true },
    plants,
    blocks: [room, path],
    lights: [{ x: -2000, y: 7000, z: -10200, power: 24, color: 0xffdfaf, range: 6000 }],
    paint: { gray: 0xffe2be, orange: 0x995239, grass: [207, 357, 107], rock: [390, 390, 310] },
  };
  room.z -= 11500;
  path.z -= 11500;
  for (const p of plants) p.z -= 11500;
  return recipe;
}
