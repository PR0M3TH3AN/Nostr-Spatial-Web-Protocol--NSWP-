// The grid of a room's own field. The probes that go along with a visitor have theirs in probe-field.ts.
export const W = 12, H = 6, SITES = W * W * H;
export type RGB = [number, number, number];
export type Box = { x:number; y:number; z:number; w:number; h:number; d:number; c:number; s:number; tint:RGB };
export type Grid = {x:number; y:number; z:number; pitch:number};
export function spacing(scale:number, pressure:number, lock:number) {
  return lock || Math.max(pressure>.5?2:1, scale<.025?8:scale<.09?4:scale<.25?2:1);
}
export function probeAt(g:Grid,i:number) {
  const pitch=g.pitch*(i>=SITES?4:1);
  return {x:g.x+pitch*(i%W-(W-1)/2),
          y:g.y+pitch*(Math.floor(i/W)%H-(H-1)/2),
          z:g.z+pitch*(Math.floor(i/(H*W))%W-(W-1)/2),pitch};
}
