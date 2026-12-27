// Render the Studio copies once, at build time. A single small atlas for
// the wrist and screen, without a second WebGL context or a live model grid.
import {crc32,deflateSync} from "node:zlib";
import {Matrix4,Vector3,Box3} from "three";
import {Parts} from "./src/studio-mesh.ts";
import {furnitureModels} from "./src/furniture-models.ts";
import {previewTint} from "./src/world-preview.ts";

function word(n){
  const bytes=Buffer.alloc(4);
  bytes.writeUInt32BE(n);
  return bytes;
}
function chunk(name,data){
  const body=Buffer.concat([Buffer.from(name),data]);
  return Buffer.concat([word(data.length),body,word(crc32(body))]);
}

const w=384,h=216,columns=3;
const sun=new Vector3(-.52,.85,.68).normalize();
function card(parts,key){
  const wall=["coat","clock","picture"].includes(key);
  const eye=new Vector3(wall ? .22 : .47,key==="rug" ? 1.3 : wall ? .16 : .44,1);
  const view=new Matrix4().lookAt(eye,new Vector3(),new Vector3(0,1,0)).transpose();
  const bounds=new Box3();
  const pieces=parts.meshes.map(({matrix,geometry,material})=>{
    const vertices=geometry.getAttribute("position");
    const points=Array.from({length:vertices.count},(_,i)=>{
      const v=new Vector3().fromBufferAttribute(vertices,i).applyMatrix4(matrix).applyMatrix4(view);
      bounds.expandByPoint(v);
      return v;
    });
    return {points,index:geometry.index?.array,tint:previewTint[material.name]};
  });
  const centre=bounds.getCenter(new Vector3()),size=bounds.getSize(new Vector3());
  const scale=Math.min((w-52)/size.x,(h-28)/size.y);
  const depth=new Float32Array(w*h).fill(-Infinity),rgb=Buffer.alloc(w*h*3);
  for(let i=0;i<w*h;i++)rgb.writeUIntBE(0x27383c,3*i,3);
  const ab=new Vector3(),ac=new Vector3(),n=new Vector3();
  for(const {points,index,tint} of pieces){
    for(const p of points){
      p.sub(centre).multiplyScalar(scale);
      p.set(p.x+w/2,h/2-p.y,p.z);
    }
    for(let i=0;i<(index?.length??points.length);i+=3){
      const a=points[index?.[i]??i],b=points[index?.[i+1]??i+1],c=points[index?.[i+2]??i+2];
      n.crossVectors(ab.subVectors(b,a),ac.subVectors(c,a));
      if(n.z>=-1e-6)continue;
      const area=n.z;
      n.normalize();n.x*=-1;n.z*=-1;
      const light=.73+.62*Math.max(0,n.dot(sun));
      const color=[16,8,0].map(k=>Math.min(255,Math.round(((tint>>k)&255)*light+7)));
      for(let y=Math.ceil(Math.min(a.y,b.y,c.y));y<=Math.max(a.y,b.y,c.y);y++){
        for(let x=Math.ceil(Math.min(a.x,b.x,c.x));x<=Math.max(a.x,b.x,c.x);x++){
          const u=((x-a.x)*ac.y-(y-a.y)*ac.x)/area,v=((y-a.y)*ab.x-(x-a.x)*ab.y)/area;
          if(u<0||v<0||u+v>1)continue;
          const z=a.z+u*ab.z+v*ac.z,k=y*w+x;
          if(z<=depth[k])continue;
          depth[k]=z;
          rgb.set(color,3*k);
        }
      }
    }
  }
  return rgb;
}

export function modelCards(){
  const models=Object.entries(furnitureModels),parts=new Parts();
  const width=columns*w,height=Math.ceil(models.length/columns)*h,stride=1+3*width;
  const image=Buffer.alloc(height*stride);
  for(const [i,[name,make]] of models.entries()){
    parts.draw(make());
    const rgb=card(parts,name);
    const offset=1+(i%columns)*w*3+Math.floor(i/columns)*h*stride;
    for(let y=0;y<h;y++)rgb.copy(image,offset+y*stride,y*w*3,(y+1)*w*3);
  }
  parts.dispose();
  return Buffer.concat([Buffer.from("89504e470d0a1a0a","hex"),
    chunk("IHDR",Buffer.concat([word(width),word(height),Buffer.from([8,2,0,0,0])])),
    chunk("IDAT",deflateSync(image)),chunk("IEND",Buffer.alloc(0))]);
}
