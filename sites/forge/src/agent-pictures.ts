// Diagnostic views never move the player. In a draft we draw the proposed solids
// in software. After landing we can also photograph the authored world alone.
import * as T from "three";

const width=192,height=120;
export type View={name:string;eye:T.Vector3;aim:T.Vector3};
export type Capture={renderer:T.WebGLRenderer;group:T.Group;scene:T.Scene;exclude:T.Object3D[]};
export type Box={x:number;y:number;z:number;w:number;h:number;d:number;color:number;rise?:number};
const cameraFor=({eye,aim}:View)=>{
  const camera=new T.PerspectiveCamera(65,width/height,.045,150);
  camera.position.copy(eye);
  camera.lookAt(aim);
  camera.updateMatrixWorld();
  return camera;
};
export function judgePixels(rgb:Uint8Array) {
  let orange=0,dark=0;
  for(let i=0;i<rgb.length;i+=3){
    const r=rgb[i],g=rgb[i+1],b=rgb[i+2];
    if(r>115&&r>1.38*g&&g>1.26*b&&r-b>80)orange++;
    if(.21*r+.72*g+.07*b<45)dark++;
  }
  const pixels=rgb.length/3;
  return {orange:Math.round(100*orange/pixels),dark:Math.round(100*dark/pixels),
    tooOrange:orange>pixels*.28,tooDark:dark>pixels*.62};
}

// A small true-colour PNG. Use the platform compressor asynchronously, without
// depending on a canvas or borrowing the visitor's screen.
const table=new Uint32Array(256);
for(let i=0;i<256;i++){
  let v=i;
  for(let j=0;j<8;j++)v=(v>>>1)^(v&1?0xedb88320:0);
  table[i]=v;
}
async function png(rgb:Uint8Array){
  const bytes:number[]=[137,80,78,71,13,10,26,10];
  const put=(n:number)=>bytes.push(n>>>24,n>>>16&255,n>>>8&255,n&255);
  function chunk(id:string,data:Uint8Array){
    put(data.length);
    let crc=-1;
    for(const v of [new TextEncoder().encode(id),data])for(const b of v){
      bytes.push(b);
      crc=(crc>>>8)^table[(crc^b)&255];
    }
    put(~crc);
  }
  chunk("IHDR",new Uint8Array([0,0,0,width,0,0,0,height,8,2,0,0,0]));
  const raw=new Uint8Array(rgb.length+height);
  for(let j=0;j<height;j++)raw.set(rgb.subarray(j*width*3,(j+1)*width*3),1+j*(width*3+1));
  const stream=new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate"));
  chunk("IDAT",new Uint8Array(await new Response(stream).arrayBuffer()));
  chunk("IEND",new Uint8Array());
  let str="";
  for(let i=0;i<bytes.length;i+=4096)str+=String.fromCharCode(...bytes.slice(i,i+4096));
  return "data:image/png;base64,"+btoa(str);
}

async function photograph(c:Capture,view:View){
  const {renderer:r,group,scene:source}=c;
  const scene=new T.Scene();
  const camera=cameraFor({...view,eye:group.localToWorld(view.eye.clone()),aim:group.localToWorld(view.aim.clone())});
  scene.fog=source.fog;
  scene.environment=source.environment;
  scene.background=source.background instanceof T.Color?source.background:new T.Color(0x829eb6);
  scene.children.push(group);
  const sky=source.getObjectByName("forge-daylight");
  if(sky&&!group.getObjectById(sky.id))scene.children.push(sky);
  const target=new T.WebGLRenderTarget(width,height,{colorSpace:T.SRGBColorSpace});
  const previous=r.getRenderTarget(),face=r.getActiveCubeFace(),level=r.getActiveMipmapLevel();
  const clear=r.autoClear,xr=r.xr.enabled,hidden=c.exclude.filter(o=>o.visible);
  const rgba=new Uint8Array(width*height*4);
  try{
    try{
      for(const o of hidden)o.visible=false;
      r.xr.enabled=false;
      r.autoClear=true;
      r.setRenderTarget(target);
      r.render(scene,camera);
    }finally{
      r.setRenderTarget(previous,face,level);
      r.autoClear=clear;
      r.xr.enabled=xr;
      for(const o of hidden)o.visible=true;
    }
    await r.readRenderTargetPixelsAsync(target,0,0,width,height,rgba);
    const rgb=new Uint8Array(width*height*3);
    for(let j=0;j<height;j++)for(let i=0;i<width;i++){
      const k=4*((height-1-j)*width+i),n=3*(j*width+i);
      rgb[n]=rgba[k];rgb[n+1]=rgba[k+1];rgb[n+2]=rgba[k+2];
    }
    return rgb;
  }finally{target.dispose();}
}

