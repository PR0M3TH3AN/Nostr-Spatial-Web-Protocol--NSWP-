import {MeshDesk} from "./mesh/edit.js";
import {evaluate} from "./mesh/modifiers.js";
import {makeOld,windowStudy,half,cards,type Model} from "./vehicle-tools.js";
import {glazing,type Glass,type Pane} from "./vehicle-glass.js";
import {yard} from "./vehicle-yard.js";
import {type Wear} from "./vehicle-wear.js";

export type Request=
 |{job:"age",wear:Wear,model?:Model}
 |{job:"glass",panes:Pane[],glass:Glass}
 |{job:"open",file:Blob}
 |{job:"site"};
async function run(request:Request){
  if(request.job==="open"){
    if(request.file.size>262144)throw Error("Choose a model script under 256 KB.");
    const commands=JSON.parse(await request.file.text());
    if(!Array.isArray(commands)||commands.length>1024)throw Error("Choose a Studio model script.");
    const {points,faces}=evaluate(new MeshDesk().preview(commands));
    if(points.length>8192||faces.length>2048)throw Error("Choose a smaller model.");
    return {model:{points,faces}};
  }
  if(request.job==="site")return {lot:yard(),inn:windowStudy(true),cabin:windowStudy(false)};
  if(request.job==="glass")return glazing(request.panes,request.glass);
  const result=makeOld(request.wear,request.model);
  return {...result,middle:result.maps.map(half),cards:request.model?[]:cards(result.levels[1],result.maps)};
}
export type Reply=Awaited<ReturnType<typeof run>>;
self.onmessage=async ({data:{id,request}}:MessageEvent<{id:number,request:Request}>)=>{
  try{
    const result=await run(request),transfer:Transferable[]=[];
    function collect(x:unknown){
      if(ArrayBuffer.isView(x))transfer.push(x.buffer as ArrayBuffer);
      else if(x&&typeof x==="object")Object.values(x).forEach(collect);
    }
    collect(result);
    self.postMessage({id,result},{transfer});
  }catch(e){self.postMessage({id,error:String(e)});}
};
