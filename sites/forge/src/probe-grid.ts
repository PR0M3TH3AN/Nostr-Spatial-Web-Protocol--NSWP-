// Both eyes share one data texture with two cascades along Z. Half-cell
// padding at the join keeps hardware interpolation inside its cascade.
export const W = 12, H = 6, SITES = W * W * H;
export type RGB = [number, number, number];
export type Box = { x:number; y:number; z:number; w:number; h:number; d:number; c:number; s:number; tint:RGB };
export type Lamp = {x:number; y:number; z:number; rgb:RGB; range:number; cone?:number};
export type Grid = {x:number; y:number; z:number; pitch:number};
export type Solve = Grid & {
  heights:Float32Array; terrain:RGB; shapes:Box[]; lamps:Lamp[];
  sun:RGB; axis:RGB; sky:RGB;
};
export function spacing(scale:number, pressure:number, lock:number) {
  return lock || Math.max(pressure>.5?2:1, scale<.025?8:scale<.09?4:scale<.25?2:1);
}
export function probeAt(g:Grid,i:number) {
  const pitch=g.pitch*(i>=SITES?4:1);
  return {x:g.x+pitch*(i%W-(W-1)/2),
          y:g.y+pitch*(Math.floor(i/W)%H-(H-1)/2),
          z:g.z+pitch*(Math.floor(i/(H*W))%W-(W-1)/2),pitch};
}
export function heightIndex(i:number){
  return i%W+W*Math.floor(i/(H*W));
}

// Each interpolation cube has one byte per axis describing a divider
// between its eight probes. Zero permits filtering. 255 blocks the cell
// if multiple dividers can't be represented. A receiver uses only probes
// on its side, keeping hardware trilinear filtering along the other axes.
export function barriers(g:Grid & {shapes: Box[]},bytes:Uint8Array, levels=2) {
  for(let level=0;level<levels;level++){
    const pitch=g.pitch*(level?4:1);
    const start=probeAt(g,level*SITES);
    for(const b of g.shapes){
      const width=Math.abs(b.c)*b.w+Math.abs(b.s)*b.d;
      const depth=Math.abs(b.s)*b.w+Math.abs(b.c)*b.d;
      const lo=[(b.x-width-start.x)/pitch,(b.y-b.h-start.y)/pitch,(b.z-depth-start.z)/pitch];
      const hi=[(b.x+width-start.x)/pitch,(b.y+b.h-start.y)/pitch,(b.z+depth-start.z)/pitch];
      const axis=b.h<=Math.min(b.w,b.d)?1:width<depth?0:2;
      // The plane passes through the centre. If a wall barely touches a
      // cell, probes inside the wall are already invalidated by solve().
      const plane=(lo[axis]+hi[axis])*.5;
      const oblique=axis!==1 && Math.min(Math.abs(b.c),Math.abs(b.s))>.001;
      if(!oblique)lo[axis]=hi[axis]=plane;
      const value=1+Math.round(252*(plane-Math.floor(plane)));
      for(let z=Math.max(0,Math.floor(lo[2]));z<=hi[2]&&z<W-1;z++)
      for(let y=Math.max(0,Math.floor(lo[1]));y<=hi[1]&&y<H-1;y++)
      for(let x=Math.max(0,Math.floor(lo[0]));x<=hi[0]&&x<W-1;x++){
        if(oblique){
          // Limit fallback to cubes touched by a rotated structural box.
          const u=start.x+(x+.5)*pitch-b.x,v=start.z+(z+.5)*pitch-b.z;
          const pad=(Math.abs(b.c)+Math.abs(b.s))*pitch*.5;
          if(Math.abs(b.c*u-b.s*v)>b.w+pad||Math.abs(b.s*u+b.c*v)>b.d+pad)continue;
        }
        const cell=4*(level*SITES+x+W*(y+H*z)),k=cell+axis;
        if(levels===1){
          // At the end of a vertical panel, both probes on the open
          // edge can see its return. Round the end toward open air.
          // Multiple solids in the cell keep the full divider.
          let end=0;
          if(!oblique && axis!==1 && !bytes[cell] && !bytes[cell+1] && !bytes[cell+2]){
            const a=2-axis,offset=a===2?z:x;
            if(lo[a]>offset)end=1+Math.floor(126*(lo[a]-offset));
            else if(hi[a]<offset+1)end=129+Math.ceil(126*(hi[a]-offset));
          }
          bytes[cell+3]=end;
        }
        bytes[k]=oblique || (bytes[k] && bytes[k]!==value) ? 255 : value;
      }
    }
  }
}
