import { BEFORE_GROUND } from "./before-ground.js";
import { worldBounds } from "./visibility.js";
import { forgeLighting } from "./light-lod.js";
import { registerWireTiers } from "./editor-preview.js";
import * as T from "three";
import { DRY, type Landscape } from "./landscape.js";
import { weatherTile } from "./weathering.js";
import { resolveMouths } from "./voxel/hydrology.js";
import { widening } from "./voxel/mouths.js";
import type { Mark,StoneType } from "./voxel/studio.js";

type Bed = (x:number,z:number,ceiling:number)=>number;
type Stone = {mark:number;id:number;x:number;z:number;scale:number};
type Cluster = {box:T.Box3; far:boolean};
type Piece = import("./rock-levels.js").Level & {stone:Stone;solid:boolean;visible:boolean;cluster:Cluster;base?:number};

// Use the same positions, wetness and normals at both distances. Sample the
// shoulder as well as the crown so the facets don't turn into pointed cones.
function distantIndices(base:number,count:number,rings:number){
  const levels=rings===8?[0,1,3,6,7]:rings===6?[0,1,3,5]:[0,1,3];
  const sides=rings===8?8:rings===6?6:5;
  const column=(j:number)=>base+Math.round((j%sides)*count/sides)*rings;
  const ids:number[]=[];
  for(let j=0;j<sides;j++) {
    const here=column(j),next=column(j+1);
    for(let k=1;k<levels.length;k++){
      const a=levels[k-1],b=levels[k];
      ids.push(here+a,here+b,next+b,next+b,next+a,here+a);
    }
    if(j>0 && j<sides-1){
      const top=rings-1;
      ids.push(base,here,next,base+top,next+top,here+top);
    }
  }
  return new Uint16Array(ids);
}
// A stone showing less than this above its bed (m) is shingle: feet pass over it.
const SHINGLE=.3;
// The body's radius and the step a person takes without climbing (m), as at walls and floors.
const BODY=.23, STEP=.501;
const rim=[[0,0],...Array.from({length:8},(_,i)=>[BODY*Math.cos(i*Math.PI/4),BODY*Math.sin(i*Math.PI/4)])];
// Keep the original batch budget. Spend it mostly on large silhouettes.
export const triangleLimit=9792;
const rockColors:Record<StoneType,number[]>={
  granite:[0x99908a,0x867c78,0x928987,0xaaa39b], slate:[0x495362,0x515866,0x53606c],
  basalt:[0x33373c,0x454143,0x383c41], sandstone:[0xb87852,0xcf966a,0xab7352],
  rounded:[0x777e75,0x87817b,0x726f66,0x807974]
};
function profile(type:StoneType|undefined,draw:number){
  return !type?draw:type==="rounded"?.1:type==="slate"||type==="sandstone"?.9:.55;
}
const palette=[0x787269,0x6d7176,0x666256,0x706c6a,0x50565b,0x666c69];

