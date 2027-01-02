import {quality} from "./quality-trials.js";
import * as T from "three";
import type { Pt, Cell, Crack } from "./plate-fracture.js";
import { reflectionGLSL, type LocalReflection } from "./local-reflection.js";

// Sweep directed edges on each supporting line. Opposite traversals cancel even
// when a later impact subdivides only one side of a shared boundary.
function exposed(cells:Cell[], emit:(a:Pt,b:Pt,cell:Cell)=>void) {
  const lines=new Map<string,{p:Pt,t:number,delta:number,owner:number}[]>();
  const key=(n:number)=>Math.round(n*1e7);
  for(const [owner,cell] of cells.entries())for(let i=0;i<cell.length;i++){
    const a=cell[i],b=cell[(i+1)%cell.length];
    let dx=b.x-a.x,dy=b.y-a.y;
    const len=Math.hypot(dx,dy);
    if(len<1e-8)continue;
    dx/=len;dy/=len;
    if(key(dx)<0 || (key(dx)===0 && dy<0)){dx=-dx;dy=-dy;}
    const k=key(dx)+":"+key(dy)+":"+key(dx*a.y-dy*a.x);
    let line=lines.get(k);
    if(!line)lines.set(k,line=[]);
    line.push({p:a,t:dx*a.x+dy*a.y,delta:1,owner},{p:b,t:dx*b.x+dy*b.y,delta:-1,owner});
  }
  for(const line of lines.values()){
    line.sort((a,b)=>a.t-b.t);
    let count=0,owner=0;
    for(let i=1;i<line.length;i++){
      const a=line[i-1],b=line[i];
      count+=a.delta;
      owner+=a.delta*a.owner;
      if(!count || b.t-a.t<1e-8)continue;
      // On an exposed interval only the surviving cell contributes.
      if(count>0)emit(a.p,b.p,cells[owner]);else emit(b.p,a.p,cells[-owner]);
    }
  }
}

// Clip the full width of the glint, including its tips. Cutting only its
// centreline leaves bright flecks hanging in open air around punched holes.
function clip(poly:Cell, cell:Cell) {
  for(let i=0;i<cell.length && poly.length;i++){
    const a=cell[i],b=cell[(i+1)%cell.length],dx=b.x-a.x,dy=b.y-a.y;
    // Most candidates are fully inside or outside each half-plane. Allocate
    // a polygon only when the cut actually crosses the strip.
    let p=poly[poly.length-1],d=dx*(p.y-a.y)-dy*(p.x-a.x);
    let out:Cell|undefined;
    for(let j=0;j<poly.length;j++){
      const q=poly[j],e=dx*(q.y-a.y)-dy*(q.x-a.x);
      if((e<0)!==(d<0)){
        out??=d<0?[]:poly.slice(0,j);
        const t=d/(d-e);
        out.push({x:p.x+t*(q.x-p.x),y:p.y+t*(q.y-p.y)});
      }
      if(e>=0 && out)out.push(q);
      p=q;d=e;
    }
    if(out)poly=out;
    else if(d<0)return [];
  }
  return poly;
}

