// Matched foreground specimens and a kit-controlled stand beyond the path.
// A normal editable recipe. No bespoke renderer or external assets.
export function grove() {
  const plants = [],
    signs = [],
    marks = [];
  for (const [i, text] of ["Low-poly", "Painterly", "Realistic"].entries()) {
    const x = (i - 1) * 6300,
      z = -5900;
    plants.push({
      kind: "oak",
      x,
      z,
      form: { style: i + 1, seed: 218, fixed: 1, roots: 110, forks: 9, spread: 108, droop: 75 },
    });
    signs.push({
      id: "00000000000" + i,
      x: Math.round(x * 0.79),
      y: 4440,
      z: z + 1700,
      yaw: 0,
      tilt: 0,
      width: 1850,
      text,
      next: "",
      font: "sans-serif",
      style: "Plaque",
      color: 0xfff2cc,
      action: "none",
      channel: 1,
    });
    for (let k = 0; k < 54; k++) {
      const a = k * 2.4,
        r = 700 + ((k * 617) % 1700);
      plants.push({
        kind: k % 7 === 0 ? "fern" : "grass",
        x: x + Math.round(Math.cos(a) * r),
        z: z + Math.round(Math.sin(a) * r * 0.65),
        scale: 50 + (k % 57),
      });
    }
  }
  for (let k = 0; k < 29; k++) {
    const a = ((k % 15) - 7) * 0.21,
      r = k < 15 ? 24500 : 30300;
    plants.push({
      kind: "oak",
      x: Math.round(r * Math.sin(a)),
      z: Math.round(-r * Math.cos(a)),
      scale: 38 + ((k * 31) % 42),
    });
  }
  marks.push({
    kind: "road",
    road: { surface: "dirt", line: "None", walk: 0 },
    radius: 1000,
    points: [
      [-24000, 6000, 0],
      [-12000, 3100, 0],
      [-7800, -1400, 0],
      [-2500, -700, 0],
      [1700, -800, 0],
      [6600, -1700, 0],
      [12500, -1500, 0],
      [19200, 4100, 0],
    ],
  });
  return {
    seed: 73,
    terrain: { heightMm: 0 },
    studio: {
      blocks: [],
      lights: [],
      surface: "natural",
      sun: 280,
      fill: 158,
      sky: 0xbddef2,
      azimuth: 38,
      elevation: 42,
      atmosphere: { minutes: 860, clouds: 34, scale: 65, speed: 28, haze: 72, shadows: true },
      wind: { heading: 73, strength: 16, gust: 36 },
      plants,
      signs,
      marks,
      paint: {
        gray: 0xe0dacc,
        orange: 0xac6534,
        grass: [190, 328, 96],
        rock: [404, 390, 320],
        soil: [275, 174, 92],
        garden: { oak: { style: 2, seed: 73, roots: 105 } },
      },
    },
  };
}
