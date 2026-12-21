import { compileElevation, type ElevationCurve, type ElevationRegion } from "./elevation-curve.js";
import { erosionAt, type Erosion } from "./erosion-layer.js";
import { regions, regionalHeight } from "./regions.js";
import { idiv, valueNoise } from "./noise.js";

// Persist the algorithm version in terrain.preset. Never tune v1 in place
// once published. Brushes, collision and rendering sample this same field.
export const landscapes = {
  alpine: "Alpine mountains", valley: "River valley", dunes: "Desert dunes",
  badlands: "Badlands", mesas: "Mesas", volcano: "Volcanic island",
  islands: "Archipelago", fjords: "Glacial fjords",
  ...regions,
} as const;
export type LandformMap = { kind: keyof typeof landscapes; spanMm: 64000 | 320000 | 640000; roughness: number; erosion?: Erosion; curve?:ElevationCurve; regions?:ElevationRegion[] };

const clamp = (t:number) => Math.min(1, Math.max(0,t));
function smooth(t:number) {
  t=clamp(t);
  return t*t*(3-2*t);
}

// Coordinates are unbounded lattice indices. Work in integer subcells
// so domain warping remains repeatable even at distant atlas addresses.
function elevation(m:LandformMap,seed:number,i:number,j:number) {
  switch(m.kind) {
    case "canyon": case "moor": case "rockies": case "fold":
      return regionalHeight(m.kind,seed,i,j,m.roughness);
  }
  const x=i*64,z=j*64;
  const noise=(u:number,v:number,width:number,k:number)=>valueNoise(seed,u,v,width*64,k)/65535-0.5;
  const bend=noise(x,z,57,0), drift=noise(x,z,46,1);
  const u=x+Math.round(bend*1450),v=z+Math.round(drift*1200);
  const n=(width:number,k:number)=>noise(u,v,width,k);
  const broad=n(63,2), detail=n(23,3), grain=n(9,4);
  const rough=m.roughness/100;
  const texture=rough*(0.31*detail+0.13*grain+0.046*n(4,5)+0.015*n(2,6));
  const ridge=1-Math.abs(2*broad);
  const high=ridge*ridge*(0.61+0.65*drift)+0.14*detail;
  const channel=Math.abs(i+52*noise(0,z,76,7)+15*noise(0,z,31,8)-19);
  switch(m.kind) {
    case "alpine": return 0.025+high+texture*(0.3+ridge);
    case "valley": {
      const bank=smooth((channel-2)/13), wall=smooth((channel-10)/80);
      return -0.065+bank*0.12+wall*(0.5+0.42*high+texture)+bank*texture*0.14;
    }
    case "fjords": {
      const fjord=Math.min(channel,Math.abs(i-82-31*bend),Math.abs(i+84-38*drift));
      return -0.19+smooth((fjord-5)/30)*(0.6+0.54*high+texture);
    }
    case "dunes": {
      // Long windward slope and short lee face, with migrating crests.
      const phase=(i+j*0.32+29*bend+8*detail)/32;
      const f=phase-Math.floor(phase);
      return 0.04+0.22*smooth(Math.min(f/0.73,(1-f)/0.27))+0.1*broad+texture*0.18;
    }
    case "badlands": {
      const h=0.38+0.58*broad+0.25*detail+texture;
      const strata=h*7, level=Math.floor(strata);
      return 0.6*h+0.4*(level+smooth((strata-level-0.25)*2))/7;
    }
    case "mesas": return 0.05+smooth((broad+0.09+texture*0.55)*5)*(0.45+0.35*drift)+texture*0.24;
    case "volcano": {
      const a=i+15,b=j-18;
      const radius=Math.sqrt(a*a+b*b)+bend*32+detail*10+grain*4;
      return -0.15+smooth((110-radius)/107)*(1.04+texture*1.35)-0.44*smooth((16-radius)/10);
    }
    case "islands": return -0.13+0.67*smooth((broad+texture*0.9+0.13)/0.65);
  }
}