// Weather whole outcrops in the same coordinate system as the landscape.
// The grain tile already used by the water supplies cracks and mineral flecks.
function slate(){
  const material=new T.MeshPhongMaterial({vertexColors:true,shininess:34,specular:0x737e87});
  material.onBeforeCompile=shader=>{
    const fields="varying vec3 cragPosition; varying vec2 cragSurface;\n";
    shader.uniforms.cragTile={value:weatherTile()};
    shader.vertexShader=fields+"attribute float dampness;\n"+shader.vertexShader.replace(
      "#include <begin_vertex>",`#include <begin_vertex>
       cragPosition=position;
       cragSurface=vec2(normal.y,dampness);`);
    shader.fragmentShader=fields+"uniform sampler2D cragTile;\n"+shader.fragmentShader.replace("#include <lights_fragment_begin>",forgeLighting).replace(
      "#include <color_fragment>",`#include <color_fragment>
       vec3 pRock=cragPosition;
       vec2 plane=pRock.xz+vec2(.47,-.73)*pRock.y;
       vec4 chips=texture2D(cragTile,plane*.51);
       float bedding=pRock.y+dot(pRock.xz,vec2(.15,-.07));
       vec4 seams=texture2D(cragTile,vec2(dot(plane,vec2(.102,.127)),bedding*.48+.038*chips.r));
       vec4 grit=texture2D(cragTile,plane*1.86+vec2(.61,.13)*pRock.y);
       float vein=smoothstep(.24,.46,seams.a);
       float lichen=smoothstep(.53,.72,chips.r+.29*(seams.r-.5)+.13*(grit.g-.5))*
         smoothstep(.18,.77,cragSurface.x)*(1.-.75*cragSurface.y);
       float wet=cragSurface.y*(1.-lichen);
       float line=abs(fract(2.6*bedding+.32*seams.r+.08*chips.b)-.5);
       float band=(1.-smoothstep(.008,.049,line))*(1.-smoothstep(.018,.16,fwidth(bedding)));
       diffuseColor.rgb*=mix(.61,1.,vein)*(.59+.54*seams.r+.39*grit.g+.44*(chips.g-.5));
       diffuseColor.rgb*=1.-.24*wet+band*(.6*seams.r-.21);
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.14,.17,.065)*(.42+grit.g),lichen);`)
      .replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
       specularStrength*=mix(.033,.38,wet)*vein;
       vec3 facet=normalize(cross(dFdx(-vViewPosition),dFdy(-vViewPosition)));
       normal=normalize(mix(normal,facet,.08+.15*vein)+vec3(chips.g-.5,seams.b-.5,grit.g-.5)*.29);`);
  };
  return material;
}

// Each silhouette is a tilted set of correlated cross-sections. A single
// underlying profile also produces rounded shingle, tilted plates and
// broken ledges. All distances outside this builder are millimetres.
// A stroke owns its seed and polyline. Sample by distance to keep density
// independent of pointer event rate. Always try the centre of a single dab.
function* scatter(batch:Batch,m:Mark,mark:number,bed:Bed,quota:number,half:number){
  const a=m.formation!;
  const line=m.points,dist=[0];
  for(let j=1;j<line.length;j++)dist.push(dist[j-1]+Math.hypot(line[j][0]-line[j-1][0],line[j][1]-line[j-1][1]));
  const length=dist.at(-1)!;
  const count=Math.min(quota,Math.ceil((1+length/m.radius)*a.density/14));
  let segment=0;
  for(let i=0;i<count&&!batch.full;i++){
    if(i%4===0)yield;
    batch.probes++;
    let seed=Math.imul(a.seed+1,31717)^Math.imul(line[0][0],7193)^line[0][1]^Math.imul(i,1987);
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const d=count===1?length/2:length*i/(count-1);
    while(segment+1<line.length && dist[segment+1]<d)segment++;
    const from=line[segment],to=line[segment+1]??from;
    const t=(d-dist[segment])/((dist[segment+1]-dist[segment])||1);
    const theta=2*Math.PI*random(),r=i===0?0:m.radius*.8*Math.sqrt(random());
    const x=Math.round(from[0]+(to[0]-from[0])*t+r*Math.cos(theta));
    const z=Math.round(from[1]+(to[1]-from[1])*t+r*Math.sin(theta));
    if(Math.max(Math.abs(x),Math.abs(z))>half)continue;
    const width=Math.min(3600,m.radius*(i%4===0?.34:.09+.19*random()));
    const h=bed(x,z,Math.round(from[2]+(to[2]-from[2])*t)+Math.max(2000,m.radius));
    if(!Number.isFinite(h))continue;
    const yaw=Math.atan2(to[1]-from[1],to[0]-from[0])+Math.PI/2+(random()-.5)*.55;
    batch.add({mark,id:i,x,z,scale:100},h,h,h-1200,width,width*a.rise/100,yaw,random,
      (u,v)=>bed(u,v,h+width),a.stone);
  }
}

class Batch {
  probes=0;
  constructor(readonly limit:number){}
  get full(){return this.pieces.length>=this.limit || this.probes>=this.limit*3;}
  xyz:number[]=[];
  color:number[]=[];
  wet:number[]=[];
  indices:number[]=[];
  pieces:Piece[]=[];
  clusters=new Map<number,Cluster>();
  add(stone:Stone,bed:number,height:number,level:number,radius:number,rise:number,yaw:number,random:()=>number,ground?:(x:number,z:number)=>number,type?:StoneType){
    const base=this.xyz.length/3,start=this.indices.length;
    const box=new T.Box3(),point=new T.Vector3();
    // Reserve enough for every remaining small stone. Vary tessellation
    // by physical size, never by gaze, so picking uses the rendered shape.
    const spare=triangleLimit-start/3-(this.limit-this.pieces.length-1)*52;
    const detail=radius>=640 && spare>=220 ? 2 : radius>=300 && spare>=128 ? 1 : 0;
    const count=[7,11,14][detail],rings=[4,6,8][detail];
    const cs=Math.cos(yaw),sn=Math.sin(yaw),skew=random()*.44-.22;
    const style=profile(type,random()), rounded=style<.32, slab=style>.72;
    const length=radius*(slab?1.28+random()*.48:.75+random()*.51);
    const tones=type?rockColors[type]:palette;
    const tint=new T.Color(tones[Math.floor(random()*tones.length)]).multiplyScalar(.8+random()*.46);
    const cleft=rounded?0:.08+random()*.19;
    const taper=type==="basalt"?.91:rounded?.28:slab?.78:.42+random()*.32;
    const pitch=(random()-.52)*(slab?.45:.32);
    const tilt=(random()-.5)*.37;
    const phase=random()*Math.PI*2;
    const cut=random()*Math.PI*2;
    const fold=.24+random()*.33;
    const elevation=rise*relief(type)*(slab?.78:rounded?.91:1.08);
    // The rings capture a notch and an uneven bevel on the larger rocks.
    const ys=detail===2?[-1.22,-.15,.07,fold-.09,fold,fold+.09,.82,1]:
      detail===1?[-1.22,-.16,.16,.49,.78,1]:[-1.22,-.11,.57,1];
    for(let j=0;j<count;j++){
      const angle=(j+.21*random())*2*Math.PI/count;
      const u=Math.cos(angle),v=Math.sin(angle);
      const edge=1+.09*Math.sin(3*angle+phase)+.047*Math.cos(5*angle+phase);
      const bevel=rounded ? 1 : Math.min(1.23,1/Math.max(Math.abs(u),Math.abs(v)));
      const fracture=Math.max(0,Math.cos(angle-cut))**4;
      const chip=.91+random()*.12-.13*fracture;
      for(let k=0;k<rings;k++){
        const t=ys[k];
        // Fractures terminate within a face instead of cutting a
        // uniform groove all the way around every boulder.
        const groove=detail===2 && k===4 ? cleft*Math.max(0,.25+.75*Math.cos(angle-phase)) : 0;
        const w=(k===0?(ground?.92:.65):1-(1-taper)*Math.max(0,t)**(rounded?2:4)-groove)*
          bevel*edge*(1-.27*fracture*(.65+.35*t))*(.965+.07*random());
        const a=radius*(u*w+t*skew), b=v*w*length;
        let x=stone.x+a*cs-b*sn, z=stone.z+a*sn+b*cs;
        let h=height+elevation*(t*chip+.02*random())+pitch*b+tilt*a;
        // Its foot goes down until it stands in the ground. Over a drop deeper than the stone is wide, that corner steps
        // back towards the middle instead, and the edge above it juts out. Where the ground is not loaded there is no
        // answer, and the corner stays as it is until there is one.
        if(k===0&&ground)for(const inward of [1,.55,.2]){
          const px=Math.round(stone.x+(x-stone.x)*inward),pz=Math.round(stone.z+(z-stone.z)*inward),y=ground(px,pz)-80;
          if(Number.isNaN(y)||y<h-radius&&inward>.2)continue;
          x=px;z=pz;h=Math.min(h,Math.max(y,h-radius));
          break;
        }
        point.set(x*.001,h*.001,z*.001);
        box.expandByPoint(point);
        this.xyz.push(point.x,point.y,point.z);
        const ao=(.88+.23*t-.8*groove-.14*fracture)*(.94+.12*random());
        const strata=type==="sandstone"?1+.09*Math.sin(15*t+phase):type==="slate"?1-.12*(k%2):1;
        this.color.push(strata*ao*tint.r,strata*ao*tint.g,strata*ao*tint.b);
        this.wet.push(Math.max(0,Math.min(1,1-(h-level-135)/840)));
        const i=base+j*rings+k,next=base+((j+1)%count)*rings+k;
        if(k>0)this.indices.push(i-1,i,next,next,next-1,i-1);
        if(j>0&&j<count-1){
          if(k===0)this.indices.push(base,i,next);
          if(k===rings-1)this.indices.push(base+k,next,i);
        }
      }
    }
    const key=Math.floor(stone.x/16000)*64+Math.floor(stone.z/16000);
    let cluster=this.clusters.get(key);
    if(!cluster)this.clusters.set(key,cluster={box:new T.Box3(),far:false});
    cluster.box.union(box);
    this.pieces.push({stone,box,solid:box.max.y-bed*.001>=SHINGLE,visible:true,start,end:this.indices.length,cluster,coarse:distantIndices(base,count,rings)});
  }
}

// How far a stone's foot reaches along its length, and how deep under its seat, as `add` will build it from this draw.
const hangs=250;
const relief=(type?:StoneType)=>type==="basalt"?1.65:type==="slate"?.58:type==="rounded"?.84:1;
function foot(radius:number,state:number,type?:StoneType){
  const draw=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  draw();
  const style=profile(type,draw()),slab=style>.72;
  return {half:.65*radius*(slab?1.28+draw()*.48:.75+draw()*.51),deep:1.1*relief(type)*(slab?.78:style<.32?.91:1.08)};
}

// Distances along the path, independent of how often the pointer sampled it.
// Two banks, a ledge and two loose stones. Horizontal length keeps slot IDs
// stable when sculpting changes the vertical profile. Up to 51 × 5 slots.
// Per-slot randomness keeps overrides stable when neighbours are removed.
function* grow(batch:Batch,m:Mark,mark:number,plan:Landscape|undefined,bed:Bed,pass:"edits"|"banks"|"toe"){
  const f=m.falls;
  if(m.kind!=="river"||!f?.rocks||m.points.length<2)return;
  if(pass==="edits"&&!f.edits?.length)return;
  const first=m.points[0],seed=Math.imul(f.seed??1,0x45d9f3b)^Math.imul(first[0],7193)^Math.imul(first[1],1987);
  const distances=[0];
  for(let i=1;i<m.points.length;i++){
    const [x,z]=m.points[i-1],[a,b]=m.points[i];
    distances.push(distances[i-1]+Math.hypot(x-a,z-b));
  }
  const span=distances.at(-1)!;
  if(span<100)return;
  // At a mouth the banks stand further apart, and its rocks are small ones in the shallows: the opening stays in sight.
  const open=widening(m);
  // A river that comes down into other water (`joins` 2, new with that): what stands there holds on to the ground, at its
  // fall too, or goes down to the foot of it. Falls of every other river keep the ledges they have.
  const held=m.joins===2;
  const radius=Math.min(3000,m.radius);
  const stops=Math.min(51,Math.max(1,Math.ceil(span/Math.max(510,radius*.67))));
  // Start with prominent drops so a long, calm upstream reach cannot
  // consume the whole scene budget before reaching the waterfall.
  const stations=[];
  let segment=1;
  for(let i=0;i<stops;i++){
    const d=span*(i+.5)/stops;
    while(segment<distances.length-1&&distances[segment]<=d)segment++;
    const [a,b,h]=m.points[segment-1],[x,z,y]=m.points[segment];
    const run=Math.hypot(x-a,z-b);
    if(!run)continue;
    const t=(d-distances[segment-1])/(distances[segment]-distances[segment-1]);
    stations.push({i,x:a+t*(x-a),z:b+t*(z-b),dx:(x-a)/run,dz:(z-b)/run,half:m.radius*(open?.wide(d)??1),mouth:open?.mouth(d)??0,
      slope:Math.min(1,(h-y)/run),level:h+t*(y-h)});
  }
  stations.sort((a,b)=>b.slope-a.slope);
  // Primary slots keep their existing IDs. Use spare IDs from the high
  // end of the range for smaller groupings along either side of the lip.
  for(const p of stations)for(let lane=pass==="toe"?5:0;lane<(pass==="banks"?5:11);lane++){
    if(batch.full)return;
    const toe=lane>=5;
    const id=toe?255-6*p.i-(lane-5):p.i*5+lane;
    if(toe && id<5*stops)continue;
    const edit=f.edits?.find(e=>e.id===id);
    if(edit?.hide || !!edit!==(pass==="edits"))continue;
    let state=seed^Math.imul(id+193,0x9e3779b1);
    const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
    const chance=random();
    const density=toe?.62+.38*p.slope:.53+.47*p.slope;
    // Away from a mouth nothing of this counts.
    const often=p.mouth && lane>2 ? 1+.5*p.mouth : 1-.6*p.mouth;
    if(!edit&&chance>f.rocks*.01*density*(lane===2?.77:1)*often)continue;
    const splitter=lane===2&&random()<.54;
    const side=lane===2?(random()<.5?-1:1):lane===0||lane===3?-1:1;
    const offset=toe ? (lane%2?-1:1)*p.half*(.83+random()*.57) :
      splitter?radius*(random()*.61-.31):side*p.half*(lane>=2?.55+random()*.46:.88+random()*.27);
    const shift=(random()-.5)*Math.min(1.16*radius,span/stops);
    let x=edit?.x??Math.round(p.x+p.dz*offset+p.dx*shift);
    let z=edit?.z??Math.round(p.z-p.dx*offset+p.dz*shift);
    if(Math.max(Math.abs(x),Math.abs(z))>(plan?.half??32000))continue;
    const scale=edit?.scale??100;
    // Bound work even if every candidate is rejected. Yield between
    // stones so each contact and its rim probes use the same pending bed.
    if(batch.probes && batch.probes%6===0)yield;
    batch.probes++;
    let h=bed(x,z,Infinity);
    if(!Number.isFinite(h))continue;
    const water=plan?.level(x,z)??DRY;
    const level=water===DRY ? (edit?.x!==undefined ? h-900 : p.level) : water;
    const size=(toe?.07+random()**2*.19:lane>2?.14+random()*.2:lane===2?.22+random()*.22:.29+random()*.38)*radius*(1-(lane<3?.68:.3)*p.mouth);
    // Keep shingle at the waterline, away from submerged sinks and high
    // cliff tops. A moved or resized stone always wins over this heuristic.
    if(!edit && plan && (h-level>Math.max(650,1.14*radius) || (toe && level-h>size*1.34)))continue;
    const rise=size*(.66+random()*.56+p.slope*.33);
    const ledge=splitter?Math.min(1.25*radius,Math.max(rise,level-h+.42*size)):rise;
    const yaw=Math.atan2(-p.dx,p.dz)+random()*1.5-.75;
    // A centre probe alone can balance the whole boulder on a voxel
    // needle. Sink its foot towards the median of three rim samples,
    // limiting the adjustment to preserve its exposed crown and X/Z.
    const wide=size*scale/100, tall=ledge*scale/100;
    let seated=h;
    if(plan){
      const radius=wide*(held?.85:.62), shape=foot(wide,state,f.stone), half=shape.half*(held?1.3:1);
      const rim=(angle:number,out:number)=>{
        const sample=bed(x+Math.cos(angle)*out,z+Math.sin(angle)*out,h+wide);
        return Number.isFinite(sample) ? Math.min(h,sample) : h;
      };
      for(let tries=0;;tries++){
        const around=[yaw,yaw+2*Math.PI/3,yaw-2*Math.PI/3], feet=around.map(a=>rim(a,radius));
        const median=[...feet].sort((a,b)=>a-b)[1];
        seated=Math.max(median,h-tall*.48);
        // At a waterfall the ledges are meant to stand out over the drop, and a small stone sits well enough on three points.
        if(edit || !held && (p.slope>.6 || wide<450))break;
        around.push(yaw+Math.PI/2,yaw-Math.PI/2,yaw+Math.PI);
        feet.push(rim(around[3],half),rim(around[4],half),rim(around[5],radius));
        // Where the ground beside it was dug lower than its foot reaches, it would hang in the air: it slides down to that
        // side, and where it finds no hold it is gone. A stone that was set by hand stays where it is.
        let low=Math.min(...feet);
        const down=around[feet.indexOf(low)];
        // Down a fall it would stick out of the cliff with nothing under it but its middle. There it goes on down until it
        // stands on level ground, or in the water at the foot.
        if(held)low=Math.min(...feet.map((y,i)=>{
          const out=i===3||i===4?half:radius,at=plan.level(Math.round(x+Math.cos(around[i])*out),Math.round(z+Math.sin(around[i])*out));
          return at===DRY?y:Math.max(y,at);
        }));
        if(low>=seated-(held?tall*.25:tall*shape.deep+hangs))break;
        if(tries===(held?12:3)){seated=NaN;break;}
        x=Math.round(x+Math.cos(down)*radius);z=Math.round(z+Math.sin(down)*radius);
        h=bed(x,z,h+wide);
        if(!Number.isFinite(h)){seated=NaN;break;}
      }
      if(!Number.isFinite(seated) || Math.max(Math.abs(x),Math.abs(z))>plan.half)continue;
    }
    // Along a joined river no rock stands half inside a larger one, where it looked like a plate stuck to its side.
    if(!edit && m.joins && (held || p.slope<=.6) && batch.pieces.some(({box:{min,max}})=>max.x-min.x>.002*wide &&
      ((x*.001-(min.x+max.x)/2)/(max.x-min.x))**2+((z*.001-(min.z+max.z)/2)/(max.z-min.z))**2<.125))continue;
    // Along a calm river nothing stands on less than its own width. At a waterfall the ledges are to jut out, as ever.
    batch.add({mark,id,x,z,scale},h,seated,level,wide,tall,yaw,random,plan&&(held || p.slope<=.6)?(a,b)=>bed(a,b,h+wide):undefined,f.stone);
  }
}

export class Crags {
  private mesh?:T.Mesh<T.BufferGeometry,T.MeshPhongMaterial>;
  // Capture centre and rim contacts including rejected candidates. A
  // displaced rock can be arbitrarily far from the authored river.
  private contacts:number[]=[];
  unchanged(bed:Bed){
    const a=this.contacts;
    for(let i=0;i<a.length;i+=4)if(!Object.is(bed(a[i],a[i+1],a[i+2]),a[i+3]))return false;
    return true;
  }
  private pieces:Piece[]=[];
  private clusters:Cluster[]=[];
  private full=new Uint16Array(0);
  private last?:Piece;
  private eye?:T.Vector3;
  private worldBox=new T.Box3();
  private contact=new T.Vector3();
  private vertical=new T.Ray(new T.Vector3(),new T.Vector3(0,-1,0));
  private a=new T.Vector3();
  private b=new T.Vector3();
  private c=new T.Vector3();
  private scratch=new T.Vector3();
  chosen?:Crags;
  get triangles(){return this.specimen ? (this.mesh?.visible?this.mesh.geometry.drawRange.count/3:0) : this.full.length/3;}
  private order:Piece[]=[];
  private room=triangleLimit;
  constructor(private group:T.Group,private specimen?:{
    finish:()=>T.MeshPhongMaterial;
    levels:typeof import("./rock-levels.js").levels;
    moveVertices:typeof import("./rock-levels.js").moveVertices;
  }){}
  // Resolve contacts with the staged triangle surface while the prior scene is still live.
  *stage(marks:Mark[],plan:Landscape|undefined,bed:Bed){
    const batch=new Batch(plan?108:72);
    const contacts:number[]=[];
    const probe:Bed=(x,z,ceiling)=>{
      const y=bed(x,z,ceiling);
      contacts.push(x,z,ceiling,y);
      return y;
    };
    // Only where a river opens: its own points and heights stay as the rest of the rocks know them.
    const open=marks.some(m=>m.kind==="river"&&m.joins&&m.falls?.rocks)?resolveMouths(marks,plan?.sea):marks;
    const rivers=marks.map((m,i)=>open[i].flare?{...m,flare:open[i].flare}:m);
    const strokes=marks.flatMap((m,i)=>m.formation?[i]:[]);
    for(const pass of ["edits","banks","toe"] as const){
      if(pass==="banks" && strokes.length){
        const capacity=batch.limit-batch.pieces.length;
        const share=rivers.some(m=>m.falls?.rocks)?Math.ceil(capacity/2):capacity;
        for(let j=0;j<strokes.length&&!batch.full;j++){
          const index=strokes[j];
          yield* scatter(batch,marks[index],index,probe,Math.floor(share/strokes.length)+Number(j<share%strokes.length),plan?.half??320000);
        }
      }
      for(let i=0;i<rivers.length && !batch.full;i++)yield* grow(batch,rivers[i],i,plan,probe,pass);
    }
    const pieces=batch.pieces,clusters=[...batch.clusters.values()],full=new Uint16Array(batch.indices);
    if(!pieces.length)return {contacts,pieces,clusters,full,geometry:undefined};
    // Only the compact buffers survive preparation. No live mesh, picking
    // state or GPU resource changes until the region passes validation.
    yield;
    const geometry=new T.BufferGeometry();
    geometry.setAttribute("position",new T.Float32BufferAttribute(batch.xyz,3));
    geometry.setAttribute("color",new T.Float32BufferAttribute(batch.color,3));
    geometry.setAttribute("dampness",new T.Float32BufferAttribute(batch.wet,1));
    geometry.setIndex(new T.BufferAttribute(full.slice(),1).setUsage(T.DynamicDrawUsage));
    geometry.setDrawRange(0,full.length);
    yield;
    geometry.computeVertexNormals();
    yield;
    geometry.computeBoundingSphere();
    return {contacts,pieces,clusters,full,geometry};
  }
  prepare(marks:Mark[],plan:Landscape|undefined,bed:Bed){
    const work=this.stage(marks,plan,bed);
    let step=work.next();
    while(!step.done)step=work.next();
    return step.value;
  }
  rebuild(marks:Mark[],plan:Landscape|undefined,bed:Bed,batch=this.prepare(marks,plan,bed)){
    this.last=undefined;
    this.contacts=batch.contacts;
    this.pieces=batch.pieces;
    this.clusters=batch.clusters;
    // Full resolution remains authoritative for picking and splash contacts.
    this.full=batch.full;
    if(!batch.geometry){
      if(this.mesh)this.mesh.visible=false;
      return;
    }
    const mesh=this.mesh??=new T.Mesh(new T.BufferGeometry(),this.specimen?.finish()??slate());
    if(!mesh.parent){
      this.group.add(mesh);
      // Three supplies the union of the XR eyes before uploading the index.
      // Test tight bounds in world space so moving the editor table works too.
      mesh.intersectsFrustum=view=>{
        let changed=false;
        for(const piece of this.pieces){
          const visible=view.intersectsBox(worldBounds(this.worldBox,piece.box,mesh.matrixWorld));
          if(visible!==piece.visible){piece.visible=visible;changed=true;}
        }
        if(changed)this.repack(mesh.geometry);
        return mesh.geometry.drawRange.count>0;
      };
    }
    mesh.name="forge-crags";
    mesh.renderOrder=BEFORE_GROUND;
    mesh.visible=true;
    mesh.geometry.dispose();
    mesh.geometry=batch.geometry;
    registerWireTiers(mesh,paint=>{
      for (const p of this.pieces) for (let i=p.start;i<p.end;i++) paint(this.full[i],p.cluster.far ? 4 : 0);
    });
    if(this.eye)this.viewer(this.eye);
  }
  moveSpecimen(stone:Stone,xyz:Float32Array,ix:number[]){
    const piece=this.find(-1,stone.id);
    if(!this.specimen||!this.mesh||piece?.base===undefined)return false;
    const g=this.mesh.geometry;
    this.specimen.moveVertices(g,piece.base,xyz,ix);
    this.last=undefined;
    piece.stone=stone;
    piece.box.setFromArray(xyz);
    this.worldBox.makeEmpty();
    for(const p of this.pieces)this.worldBox.union(p.box);
    this.worldBox.getBoundingSphere(g.boundingSphere!);
    return true;
  }
  // Chosen pieces share the outcrop contact and picking code. Keep
  // terrain positions and stone-local texture coordinates separate.
  specimens(parts: {stone:Stone; xyz:Float32Array; local:number[]; indices:number[]; middle:number[]; far:number[]; shade:number[]; tint:number; kind:number}[],room=triangleLimit) {
    const batch=new Batch(parts.length), local:number[]=[];
    this.room=room;
    for(const {stone,xyz,local:source,indices,shade,tint,middle,far,kind} of parts) {
      const base=batch.xyz.length/3,start=batch.indices.length;
      const color=new T.Color(tint), box=new T.Box3().setFromArray(xyz);
      for(const v of xyz)batch.xyz.push(v);
      for(const v of source)local.push(v);
      for(const w of shade){batch.color.push(w*color.r,w*color.g,w*color.b);batch.wet.push(kind);}
      for(const i of indices)batch.indices.push(i+base);
      const cluster={box,far:false};
      batch.pieces.push({stone,base,box,solid:true,visible:true,start,end:batch.indices.length,cluster,tier:1,
        middle:Uint16Array.from(middle,i=>i+base),coarse:Uint16Array.from(far,i=>i+base)});
    }
    const full=new Uint16Array(batch.indices);
    let geometry:T.BufferGeometry|undefined;
    if(full.length){
      geometry=new T.BufferGeometry();
      geometry.setAttribute("position",new T.Float32BufferAttribute(batch.xyz,3));
      geometry.setAttribute("specimenPosition",new T.Float32BufferAttribute(local,3));
      geometry.setAttribute("color",new T.Float32BufferAttribute(batch.color,3));
      geometry.setAttribute("rockKind",new T.Float32BufferAttribute(batch.wet,1));
      geometry.setIndex(new T.BufferAttribute(full.slice(),1).setUsage(T.DynamicDrawUsage));
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
    }
    this.rebuild([],undefined,()=>NaN,{geometry,contacts:[],pieces:batch.pieces,clusters:[],full});
    if(this.mesh)this.mesh.name="forge-chosen-rocks";
    if(geometry)this.repack(geometry);
  }
  // One opaque draw, even for mixed distances. Only repack the index buffer
  // on a visibility change or after the 5 m hysteresis band.
  viewer(eye:T.Vector3,room=this.room){
    if(this.chosen)this.chosen.viewer(eye,Math.max(0,triangleLimit-this.triangles));
    (this.eye??=new T.Vector3()).copy(eye);
    if(!this.mesh?.visible)return;
    if(this.specimen){
      this.room=room;
      if(this.specimen.levels(this.pieces,eye,room,this.order))this.repack(this.mesh.geometry);
      return;
    }
    let changed=false;
    for(let i=0;i<this.clusters.length;i++){
      const cluster=this.clusters[i];
      const d=cluster.box.clampPoint(eye,this.scratch).distanceToSquared(eye);
      const far=d>(cluster.far?19*19:24*24);
      if(far!==cluster.far){cluster.far=far;changed=true;}
    }
    if(changed)this.repack(this.mesh.geometry);
  }
  private repack(g:T.BufferGeometry){
    const index=g.index!;
    let n=0;
    for(const p of this.pieces){
      if(!p.visible)continue;
      if(p.tier===1){
        index.array.set(p.middle!,n);
        n+=p.middle!.length;
      }else if(p.cluster.far||p.tier===2){
        index.array.set(p.coarse,n);
        n+=p.coarse.length;
      }else{
        for(let i=p.start;i<p.end;i++)index.array[n++]=this.full[i];
      }
    }
    g.setDrawRange(0,n);
    if(!n)return;
    index.clearUpdateRanges();
    index.addUpdateRange(0,n);
    index.needsUpdate=true;
  }
  private trace(ray:T.Ray,selection:boolean){
    if(!this.mesh?.visible)return;
    const g=this.mesh.geometry,ix=this.full,pos=g.attributes.position;
    let nearest=Infinity;
    const origin=ray.origin;
    for(const piece of this.pieces){
      const box=piece.box;
      if(!selection&&(origin.x<box.min.x||origin.x>box.max.x||origin.z<box.min.z||origin.z>box.max.z||origin.y<box.min.y))continue;
      if(!ray.intersectsBox(box))continue;
      for(let i=piece.start;i<piece.end;i+=3){
        this.a.fromBufferAttribute(pos,ix[i]);
        this.b.fromBufferAttribute(pos,ix[i+1]);
        this.c.fromBufferAttribute(pos,ix[i+2]);
        const hit=ray.intersectTriangle(this.a,this.b,this.c,true,this.scratch);
        if(!hit)continue;
        const distance=origin.distanceToSquared(hit);
        if(distance>=nearest)continue;
        nearest=distance;
        if(selection){
          this.last=piece;
          this.contact.copy(hit);
        }
      }
    }
    return nearest<Infinity?Math.sqrt(nearest):undefined;
  }
  support(x:number,z:number,ceiling:number):number{
    const top=Number.isFinite(ceiling)?ceiling:this.specimen?500000:32000;
    this.vertical.origin.set(x*.001,top*.001,z*.001);
    const d=this.trace(this.vertical,false);
    const h=d===undefined?-Infinity:top-d*1000;
    return this.chosen?Math.max(h,this.chosen.support(x,z,ceiling)):h;
  }
  // The drawn stone's own top over one point (m), or -Infinity beside it. The full
  // shape at every distance, so what stops a body never changes with the view.
  private top(p:Piece,x:number,z:number){
    const {min,max}=p.box;
    if(x<min.x||x>max.x||z<min.z||z>max.z)return -Infinity;
    const at=this.mesh!.geometry.attributes.position.array,ix=this.full;
    let top=-Infinity;
    for(let i=p.start;i<p.end;i+=3){
      const a=3*ix[i],b=3*ix[i+1],c=3*ix[i+2];
      const ax=at[a]-x,az=at[a+2]-z,bx=at[b]-x,bz=at[b+2]-z,cx=at[c]-x,cz=at[c+2]-z;
      const u=bx*cz-bz*cx,v=cx*az-cz*ax,w=ax*bz-az*bx,area=u+v+w;
      if(!area||(area>0?u<0||v<0||w<0:u>0||v>0||w>0))continue;
      top=Math.max(top,(u*at[a+1]+v*at[b+1]+w*at[c+1])/area);
    }
    return top;
  }
  private highest(p:Piece,x:number,z:number){
    let top=-Infinity;
    for(const [dx,dz] of rim)top=Math.max(top,this.top(p,x+dx,z+dz));
    return top;
  }
  /** The highest stone one can stand on over (x, z), no higher than `limit` (m), or -Infinity. */
  floor(x:number,z:number,limit:number):number{
    let floor=this.chosen?.floor(x,z,limit)??-Infinity;
    if(this.mesh?.visible)for(const p of this.pieces){
      if(!p.solid)continue;
      const top=this.top(p,x,z);
      if(top<=limit&&top>floor)floor=top;
    }
    return floor;
  }
  /** Whether a body with its feet at (x, feet, z) is clear of every stone too high to step onto (m). */
  clear(x:number,feet:number,z:number,height:number,from?:{x:number;z:number}|null):boolean{
    if(this.chosen&&!this.chosen.clear(x,feet,z,height,from))return false;
    if(!this.mesh?.visible)return true;
    for(const p of this.pieces){
      const {min,max}=p.box;
      if(!p.solid||max.y<=feet+STEP||min.y>=feet+height||
        x<min.x-BODY||x>max.x+BODY||z<min.z-BODY||z>max.z+BODY||this.highest(p,x,z)<=feet+STEP)continue;
      // A stone set down on somebody, or sculpted up round them, lets them step out.
      if(from){
        const mx=(min.x+max.x)/2,mz=(min.z+max.z)/2;
        if((from.x-mx)**2+(from.z-mz)**2<(x-mx)**2+(z-mz)**2&&this.highest(p,from.x,from.z)>feet+STEP)continue;
      }
      return false;
    }
    return true;
  }
  /** Whether this place is inside a stone, or within `room` metres of it. */
  holds(at:T.Vector3,room:number):boolean{
    return !!this.mesh?.visible&&this.pieces.some(p=>p.solid&&p.box.distanceToPoint(at)<=room&&this.top(p,at.x,at.z)>at.y-room);
  }
  find(mark:number,id:number){
    return this.pieces.find(p=>p.stone.mark===mark&&p.stone.id===id);
  }
  hit(ray:T.Ray){
    this.last=undefined;
    return this.trace(ray,true)===undefined?undefined:this.contact.clone();
  }
  pick(point:T.Vector3):Stone|undefined{
    if(this.last&&point.distanceToSquared(this.contact)<.000025)return this.last.stone;
    let near=.12,found:Stone|undefined;
    for(const p of this.pieces){
      const d=p.box.distanceToPoint(point);
      if(d<near){near=d;found=p.stone;}
    }
    return found;
  }
}
