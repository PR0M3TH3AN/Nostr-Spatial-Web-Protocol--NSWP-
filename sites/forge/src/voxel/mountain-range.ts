import type { Recipe, Stroke } from "./recipe.js";
import type { MountainSheet } from "./mountain-sheet.js";

type Point = Stroke["pointsMm"][number];
type Rib = { radius: number; gain: number; noise: number; path: Point[] };
const skirt = .43;

/** Until a mountain has its own format, bake the crown into ordinary
 * pitched Raise strokes. A ridge with core 0 has a quadratic cross section.
 * Summits share the apron's noise, with the gradient broken by plain ribs.
 * Nothing in a saved profile is reinterpreted. */
export class Range {
  private ribs: Rib[] = [];
  private readonly scratch = new Float64Array(256*256);
  private readonly touched = new Uint16Array(256*256);
  private prior?: Point[];

  constructor(readonly stroke: Stroke, private readonly world: Recipe) {}

  private trace() {
    const s=this.stroke, points=s.pointsMm;
    if(this.prior===points)return;
    this.prior=points;
    const radius=s.radiusMm, half=this.world.boundsMm[3], pitch=s.profile!.pitchMm!;
    let state=(this.world.seed ^ Math.imul(points[0][0],31337) ^ Math.imul(points[0][2],10709))>>>0;
    const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
    const clamp=(v:number)=>Math.max(-half,Math.min(half,Math.round(v)));
    const rib=(width:number,gain:number,path:Point[],noise=0)=>{
      const r=Math.min(radius,Math.max(16000,16*pitch,Math.round(radius*width)));
      this.ribs.push({radius:r,gain:Math.min(gain,r/radius/(1+noise/100)),noise,path});
    };
    this.ribs=[];
    let length=0;
    const stops=points.map((p,i)=>{
      const a=points[Math.max(i-1,0)];
      return length+=Math.hypot(p[0]-a[0],p[2]-a[2]);
    });
    // Place summits by distance along the gesture. Once the hand has
    // passed one, its location and shape no longer depend on the tip.
    const spine:Point[]=[];
    const spacing=Math.max(radius*.72,length/12);
    let edge=1;
    for(let n=0;n<=12;n++){
      const d=n*spacing;
      if(d>length+spacing*.42)break;
      const grow=n===0?1:Math.min(1,(length+spacing*.42-d)/(spacing*.65));
      if(grow<.01)break;
      const at=Math.min(length,d);
      while(edge+1<points.length && stops[edge]<at)edge++;
      const a=points[edge-1],b=points[edge]??a;
      const len=(stops[edge]??0)-stops[edge-1];
      const ux=len?(b[0]-a[0])/len:.96,uz=len?(b[2]-a[2])/len:.28;
      const u=at-stops[edge-1];
      const offset=n?(random()-.5)*.18:0;
      // Every stamp stays inside the brush including on narrow ranges.
      const room=1-Math.max(.29,Math.max(16000,16*pitch)/radius);
      const here=(along:number,side:number):Point=>{
        const y=side+offset, k=Math.min(1,room/(Math.hypot(along,y)||1))*radius;
        return [clamp(a[0]+ux*(u+along*k)-uz*y*k),
          a[1],clamp(a[2]+uz*(u+along*k)+ux*y*k)];
      };
      const crown=here(0,0);
      // At the smallest landscape radius the minimum brush diameter
      // fills the saddle. Keep the intervening summits lower there.
      const gain=(n===0?.565:n%2?(.115+random()*.055)*Math.min(1,radius/23000):.355+random()*.112)*grow;
      // Steep sharp top on a broader foot. Give the main divide a kink
      // and run unequal, forking buttresses down either face. Each out and
      // back lives in one nearest-path brush so a fork never piles up.
      rib(n%2?.36:.665,gain,[crown],Math.min(18,Math.round(s.profile!.noise*1.35)));
      if(n)spine.push(here(-.27,(random()-.5)*.17));
      spine.push(crown);
      const side=Math.min(.57,1-Math.max(16000,16*pitch)/radius);
      for(const sign of [-1,1]) {
        const twist=(random()-.5)*.48;
        const reach=side*(.66+.34*random())*grow;
        const fork=here(twist*.31,sign*.45*reach);
        spine.push(fork,here(twist-.1,sign*reach*.89),fork,
          here(twist+.16,sign*reach*.74),fork,crown);
      }
      if(!n)spine.push(here(-.32,-.09),here(-.44,.04),here(-.32,-.09),crown);
    }
    spine.push(points.at(-1)!);
    const line=spine.filter((p,i)=>!i||p[0]!==spine[i-1][0]||p[2]!==spine[i-1][2]);
    rib(.285,.105,line);
  }

