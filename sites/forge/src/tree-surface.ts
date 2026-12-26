// Save a small, replayable recipe per texture. Its indices are append-only.
export const surfaceLooks = ["natural","anime","realism","sakura","woodcut","aurora","ember","copper","porcelain","gale"] as const;
export const masks = ["Solid","Noise","Hatching","Vertical","Horizontal","Highlights","Leaf rim"] as const;
export const maxLayers = 5, maxStrokes = 24;
export type Layer = [mask:number, scale:number, invert:number, multiply:number, rgb:number, opacity:number];
export type Stroke = [x:number, y:number, endX:number, endY:number, radius:number, softness:number, rgb:number, opacity:number];
export type Finish = {preset:number; layers:Layer[]; strokes:Stroke[]};
export type TreeSurface = {v:1; bark:Finish; leaf:Finish};
const natural = ():Finish => ({preset:0,layers:[],strokes:[]});
export const blankSurface = ():TreeSurface => ({v:1,bark:natural(),leaf:natural()});
export const ink = (rgb:number) => "#"+rgb.toString(16).padStart(6,"0");

function record(input:unknown, keys:string[]) {
  if (!input || typeof input!=="object" || Array.isArray(input) ||
      Object.keys(input).length!==keys.length || !keys.every(k=>Object.hasOwn(input,k)))
    throw Error("Invalid Tree Gen surface.");
  return input as Record<string,unknown>;
}
function integer(n:unknown,max:number,min=0) {
  if (typeof n!=="number" || !Number.isSafeInteger(n) || n<min || n>max)
    throw Error("Invalid Tree Gen surface control.");
  return n;
}
function rows<T>(data:unknown,limit:number,length:number,decode:(row:unknown[])=>T) {
  if(!Array.isArray(data)||data.length>limit)throw Error("Too many surface edits.");
  return Array.from(data,row=>{
    if (!Array.isArray(row)||row.length!==length)throw Error("Invalid surface edit.");
    return decode(row);
  });
}
function finish(value:unknown,leaf:boolean):Finish {
  const {preset,layers,strokes}=record(value,["preset","layers","strokes"]);
  return {
    preset:integer(preset,surfaceLooks.length-1),
    layers:rows<Layer>(layers,maxLayers,6,([mask,scale,flip,multiply,rgb,opacity])=>[
      integer(mask,masks.length-(leaf?1:2)),integer(scale,64,1),integer(flip,1),integer(multiply,1),
      integer(rgb,0xffffff),integer(opacity,100)]),
    strokes:rows<Stroke>(strokes,maxStrokes,8,([x,y,u,v,r,soft,rgb,opacity])=>[
      integer(x,127),integer(y,127),integer(u,127),integer(v,127),integer(r,64,1),
      integer(soft,100),integer(rgb,0xffffff),integer(opacity,100)]),
  };
}
export function readSurface(value:unknown):TreeSurface {
  const {v,bark,leaf}=record(value,["v","bark","leaf"]);
  if(v!==1)throw Error("Unknown Tree Gen surface version.");
  return {v:1,bark:finish(bark,false),leaf:finish(leaf,true)};
}

// A soft capsule in texture pixels. Paint preserves the cutout silhouette.
export function paintStroke(data:Uint8Array|Uint8ClampedArray,[x,y,u,v,r,soft,rgb,opacity]:Stroke,wrap:boolean) {
  // Saves always use the same 128-cell grid. Scale texel centres, not
  // corners, so the same branch marking stays put on either LOD.
  const n=Math.sqrt(data.length/4),scale=n/128,offset=(scale-1)*.5;
  x=x*scale+offset;y=y*scale+offset;u=u*scale+offset;v=v*scale+offset;r*=scale;
  const dx=u-x,dy=v-y,len=dx*dx+dy*dy||1, feather=Math.max(.5,soft*r/100);
  const left=Math.max(wrap?-n:0,Math.ceil(Math.min(x,u)-r)), right=Math.min(wrap?2*n-1:n-1,Math.floor(Math.max(x,u)+r));
  const top=Math.max(wrap?-n:0,Math.ceil(Math.min(y,v)-r)), bottom=Math.min(wrap?2*n-1:n-1,Math.floor(Math.max(y,v)+r));
  for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++){
    const t=Math.max(0,Math.min(1,((i-x)*dx+(j-y)*dy)/len));
    const a=i-x-t*dx,b=j-y-t*dy,d=a*a+b*b;
    if(d>=r*r)continue;
    const w=opacity/100*Math.min(1,(r-Math.sqrt(d))/feather);
    const k=4*((j+n)%n*n+(i+n)%n);
    for(let c=0;c<3;c++){
      const target=rgb>>(16-8*c)&255;
      data[k+c]=Math.round(data[k+c]+(target-data[k+c])*w);
    }
  }
}
