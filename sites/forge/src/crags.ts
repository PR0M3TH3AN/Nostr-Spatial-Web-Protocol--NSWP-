import * as T from "three";
import { DRY, type Landscape } from "./landscape.js";
import { weatherTile } from "./weathering.js";
import type { Mark } from "./voxel/studio.js";

type Bed = (x:number,z:number,ceiling:number)=>number;
type Stone = {mark:number;id:number;x:number;z:number;scale:number};
type Piece = {stone:Stone;box:T.Box3;start:number;end:number};
const limit = 72;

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
    shader.fragmentShader=fields+"uniform sampler2D cragTile;\n"+shader.fragmentShader.replace(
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
       diffuseColor.rgb*=mix(.48,1.,vein)*(.46+.55*seams.r+.54*grit.g+.48*(chips.g-.5));
       diffuseColor.rgb*=1.-.28*wet;
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.12,.145,.048)*(.42+grit.g),lichen);`)
      .replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
       specularStrength*=mix(.033,.64,wet)*vein;
       vec3 facet=normalize(cross(dFdx(-vViewPosition),dFdy(-vViewPosition)));
       normal=normalize(mix(normal,facet,.46)+vec3(chips.g-.5,seams.b-.5,grit.g-.5)*.34);`);
  };
  return material;
}

// Seven broken contours give a chipped crown, a split bedding plane and
// an embedded foot. All distances outside this builder are millimetres.
class Batch {
  probes=0;
  xyz:number[]=[];
  color:number[]=[];
  wet:number[]=[];
  indices:number[]=[];
  pieces:Piece[]=[];
  add(stone:Stone,height:number,level:number,radius:number,rise:number,yaw:number,random:()=>number){
    const base=this.xyz.length/3,start=this.indices.length;
    const count=10,box=new T.Box3(),point=new T.Vector3();
    const cs=Math.cos(yaw),sn=Math.sin(yaw),skew=random()*.42-.21;
    const length=radius*(.76+random()*.62);
    const tint=new T.Color(random()<.4?0x66615b:0x50535a).multiplyScalar(.7+random()*.59);
    const cleft=random()**2;
    const crown=.25+.59*random();
    const width=[.76,.97,1,.95-.16*cleft,.84+.12*random(),.46+.49*crown,crown];
    const split=.12+.43*random();
    const y=[-1.45,-.22,split-.12,split,split+.09,.69+.18*random(),1];
    const light=[.28,.52,.94,.86-.44*cleft,.85,1,1.12];
    const pitch=random()*.66-.4;
    const tilt=random()*.42-.23;
    const roundness=.71+.27*random();
    for(let j=0;j<count;j++){
      const angle=(j+.28*random())*2*Math.PI/count;
      const edge=.86+.25*random();
      const u=Math.cos(angle)*edge,v=Math.sin(angle)*edge;
      const bevel=1/Math.max(roundness,Math.abs(u),Math.abs(v));
      const chip=.81+random()*.26;
      for(let k=0;k<width.length;k++){
        const w=width[k]*bevel*(.89+.15*random());
        const a=radius*(u*w+y[k]*skew), b=v*w*length;
        const x=stone.x+a*cs-b*sn, z=stone.z+a*sn+b*cs;
        const h=height+rise*(y[k]*chip+.042*random())+pitch*b+tilt*a;
        point.set(x*.001,h*.001,z*.001);
        box.expandByPoint(point);
        this.xyz.push(point.x,point.y,point.z);
        const ao=light[k]*(.89+.19*random());
        this.color.push(ao*tint.r,ao*tint.g,ao*tint.b);
        this.wet.push(Math.max(0,Math.min(1,1-(h-level-135)/840)));
        const i=base+j*7+k,next=base+((j+1)%count)*7+k;
        if(k>0)this.indices.push(i-1,i,next,next,next-1,i-1);
        if(j>0&&j<count-1){
          if(k===0)this.indices.push(base,i,next);
          if(k===6)this.indices.push(base+6,next,i);
        }
      }
    }
    this.pieces.push({stone,box,start,end:this.indices.length});
  }
}

