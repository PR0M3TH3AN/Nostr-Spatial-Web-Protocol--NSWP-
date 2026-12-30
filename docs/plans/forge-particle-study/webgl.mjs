import fs from "fs"; import {spawn,execFileSync} from "child_process"; import path from "path"; import os from "os";
const here=import.meta.dirname;
const C=JSON.parse(fs.readFileSync(here+"/consts.json","utf8")),S=JSON.parse(fs.readFileSync(here+"/sigs.json","utf8"));
export function open(width,height){
  const dir=fs.mkdtempSync(os.tmpdir()+"/gl-");execFileSync("mkfifo",[dir+"/a",dir+"/b"]);
  const child=spawn("xvfb-run",["-a","python3",here+"/server.py",dir+"/a",dir+"/b",String(width),String(height)],{stdio:["ignore","inherit","inherit"]});
  const w=fs.openSync(dir+"/a","w"),r=fs.openSync(dir+"/b","r");
  let left=Buffer.alloc(0);
  const more=()=>{const b=Buffer.alloc(1<<20),n=fs.readSync(r,b);if(!n)throw Error("GL gone");left=Buffer.concat([left,b.subarray(0,n)]);};
  const write=b=>{for(let o=0;o<b.length;)o+=fs.writeSync(w,b,o);};
  function call(name,args,want){
    const blobs=[],flat=args.map(a=>{if(ArrayBuffer.isView(a)){blobs.push(Buffer.from(a.buffer,a.byteOffset,a.byteLength));return {b:blobs.length-1};}if(a instanceof ArrayBuffer){blobs.push(Buffer.from(a));return {b:blobs.length-1};}return a&&typeof a==="object"&&"id" in a?a.id:a;});
    write(Buffer.from(JSON.stringify([name,flat,blobs.map(b=>b.length),want])+"\n"));for(const b of blobs)if(b.length)write(b);
    if(!want)return;
    let i;while((i=left.indexOf(10))<0)more();
    const head=JSON.parse(left.subarray(0,i));left=left.subarray(i+1);
    if("n" in head){while(left.length<head.n)more();const out=Buffer.from(left.subarray(0,head.n));left=left.subarray(head.n);return out;}
    return head.r;
  }
  const num=a=>a===null||a===undefined?0:typeof a==="boolean"?Number(a):a;
  const gl={drawingBufferWidth:width,drawingBufferHeight:height,drawingBufferColorSpace:"srgb",canvas:{width,height}};
  Object.assign(gl,C);
  const kinds={Buffer:"Buffers",Texture:"Textures",Framebuffer:"Framebuffers",Renderbuffer:"Renderbuffers",VertexArray:"VertexArrays",Sampler:"Samplers",Query:"Queries"};
  for(const [k,n] of Object.entries(kinds)){gl["create"+k]=()=>({id:call("gen",[n],true)});gl["delete"+k]=o=>o&&call("delete",[n,o.id],false);}
  gl.createShader=t=>({id:call("createShader",[t],true)});gl.createProgram=()=>({id:call("createProgram",[],true)});
  S.createShader="unsigned(*)(unsigned)";
  for(const k of Object.keys(S))if(!gl[k])gl[k]=(...a)=>call(k,a.map(num),!S[k].startsWith("void"));
  const ints=(p,k=1)=>{const v=call("getint",[p,k],true);return k===1?v[0]:v;};
  const special={
    shaderSource:(s,t)=>call("shaderSource",[s.id,t]),
    getShaderParameter:(s,p)=>{const v=call("param",["GetShaderiv",s.id,p],true);return p===C.COMPILE_STATUS?!!v:v;},
    getProgramParameter:(s,p)=>{const v=call("param",["GetProgramiv",s.id,p],true);return p===C.LINK_STATUS?!!v:v;},
    getShaderInfoLog:s=>call("log",["GetShaderInfoLog",s.id],true),getProgramInfoLog:s=>call("log",["GetProgramInfoLog",s.id],true),
    getActiveUniform:(o,i)=>{const [name,size,type]=call("active",["GetActiveUniform",o.id,i],true);return {name,size,type};},
    getActiveAttrib:(o,i)=>{const [name,size,type]=call("active",["GetActiveAttrib",o.id,i],true);return {name,size,type};},
    getUniformLocation:(o,n)=>{const v=call("location",["GetUniformLocation",o.id,n],true);return v<0?null:{id:v};},
    getAttribLocation:(o,n)=>call("location",["GetAttribLocation",o.id,n],true),
    getUniformBlockIndex:(o,n)=>call("blockIndex",[o.id,n],true),
    bufferData:(t,d,u)=>call("bufferData",typeof d==="number"?[t,d,null,u]:[t,d.byteLength,d,u]),
    bufferSubData:(t,o,d,so=0,len)=>{if(d instanceof ArrayBuffer)d=new Uint8Array(d);call("bufferSubData",[t,o,len===undefined&&!so?d:d.subarray(so,len?so+len:undefined)]);},
    texImage2D:(...a)=>{if(a.length===6){const m=a[5];a=[a[0],a[1],a[2],m.width,m.height,0,a[3],a[4],m.data??null];}call("texImage2D",a.slice(0,9).map(x=>x??null).map(x=>x));},
    texSubImage2D:(...a)=>{if(a.length===7){const m=a[6];a=[a[0],a[1],a[2],a[3],m.width,m.height,a[4],a[5],m.data];}call("texSubImage2D",a.slice(0,9));},
    texImage3D:(...a)=>call("texImage3D",a.slice(0,10).map(x=>x??null)),texSubImage3D:(...a)=>call("texSubImage3D",a.slice(0,11).map(x=>x??null)),
    vertexAttribPointer:(i,s,t,n,st,o)=>call("pointer",[i,s,t,Number(n),st,o]),vertexAttribIPointer:(i,s,t,st,o)=>call("ipointer",[i,s,t,st,o]),
    drawElements:(...a)=>call("drawElements",a),drawElementsInstanced:(...a)=>call("drawElementsInstanced",a),
    drawBuffers:l=>call("drawBuffers",[[...l]]),
    pixelStorei:(p,v)=>{if(p<0x9000)call("pixelStorei",[p,num(v)]);},
    getParameter:p=>{
      if(p===C.VERSION)return "WebGL 2.0";if(p===C.SHADING_LANGUAGE_VERSION)return "WebGL GLSL ES 3.00";
      if([C.VENDOR,C.RENDERER].includes(p))return call("getstr",[p],true);
      if(p===C.SCISSOR_BOX||p===C.VIEWPORT)return new Int32Array(ints(p,4));
      return ints(p);},
    getExtension:n=>({EXT_color_buffer_float:{},OES_texture_float_linear:{},EXT_color_buffer_half_float:{},EXT_texture_filter_anisotropic:{MAX_TEXTURE_MAX_ANISOTROPY_EXT:0x84FF,TEXTURE_MAX_ANISOTROPY_EXT:0x84FE}}[n]??null),
    getSupportedExtensions:()=>["EXT_color_buffer_float","OES_texture_float_linear"],
    getContextAttributes:()=>({alpha:true,antialias:true,depth:true,stencil:false,premultipliedAlpha:true}),isContextLost:()=>false,
    getShaderPrecisionFormat:()=>({precision:23,rangeMin:127,rangeMax:127}),getError:()=>0,
    isTexture:()=>true,invalidateFramebuffer(){},readBuffer:v=>call("readBuffer",[v]),
    readPixels:(x,y,w,h,f,t,out)=>{const b=call("readPixels",[x,y,w,h,f,t,out.byteLength],true);new Uint8Array(out.buffer,out.byteOffset,out.byteLength).set(b);},
    bindAttribLocation:(o,i,n)=>call("bindAttribLocation",[o.id,i,n]),clearDepth:v=>call("clearDepthf",[v]),depthRange:(a,b)=>call("depthRangef",[a,b]),
    fenceSync:()=>null,clientWaitSync:()=>C.ALREADY_SIGNALED,deleteSync(){},
    finish(){call("sync",[],true);},
  };
  for(const t of ["1f","2f","3f","4f","1i","2i","3i","4i","1ui","2ui","3ui","4ui"])special["uniform"+t+"v"]=(l,v)=>{if(!l)return;const n=Number(t[0]),T=t.includes("f")?Float32Array:t.includes("u")?Uint32Array:Int32Array;const d=v instanceof T?v:new T(v);call("uniformv",["Uniform"+t+"v",l.id,d.length/n,d]);};
  for(const t of ["2","3","4","2x3","3x2","2x4","4x2","3x4","4x3"])special["uniformMatrix"+t+"fv"]=(l,tr,v)=>{if(!l)return;const [a,b]=t.split("x").map(Number),n=a*(b||a),d=v instanceof Float32Array?v:new Float32Array(v);call("uniformm",["UniformMatrix"+t+"fv",l.id,d.length/n,Number(tr),d]);};
  Object.assign(gl,special);
  gl.close=()=>{fs.closeSync(w);child.kill();fs.rmSync(dir,{recursive:true});};
  return gl;
}
export function canvasFor(gl){
  return {width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,style:{},addEventListener(){},removeEventListener(){},getContext:()=>gl,ownerDocument:undefined};
}
export function pixels(gl){
  const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,b=new Uint8Array(w*h*4);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,b);
  const o=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)o.set(b.subarray((h-1-y)*w*4,(h-y)*w*4),y*w*4);
  for(let i=3;i<o.length;i+=4)o[i]=255;return o;
}
