// One file per worker. The page owns all three complete backing buffers
// after transfer, including the copies needed to restore a lost context.
import {gather,readPlace,type PlaceFile} from "./place-file.js";

export type PlaceRequest={data:Uint8Array;rooms:2|4};
export type PlaceReply={file:PlaceFile}|{error:string};

self.onmessage=async ({data:{data,rooms}}:MessageEvent<PlaceRequest>)=>{
  try{
    const file=gather(await readPlace(data,rooms));
    self.postMessage({file} satisfies PlaceReply,{transfer:[file.walls.buffer,file.furniture.buffer,file.air.buffer]});
  }catch(e){
    self.postMessage({error:e instanceof Error?e.message:"The room's light could not be opened."} satisfies PlaceReply);
  }
};
