// Stable, deterministic relief functions. All distances are ratios or metres of
// the brush radius. One sweep samples the closest path once, never per frame.
// Broad strokes sample noise on a lattice. Keep the wavelength above
// two intervals and expose the same physical size in both brush controls.
export function featureSize(scale:number,pitchMm?:number){
  return pitchMm ? Math.round(pitchMm*(2+scale/2000)) : scale;
}
// Freeze the effective brush in new strokes only. Broaden noise first, then
// bound the vertical excursion of unresolved detail to half a wavelength.
export function landscapeTexture(height:number, scale:number, noise:number, pitch?:number) {
  if (!pitch || !noise) return {scale,noise};
  const desired=height*noise/50;
  const wavelength=Math.min(8000,Math.max(scale,Math.ceil((desired/pitch-2)*2000)));
  return {scale:wavelength,noise:Math.min(noise,Math.floor(50*featureSize(wavelength,pitch)/height))};
}
export const landforms = ["mountain", "crag", "cliff", "terrace", "talus", "dune", "glacier", "karst", "arete", "fault"] as const;
export type Landform = (typeof landforms)[number];
export const presets: Record<Landform, [number, number, number, number]> = {
  mountain: [4000, 1600, 60, 3000],
  crag: [3000, 1200, 75, 1500],
  cliff: [3500, 1500, 45, 3000],
  terrace: [4000, 1600, 25, 2500],
  talus: [3250, 650, 85, 1200],
  dune: [4000, 1100, 20, 4000],
  glacier: [4000, 1550, 15, 4000],
  arete: [4000, 1750, 70, 3500],
  fault: [3250, 1400, 60, 3000],
  karst: [3000, 1250, 75, 2000],
};
const sat = (t: number) => Math.min(1, Math.max(0, t));
const soft = (t: number) => sat(t) ** 2 * (3 - 2 * sat(t));
export function shape(form: Landform, d: number, side: number, wide: number, grain: number, fracture: number, noise: number) {
  const w = wide * noise,
    g = grain * noise;
  const ribs = 1 - Math.abs(fracture);
  const slope = 1 - d;
  switch (form) {
    case "mountain":
      return sat(slope * (0.75 + w * 0.43) + ribs * ribs * noise * 0.42 + g * 0.14);
    case "crag":
      return sat(0.77 + 0.4 * w + 0.36 * g - 0.42 * noise * soft((0.24 - Math.abs(fracture)) * 5));
    case "cliff":
      return (0.17 + 0.83 * soft((0.14 - side + w * 0.17) * 7)) * (0.91 + 0.09 * g);
    case "terrace": {
      const h = 4 * sat(slope + 0.13 * w);
      return (Math.floor(h) + soft(((h % 1) - 0.36) * 4)) * 0.25;
    }
    case "talus":
      return (0.39 + 0.61 * slope) * (0.42 + noise * (0.35 * Math.abs(wide) + 0.63 * Math.abs(grain)));
    case "dune":
      return sat(1 - Math.abs(side - 0.2 + w * 0.15) * (side > 0.2 ? 2.9 : 0.79) + g * 0.16);
    case "glacier":
      return sat(1 - d * d * d + 0.2 * w + 0.14 * g);
    case "arete": {
      const spine = Math.abs(side + 0.19 * w + 0.09 * g);
      return sat((1 - 0.88 * spine) * (0.87 + 0.18 * w + 0.12 * g) - 0.4 * noise * soft((0.19 - Math.abs(fracture)) * 6));
    }
    case "fault": {
      const seam = Math.abs(side + 0.16 * w + 0.08 * g);
      return sat(0.12 * slope + 0.85 * soft((0.35 - seam) * 6) * (0.88 + 0.12 * g) + 0.16 * noise * ribs);
    }
    case "karst":
      return sat(0.12 + 0.88 * soft((ribs - 0.35 + w * 0.27) * 3.2) + g * 0.36);
  }
}
