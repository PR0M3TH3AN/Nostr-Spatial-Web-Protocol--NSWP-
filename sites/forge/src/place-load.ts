import {quality} from "./quality-trials.js";
import {gather,readPlace,type PlaceFile} from "./place-file.js";
import type {PlaceRequest,PlaceReply} from "./place-worker.js";

declare const __placeVersion:string;

// One worker owns at most one mood. The daytime pair may download together,
// but its room inflaters and atlas scratch allocations never overlap.
let previous=Promise.resolve();
const spawn=()=>new Worker(new URL("./place-worker.js?v="+__placeVersion,document.baseURI),{type:"module"});

function fromWorker(worker:Worker,data:Uint8Array,rooms:2|4){
  return new Promise<PlaceReply>((resolve,reject)=>{
    const failed=()=>reject(Error("Lighting worker unavailable."));
    const timer=setTimeout(failed,30000);
    worker.onerror=e=>{e.preventDefault();clearTimeout(timer);failed();};
    worker.onmessageerror=()=>{clearTimeout(timer);failed();};
    worker.onmessage=({data}:MessageEvent<PlaceReply>)=>{clearTimeout(timer);resolve(data);};
    try{worker.postMessage({data,rooms} satisfies PlaceRequest,[data.buffer]);}
    catch(e){clearTimeout(timer);reject(e);}
  });
}

async function prepare(source:Blob,mood:string,rooms:2|4,create:()=>Worker){
  let worker:Worker|undefined,reply:PlaceReply|undefined;
  try{
    worker=create();
    reply=await fromWorker(worker,new Uint8Array(await source.arrayBuffer()),rooms);
  }catch{
    // A blocked module, a lost worker or a failed transfer never triggers
    // a second download. The compressed Blob survives a detached input.
  }finally{worker?.terminate();}
  // Invalid file contents are terminal. Repeating that decode on the page
  // would only repeat the same failure in a more expensive place.
  if(reply && "error" in reply)throw Error(reply.error);
  const file=reply?.file??gather(await readPlace(new Uint8Array(await source.arrayBuffer()),rooms));
  if(file.book.mood!==mood)throw Error("This lighting is for a different mood.");
  for(const name of ["walls","furniture","air"] as const){
    const size=file.book[name];
    if(!size || size.length!==3 || !size.every(n=>Number.isSafeInteger(n) && n>0) ||
      !(file[name] instanceof Uint8Array) || file[name].byteLength!==4*size[0]*size[1]*size[2])
      throw Error("Incomplete lighting atlas.");
  }
  return file;
}

export function preparePlace(source:Blob,mood:string,rooms:2|4,create=spawn):Promise<PlaceFile>{
  const ready=previous.then(()=>prepare(source,mood,rooms,create));
  previous=ready.then(()=>{},()=>{});
  return ready;
}

// Gets a place's finished light from the site. Existing source and revision
// checks still run at the caller, before the synchronous mood installation.
export async function loadPlace(place: string, mood: string): Promise<PlaceFile> {
  const answer = await fetch(`/places/${place}-${mood}.light`, { mode: "same-origin", credentials: "omit", redirect: "error" });
  if (!answer.ok) throw Error("The room's light could not be opened.");
  if(quality.stream)return preparePlace(await answer.blob(),mood,quality.stream===1?4:2);
  return gather(await readPlace(new Uint8Array(await answer.arrayBuffer())));
}