  strokes(): Stroke[] {
    this.trace();
    const s=this.stroke,p=s.profile!;
    const height=(fraction:number)=>Math.max(10,Math.round(p.height*fraction));
    return [{...s,profile:{...p,height:height(skirt)}}, ...this.ribs.map(({radius,gain,path,noise},i):Stroke=>({
      ...s,id:s.id+1+i,radiusMm:radius,pointsMm:path,
      profile:{pitchMm:p.pitchMm,curve:"ridge",core:0,height:height(gain),scale:noise?p.scale:500,noise},
    }))];
  }

  /** No field traversal. Rasterize just the bounding strip of each rib
   * into the otherwise unused green channel of a landscape page. */
  paint(g:MountainSheet) {
    this.trace();
    const {dx,dz,data}=g, scratch=this.scratch, touched=this.touched;
    // Each baked layer rounds twice, its height and then its share at
    // each node. Match both at the last path sample. A pure lift still
    // only changes the uniform. Keep sub-mm fractions on very low pulls
    // so lifting one of those to full height never magnifies steps.
    const h=this.stroke.profile!.height, unit=1/h;
    const snap=h>=Math.min(this.stroke.radiusMm,320000)*.35;
    const base=Math.round(h*skirt);
    // Keep the normalised upper bound while accumulating overlapping
    // summits. Both the grid and its border interpolate between nodes.
    let top=1.25;
    for(let j=g.z;j<=g.z+g.nz;j++)for(let i=g.x;i<=g.x+g.nx;i++){
      const k=2*((i&255)+((j&255)<<8));
      data[k+1]=snap?Math.round(data[k]*base)*unit-data[k]:data[k]*(skirt-1);
    }
    for(const {path,radius,gain,noise} of this.ribs){
      const lift=Math.max(10,Math.round(h*gain)), square=radius*radius;
      // A summit has no overlapping legs. Write it straight to the
      // page without clearing or visiting the scratch list.
      if(path.length===1){
        const [x,,z]=path[0];
        const lo=Math.max(g.x,Math.ceil((x-radius)/dx));
        const hi=Math.min(g.x+g.nx,Math.floor((x+radius)/dx));
        const start=Math.max(g.z,Math.ceil((z-radius)/dz));
        const end=Math.min(g.z+g.nz,Math.floor((z+radius)/dz));
        for(let j=start;j<=end;j++){
          const v=(j*dz-z)**2, row=(j&255)<<8;
          for(let i=lo;i<=hi;i++){
            const d=(i*dx-x)**2+v;
            if(d>=square)continue;
            const k=row+(i&255),w=1-Math.sqrt(d)/radius;
            const weight=w*w*(1+g.grain(k)*noise/100);
            data[2*k+1]+=snap?Math.round(lift*weight)*unit:gain*weight;
            top=Math.max(top,data[2*k]+data[2*k+1]);
          }
        }
        continue;
      }
      let count=0;
      for(let t=1;t<path.length;t++){
        const a=path[t-1],b=path[t];
        if(a[0]===b[0] && a[2]===b[2])continue;
        // A reversed leg is the same stamp.
        if(t>1 && b===path[t-2])continue;
        if(t>=6 && b===path[t-6] && a===path[t-5])continue;
        count=this.mark(g,a,b,radius,count);
      }
      for(let n=0;n<count;n++){
        const k=touched[n], w=1-Math.sqrt(Math.max(0,square-scratch[k]))/radius;
        const weight=w*w;
        data[2*k+1]+=snap?Math.round(lift*weight)*unit:gain*weight;
        top=Math.max(top,data[2*k]+data[2*k+1]);
        scratch[k]=0;
      }
    }
    return top;
  }

  // Collect each cell once, keeping its nearest pass along the spine.
  private mark(g:MountainSheet,a:Point,b:Point,radius:number,count:number){
    const {dx,dz}=g,{scratch,touched}=this,square=radius*radius;
    const ex=b[0]-a[0],ez=b[2]-a[2],l=ex*ex+ez*ez||1;
    const left=Math.max(g.x,Math.ceil((Math.min(a[0],b[0])-radius)/dx));
    const right=Math.min(g.x+g.nx,Math.floor((Math.max(a[0],b[0])+radius)/dx));
    const near=Math.max(g.z,Math.ceil((Math.min(a[2],b[2])-radius)/dz));
    const far=Math.min(g.z+g.nz,Math.floor((Math.max(a[2],b[2])+radius)/dz));
    for(let j=near;j<=far;j++){
      const z=j*dz-a[2];
      for(let i=left;i<=right;i++){
        const x=i*dx-a[0],u=Math.min(1,Math.max(0,(x*ex+z*ez)/l));
        const closeness=square-(x-u*ex)**2-(z-u*ez)**2;
        const k=(i&255)+((j&255)<<8);
        if(closeness>scratch[k]){
          if(!scratch[k])touched[count++]=k;
          scratch[k]=closeness;
        }
      }
    }
    return count;
  }
}
