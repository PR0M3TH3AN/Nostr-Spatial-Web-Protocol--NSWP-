import { WallBatch } from "./room-walls.js";
import * as T from "three";
import type {Block} from "./voxel/studio.js";
import type { BoxPart } from "./voxel/architecture.js";
import { castsWhole } from "./shadow-edge.js";

// Smoothly collapse the extra faces before exchanging index lists.
export function detailWeight(distance:number){
  const t=Math.min(1,Math.max(0,(3.5-distance)/2.5));
  return t*t*(3-2*t);
}

type Corner=[number,number,number];
type Vertex={corner:Corner;face:number};
// Six faces, twelve chamfers and eight corner triangles. The two positions
// at an edge come from different flats of the box, meeting at zero width.
export function chamfers(emit:(vertices:Vertex[],normal:Corner)=>void){
  const sides=[-1,1];
  for(let a=0;a<3;a++)for(const sign of sides){
    const b=(a+1)%3,c=(a+2)%3;
    function point(face:number,j:number,k:number){
      const corner:Corner=[0,0,0];
      corner[a]=sign;corner[b]=j;corner[c]=k;
      return {corner,face};
    }
    emit([point(a,1,1),point(a,-1,1),point(a,-1,-1),point(a,1,-1)],point(a,0,0).corner);
    for(const j of sides)emit([point(a,j,1),point(b,j,1),point(b,j,-1),point(a,j,-1)],point(a,j,0).corner);
    if(a===0)for(const j of sides)for(const k of sides)
      emit([point(a,j,k),point(b,j,k),point(c,j,k)],point(a,j,k).corner);
  }
}

// Relative morph channels give each instance its own radius in metres.
// The original axial normals still address the six material rows. Lighting
// uses the bevel normals corrected for nonuniform instance scale.
export function bevelBox(compact=false){
  const inset:number[]=[],edge:number[]=[];
  const g=new T.BufferGeometry(),position:number[]=[],normal:number[]=[],index:number[]=[];
  const moves=Array.from({length:11},()=>[] as number[]),turns=moves.map(()=>[] as number[]);
  chamfers((vertices,n)=>{
    const base=position.length/3,axis=vertices[0].face;
    const points=vertices.map(({corner,face})=>{
      const side=corner[0]<0?3:5;
      const p=new T.Vector3();
      for(let k=0;k<3;k++){
        const flat=k===axis?n[k]:0,move=k===face?0:-corner[k];
        position.push(.5*corner[k]);normal.push(flat);
        p.setComponent(k,.5*corner[k]+move*.1);
        if(compact){inset.push(move);edge.push(n[k]);continue;}
        for(let j=0;j<moves.length;j++){
          // End walls meet other boxes. Only the two exposed vertical
          // corners may recede, leaving the seams with lintels untouched.
          const wall=k===0&&face!==0?side:k===2&&face===0?side+1:-1;
          moves[j].push(j===k||j===wall?move:0);
          turns[j].push(j===7+k?n[k]:j===10?-flat:0);
        }
      }
      return p;
    });
    const reverse=points[1].sub(points[0]).cross(points[2].sub(points[0])).dot(new T.Vector3(...n))<0;
    for(let i=2;i<points.length;i++)index.push(base,base+(reverse?i:i-1),base+(reverse?i-1:i));
  });
  const attr=(a:number[])=>new T.Float32BufferAttribute(a,3);
  g.setAttribute("position",attr(position));
  g.setAttribute("normal",attr(normal));
  g.setAttribute("uv",new T.Float32BufferAttribute(new Float32Array(position.length/3*2),2));
  if(compact){
    g.setAttribute("edgeNormal",attr(edge));
    g.setAttribute("edgeInset",attr(inset));
    g.setIndex(index);
    return g;
  }
  g.morphTargetsRelative=true;
  g.morphAttributes.position=moves.map(attr);
  g.morphAttributes.normal=turns.map(attr);
  g.setIndex(index);
  return g;
}

