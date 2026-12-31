// Metres in the recipe frame. Plain arrays travel with worker-built maps.
export type MapBox=[number,number,number,number];
export function extendMap(box:MapBox|undefined,x:number,z:number,right:number,bottom:number,step:number,half:number,shift=0):MapBox{
  // Include one full texel beyond the raster on each side for filtering.
  const pad=step+shift;
  const a=(x*step-half-pad)/1000,b=(z*step-half-pad)/1000;
  const c=((right+1)*step-half+pad)/1000,d=((bottom+1)*step-half+pad)/1000;
  if(!box)return [a,b,c,d];
  box[0]=Math.min(box[0],a);box[1]=Math.min(box[1],b);
  box[2]=Math.max(box[2],c);box[3]=Math.max(box[3],d);
  return box;
}
