import type {Shade} from "./shade.js";
import {Box3,BufferGeometry,Color,Float32BufferAttribute,Mesh,MeshLambertMaterial,Vector3} from "three";
import {at,compileDetails,type Point} from "./voxel/placed.js";
import type {Lamp,Studio} from "./voxel/studio.js";

type Range={owner:number;bounds:Box3;start:number;end:number;visible:boolean};
export class PlacedLayer {
  readonly mesh=new Mesh(new BufferGeometry(),new MeshLambertMaterial({vertexColors:true}));
  lamps:Lamp[]=[];
  private ranges:Range[]=[];
  private indices:number[]=[];
  private eye=new Vector3();
  constructor(roof?:Shade){
    const material=this.mesh.material;
    material.onBeforeCompile=shader=>{
      roof?.bind(shader);
      shader.vertexShader="attribute float diffuser; varying float glassGlow;\n"+shader.vertexShader.replace(
        "#include <begin_vertex>","#include <begin_vertex>\nglassGlow=diffuser;");
      shader.fragmentShader="varying float glassGlow;\n"+shader.fragmentShader.replace(
        "#include <opaque_fragment>","outgoingLight=mix(outgoingLight,vec3(1.45,.59,.17),glassGlow);\n#include <opaque_fragment>");
    };
    this.mesh.name="forge-room-pieces";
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
    const shade=new Color();
    let glow=0;
    for(const {owner,placement,profiles} of items){
      const b=s.blocks[owner],start=indices.length,bounds=new Box3();
      const world=(p:Point)=>new Vector3(...at(b,placement.on,p)).multiplyScalar(.001);
      function face(center:Vector3,...points:Vector3[]){
        const [a,c,d]=points,base=positions.length/3;
        if(c.clone().sub(a).cross(d.clone().sub(a)).dot(a.clone().sub(center))<0)points.reverse();
        for(const point of points){
          bounds.expandByPoint(point);
          positions.push(point.x,point.y,point.z);
          colors.push(shade.r,shade.g,shade.b);glass.push(glow);
        }
        for(let i=2;i<points.length;i++)indices.push(base,base+i-1,base+i);
      }
      for(const {color,a,b:to,radius,diffuser} of profiles){
        glow=diffuser?1:0;shade.setHex(color);
        const p=world(a),q=world(to),middle=p.clone().lerp(q,.5);
        if(radius){
          const axis=q.clone().sub(p).normalize(),up=Math.abs(axis.y)>.9?new Vector3(1,0,0):new Vector3(0,1,0);
          const right=axis.clone().cross(up).normalize(),other=axis.clone().cross(right);
          const ring=(center:Vector3)=>Array.from({length:8},(_,i)=>{
            const t=(i+.5)*Math.PI/4,r=radius*.001;
            return center.clone().addScaledVector(right,r*Math.cos(t)).addScaledVector(other,r*Math.sin(t));
          });
          const near=ring(p),far=ring(q);
          for(let i=0;i<8;i++){
            const j=(i+1)%8;
            face(middle,near[i],near[j],far[j],far[i]);
            face(middle,p,near[i],near[j]);
            face(middle,q,far[i],far[j]);
          }
        }else{
          const corners=Array.from({length:8},(_,i)=>world([i&1?to[0]:a[0],i&2?to[1]:a[1],i&4?to[2]:a[2]]));
          for(const [x,y,z] of [[1,2,4],[2,4,1],[4,1,2]])for(const side of [0,z])
            face(middle,corners[side],corners[side+x],corners[side+x+y],corners[side+y]);
        }
      }
      this.ranges.push({owner,bounds,start,end:indices.length,visible:true});
    }
    g.setAttribute("position",new Float32BufferAttribute(positions,3));
    g.setAttribute("color",new Float32BufferAttribute(colors,3));
    g.setAttribute("diffuser",new Float32BufferAttribute(glass,1));
    g.setIndex(indices);
    g.computeVertexNormals();
    g.setDrawRange(0,indices.length);
    this.mesh.visible=!!indices.length;
  }
  viewer(eye:Vector3=this.eye,masked:readonly number[]=[]){
    this.eye.copy(eye);
    let changed=false;
    for(const r of this.ranges){
      const visible=!masked.includes(r.owner)&&r.bounds.distanceToPoint(eye)<=48;
      if(visible!==r.visible){r.visible=visible;changed=true;}
    }
    if(!changed)return;
    const g=this.mesh.geometry,index=g.index!;
    let n=0;
    for(const r of this.ranges)if(r.visible)for(let i=r.start;i<r.end;i++)index.array[n++]=this.indices[i];
    index.needsUpdate=true;
    g.setDrawRange(0,n);
    this.mesh.visible=!!n;
  }
}
