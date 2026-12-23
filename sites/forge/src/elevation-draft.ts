import { oceanEnds } from "./ocean-start.js";
import {elevationMask,identityCurve,isIdentity,type ElevationCurve,type ElevationRegion} from "./voxel/elevation-curve.js";
import {hillsHeight} from "./voxel/field.js";
import type {Recipe} from "./voxel/recipe.js";
import {studio} from "./voxel/studio.js";

// A draft never mutates the recipe, even while drawing a mask.
export class ElevationDraft {
  global:ElevationCurve;
  layers:ElevationRegion[];
  sea?:number;
  selected=-1;
  radius:number;
  constructor(readonly source:Recipe) {
    const map=source.terrain.map!;
    this.global=map.curve??identityCurve();
    this.layers=map.regions?.slice()??[];
    this.sea=source.studio?.sea;
    this.radius=source.boundsMm[3]/8;
  }
  get local(){return this.layers[this.selected];}
  get curve(){return this.local?.curve??this.global;}
  set curve(value:ElevationCurve) {
    if(this.local)this.layers[this.selected]={...this.local,curve:value};
    else this.global=value;
  }
  add() {
    if(this.layers.length>=8)return;
    this.selected=this.layers.push({curve:this.global,strokes:[]})-1;
  }
  remove(){
    if(this.local)this.layers.splice(this.selected,1);
    this.selected=-1;
  }
  dab(x:number,z:number) {
    const layer=this.local;
    if(!layer || layer.strokes.length>=128)return false;
    const a=layer.strokes.at(-1), r=this.radius;
    if(a && Math.hypot(a[0]-x,a[1]-z)<r*.28 && a[2]===r)return false;
    const strokes=layer.strokes.slice();
    // Cover the path even if an input frame was dropped.
    const steps=a && a[2]===r && this.join ? Math.ceil(Math.hypot(x-a[0],z-a[1])/(r*.55)) : 1;
    for(let i=1;i<=steps && strokes.length<128;i++) {
      const t=i/steps;
      strokes.push([Math.round(a ? a[0]+(x-a[0])*t : x),Math.round(a ? a[1]+(z-a[1])*t : z),r]);
    }
    this.layers[this.selected]={...layer,strokes};
    this.join=true;
    return true;
  }
  join=false;
  recipe():Recipe {
    const r=this.source,map={...r.terrain.map!};
    if(isIdentity(this.global))delete map.curve;
    else map.curve=this.global;
    const regions=this.layers.filter(l=>l.strokes.length);
    if(regions.length)map.regions=regions;
    else delete map.regions;
    const next={...r,terrain:{...r.terrain,map}};
    if(this.sea!==r.studio?.sea){
      next.studio={...(r.studio??studio())};
      if(this.sea===undefined){delete next.studio.sea;oceanEnds(next.studio);}
      else next.studio.sea=this.sea;
    }
    return next;
  }
}

export const segments=128;
export type Sketch={recipe:Recipe; selected:number};
export function sketchGrid({recipe:r,selected}:Sketch) {
  const half=r.boundsMm[3], step=half*2/segments, count=(segments+1)**2;
  const region=r.terrain.map?.regions?.[selected];
  const weight=region && elevationMask(region.strokes);
  // Transfer the selection alongside the relief so the render thread
  // never scans paint dabs, even on the largest supported mask.
  const data=new Float32Array(weight?2*count:count);
  for(let j=0;j<=segments;j++)for(let i=0;i<=segments;i++){
    const x=i*step-half,z=j*step-half,k=j*(segments+1)+i;
    data[k]=hillsHeight(r,x,z)/1000;
    if(weight)data[count+k]=weight(x,z);
  }
  return data;
}