// Clip each face against the near plane and scan horizontal spans with reciprocal depth.
// Coordinates in the recipe are millimetres. Colour is an estimate per face.
async function sketch(view:View,boxes:Box[],pause:()=>Promise<void>,ambient:number){
  const depth=new Float32Array(width*height),rgb=new Uint8Array(depth.length*3);
  const cam=cameraFor(view),f=height*.5*cam.projectionMatrix.elements[5];
  for(let i=0;i<depth.length;i++){
    const l=(i<depth.length*.52?170:92)*ambient;
    rgb[i*3]=l*.86; rgb[i*3+1]=l; rgb[i*3+2]=l*.94;
  }
  function paint(points:T.Vector3[],color:number,light:number){
    const path:T.Vector3[]=[];
    let prev=points[3];
    for(const v of points){
      if((v.z<-.045)!==(prev.z<-.045))path.push(prev.clone().lerp(v,(-.045-prev.z)/(v.z-prev.z)));
      if(v.z<-.045)path.push(v.clone());
      prev=v;
    }
    if(path.length<3)return;
    let low=height,high=0;
    for(const p of path){
      p.z=-1/p.z;p.x=width/2+p.x*f*p.z;p.y=height/2-p.y*f*p.z;
      low=Math.min(low,p.y);high=Math.max(high,p.y);
    }
    for(let j=Math.max(0,Math.ceil(low));j<Math.min(height,high);j++){
      let left=Infinity,right=-Infinity,l=0,r=0,a=path.at(-1)!;
      for(const b of path){
        if((a.y>j)!==(b.y>j)){
          const t=(j-a.y)/(b.y-a.y),x=a.x+t*(b.x-a.x),z=a.z+t*(b.z-a.z);
          if(x<left){left=x;l=z;}if(x>right){right=x;r=z;}
        }
        a=b;
      }
      for(let i=Math.max(0,Math.ceil(left));i<Math.min(width,right);i++){
        const k=j*width+i,z=l+(r-l)*(i-left)/(right-left);
        if(z<depth[k])continue;
        depth[k]=z;
        rgb[k*3]=(color>>16)*light;rgb[k*3+1]=(color>>8&255)*light;rgb[k*3+2]=(color&255)*light;
      }
    }
  }
  let start=performance.now();
  for(const b of boxes){
    const p=Array.from({length:8},(_,i)=>new T.Vector3((b.x+(i&1?b.w:0))*.001,
      (b.y+(i&2?b.h:0)+(b.rise&&((i&1)!==0)===(b.rise>0)?Math.abs(b.rise):0))*.001,
      (b.z+(i&4?b.d:0))*.001).applyMatrix4(cam.matrixWorldInverse));
    for(const [k,face] of [[0,1,3,2],[4,5,7,6],[0,4,6,2],[1,5,7,3],[0,1,5,4],[2,3,7,6]].entries())
      paint(face.map(i=>p[i]),b.color,k<2?.92:k<4?.79:k===4?.65:1);
    if(performance.now()-start>1.2){await pause();start=performance.now();}
  }
  return rgb;
}
export async function pictures(views:View[],boxes:Box[],pause:()=>Promise<void>,ambient:number,capture?:Capture){
  const out=[];
  for(const view of views){
    await pause();
    const rgb=capture?await photograph(capture,view):await sketch(view,boxes,pause,ambient);
    await pause();
    out.push({name:view.name,eye:view.eye.toArray(),aim:view.aim.toArray(),...judgePixels(rgb),png:await png(rgb)});
  }
  return out;
}