export function edgeRadius(b:Block,p:BoxPart){
  if(p.stringer||p.landing||p.glow)return 0;
  const thin=Math.min(p.w,p.h,p.d);
  if(p.banister)return .28*thin;
  const step=b.steps&&p.support&&p.y===b.y-b.steps&&(p.w===320||p.d===320);
  if(step||p.ramp||p.nosing||p.fitting||p.detail||p.support&&p.accent)
    return Math.min(p.support?10:5,.19*thin);
  if(b.type==="wall"||b.type==="floor")return Math.min(8,.12*thin);
  if(!p.support&&p.d===b.thickness&&(p.z===b.z||p.z+p.d===b.z+b.d)){
    // Negative values encode left and right ends of the outer wall.
    return -Number(p.x===b.x)-2*Number(p.x+p.w===b.x+b.w);
  }
  return 0;
}
type Candidate={i:number;box:T.Box3;radius:number;distance:number};
type Lane=T.InstancedBufferAttribute;
const limit=128;
// Three's instance and target textures would cost two more vertex samplers.
// The staged build supplies three small attributes instead. Keep axial normals
// for the wall pattern and match the old inverse-transpose bevel normals.
function edgeProgram(m:T.Material,depth=false){
  const compile=m.onBeforeCompile,key=m.customProgramCacheKey;
  m.customProgramCacheKey=function(){return key.call(this)+"-edges";};
  m.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer);
    const size="vec3 edgeSize=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));";
    shader.vertexShader="attribute vec3 edgeNormal,edgeInset,edgeRadius;\n"+shader.vertexShader
      .replace("#include <beginnormal_vertex>",depth?"":`#include <beginnormal_vertex>
        ${size}
        objectNormal=edgeNormal*edgeSize;`)
      .replace("#include <morphtarget_vertex>",`
        ${depth?size:""}
        float endRadius=position.x<0.?edgeRadius.y:edgeRadius.z;
        vec3 wallAxis=abs(edgeInset.x)>.5?vec3(1.,0.,0.):vec3(0.,0.,1.);
        vec3 edgeMove=edgeInset*(edgeRadius.x+wallAxis*endRadius)/edgeSize;
        // The steps of a flight stand side against side: round upright edges there would be a groove down the stairs at every step.
        if(edgeRadius.y<0.)edgeMove=edgeInset*(abs(edgeInset.y)>.5?vec3(0.,1.,0.):vec3(1.))*edgeRadius.x/edgeSize;
        transformed+=edgeMove;${depth || !shader.vertexShader.includes("contactP=") ? "" : `
        // The point its light is worked out for goes along: left behind, it is off the face by more and more towards the rounded end.
        vec3 edgeAlong=mat3(instanceMatrix)*edgeMove;
        roomP+=edgeAlong;contactP+=edgeAlong;`}`);
  };
}
export class NearShapes{
  readonly mesh:T.InstancedMesh;
  private candidates:Candidate[]=[];
  private pool:Candidate[]=[];
  private readonly weights=new T.Mesh();
  private readonly local=new T.Vector3();
  private readonly size=new T.Vector3();
  private readonly lanes:Lane[]=[];
  private radii?:Lane;
  constructor(private boxes:T.InstancedMesh,compact?:T.Material){
    const m=this.mesh=new T.InstancedMesh(bevelBox(!!compact),compact??boxes.material,limit);
    m.name="forge-close-edges";
    m.instanceColor=new T.InstancedBufferAttribute(new Float32Array(limit*3),3);
    this.weights.morphTargetInfluences=Array(11).fill(0);
    if(compact){
      edgeProgram(compact);
      this.radii=new T.InstancedBufferAttribute(new Float32Array(limit*3),3);
      m.geometry.setAttribute("edgeRadius",this.radii);
    }else m.setMorphAt(0,this.weights);
    m.count=0;m.visible=false;m.frustumCulled=false;
    // A wall is drawn by this one from 3.5 m on, and no longer by the other: it stops a shot at once.
    m.userData.nswpComesAndGoes=true;
    castsWhole(m); m.receiveShadow=true;
    this.lanes.push(m.instanceMatrix,m.instanceColor);
    for(const [name,size] of [["finishKind",1],["planCenter",2],["skinUp",4],["skinDown",4]] as const){
      const a=new T.InstancedBufferAttribute(new Float32Array(limit*size),size);
      m.geometry.setAttribute(name,a);
      this.lanes.push(a);
    }
  }
  // Prime depth for the visitor before shading either opaque batch. Keep
  // colour order intact at coincident seams. Both batches use their current
  // instance data, including door motion and bevel changes on this frame.
  private flat?:WallBatch;
  private prime?:T.Object3D["onBeforeRender"];
  // The separate ceiling caps precede the wall material. Start the same
  // depth draws there so a lined ceiling needn't shade its hidden cap.
  beforeCaps(cap:WallBatch|undefined,flat:WallBatch|undefined,edges:WallBatch|undefined){
    this.flat=flat;
    if(flat)flat.bevel=edges;
    if(cap&&this.prime)cap.onBeforeRender=this.prime;
  }
  private primed=false;
  primeRoomDepth(){
    const {boxes,mesh}=this, surface=boxes.material, bevel=mesh.material;
    if(this.primed || !this.radii || !(surface instanceof T.MeshLambertMaterial) || !(bevel instanceof T.MeshLambertMaterial))return;
    this.primed=true;
    const flat=new T.MeshDepthMaterial({colorWrite:false});
    const rounded=new T.MeshDepthMaterial({colorWrite:false});
    edgeProgram(rounded,true);
    const whole={start:0,count:Infinity,materialIndex:0};
    const before=surface.onBeforeRender;
    const prime: T.Object3D["onBeforeRender"]=(renderer,scene,camera,_geometry,_material,group)=>{
      const batch=this.flat;
      if(!batch || batch.primedFor===camera || !batch.layers.test(camera.layers))return;
      batch.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse,batch.matrixWorld);
      draw(renderer,scene,camera,batch,batch.bevel);
      batch.primedFor=camera;
    };
    this.prime=prime;
    const draw=(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.Camera,batch:T.InstancedMesh,edges?:T.InstancedMesh)=>{
      if(surface.wireframe || surface.transparent || !surface.depthWrite || scene.overrideMaterial)return;
      const target=renderer.getRenderTarget() as {isXRRenderTarget?:boolean}|null;
      if(target && !target.isXRRenderTarget)return;
      if(edges?.visible && edges.count && edges.layers.test(camera.layers) && edges.parent===batch.parent &&
         edges.material===bevel && bevel.visible && !bevel.wireframe && !bevel.transparent && bevel.depthWrite){
        edges.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse,edges.matrixWorld);
        renderer.renderBufferDirect(camera,scene,edges.geometry,rounded,edges,whole);
      }
      if(batch.count)renderer.renderBufferDirect(camera,scene,batch.geometry,flat,batch,whole);
    }
    surface.onBeforeRender=function(renderer,scene,camera,geometry,object,group){
      before.call(this,renderer,scene,camera,geometry,object,group);
      if(object===boxes)draw(renderer,scene,camera,boxes,mesh);
      else if(object instanceof WallBatch && object.wallSource===boxes && object.primedFor!==camera){
        draw(renderer,scene,camera,object,object.bevel);
        object.primedFor=camera;
      }
    };
    surface.addEventListener("dispose",()=>{flat.dispose();rounded.dispose();});
  }
  restore(){
    this.boxes.count+=this.mesh.count;
    this.mesh.visible=false;
    this.mesh.count=0;
  }
  update(eye:T.Vector3,groups:readonly {start:number;end:number;bounds:T.Box3;inverse:T.Matrix4}[],
    parts:readonly {box:T.Box3;radius:number;ramp?:object}[],slots:Uint16Array,lanes:T.BufferAttribute[],swap:(a:number,b:number)=>void){
    const m=this.mesh,near=this.candidates;
    let count=0,first=Infinity;
    for(let owner=0;owner<groups.length;owner++){
      const group=groups[owner];
      if(group.bounds.distanceToPoint(eye)>=3.5)continue;
      const local=this.local.copy(eye).applyMatrix4(group.inverse);
      for(let i=group.start;i<group.end;i++){
        const {box,radius}=parts[i];
        if(!radius||slots[i]>=this.boxes.count)continue;
        const distance=box.distanceToPoint(local);
        if(distance>=3.5)continue;
        const c=this.pool[count]??={i,box,radius,distance};
        c.i=i;c.box=box;c.radius=radius;c.distance=distance;
        near[count++]=c;
      }
    }
    near.length=count;
    if(count>limit)near.sort((a,b)=>a.distance-b.distance);
    // In a dense room collapse to the base mesh by the next closest
    // candidate, so crossing the budget boundary also happens at zero.
    const reach=count>limit?Math.max(.001,near[limit].distance):3.5;
    const w=this.weights.morphTargetInfluences!;
    for(let j=0;j<Math.min(count,limit);j++){
      const {i,box,radius,distance}=near[j],slot=slots[i],other=--this.boxes.count;
      if(slot!==other){swap(slot,other);first=Math.min(first,slot);}
      for(let k=0;k<lanes.length;k++)this.lanes[k].copyAt(j,lanes[k],other);
      const {x,y,z}=box.getSize(this.size);
      const width=radius>0?radius*.001:Math.min(.009,.25*x,.25*z);
      const r=detailWeight(distance*3.5/reach)*width;
      if(this.radii){
        const mask=radius<0?-radius:0;
        this.radii.setXYZ(j,radius>0?r:0,mask&1?r:parts[i].ramp?-1:0,mask&2?r:0);
        m.count++;
        continue;
      }
      w.fill(0);
      if(radius>0){w[0]=r/x;w[1]=r/y;w[2]=r/z;}
      else for(const a of [0,1])if((-radius)&(1<<a)){w[3+2*a]=r/x;w[4+2*a]=r/z;}
      w[7]=x;w[8]=y;w[9]=z;w[10]=1;
      m.setMorphAt(j,this.weights);
      m.count++;
    }
    if(m.count){
      for(const a of this.lanes)a.needsUpdate=true;
      if(this.radii)this.radii.needsUpdate=true;
      else m.morphTexture!.needsUpdate=true;
      m.visible=true;
      // Three keeps the ball round the copies from the first ray on: every wall after that one would let a shot through.
      m.boundingSphere=null;
    }
    return first;
  }
}
