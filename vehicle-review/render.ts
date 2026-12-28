// Run from the root. Reuses the sheet in memory for all requested views.
// Do not leave the executable or intermediate buffers in the tree.
import {writeFileSync,openSync,closeSync,unlinkSync} from "node:fs";
import {spawnSync} from "node:child_process";
import * as T from "three";
import {cabPanes,glazing,sorted,windscreen,glassChoices} from "../sites/forge/src/vehicle-glass.js";
import {yard} from "../sites/forge/src/vehicle-yard.js";
import {survey} from "../sites/forge/src/vehicle-recipe.js";
import {abandoned} from "../sites/forge/src/vehicle-wear.js";
import {unwrap,form,bake} from "../sites/forge/src/vehicle-sheet.js";
import {half,windowStudy} from "../sites/forge/src/vehicle-tools.js";
import {views} from "../sites/forge/src/vehicle-views.js";
import {vertex,fragment} from "../sites/forge/src/vehicle-shader.js";
import type {BufferSet} from "../sites/forge/src/vehicle-skin.js";
const w=1600,h=1100,lot=yard(),tiles=unwrap(survey(),2048);
let maps:Uint8Array[]|undefined;
const dir="vehicle-review/",input=dir+".input-"+process.pid,exe=dir+".draw-"+process.pid;
function run(program:string,args:string[],options={}){
 const result=spawnSync(program,args,{timeout:18000,maxBuffer:w*h*5,...options});
 if(result.status!==0)throw Error(String(result.error??result.signal??result.status)+" "+result.stderr.toString().slice(0,1000));
 return result.stdout;
}
function picture(label:string){
 const [name,view="front",hour="0",look="Cracked"]=label.split(":");
 const [pos,target,fov]=views[view],cam=new T.PerspectiveCamera(fov??31,w/h,.015,220);
 cam.position.set(...pos);cam.lookAt(...target);cam.updateMatrixWorld();
 const building=view==="inn"||view==="cabin"?windowStudy(view==="inn"):undefined;
 const tier=view==="30m"?2:view==="10m"?1:0;
 const parts:Buffer[]=[];
 function number(i:number){const b=Buffer.alloc(4);b.writeInt32LE(i);parts.push(b);}
 function data(x:string|ArrayBufferView){
   const b=typeof x==="string"?Buffer.from(x):Buffer.from(x.buffer,x.byteOffset,x.byteLength);
   number(b.length);parts.push(b);
 }
 number(w);number(h);
 for(const code of [vertex,fragment])data("#version 300 es\n"+code);
 const clay=look==="Clay";
 number(+clay);number(+hour);
 for(const m of [cam.matrixWorldInverse,cam.projectionMatrix,new T.Matrix4(),cam.position])data(new Float32Array(m.toArray()));
 function mesh(stage:number,g:BufferSet,textures:Uint8Array[]=[]){
   number(stage);number(textures.length?Math.sqrt(textures[0].length/4):0);
   textures.forEach(data);[g.p,g.n,g.uv,g.index].forEach(data);
 }
 number(clay?1:building||tier===2?5:6);
 if(!clay){
   mesh(4,lot.sky);mesh(5,lot.trees);mesh(2,lot.ground);
   if(!building)mesh(3,lot.grass);
 }
 if(building)mesh(6,building.shell);
 else{
   if(!clay&&!maps)maps=bake(tiles,2048,abandoned).maps;
   mesh(0,form(tiles,2048,tier),clay?[]:tier?maps!.map(half):maps);
 }
 if(!clay&&tier!==2){
   const glass=glazing(building?[building.pane]:cabPanes(),{...windscreen,wiper:!building,
     look:glassChoices.find(x=>x===look)??"Cracked"});
   const order=glass.geo.index.slice();sorted(glass,cam.position.toArray(),order);
   mesh(1,{...glass.geo,index:order},[glass.map,glass.map,glass.map]);
 }
 writeFileSync(input,Buffer.concat(parts));
 const fd=openSync(input,"r");
 let raw;
 try{
   raw=run(exe,[],{stdio:[fd,"pipe","pipe"],env:{...process.env,EGL_PLATFORM:"surfaceless",LIBGL_ALWAYS_SOFTWARE:"true",
     ASAN_OPTIONS:"detect_leaks=0",LP_NUM_THREADS:"1",MESA_SHADER_CACHE_DISABLE:"true"}});
 }finally{closeSync(fd);unlinkSync(input);}
 run("python3",["-c",`import sys
from PIL import Image
Image.frombytes('RGBA',(${w},${h}),sys.stdin.buffer.read(${w*h*4})).convert('RGB').transpose(Image.Transpose.FLIP_TOP_BOTTOM).resize((${w/2},${h/2}),Image.Resampling.LANCZOS).save(sys.argv[1],quality=95)`,dir+name+".jpg"],{input:raw});
 console.log(name);
}
run("gcc",["-g","-fsanitize=address",dir+"draw.c","-o",exe,"-lEGL","-lGLESv2"]);
try{for(const label of process.argv.slice(2))picture(label);}
finally{unlinkSync(exe);}
