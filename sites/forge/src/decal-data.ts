export const designs = ["Crack", "Splatter", "Damp", "Scuff", "Impact", "Lath", "Pothole", "Hazard", "Ash"] as const;
export type Decal = {
  kind: (typeof designs)[number];
  x: number;
  y: number;
  z: number;
  size: number;
  angle: number;
  normal: [number, number, number];
  tint?: number; opacity?:number;
  soil?: true;
};
export function decals(list?: Decal[]) {
  if (list === undefined) return;
  if (!Array.isArray(list) || list.length > 48) throw Error("Use up to 48 decals.");
  const int = (n: number, min: number, max: number) => {
    if (!Number.isSafeInteger(n) || n < min || n > max) throw Error("Invalid decal placement.");
    return n || 0;
  };
  if (!list.length) return;
  return list.map((d): Decal => {
    if (
      !d ||
      !designs.includes(d.kind) ||
      !Array.isArray(d.normal) ||
      d.normal.length !== 3 ||
      (d.soil !== undefined && d.soil !== true)
    )
      throw Error("Invalid decal.");
    const normal = d.normal.map((n) => int(n, -1000, 1000)) as Decal["normal"];
    if (Math.abs(Math.hypot(...normal) - 1000) > 2) throw Error("Invalid decal normal.");
    return {
      kind: d.kind,
      ...(d.tint===undefined?{}:{tint:int(d.tint,0,0xffffff)}),
      ...(d.opacity===undefined?{}:{opacity:int(d.opacity,0,100)}),
      x: int(d.x, -320000, 320000),
      y: int(d.y, -8000, 24000),
      z: int(d.z, -320000, 320000),
      angle: int(d.angle, 0, 359),
      size: int(d.size, 100, 5000),
      normal,
      ...(d.soil ? { soil: true } : {}),
    };
  });
}
