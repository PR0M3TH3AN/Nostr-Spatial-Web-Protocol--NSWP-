import type { Forge } from "./forge.js";
import type { Answer } from "./workshop.js";
import type { Author, Content } from "./workshop-names.js";
import { writingModels } from "./library-switch.js";
import { editMine, mineCard } from "./mine-cards.js";
import { myModels, snapshot } from "./my-models.js";
import { cleanName } from "./studio-names.js";
import { decodeDraft } from "./studio-model.js";
import { putModel } from "./studio-assets.js";
import { layout, studio } from "./voxel/studio.js";
import { noRoom } from "./library-models.js";

export async function modelCommand(f:Forge, command:string,i:Content,by?:Author):Promise<Answer>{
  const page=f.workshopPage(),shelf=myModels(),session=f.gameSession;
  const stop=()=>session!==f.gameSession||!shelf.current?"The world or account changed.":page.busy();
  if(!writingModels||page.rehearsing?.()||f.team?.active||f.playing)throw Error("Open your own world first.");
  await shelf.open();
  if(command==="my_models")await shelf.refresh();
  if(stop())return {ok:false,error:stop()};
  const r=page.recipe(),s=r.studio??studio(),half=r.boundsMm[3];
  if(command==="my_models")return {ok:true,status:shelf.message,models:shelf.cards.map(m=>{
    const c=mineCard(m,s.models,half);
    return {model:m.rev,name:m.name,size:c.size,fit:c.why??"Fits"};
  })};
  if(command==="add_model"){
    const name=cleanName(i.name);
    if(!name)throw Error("Give the model a name first.");
    const parts=(i.parts as Content[]).map((p,j)=>({id:j+1,name:p.shape,yaw:0,...p}));
    const card=snapshot(decodeDraft(JSON.stringify({version:1,next:parts.length+1,parts})),name);
    if(!i.try)await editMine(f,shelf,undefined,card);
    return {ok:true,name,model:i.try?undefined:card.rev};
  }
  const card=shelf.cards.find(c=>c.rev===i.model);
  if(!card)throw Error("List Mine again. This model changed or was removed.");
  const x=Math.round(Number(i.x)*1000),z=Math.round(Number(i.z)*1000);
  const full=noRoom(s.models,card.model,half,{x,z});
  if(full)throw Error(full);
  const y=Math.round(page.ground(x/1000,z/1000)*1000),yaw=((Math.round(-Number(i.turn??0))%360)+360)%360;
  const models=putModel(s.models,structuredClone(card.model),{x,y,z,yaw,scale:100});
  const next=layout({...s,models},half,r.boundsMm[4]>24000);
  const reason=await page.check?.(next);
  if(reason)return {ok:false,error:reason};
  const stale=()=>stop()??(page.recipe().studio!==r.studio||!shelf.cards.some(c=>c.rev===card.rev)?"The world or model changed. Try again.":undefined);
  const error=stale()??(i.try?undefined:await page.take(next,by,stale));
  return error?{ok:false,error}:{ok:true,model:card.rev,name:card.name};
}
