import {Press,plain,type V,type BufferSet} from "./vehicle-skin.js";
import {triangles} from "./mesh/inspect.js";
import {type Mesh,add,sub,mul,length} from "./mesh/core.js";
import {architecture,isBox} from "./voxel/architecture.js";
import {type Block} from "./voxel/studio.js";
import {type Pane} from "./vehicle-glass.js";
import {unwrap,form,bake} from "./vehicle-sheet.js";
import {survey} from "./vehicle-recipe.js";
import {type Wear} from "./vehicle-wear.js";

// Millimetres, Studio's own point slots and faces. Preserve the source paint.
// A triangular island has one collapsed edge. Keep the source mesh immutable.
export function ownModel(mesh:Pick<Mesh,"points"|"faces">){
  if(mesh.faces.length>2048||mesh.points.length>8192)throw Error("Choose a smaller model.");
  const press=new Press();
  let area=0;
  const bounds=[Infinity,Infinity,Infinity],top=[-Infinity,-Infinity,-Infinity];
  for(const p of mesh.points)if(p)for(let i=0;i<3;i++){
    bounds[i]=Math.min(bounds[i],p[i]);top[i]=Math.max(top[i],p[i]);
  }
  const center:V=[(bounds[0]+top[0])/2,bounds[1],(bounds[2]+top[2])/2];
  for(const face of mesh.faces){
    if(!face)continue;
    if(face.v.length>64)throw Error("Split the largest face first.");
    for(const i of face.v){
      const p=mesh.points[i];
      if(!p||p.length!==3||p.some((x,i)=>!Number.isFinite(x)||Math.abs(x-center[i])>2820))throw Error("Choose a model under 2.82 m tall and 5.64 m across.");
    }
    for(const [i,j,k] of triangles(mesh as Mesh,face.v)){
      const a=sub(mesh.points[i]!,center),b=sub(mesh.points[j]!,center),c=sub(mesh.points[k]!,center);
      area+=length(sub(b,a))*length(sub(c,a));
      if(area>120e6||press.skins.length>=2048)throw Error("Select fewer faces.");
      // Fold the unused half onto the triangle so filtering at the
      // diagonal cannot collect colour from a neighbouring face.
      press.skin("paint"+face.color,plain,plain,(u,v)=>{
        const low=Math.min(u,v),high=Math.max(u,v);
        return add(a,add(mul(sub(b,a),high-low),mul(sub(c,a),low)));
      });
    }
  }
  if(!press.skins.length)throw Error("Choose a model.");
  return press.skins;
}
export type Model=Parameters<typeof ownModel>[0];

export function makeOld(wear:Wear,model?:Model,side=2048){
  const tiles=unwrap(model?ownModel(model):survey(),side);
  const levels=[0,1,2].map(i=>form(tiles,side,i));
  const result=bake(tiles,side,wear);
  return {...result,levels};
}

// Window cuts from the inn plan and the lighting trial cabin. Keep the actual
// builder's returns, reveals, floor and opposite wall in the inspection view.
export function windowStudy(inn:boolean){
  const width=inn?1450:3200,height=inn?1280:1500,sill=inn?1030:750;
  const offset=inn?2550:0,w=inn?8000:6000,d=inn?9000:5000;
  const block:Block={type:"room",x:-w/2-offset,y:0,z:inn?-d+100:-100,w,d,h:inn?3300:3000,
    thickness:200,finish:inn?"orange":"gray",door:"+Z",trim:inn||undefined,
    openings:[{wall:inn?"+Z":"-Z",width,height,sill,offset}]};
  const p=new Press();
  for(const a of architecture(block).filter(isBox)){
    const x=a.x+a.w/2,y=a.y+a.h/2,z=(inn?1:-1)*(a.z+a.d/2);
    for(const s of [-1,1])p.stamp("plaster",[x,y,z+s*a.d/2],[s*a.w,0,0],[0,a.h,0],0,s>0?a.d:0,plain);
  }
  for(const s of [-1,1]){
    p.stamp("wood",[s*width/2,sill+height/2,108],[71,0,0],[0,height+84,0],5,154,plain);
    p.stamp("wood",[0,sill+(s+1)*height/2,112],[width+114,0,0],[0,65,0],4,174,plain);
  }
  const shell=form(unwrap(p.skins,1024),1024,0);
  // Use UV as the finish selector in the untextured cutaway.
  let i=0;
  for(const skin of p.skins)for(let j=0;j<4;j++){
    shell.uv[i++]=skin.kind==="wood"?1:0;shell.uv[i++]=0;
  }
  const pane:Pane={origin:[-width/2000,sill/1000,0],right:[width/1000,0,0],up:[0,height/1000,0],thickness:.006};
  return {shell,pane};
}

// Beyond the last mesh, choose the nearest of eight small orthographic
// projections. Depth and alpha come from the same model, no scene capture.
export function cards({p,uv,index}:BufferSet,maps:Uint8Array[]){
  const side=128,scale=side/5.6;
  const sheet=Math.sqrt(maps[0].length/4);
  return Array.from({length:8},(_,i)=>{
    const angle=i*Math.PI/4,c=Math.cos(angle),s=Math.sin(angle);
    const depth=new Float32Array(side*side).fill(-Infinity),rgba=new Uint8Array(side*side*4);
    function point(i:number){
      const x=p[3*i],y=p[3*i+1],z=p[3*i+2];
      return [64+scale*(x*c-z*s),64+scale*(y-1.16),z*c+x*s,uv[2*i],uv[2*i+1]];
    }
    for(let j=0;j<index.length;j+=3){
      const a=point(index[j]),b=point(index[j+1]),d=point(index[j+2]);
      const u=b[0]-a[0],v=b[1]-a[1],r=d[0]-a[0],t=d[1]-a[1],det=u*t-v*r;
      if(Math.abs(det)<1e-7)continue;
      for(let y=Math.ceil(Math.min(a[1],b[1],d[1]));y<=Math.max(a[1],b[1],d[1]);y++)
        for(let x=Math.ceil(Math.min(a[0],b[0],d[0]));x<=Math.max(a[0],b[0],d[0]);x++){
          const l=((x-a[0])*t-(y-a[1])*r)/det,m=((y-a[1])*u-(x-a[0])*v)/det;
          if(l<0||m<0||l+m>1)continue;
          const value=(k:number)=>a[k]+l*(b[k]-a[k])+m*(d[k]-a[k]);
          const z=value(2),k=x+y*side;
          if(z<=depth[k])continue;
          depth[k]=z;
          const texel=4*(Math.floor(value(3)*sheet)+Math.floor(value(4)*sheet)*sheet);
          for(let h=0;h<3;h++)rgba[4*k+h]=maps[0][texel+h]*Math.sqrt(maps[2][texel+2]/255);
          rgba[4*k+3]=255;
        }
    }
    return rgba;
  });
}
export function half(src:Uint8Array){
  const n=Math.sqrt(src.length/4),dst=new Uint8Array(src.length/4);
  for(let y=0;y<n/2;y++)for(let x=0;x<n/2;x++)for(let c=0;c<4;c++){
    const i=8*(x+n*y)+c;
    dst[4*(x+n/2*y)+c]=(src[i]+src[i+4]+src[i+4*n]+src[i+4*n+4]+2)>>2;
  }
  return dst;
}
