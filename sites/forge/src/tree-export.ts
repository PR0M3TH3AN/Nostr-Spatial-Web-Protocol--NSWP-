import { plainLeaves } from "./leaf-size.js";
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
  const {atlas,shape,card,woodIndices,barkOffset}=await generate(job);
  if(format==="png"){
    const {width,height,data}=card;
    const canvas=document.createElement("canvas");
    canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext("2d")!,pic=ctx.createImageData(width,height);
    for(let y=0;y<height;y++)for(let x=0;x<width*4;x++){
      const v=data[(height-1-y)*width*4+x];
      pic.data[y*width*4+x]=v;
    }
    ctx.putImageData(pic,0,0);
    const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve));
    if(!blob)throw Error("Could not make the sprite sheet.");
    return download(job.key+".png",blob);
  }
  const geo=new T.BufferGeometry(),n=Math.sqrt(atlas.length/8);
  const mat=[0,1].map(i=>{
    const map=new T.DataTexture(atlas.subarray(i*4*n*n,(i+1)*4*n*n),n,n);
    if(!i)map.wrapS=map.wrapT=T.RepeatWrapping;
    map.colorSpace=T.SRGBColorSpace;
    map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
    return new T.MeshStandardMaterial({map,vertexColors:true,side:T.DoubleSide,alphaTest:.4});
  });
  // Another program can't repeat a part of a picture. It gets one twig on each quad.
  plainLeaves(shape.uv);
  for(let i=1;i<shape.uv.length;i+=2)shape.uv[i]=shape.uv[i]<0?-.001-shape.uv[i]:shape.uv[i]-barkOffset;
  if(woodIndices)geo.addGroup(0,woodIndices,0);
  if(woodIndices<shape.index.length)geo.addGroup(woodIndices,shape.index.length-woodIndices,1);
  try{
    geo.setIndex(new T.BufferAttribute(shape.index,1));
    geo.setAttribute("position",new T.BufferAttribute(shape.position,3));
    geo.setAttribute("color",new T.BufferAttribute(shape.color,3));
    geo.setAttribute("uv",new T.BufferAttribute(shape.uv,2));
    geo.setAttribute("normal",new T.BufferAttribute(shape.normal,3));
    const mesh=new T.Mesh(geo,mat);
    mesh.name=job.key;
    mesh.rotation.y=(job.form?.yaw??0)*Math.PI/180;
    const bytes=await new GLTFExporter().parseAsync(mesh,{binary:true});
    if(!(bytes instanceof ArrayBuffer))throw Error("Could not export this mesh.");
    download(job.key+".glb",new Blob([bytes],{type:"model/gltf-binary"}));
  }finally{geo.dispose();for(const m of mat){m.map?.dispose();m.dispose();}}
}