// Distances along the path, independent of how often the pointer sampled it.
// Two banks, a ledge and two loose stones. Horizontal length keeps slot IDs
// stable when sculpting changes the vertical profile. Up to 51 × 5 slots.
// Per-slot randomness keeps overrides stable when neighbours are removed.
function grow(batch:Batch,m:Mark,mark:number,plan:Landscape|undefined,bed:Bed){
  const f=m.falls;
  if(m.kind!=="river"||!f?.rocks||m.points.length<2)return;
  const first=m.points[0],seed=Math.imul(f.seed??1,0x45d9f3b)^Math.imul(first[0],7193)^Math.imul(first[1],1987);
  const distances=[0];
  for(let i=1;i<m.points.length;i++){
    const [x,z]=m.points[i-1],[a,b]=m.points[i];
    distances.push(distances[i-1]+Math.hypot(x-a,z-b));
  }
  const span=distances.at(-1)!;
  if(span<100)return;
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
    stations.push({i,x:a+t*(x-a),z:b+t*(z-b),dx:(x-a)/run,dz:(z-b)/run,
      slope:Math.min(1,(h-y)/run),level:h+t*(y-h)});
  }
  stations.sort((a,b)=>b.slope-a.slope);
  for(const p of stations)for(let lane=0;lane<5;lane++){
    if(batch.pieces.length>=limit || batch.probes>=limit*3)return;
    const id=p.i*5+lane,edit=f.edits?.find(e=>e.id===id);
    if(edit?.hide)continue;
    let state=seed^Math.imul(id+193,0x9e3779b1);
    const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
    const chance=random();
    if(!edit&&chance>f.rocks*.01*(.19+.81*p.slope)*(lane===2?.77:1))continue;
    const splitter=lane===2&&random()<.54;
    const side=lane===2?(random()<.5?-1:1):lane===0||lane===3?-1:1;
    const offset=(splitter?radius*(random()*.61-.31):
      side*m.radius*(lane>=2?.55+random()*.46:.88+random()*.27));
    const shift=(random()-.5)*Math.min(1.16*radius,span/stops);
    const x=edit?.x??Math.round(p.x+p.dz*offset+p.dx*shift);
    const z=edit?.z??Math.round(p.z-p.dx*offset+p.dz*shift);
    if(Math.max(Math.abs(x),Math.abs(z))>32000)continue;
    const scale=edit?.scale??100;
    batch.probes++;
    const h=bed(x,z,Infinity);
    if(!Number.isFinite(h))continue;
    const water=plan?.level(x,z)??DRY;
    const level=water===DRY ? (edit?.x!==undefined ? h-900 : p.level) : water;
    const size=(lane>2?.1+random()*.19:lane===2?.22+random()*.22:.26+random()*.35)*radius;
    const rise=size*(.66+random()*.56+p.slope*.33);
    const ledge=splitter?Math.min(1.25*radius,Math.max(rise,level-h+.42*size)):rise;
    const yaw=Math.atan2(-p.dx,p.dz)+random()*1.5-.75;
    batch.add({mark,id,x,z,scale},h,level,size*scale/100,ledge*scale/100,yaw,random);
  }
}

export class Crags {
  private mesh?:T.Mesh<T.BufferGeometry,T.MeshPhongMaterial>;
  private pieces:Piece[]=[];
  private last?:Piece;
  private contact=new T.Vector3();
  private vertical=new T.Ray(new T.Vector3(),new T.Vector3(0,-1,0));
  private a=new T.Vector3();
  private b=new T.Vector3();
  private c=new T.Vector3();
  private scratch=new T.Vector3();
  constructor(private group:T.Group){}
  rebuild(marks:Mark[],plan:Landscape|undefined,bed:Bed){
    this.last=undefined;
    const batch=new Batch();
    for(let i=0;i<marks.length && batch.pieces.length<limit && batch.probes<limit*3;i++)grow(batch,marks[i],i,plan,bed);
    this.pieces=batch.pieces;
    if(!this.pieces.length){
      if(this.mesh)this.mesh.visible=false;
      return;
    }
    const mesh=this.mesh??=new T.Mesh(new T.BufferGeometry(),slate());
    if(!mesh.parent)this.group.add(mesh);
    mesh.name="forge-crags";
    mesh.visible=true;
    mesh.geometry.dispose();
    const g=mesh.geometry=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(batch.xyz,3));
    g.setAttribute("color",new T.Float32BufferAttribute(batch.color,3));
    g.setAttribute("dampness",new T.Float32BufferAttribute(batch.wet,1));
    g.setIndex(batch.indices);
    g.computeVertexNormals();
    g.computeBoundingSphere();
  }
  private trace(ray:T.Ray,selection:boolean){
    if(!this.mesh?.visible)return;
    const g=this.mesh.geometry,ix=g.index!.array,pos=g.attributes.position;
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
  support(x:number,z:number,ceiling:number){
    const top=Number.isFinite(ceiling)?ceiling:32000;
    this.vertical.origin.set(x*.001,top*.001,z*.001);
    const d=this.trace(this.vertical,false);
    return d===undefined?-Infinity:top-d*1000;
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
