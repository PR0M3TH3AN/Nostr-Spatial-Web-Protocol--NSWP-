// Editable example for the nature tools. No external assets or custom scene logic.
export function woodland() {
  const marks = [
    {
      kind: "forest",
      scale: 115,
      radius: 8500,
      points: [
        [-7600, 1500, 0],
        [-9400, -13500, 0],
      ],
    },
    {
      kind: "forest",
      scale: 85,
      radius: 5600,
      points: [
        [-6400, 2800, 0],
        [-6100, 7200, 0],
      ],
    },
    {
      kind: "forest",
      scale: 115,
      radius: 7800,
      points: [
        [9300, -16000, 0],
        [9300, 3500, 0],
      ],
    },
    {
      kind: "pond",
      radius: 4900,
      depth: 1250,
      points: [
        [-800, -2200, 3910],
        [1400, -1650, 3910],
        [2100, -2100, 3910],
      ],
    },
    {
      kind: "river",
      radius: 1250,
      depth: 640,
      points: [
        [600, -14000, 7080],
        [150, -11200, 6900],
        [480, -9450, 6250],
        [640, -8670, 4390],
        [860, -5900, 3910],
        [1200, -1900, 3910],
      ],
    },
    {
      kind: "forest",
      scale: 80,
      radius: 4600,
      points: [
        [-12500, -6400, 0],
        [-12500, 5800, 0],
      ],
    },
    {
      kind: "forest",
      scale: 90,
      radius: 3500,
      points: [
        [11800, -5500, 0],
        [11200, 6500, 0],
      ],
    },
    {
      kind: "sand",
      radius: 1300,
      points: [
        [4500, 7000, 0],
        [2800, 4000, 0],
        [1600, 3100, 0],
      ],
    },
  ];
  return {
    seed: 31,
    terrain: { heightMm: 0 },
    studio: {
      blocks: [],
      lights: [],
      wind: { heading: 90, strength: 50, gust: 75 },
      sounds: { air: "Breeze", rustle: "Needles", creak: "Timber" },
      fill: 115,
      sun: 195,
      // Damp air under the trees. The sun comes over the open pond, so that it reaches the fall and the near shore.
      azimuth: 80,
      elevation: 50,
      sky: 0xb7d8e7,
      atmosphere: { minutes: 860, clouds: 40, scale: 60, speed: 24, haze: 26, shadows: true },
      surface: "natural",
      paint: {
        gray: 0xebe0bb,
        orange: 0xad583d,
        grass: [200, 385, 157],
        rock: [510, 457, 365],
        soil: [249, 142, 70],
        cliff: 55,
        bedding: 85,
        water: "Lagoon",
      },
      marks,
    },
    edits: [
      {
        id: 1,
        op: "add",
        pointsMm: [
          [-4500, 4000, -12000],
          [4500, 4000, -12000],
        ],
        radiusMm: 3600,
      },
      {
        id: 2,
        op: "add",
        pointsMm: [
          [-12200, 7900, -20700],
          [-7400, 11400, -20700],
        ],
        radiusMm: 5700,
      },
      {
        id: 3,
        op: "add",
        pointsMm: [
          [2200, 9900, -22200],
          [13500, 5400, -22900],
        ],
        radiusMm: 6600,
      },
      {
        id: 4,
        op: "add",
        pointsMm: [
          [-2700, 3850, -6700],
          [-3600, 4300, -7600],
        ],
        radiusMm: 1690,
      },
      {
        id: 5,
        op: "add",
        pointsMm: [
          [2600, 3910, -7300],
          [3800, 3650, -7600],
        ],
        radiusMm: 1030,
      },
      {
        id: 6,
        op: "add",
        pointsMm: [
          [-3300, 3650, -410],
          [-3250, 3800, 0],
        ],
        radiusMm: 920,
      },
      {
        id: 7,
        op: "add",
        pointsMm: [
          [5200, 4020, 1800],
          [6100, 4200, 1600],
        ],
        radiusMm: 1520,
      },
      {
        id: 8,
        op: "erode",
        pattern: "strata",
        strength: 2,
        pointsMm: [
          [-5100, 6700, -10300],
          [4900, 6200, -9110],
        ],
        radiusMm: 2400,
      },
    ],
  };
}
