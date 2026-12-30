import {Euler,Matrix4} from "three";
import {OBB} from "three/examples/jsm/math/OBB.js";
import type {Page,Answer} from "./workshop.js";
import type {Author,Content} from "./workshop-names.js";
import {CHANGED} from "./landing.js";
import {studio} from "./voxel/studio.js";
import {clearVans,readVans,vanPose,vanRoad,vanFit,writeVan,type Van,type VanRoad} from "./van-placement.js";

// Match root yaw followed by the chassis' local pitch and roll. Rotate
// the center about the wheel plane as well as the axes of the body.
// Include the hanging door on the right (x = 1112 mm) without charging
// for a second door on the left. Mirrors have the same give as in plan.
function body(v:Van,fit:VanRoad){
  const box=new OBB();
  box.center.set(30,1175,-15);
  box.halfSize.set(1090,1175,2375);
  const pose=new Matrix4().makeRotationFromEuler(
    new Euler(fit?.pitch??0,v.yaw*Math.PI/180,fit?.roll??0,"YXZ"));
  box.rotation.setFromMatrix4(pose);
  box.center.applyMatrix4(pose.setPosition(v.x,v.y,v.z));
  return box;
}

function ground(page:Page,x:number,z:number,yaw:number,others:Van[],skip:number):Van{
  const v={x:Math.round(x*1000),z:Math.round(z*1000),yaw};
  const sample=(u:number,w:number)=>1000*page.ground(u/1000,w/1000);
  const road=vanRoad(v,sample);
  if(!road)throw Error("Put all four wheels on the ground.");
  if(!road.fits)throw Error("Choose flatter ground for the van.");
  const placed={...v,y:road.y};
  if(others.length){
    const candidate=body(placed,road);
    for(const [i,other] of others.entries()){
      if(i===skip)continue;
      const fit=vanFit(other,vanRoad(other,sample));
      if(candidate.intersectsOBB(body(other,fit)))throw Error("Leave more space between vans.");
    }
  }
  return placed;
}

/** Where a van would stand, or why it can't: all four wheels on the ground, clear of the others and of the person. */
export function parked(page:Page,x:number,z:number,yaw:number,vans:readonly Van[],skip:number):Van{
  const v=ground(page,x,z,((Math.round(yaw)%360)+360)%360,[...vans],skip),person=page.standing?.();
  if(person&&!clearVans([v],person.x,v.y/1000,person.z,1.7))throw Error("Leave yourself room to stand.");
  return v;
}

export const vanChanged="The world changed. Select the van again.";

export async function editVan(page:Page,input:Content,by?:Author):Promise<Answer>{
  if(!writeVan)return {ok:false,error:"This Forge can only show vans."};
  const busy=page.busy();
  if(busy)return {ok:false,busy:true,error:busy};
  try{
    const r=page.recipe(),s={...(r.studio??studio())},vans=[...(s.vans??[])];
    const action=input.do,index=Number(input.number??vans.length)-1,old=vans[index];
    if(action!=="place"&&!old)throw Error("Select a van first.");
    if(action==="remove")vans.splice(index,1);
    else{
      if(action==="place"&&vans.length>=3)throw Error("A world can have up to three vans.");
      const move=action==="place"||action==="move";
      if(move&&(!Number.isFinite(input.x)||!Number.isFinite(input.z)))throw Error("Choose a spot with x and z in meters.");
      if(action==="turn"&&!Number.isFinite(input.yaw))throw Error("Choose a direction in degrees.");
      const v=parked(page,move?Number(input.x):old.x/1000,move?Number(input.z):old.z/1000,Number(input.yaw??(action==="place"?0:old.yaw)),vans,action==="place"?-1:index);
      if(action==="place")vans.push(v);else vans[index]=v;
    }
    if(vans.length)s.vans=readVans(vans,r.boundsMm[3],r.boundsMm[1],r.boundsMm[4]);
    else delete s.vans;
    // Compare the saved millimeters and degrees, after snapping and grounding.
    // Taking an identical layout would discard the person's Redo branch.
    const v=vans[index];
    const same=(action==="move"||action==="turn") && old.x===v.x && old.y===v.y && old.z===v.z && old.yaw===v.yaw;
    const changed=()=>page.recipe()===r?undefined:vanChanged;
    const refused=!same&&page.check?.(s);
    if(refused){
      const why=await refused;
      if(why)return {ok:false,error:why};
      if(changed())return {ok:false,error:vanChanged};
    }
    const why=input.try||same?undefined:await page.take(s,by,changed);
    // Workshop normally retries CHANGED. An index may now name another van.
    if(why)return {ok:false,error:why===CHANGED?vanChanged:why};
    return {ok:true,try:!!input.try,vans:vans.map(vanPose)};
  }catch(e){return {ok:false,error:e instanceof Error?e.message:"Couldn’t place the van."};}
}