/** All cells of one rigid piece in original pane coordinates, metres. */
export function plateGeometry(cells:Cell[], cracks:Crack[], width:number, height:number, thickness:number):T.BufferGeometry {
  const g=new T.BufferGeometry(), z=thickness*.5;
  const pos:number[]=[],normal:number[]=[],uv:number[]=[],index:number[]=[];
  // Pair contiguous index spans, preserving triangle order within each
  // side. Keep cut walls in a separate group that always draws in full.
  const rear:number[]=[];
  let start=0;
  function group(slot:number){
    for(const i of rear)index.push(i);
    rear.length=0;
    if(index.length>start)g.addGroup(start,index.length-start,slot);
    start=index.length;
  }
  function vertex(p:Pt,h:number,nx:number,ny:number,nz:number){
    pos.push(p.x,p.y,h);
    normal.push(nx,ny,nz);
    uv.push(.5+p.x/width,.5+p.y/height);
  }
  function skins(poly:Cell,nx=0,ny=0,nz=1){
    if(poly.length<3)return;
    const base=pos.length/3,back=base+poly.length;
    for(const p of poly)vertex(p,z,nx,ny,nz);
    for(const p of poly)vertex(p,-z,-nx,-ny,-nz);
    const a=poly[0];
    for(let i=1;i<poly.length-1;i++){
      const b=poly[i],c=poly[i+1];
      if((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)<=1e-12)continue;
      index.push(base,base+i,base+i+1);
      rear.push(back,back+i+1,back+i);
    }
  }
  const bounds=cells.map(cell=>{
    skins(cell);
    let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity;
    for(const p of cell){
      left=Math.min(left,p.x);right=Math.max(right,p.x);
      bottom=Math.min(bottom,p.y);top=Math.max(top,p.y);
    }
    return {cell,left,right,bottom,top};
  });
  group(0);
  const lips:{poly:Cell,nx:number,ny:number}[]=[];
  exposed(cells,(a,b,cell)=>{
    const base=pos.length/3,dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
    const nx=dy/len,ny=-dx/len;
    // Slight roll across the cut catches a highlight as a loose shard turns.
    vertex(a,-z,nx,ny,-.38);vertex(b,-z,nx,ny,-.24);
    vertex(b,z,nx,ny,.38);vertex(a,z,nx,ny,.24);
    index.push(base,base+1,base+2,base,base+2,base+3);
    // A head-on cut has zero projected wall area. Keep a polished bevel on
    // the inside of the broken edge, never across the hole or on the frame.
    if((Math.abs(dx)<1e-8 && Math.abs(Math.abs(a.x)-width*.5)<1e-8) ||
       (Math.abs(dy)<1e-8 && Math.abs(Math.abs(a.y)-height*.5)<1e-8))return;
    const r=Math.min(thickness*.86,len*.25);
    const poly=clip([a,b,{x:b.x-nx*r*.56,y:b.y-ny*r*.56},{x:a.x-nx*r,y:a.y-ny*r}],cell);
    lips.push({poly,nx,ny});
  });
  group(1);
  for(const {poly,nx,ny} of lips)skins(poly,nx*.8,ny*.8,.6);
  const widthScale=T.MathUtils.clamp(thickness*.53,.0024,.004);
  for(const [a,b] of cracks){
    const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
    if(len<1e-8)continue;
    const u=-dy/len,v=dx/len;
    // Short concentric facets catch brighter streaks. Vary each strip
    // deterministically, including after detachment and secondary breaks.
    const t=Math.abs(Math.sin(29*a.x+17*b.y+3*u));
    const r=widthScale*(.42+.85*t*t)*(len>.105?.65:1.16);
    // Two planar bevels share a ridge. Taper the outer rims toward the
    // tip; opposed slopes reflect different parts of the room as we move.
    const tip=r*(.28+.35*t), root=1.18*r;
    const left=Math.min(a.x,b.x)-root,right=Math.max(a.x,b.x)+root;
    const bottom=Math.min(a.y,b.y)-root,top=Math.max(a.y,b.y)+root;
    const slope=.34+.41*t;
    const nz=Math.sqrt(1-slope*slope);
    let low:Cell|undefined,high:Cell|undefined;
    for(const box of bounds){
      if(box.left>right || box.right<left || box.bottom>top || box.top<bottom)continue;
      low??=[{x:a.x-u*root,y:a.y-v*root},{x:b.x-u*tip,y:b.y-v*tip},b,a];
      high??=[a,b,{x:b.x+u*tip,y:b.y+v*tip},{x:a.x+u*root,y:a.y+v*root}];
      skins(clip(low,box.cell),-u*slope,-v*slope,nz);
      skins(clip(high,box.cell),u*slope,v*slope,nz);
    }
  }
  group(2);
  g.setAttribute("position",new T.Float32BufferAttribute(pos,3));
  g.setAttribute("normal",new T.Float32BufferAttribute(normal,3));
  g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}

