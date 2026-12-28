// Smoke test the actual bundled module in a single isolated Node worker.
import {Worker} from "node:worker_threads";
import {build} from "esbuild";
import {once} from "node:events";
const {outputFiles}=await build({entryPoints:["sites/forge/src/vehicle-worker.ts"],write:false,bundle:true,
 format:"esm",minify:true,target:"es2022",define:{__forgePreview:"false",__roomFittings:"true",__faceCuts:"true"}});
const source=`import {parentPort} from "node:worker_threads";
globalThis.self=globalThis;
self.postMessage=(data,options)=>parentPort.postMessage(data,options);
parentPort.on("message",data=>self.onmessage({data}));
`+outputFiles[0].text;
const worker=new Worker(new URL("data:text/javascript;base64,"+Buffer.from(source).toString("base64")));
try{
 for(const request of [{job:"site"},{job:"open",file:new Blob([JSON.stringify([["loft",1,8,[[0,0,0,50,40],[0,100,0,33,29]]]])])},{job:"age",wear:{seed:7207,rust:.78,dirt:.67,overgrown:.51}}]){
  const start=performance.now();
  worker.postMessage({id:1,request});
  const [{result:r,error}]=await once(worker,"message");
  if(error)throw Error(error);
  console.log(request.job,Math.round(performance.now()-start),"ms",Math.round(process.resourceUsage().maxRSS/1024),"MiB process peak");
  if(r.model){console.log(r.model.points.length,r.model.faces.length);continue;}
  if(r.lot){console.log(Object.values(r.lot).map(g=>g.index.length/3));continue;}
  console.log(r.dense,r.levels.map(t=>t.index.length/3),r.maps.map(t=>t.length),r.cards.length);
  for(const map of r.maps){
    const total=[0,0,0],lo=[255,255,255],hi=[0,0,0];let count=0;
    for(let k=0;k<map.length;k+=4)if(map[k]+map[k+1]+map[k+2]>0){
      count++;
      for(let c=0;c<3;c++){
        total[c]+=map[k+c];lo[c]=Math.min(lo[c],map[k+c]);hi[c]=Math.max(hi[c],map[k+c]);
      }
    }
    console.log({count,lo,hi,mean:total.map(t=>+(t/count).toFixed(2))});
  }
 }
}catch(e){console.error(String(e).slice(0,280));process.exitCode=1;}
finally{await worker.terminate();}
