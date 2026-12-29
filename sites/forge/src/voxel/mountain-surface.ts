import type { BufferGeometry, Mesh } from "three";
import type { Recipe, Stroke } from "./recipe.js";
import type { Tile } from "./residency.js";
import { contact, strokeBox } from "./field.js";
import { displacement } from "./flow.js";

// Stored beside the edge table in the same sampler. One soft footprint,
// independent of tessellation, to leave neighbouring ground untouched.
export const maskSize=128;

// The natural material already has stone, turf, sediment, snow, regions
// and paint. Adjust only the boundary between its first three layers.
// Work in terrain metres, so the borders don't swim on a moving table.
export const alpineGLSL=`
      if(vAlpine>0.){
        float mountainMix=smoothstep(.025,.26,vAlpine);
        float ledge=1.-clamp(vUp,0.,1.);
        float stagger=(bed.b-.5)*.058+(seam.g-.5)*.04+(turf.g-.5)*.026;
        float wall=smoothstep(.118,.235,ledge+stagger+.036*vAlpine);
        float fan=smoothstep(.024,.104,ledge+stagger*.34+.027*vAlpine);
        float scoured=smoothstep(.04,.64,exposure);
        wall=max(wall,scoured);
        fan=max(fan,smoothstep(.012,.24,exposure));
        // The brighter edges of fractured bedding alternate with shaded
        // joints. The same broken rock grades into small chips below it.
        float joint=abs(bed.r+.24*seam.g-.60);
        float cleft=1.-smoothstep(.006,.059,joint);
        float plate=smoothstep(.27,.82,seam.a+.31*(bed.g-.5));
        vec3 face=strata*vec3(.74,.81,.91)*(.76+.44*plate-.31*cleft+.09*bed.g);
        vec3 debris=mix(earth,face,.48+.31*turf.g)*(.95+.32*bed.r+.12*seam.a);
        vec3 turfSlope=cover*vec3(.76,.91,.72)*(.83+.23*turf.g);
        float loose=smoothstep(.31,.72,turf.r+.24*bed.g-.14*seam.a);
        debris=mix(debris,face,.35*loose);
        groundColor=mix(groundColor,mix(mix(turfSlope,debris,fan),face,wall)*(1.-.21*exposure),mountainMix);
        if(mountainMix>.5){
          coatSlot=wall>.5?2:(fan>.5?1:0);
          stackWeight=smoothstep(.0,.38,abs(wall-.5));
          if(wall<=.5)stackWeight*=smoothstep(.0,.38,abs(fan-.5));
        }
      }
`;

type Wear={s:Stroke; box:ReturnType<typeof strokeBox>};
export class MountainSurface {
  private readonly fixed=new Float32Array(maskSize*maskSize);
  private readonly read=new WeakSet<BufferGeometry>();
  private wear:Wear[]=[];
  private recipe?:Recipe;
  private paths: (Stroke["pointsMm"]|undefined)[]=[];
  readonly uniform={value:0};

  private stamp(target:Float32Array,s:Stroke,half:number) {
    const scale=(maskSize-1)/(2*half),radius=scale*s.radiusMm;
    for(let k=s.pointsMm.length>1?1:0;k<s.pointsMm.length;k++){
      const a=s.pointsMm[Math.max(k-1,0)],b=s.pointsMm[k];
      const x=(a[0]+half)*scale,z=(a[2]+half)*scale,dx=(b[0]-a[0])*scale,dz=(b[2]-a[2])*scale,l=dx*dx+dz*dz||1;
      const left=Math.max(0,Math.floor(x+Math.min(0,dx)-radius)),right=Math.min(maskSize-1,Math.ceil(x+Math.max(0,dx)+radius));
      const start=Math.max(0,Math.floor(z+Math.min(0,dz)-radius)),end=Math.min(maskSize-1,Math.ceil(z+Math.max(0,dz)+radius));
      for(let j=start;j<=end;j++)for(let i=left;i<=right;i++){
        const u=i-x,v=j-z,t=Math.max(0,Math.min(1,(u*dx+v*dz)/l));
        const w=1-Math.sqrt((u-t*dx)**2+(v-t*dz)**2)/radius;
        const index=i+j*maskSize;
        if(w>target[index])target[index]=w;
      }
    }
  }

  private readonly combined=new Float32Array(maskSize*maskSize);
  update(r:Recipe, live:(Stroke|undefined)[], data:Float32Array, row:number) {
    const half=r.boundsMm[3];
    if(this.recipe!==r){
      this.recipe=r;
      this.fixed.fill(0);
      this.wear=[];
      for(const s of r.edits){
        if(s.op==="add"&&s.profile?.form==="mountain")this.stamp(this.fixed,s,half);
        if(s.pattern==="hydraulic"&&s.flow&&!s.shapeOnly)this.wear.push({s,box:strokeBox(s)});
      }
    }else if(live.every((s,i)=>s?.pointsMm===this.paths[i]))return false;
    this.paths=live.map(s=>s?.pointsMm);
    this.combined.set(this.fixed);
    for(const s of live)if(s)this.stamp(this.combined,s,half);
    for(let j=0;j<maskSize;j++)for(let i=0;i<maskSize;i++)
      data[2*((row+j)*256+128+i)]=this.combined[j*maskSize+i];
    this.uniform.value=this.combined.some(Boolean)?500*(maskSize-1)/half:0;
    return true;
  }

  /** hillGrid emits zero wear, even when its heights include hydraulic
   * displacement. Restore the painted channel before batches copy it.
   * Leave volume meshes and shape-only brushes to the terrain renderer. */
  expose(meshes:ReadonlyMap<string,Mesh>, tiles?:ReadonlyMap<string,Tile>){
    if(!this.wear.length||!tiles)return false;
    let changed=false;
    for(const [key,m] of meshes){
      const g=m.geometry;
      if(this.read.has(g))continue;
      this.read.add(g);
      const tile=tiles.get(key);
      if(!tile||(!tile.surface&&(tile.span<=8||tile.volume))||m.userData.worn)continue;
      const mask=g.getAttribute("exposureMask"),p=g.getAttribute("position");
      let touched=false;
      for(const {s,box:b} of this.wear){
        if(b[0]>(tile.x+tile.span)*1000||b[3]<tile.x*1000||b[2]>(tile.z+tile.span)*1000||b[5]<tile.z*1000)continue;
        for(let i=0;i<p.count;i++){
          const x=p.getX(i)*1000,z=p.getZ(i)*1000;
          if(x<b[0]||x>b[3]||z<b[2]||z>b[5])continue;
          const amount=displacement(s,x,z,this.recipe!.boundsMm[3]);
          if(Math.abs(amount)<.5)continue;
          const hit=contact(s,x,z);
          if(!hit)continue;
          const dy=p.getY(i)*1000-hit.target;
          const reach=Math.max(Math.abs(dy),Math.abs(dy-amount*hit.weight));
          const t=Math.max(0,Math.min(1,2-2*reach/s.radiusMm));
          const by=Math.round(amount*hit.weight*t*t*(3-2*t)*1.25);
          const value=Math.max(0,Math.min(255,mask.array[i]-by));
          if(mask.array[i]!==value){mask.array[i]=value;touched=true;}
        }
      }
      if(touched){mask.needsUpdate=true;changed=true;}
    }
    return changed;
  }
}
