// A small editable geological study. All coordinates in the sketch are metres.
export function ravine() {
  const edits = [];
  function stroke(op, radius, points, pattern, strength = 3) {
    edits.push({
      id: edits.length + 1,
      op,
      radiusMm: radius * 1000,
      pointsMm: points.map((p) => p.map((v) => Math.round(v * 1000))),
      ...(pattern ? { pattern, strength } : {}),
    });
  }
  stroke("add", 5, [
    [-16, 4, -13],
    [-10, 5, -12],
    [-6, 4, -12],
    [-3, 4, -17],
  ]);
  stroke("add", 4, [
    [-13, 7, -13],
    [-9, 9, -14],
    [-6, 7, -13],
  ]);
  stroke("add", 5, [
    [9, 4, -13],
    [6, 5, -19],
    [8, 4, -25],
  ]);
  stroke("add", 4, [
    [12, 5, -13],
    [13, 4, -7],
  ]);
  stroke("add", 5, [
    [-8, 5, -25],
    [4, 5, -26],
  ]);
  stroke("add", 2.4, [
    [-9, 5, -7.8],
    [-8, 6, -8.4],
  ]);
  stroke("add", 2.0, [
    [-6, 4, -7.4],
    [-5, 4, -7.4],
  ]);
  stroke("add", 2.1, [
    [4, 5, -12],
    [5, 6, -13],
  ]);
  stroke(
    "erode",
    3.5,
    [
      [-14, 7, -9],
      [-9, 8, -8],
      [-6, 7, -8],
      [-3, 6, -9],
    ],
    "strata",
  );
  stroke(
    "erode",
    2.5,
    [
      [-9, 5, -7],
      [-5, 5, -8],
      [-2, 6, -10],
    ],
    "strata",
    2,
  );
  stroke(
    "erode",
    3,
    [
      [4, 7, -22],
      [2, 6, -17],
      [4, 5, -13],
      [6, 5, -10],
    ],
    "strata",
  );
  stroke(
    "erode",
    2.5,
    [
      [2, 5, -24],
      [-1, 4, -18],
      [1, 4, -13],
      [-1, 4, -8],
      [1, 4, -4],
      [3, 4, 2],
    ],
    "runoff",
  );
  stroke(
    "erode",
    1.5,
    [
      [-5, 8, -9],
      [-3, 5, -8],
      [-1, 4, -8],
    ],
    "runoff",
    2,
  );
  stroke(
    "erode",
    2,
    [
      [-9, 8, -6.8],
      [-8, 5, -6],
      [-5, 4, -5.4],
      [-1, 4, -7.5],
    ],
    "runoff",
    3,
  );
  stroke(
    "erode",
    2,
    [
      [6, 7, -13],
      [4, 5, -10],
      [1, 4, -8],
    ],
    "runoff",
    2,
  );
  const plants = [];
  for (const [x, z] of [
    [-11, -5],
    [-8, -3],
    [-7, -4],
    [-13, -12],
    [-8, -13],
    [-6, -12],
    [-5, -12],
    [-4, -14],
    [6, -15],
    [4, -20],
    [7, -10],
    [9, -7],
    [10, -6],
    [5, -6],
    [-4, -20],
    [-4, -22],
    [1, -24],
    [3, -27],
    [-6, -5],
  ]) {
    plants.push({ kind: "pine", x: x * 1000, z: z * 1000 });
  }
  for (let i = 1; i <= 180; i++) {
    const x = Math.round(Math.sin(17 * i) * 8800),
      z = Math.round(Math.cos(29 * i) * 8700 - 8500);
    if (Math.abs(x) > 2500 && z > -7900 && (x > 0 || z > -4500)) plants.push({ x, z, kind: "grass" });
  }
  return {
    seed: 7,
    terrain: { heightMm: 850 },
    edits,
    studio: {
      surface: "natural",
      sun: 255,
      fill: 121,
      // A dry, clear afternoon. Its sun stands where the flat light of old stood.
      azimuth: 120,
      elevation: 41,
      sky: 0xbdd7df,
      atmosphere: { minutes: 905, clouds: 16, scale: 60, speed: 20, haze: 14, shadows: true },
      plants,
      blocks: [],
      lights: [],
      paint: { gray: 0xb9d5d5, orange: 0x486576, grass: [149, 313, 114], soil: [186, 116, 62], rock: [359, 323, 285], cliff: 45 },
    },
  };
}
