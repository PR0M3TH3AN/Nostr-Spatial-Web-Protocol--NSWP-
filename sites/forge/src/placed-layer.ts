import type {Shade} from "./shade.js";
import {emptyAtFirst,shaped} from "./first-shaders.js";
import {Box3,BufferGeometry,Color,Float32BufferAttribute,Mesh,MeshLambertMaterial,Vector3} from "three";
import {at,compileDetails,type Point} from "./voxel/placed.js";
import {chamfers,detailWeight} from "./near-shapes.js";
import type {Lamp,Studio} from "./voxel/studio.js";

type Range={owner:number;bounds:Box3;start:number;end:number;fine:number;distance:number;visible:boolean;weight:number};
export class PlacedLayer {
  readonly mesh=new Mesh(new BufferGeometry(),new MeshLambertMaterial({vertexColors:true}));
  lamps:Lamp[]=[];
  rounded=false;
  private ranges:Range[]=[];
  private indices:number[]=[];
  private eye=new Vector3();
  private nearby:number[]=[];
  constructor(roof?:Shade){
    const material=this.mesh.material;
    roof?.programs.own(material,"rooms","probes");
    material.onBeforeCompile=shader=>{
      roof?.bind(shader);
      shader.vertexShader="attribute float diffuser, rounding; attribute vec3 flatPoint, flatNormal; varying float glassGlow;\n"+shader.vertexShader
        .replace("#include <beginnormal_vertex>","#include <beginnormal_vertex>\nobjectNormal=mix(flatNormal,normal,rounding);")
        .replace("#include <begin_vertex>","#include <begin_vertex>\ntransformed=mix(flatPoint,position,rounding);glassGlow=diffuser;");
      shader.fragmentShader="varying float glassGlow;\n"+shader.fragmentShader.replace(
        "#include <opaque_fragment>","outgoingLight=mix(outgoingLight,vec3(1.45,.59,.17),glassGlow);\n#include <opaque_fragment>");
    };
    this.mesh.name="forge-room-pieces";
    emptyAtFirst(this.mesh);
    this.mesh.visible=false;
    this.mesh.receiveShadow=true;
  }
  update(s:Studio){
    const {items,lamps}=compileDetails(s.blocks,s.joints);
    this.lamps=lamps;
    if(!items.length&&!this.ranges.length)return;
    this.mesh.geometry.dispose();
    const g=this.mesh.geometry=new BufferGeometry();
    this.ranges=[];
    const indices:number[]=this.indices=[],positions:number[]=[],colors:number[]=[],glass:number[]=[];
    const flat:number[]=[],flatN:number[]=[],normals:number[]=[];
    const shade=new Color();
    for(const {owner,placement,profiles} of items){
      const b=s.blocks[owner];
      const world=(p:Point)=>new Vector3(...at(b,placement.on,p)).multiplyScalar(.001);
      for(const {color,a,b:to,radius,diffuser} of profiles){
        const start=indices.length,bounds=new Box3();
        const p=world(a),q=world(to),middle=p.clone().lerp(q,.5);
        shade.setHex(color);
        function face(points:Vector3[],basePoints=points,baseNormal?:Vector3){
          const [a,c,d]=points,base=positions.length/3;
          const n=c.clone().sub(a).cross(d.clone().sub(a)).normalize();
          const reverse=n.dot(a.clone().sub(middle))<0;
          if(reverse)n.negate();
          const flatDir=baseNormal??n;
          for(let i=0;i<points.length;i++){
            const point=points[i],coarse=basePoints[i];
            bounds.expandByPoint(point);
            positions.push(point.x,point.y,point.z);
            flat.push(coarse.x,coarse.y,coarse.z);
            flatN.push(flatDir.x,flatDir.y,flatDir.z);
            normals.push(n.x,n.y,n.z);
            colors.push(shade.r,shade.g,shade.b);glass.push(diffuser?1:0);
          }
          for(let i=2;i<points.length;i++)indices.push(base,base+(reverse?i:i-1),base+(reverse?i-1:i));
          return n;
        }
        let end=0;
        if(radius){
          const axis=q.clone().sub(p).normalize(),up=Math.abs(axis.y)>.9?new Vector3(1,0,0):new Vector3(0,1,0);
          const right=axis.clone().cross(up).normalize(),other=axis.clone().cross(right);
          const ring=(center:Vector3)=>Array.from({length:16},(_,i)=>{
            const t=(i+1)*Math.PI/8,r=radius*.001;
            return center.clone().addScaledVector(right,r*Math.cos(t)).addScaledVector(other,r*Math.sin(t));
          });
          const near=ring(p),far=ring(q),sides:Vector3[]=[];
          for(let i=0;i<16;i+=2){
            const j=(i+2)%16;
            sides.push(face([near[i],near[j],far[j],far[i]]));
            face([p,near[i],near[j]]);
            face([q,far[i],far[j]]);
          }
          end=indices.length;
          // A new vertex starts at the midpoint of each old chord.
          const split=(ring:Vector3[],i:number)=>i%2?ring[i-1].clone().lerp(ring[(i+1)%16],.5):ring[i];
          for(let i=0;i<16;i++){
            const j=(i+1)%16,a=split(near,i),b=split(near,j),c=split(far,j),d=split(far,i);
            face([near[i],near[j],far[j],far[i]],[a,b,c,d],sides[i>>1]);
            face([p,near[i],near[j]],[p,a,b]);
            face([q,far[i],far[j]],[q,d,c]);
          }
        }else{
          const corners=Array.from({length:8},(_,i)=>world([i&1?to[0]:a[0],i&2?to[1]:a[1],i&4?to[2]:a[2]]));
          for(const [x,y,z] of [[1,2,4],[2,4,1],[4,1,2]])for(const side of [0,z])
            face([corners[side],corners[side+x],corners[side+x+y],corners[side+y]]);
          end=indices.length;
          if(["shelf","rail","edge","lamp","plate","vent"].includes(placement.kind)){
            const width=Math.min(placement.kind==="shelf"?6:3,...a.map((v,i)=>(to[i]-v)*.2));
            chamfers(vertices=>{
              const points=(inset:number)=>vertices.map(({corner,face})=>world(corner.map((sign,i)=>
                (sign>0?to[i]:a[i])-sign*(face===i?0:inset)) as Point));
              face(points(width),points(0));
            });
          }
        }
        this.ranges.push({owner,bounds,start,end,fine:indices.length,distance:Infinity,visible:true,weight:0});
      }
    }
    for(const [name,values] of Object.entries({position:positions,normal:normals,color:colors,flatPoint:flat,flatNormal:flatN}))
      g.setAttribute(name,new Float32BufferAttribute(values,3));
    g.setAttribute("rounding",new Float32BufferAttribute(new Float32Array(glass.length),1));
    g.setAttribute("diffuser",new Float32BufferAttribute(glass,1));
    g.setIndex(indices);
    this.reindex();
    shaped(this.mesh);
  }
  private reindex(){
    const g=this.mesh.geometry,index=g.index!;
    let n=0;
    for(const r of this.ranges)if(r.visible){
      const end=r.weight?r.fine:r.end;
      for(let i=r.weight?r.end:r.start;i<end;i++)index.array[n++]=this.indices[i];
    }
    index.needsUpdate=true;
    g.setDrawRange(0,n);
    this.mesh.visible=!!n;
  }
  viewer(eye:Vector3=this.eye,masked:readonly number[]=[],close=true){
    this.eye.copy(eye);
    let changed=false;
    this.rounded=false;
    const round=this.mesh.geometry.attributes.rounding as Float32BufferAttribute;
    const near=this.nearby;
    near.length=0;
    for(const r of this.ranges){
      r.distance=masked.includes(r.owner)?Infinity:r.bounds.distanceToPoint(eye);
      if(close&&r.fine>r.end&&r.distance<3.5)near.push(r.distance);
    }
    // Each refined profile costs 32 extra triangles. Fade the last
    // candidates down when many pieces share a small space.
    const reach=near.length>128?Math.max(.001,near.sort((a,b)=>a-b)[128]):3.5;
    let remaining=128;
    for(const r of this.ranges){
      const visible=r.distance<=48;
      const weight=remaining&&close&&r.fine>r.end&&r.distance<reach?detailWeight(r.distance*3.5/reach):0;
      if(weight){remaining--;this.rounded=true;}
      if(visible!==r.visible||!!weight!==!!r.weight)changed=true;
      r.visible=visible;
      if(weight!==r.weight){
        r.weight=weight;
        const start=this.indices[r.end],end=this.indices[r.fine-1];
        // Each face owns its vertices, even where its winding is reversed.
        const last=Math.max(end,this.indices[r.fine-2])+1;
        round.array.fill(weight,start,last);
        round.addUpdateRange(start,last-start);
        round.needsUpdate=true;
      }
    }
    if(changed)this.reindex();
  }
}
