// Alpha is independent of the three roof channels. Keep the exact same
// tree order, clamping and byte rounding on the worker and in the editor.
// `only`: no other places than these.
export function addCanopy(data:Uint8Array,N:number,width:number,x: number, z: number, r: number, only?: ReadonlySet<number>) {
  if (!Number.isFinite(r) || r < 0.4) return;
  r = Math.min(8, r);
  const size=width/N,cell=(v:number)=>Math.max(0,Math.min(N-1,Math.floor(v/size+N/2)));
  for (let j = cell(z - r); j <= cell(z + r); j++)
    for (let i = cell(x - r); i <= cell(x + r); i++) {
      const d = (((i+.5-N/2)*size - x) ** 2 + ((j+.5-N/2)*size - z) ** 2) / (r * r);
      if (d >= 1) continue;
      const k = (j * N + i) * 4 + 3;
      if (only && !only.has(k)) continue;
      data[k] += Math.round((255 - data[k]) * (1 - d) ** 2 * 0.94);
    }
  return true;
}
/** The places a crown can reach. */
export function canopyPlaces(N:number,width:number,x:number,z:number,r:number,out:Set<number>) {
  if (!Number.isFinite(r) || r < 0.4) return;
  r = Math.min(8, r);
  const size=width/N,cell=(v:number)=>Math.max(0,Math.min(N-1,Math.floor(v/size+N/2)));
  for (let j = cell(z - r); j <= cell(z + r); j++)
    for (let i = cell(x - r); i <= cell(x + r); i++) out.add((j * N + i) * 4 + 3);
}
