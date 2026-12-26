import * as T from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import type { Result, Request } from "./tree-worker.js";
import { download } from "./tree-files.js";
declare const __treeVersion:string;

// Local file export is user initiated. Don't pin or mutate the scene's current
// LOD, which might be a temporary proxy or a small distant card.
async function generate(job:Request){
  const worker=new Worker(new URL("./tree-worker.js?v="+__treeVersion,document.baseURI),{type:"module"});
  let timer=0;
  try{
    return await new Promise<Result>((resolve,reject)=>{
      const failed=()=>reject(Error("Unable to grow this design for export."));
      timer=window.setTimeout(failed,30000);
      worker.onerror=failed;
      worker.onmessage=({data})=>data.result?resolve(data.result):failed();
      worker.postMessage(job);
    });
  }finally{clearTimeout(timer);worker.terminate();}
}

export async function exportPlant(job:Request,format:"glb"|"png"){
  const {atlas,shape,card}=await generate(job);
  if(format==="png"){
    const {width,height,data}=card;
    const canvas=document.createElement("canvas");
    canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext("2d")!,pic=ctx.createImageData(width,height);
    const c=new T.Color();
    const srgb=Uint8Array.from({length:256},(_,i)=>Math.round(c.setRGB(i/255,0,0).convertLinearToSRGB().r*255));
    for(let y=0;y<height;y++)for(let x=0;x<width*4;x++){
      const v=data[(height-1-y)*width*4+x];
      pic.data[y*width*4+x]=x%4===3?v:srgb[v];
    }
    ctx.putImageData(pic,0,0);
    const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve));
    if(!blob)throw Error("Could not make the sprite sheet.");
    return download(job.key+".png",blob);
  }
  const geo=new T.BufferGeometry(),map=new T.DataTexture(atlas,128,256);
  map.colorSpace=T.SRGBColorSpace;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  const mat=new T.MeshStandardMaterial({map,vertexColors:true,side:T.DoubleSide,alphaTest:.4});
  try{
    geo.setIndex(new T.BufferAttribute(shape.index,1));
    geo.setAttribute("position",new T.BufferAttribute(shape.position,3));
    geo.setAttribute("color",new T.BufferAttribute(shape.color,3));
    geo.setAttribute("uv",new T.BufferAttribute(shape.uv,2));
    geo.computeVertexNormals();
    const mesh=new T.Mesh(geo,mat);
    mesh.name=job.key;
    mesh.rotation.y=(job.form?.yaw??0)*Math.PI/180;
    const bytes=await new GLTFExporter().parseAsync(mesh,{binary:true});
    if(!(bytes instanceof ArrayBuffer))throw Error("Could not export this mesh.");
    download(job.key+".glb",new Blob([bytes],{type:"model/gltf-binary"}));
  }finally{geo.dispose();map.dispose();mat.dispose();}
}
