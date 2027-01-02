import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

type RGB = number;
type Face = T.CanvasTexture | number;
export const ink = 0x172833, steel = 0x486070, zinc = 0x95acb0, ivory = 0xede9d6;
export const amber = 0xff9826, rust = 0xca4f1d, cyan = 0x45e9e8;

export function art(w:number,h:number,draw:(ctx:CanvasRenderingContext2D)=>void) {
  const c=document.createElement("canvas");
  c.width=w; c.height=h; draw(c.getContext("2d")!);
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

export function decal(root:T.Object3D,map:Face,w:number,h:number,x:number,y:number,z:number) {
  const mat=new T.MeshBasicMaterial(typeof map==="number"?{color:map}:{map,alphaTest:.4});
  const mesh=new T.Mesh(new T.PlaneGeometry(w,h),mat);
  mesh.position.set(x,y,z); root.add(mesh);
  return mesh;
}

// Paint each island into one local-space mesh. Separate islands move independently.
export function casting(parent:T.Object3D,lit=true) {
  const pieces:T.BufferGeometry[]=[];
  function part(g:T.BufferGeometry,color:RGB,x:number,y:number,z:number,rx=0,ry=0,rz=0) {
    if(g.index){const old=g; g=g.toNonIndexed(); old.dispose();}
    g.deleteAttribute("uv");
    g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz)));
    g.translate(x,y,z);
    const c=new T.Color(color),p=g.attributes.position,n=g.attributes.normal,data=new Float32Array(p.count*3);
    for(let i=0;i<p.count;i++){
      // Subtle self-occlusion under the lips of housings and near the workshop floor.
      const f=lit?(1+.23*Math.min(n.getY(i),0))*(parent.type==="Scene"?.68+.32*Math.min(1,Math.max(0,p.getY(i))):1):1;
      data.set([c.r*f,c.g*f,c.b*f],i*3);
    }
    g.setAttribute("color",new T.BufferAttribute(data,3));
    pieces.push(g);
  }
  return {
    box(c:RGB,x:number,y:number,z:number,w:number,h:number,d:number,r=0,rz=0,ry=0,rx=0){
      part(r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),c,x,y,z,rx,ry,rz);
    },
    round(c:RGB,x:number,y:number,z:number,r:number,l:number,axis:"x"|"y"|"z"="y",r2=r,sides=16){
      part(new T.CylinderGeometry(r,r2,l,sides),c,x,y,z,axis==="z"?Math.PI/2:0,0,axis==="x"?-Math.PI/2:0);
    },
    finish(){
      const geo=mergeGeometries(pieces);
      for(const p of pieces)p.dispose();
      const material=lit?new T.MeshLambertMaterial({vertexColors:true}):new T.MeshBasicMaterial({vertexColors:true});
      const mesh=new T.Mesh(geo,material);
      parent.add(mesh);
      return mesh;
    }
  };
}