// Each worker retains at most one 512 KiB window of 16-bit height samples.
// Tags compare full coordinates. Wraparound evicts a page, never repeats it.
// Zero means unevaluated. Only visited nodes pay the noise cost.
// A curve change only drops the remapped values, preserving noise and
// erosion. Signed remaps use the same quantum, so unpainted nodes and
// interpolated edges outside a region remain bit-identical.
type Page = { x:number; z:number; samples:Uint16Array; adjusted?:Int32Array };
let adjust:ReturnType<typeof compileElevation>;
let signature="";
const pages: (Page|undefined)[]=[];
let last:LandformMap|undefined, lastSeed:number, lastRelief:number;
function node(m:LandformMap,seed:number,i:number,j:number) {
  const x=Math.floor(i/32), z=Math.floor(j/32);
  const slot=(x&15)+16*(z&15);
  let p=pages[slot];
  if (!p || p.x!==x || p.z!==z) {
    p=pages[slot]={x,z,samples:p ? p.samples.fill(0) : new Uint16Array(1024),adjusted:p?.adjusted?.fill(0)};
  }
  const k=(i&31)+32*(j&31);
  if (!p.samples[k]) {
    const h=elevation(m,seed,i,j);
    // Sheltered, dry spawn at the original district's centre.
    const weight=smooth((Math.sqrt(i*i+j*j)-3)/12);
    const centre=weight===1 ? h : Math.max(0.04,elevation(m,seed,0,0));
    const y=centre+(h-centre)*weight+(m.erosion ? erosionAt(m.erosion,i,j)/lastRelief : 0);
    p.samples[k]=1+Math.round(clamp((y+0.25)/1.25)*65534);
  }
  const raw=p.samples[k]-1;
  if(!adjust)return raw;
  const adjusted=p.adjusted??=new Int32Array(1024);
  if(!adjusted[k]){
    const step=m.spanMm/256;
    const y=adjust(raw*1250/65534-250,i*step,j*step);
    adjusted[k]=65536+Math.round((y+250)*65534/1250);
  }
  return adjusted[k]-65536;
}
function pitch(m:LandformMap,seed:number,relief:number) {
  if(last?.curve!==m.curve || last?.regions!==m.regions) {
    const key=m.curve || m.regions ? JSON.stringify([m.curve,m.regions]) : "";
    if(key!==signature){
      signature=key;
      adjust=compileElevation(m.curve,m.regions);
      // Reuse warm pages through a slider gesture, release on Reset.
      for(const page of pages)if(page?.adjusted)page.adjusted=adjust ? page.adjusted.fill(0) : undefined;
    }
    if(last){last.curve=m.curve;last.regions=m.regions;}
  }
  if (lastSeed!==seed || last?.kind!==m.kind || last.roughness!==m.roughness || last.spanMm!==m.spanMm ||
      (last.erosion!==m.erosion && last.erosion?.deltas!==m.erosion?.deltas) || lastRelief!==relief) {
    pages.length=0;
    last={...m};
    lastSeed=seed;
    lastRelief=relief;
  }
  if(last.erosion!==m.erosion)last.erosion=m.erosion;
  return m.spanMm/256;
}
const decode=(q:number,relief:number)=>Math.round((1.25*q/65534-0.25)*relief);

export function mapHeight(m:LandformMap,seed:number,relief:number,x:number,z:number) {
  const step=pitch(m,seed,relief),i=idiv(x,step),j=idiv(z,step);
  const dx=x-i*step,dz=z-j*step;
  if(dx===0 && dz===0)return decode(node(m,seed,i,j),relief);
  const a=node(m,seed,i,j)*(step-dx)+node(m,seed,i+1,j)*dx;
  const b=node(m,seed,i,j+1)*(step-dx)+node(m,seed,i+1,j+1)*dx;
  return decode((a*(step-dz)+b*dz)/(step*step),relief);
}

// Bilinear interpolation cannot overshoot the enclosing nodes.
export function mapRange(m:LandformMap,seed:number,relief:number,x:number,z:number,span:number):[number,number] {
  const step=pitch(m,seed,relief);
  if(span>256*step)return adjust ? [-Math.ceil(relief/2)-2,relief*2+2] : [-Math.ceil(relief/4),relief];
  const east=Math.ceil((x+span)/step),south=Math.ceil((z+span)/step);
  let lo=Infinity,hi=-Infinity;
  for(let j=idiv(z,step);j<=south;j++)for(let i=idiv(x,step);i<=east;i++) {
    const q=node(m,seed,i,j);
    lo=Math.min(lo,q);hi=Math.max(hi,q);
  }
  return [decode(lo,relief),decode(hi,relief)];
}