// The caller supplies a dedicated finish. Both physical skins exist, so
// cull the rear skin to avoid doubling the tint. Share one shader program
// between the edge and crack groups and reuse the room's existing probe.
export function plateMaterials(face:T.Material,probe:LocalReflection,sky:T.Color):T.Material[] {
  if(face.side!==T.FrontSide){face.side=T.FrontSide;face.needsUpdate=true;}
  function facet(crack:boolean){
    // In the pane's own coordinates all cut wall normals have |z| <= .38
    // and every lip or glint has |z| >= .6. Never interpolate across groups.
    const combined=quality.glass&&!crack;
    return new T.ShaderMaterial({
      name:crack?"forge-glass-glint":"forge-glass-edge",
      transparent:true,depthWrite:false,
      uniforms:{...probe.uniforms,sky:{value:sky},glint:{value:crack?1:0}},
      vertexShader:`
        varying vec3 eye,facetNormal;
        ${combined?"flat out float glint;":""}
        void main(){
          ${combined?"glint=step(.5,abs(normal.z));":""}
          vec4 p=modelViewMatrix*vec4(position,1.);
          eye=-p.xyz;
          facetNormal=normalMatrix*normal;
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader:reflectionGLSL+`
        varying vec3 eye,facetNormal;
        uniform vec3 sky;
        ${combined?"flat in float glint;":"uniform float glint;"}
        void main(){
          vec3 n=normalize(facetNormal),v=normalize(eye);
          vec3 ray=(vec4(reflect(-v,n),0.)*viewMatrix).xyz;
          vec3 env=localReflection(eye,n,.035,sky*(.22+.78*max(ray.y,0.)));
          // A broad reflected key and a narrow overhead strip give the
          // polished facets something to catch even before probes are ready.
          float key=abs(dot(ray,vec3(.36,.8,.48)));
          key*=key;key*=key;key*=key;key*=key;
          float band=abs(dot(ray,vec3(.48,-.6,.64)));
          float strip=1.-smoothstep(.012,.13,abs(band-.36));
          float flash=key*(.88+3.8*key)+strip*(.75+1.25*strip);
          float grazing=1.-abs(dot(n,v));
          vec3 ice=mix(vec3(.48,1.,.84),vec3(.75,.94,1.),glint);
          vec3 light=env*(.8+.9*grazing)+ice*(.09+.18*glint+.35*grazing*grazing);
          light+=vec3(1.,.99,.93)*flash;
          gl_FragColor=vec4(light,min(.99,.55+.16*glint+.32*grazing+.6*flash));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
  }
  return [face,facet(false),facet(true)];
}

// Different fragments can have other transparent surfaces between them
// in just one eye. Batch adjacent draws *within* each settled fragment:
// face, then a single ordered span for the cut walls, bevel and cracks.
const settled=new WeakMap<T.BufferGeometry,{upper:number;half:number}>();
export function settleFacets(mesh:T.Mesh){
  const g=mesh.geometry, [face,edge,shine]=g.groups;
  if(!quality.glass||mesh.name!=="forge-plate-fragment"||!Array.isArray(mesh.material)||
    mesh.material[1]?.name!=="forge-glass-edge"||mesh.material[2]?.name!=="forge-glass-glint"||
    face?.materialIndex!==0||edge?.materialIndex!==1||shine?.materialIndex!==2||
    g.groups.length!==3||edge.start+edge.count!==shine.start||!g.index)return;
  const upper=new T.Vector3(0,0,1).applyQuaternion(mesh.quaternion).y<0?-1:1,half=shine.count/2;
  // Put the upper side directly after the edge. Cameras below the shard
  // retain the full two-sided range, with fixed-function backface culling.
  if(upper<0){
    const a=g.index.array;
    for(let i=shine.start;i<shine.start+half;i++){
      const swap=a[i];a[i]=a[i+half];a[i+half]=swap;
    }
    g.index.addUpdateRange(shine.start,shine.count);
    g.index.needsUpdate=true;
  }
  settled.set(g,{upper,half});
  edge.count+=shine.count;
  g.groups.pop();
  mesh.updateMatrix();
  mesh.matrixAutoUpdate=false;
}

// The plate and detached pieces have parallel, outward-facing skins with
// equal counts. A perspective eye can see at most one skin. Three calls
// these hooks per group and eye, including for the probe camera. Keep the
// complete range available for raycasts and for single-pass stereo.
export function facingPlate(mesh:T.Mesh) {
  const before=mesh.onBeforeRender,after=mesh.onAfterRender;
  const local=new T.Vector3(),inverse=new T.Matrix4();
  let trimmed=false;
  mesh.onBeforeRender=function(renderer,scene,camera,g,material,group){
    before.call(this,renderer,scene,camera,g,material,group);
    if(!group || !(camera as T.PerspectiveCamera).isPerspectiveCamera || (camera as T.ArrayCamera).isArrayCamera ||
      material.side!==T.FrontSide || g.drawRange.start!==0 || g.drawRange.count!==Infinity)return;
    // Three types this argument as a Group, but passes a geometry group.
    const span=group as unknown as T.BufferGeometry["groups"][number];
    const batch=span.materialIndex===1?settled.get(g):undefined;
    if(!batch&&span.materialIndex!==0 && span.materialIndex!==2)return;
    const eye=local.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inverse.copy(this.matrixWorld).invert());
    if(!Number.isFinite(eye.z) || eye.z===0)return;
    if(batch){
      if(eye.z*batch.upper>0){g.setDrawRange(span.start,span.count-batch.half);trimmed=true;}
      return;
    }
    const count=span.count/2;
    g.setDrawRange(span.start+(eye.z<0?count:0),count);
    trimmed=true;
  };
  mesh.onAfterRender=function(renderer,scene,camera,g,material,group){
    if(trimmed){g.setDrawRange(0,Infinity);trimmed=false;}
    after.call(this,renderer,scene,camera,g,material,group);
  };
  return ()=>{mesh.onBeforeRender=before;mesh.onAfterRender=after;};
}
