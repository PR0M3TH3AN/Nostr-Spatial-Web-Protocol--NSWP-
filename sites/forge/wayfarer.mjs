// Build-only. Run the inn conversation against a disposable, local page.
// The preview receives one ordinary checked recipe and no agent controls.
import {innPlan} from "../../trials/forge-ai-inn.mjs";
import {AgentLibrary} from "./src/agent-library.ts";
import {bartender} from "./src/agent-tavern.ts";
import {read,write} from "./src/workshop-records.ts";
import {Names} from "./src/workshop-names.ts";
import {studio} from "./src/voxel/studio.ts";
import {fieldReader} from "./src/voxel/field.ts";
import {validateClearance} from "./src/voxel/architecture.ts";
import {normalize} from "./src/voxel/recipe.ts";
import {checked} from "./src/library.ts";
import {lakeside} from "./src/lakeside.ts";
import {excavation} from "./src/floor-tools.ts";
import {roomFittings,faceCuts} from "./src/new-kinds.ts";
import {defaultEntrance} from "./src/entities.ts";
import {site,lighting} from "./src/fx-data.ts";
import {readDraft} from "./src/studio-model.ts";
import {putModel} from "./src/studio-assets.ts";
import {tavern} from "./src/furniture-tavern.ts";
import {village} from "./src/furniture-village.ts";

// Join a tabletop setting or a counter to its support. Remap the groups
// as well as the parts, so the bottle rack can still be selected as one.
function assembly(...sections){
  const model={version:1,next:1,parts:[]};
  for(const [make,x=0,y=0,z=0] of sections){
    const piece=make(),base=model.next-1,group=base+piece.next;
    model.next=group+1;
    if(piece.glaze)model.glaze=piece.glaze;
    for(const p of piece.parts)model.parts.push({...p,id:p.id+base,
      x:p.x+x,y:p.y+y,z:p.z+z,path:[group,...(p.path??[]).map(i=>base+i)]});
  }
  return readDraft(JSON.stringify(model)).model;
}

// Remove the wall bracket as a group when the lantern stands on a table.
function tableLantern(){
  const lantern=tavern.lantern(),bracket=lantern.parts.find(p=>p.name==="Wall plate").path[0];
  lantern.parts=lantern.parts.filter(p=>p.path[0]!==bracket);
  return lantern;
}

function grounds(){
  const source=lakeside(),{paint,atmosphere,marks,plants}=source.studio;
  const layout={...studio(),paint,marks,surface:"natural",atmosphere:{...atmosphere,minutes:1005,clouds:42},
    plants:plants.filter(p=>p.x< -6000||p.z< -6500||p.x>13000),
    entities:[{...defaultEntrance,x:0,z:15600,yaw:0}]};
  return normalize({...source,studio:layout});
}

async function plan(r){
  const {AgentWorkshop}=await import("./src/workshop.ts");
  const ground=fieldReader(r);
  let changed;
  const page={
    recipe:()=>r,ground:(x,z)=>ground.top(Math.round(x*1000),Math.round(z*1000))/1000,
    watch(fn){changed=fn;},busy(){},kept:()=>true,
    async take(s){r=checked(excavation(r,s)??{...r,studio:s});changed(r.studio,false);}
  };
  const workshop=new AgentWorkshop(page),agent=workshop.author({name:"Inn builder",kind:"agent"});
  const library=new AgentLibrary();
  await library.furnish(()=>{});
  const run=async(command,args)=>{
    if(command==="search")return library.search(r.studio,args);
    if(command==="inspect")return workshop.run(agent,"build",{...args,job:"inn",try:true});
    const result=await workshop.run(agent,command,args);
    if(command==="world")return {...result,firstPage:[...Object.keys(result),"inspect"],
      fittings:roomFittings.open,store:library.storeIds};
    return result;
  };
  const {steps}=await innPlan(run,0,0);
  const rooms=steps.filter(a=>a.kind==="room");
  const y=rooms[0].set.y;
  // The east snug keeps its doorway, but grows outwards for two flights.
  rooms[0].set.placed=[
    {kind:"shelf",on:"-Z",u:6.4,y:1.44,length:1.45},
    {kind:"lamp",on:"-Z",u:3.88,y:2.08}
  ];
  const east=rooms[1].set;
  Object.assign(east,{x:7.5,w:7,d:7.6,h:3,above:"+Z",below:"-Z",pitch:30});
  east.openings=east.openings.filter(p=>p.wall!=="+X");
  east.openings.push({wall:"-Z",w:2.1,h:1.45,offset:0,sill:.84});
  const build=steps.filter(({kind,set})=>{
    if(!kind||kind==="sign")return false;
    if(kind!=="floor")return true;
    if(set.y===y+6.5)set.y-=.04; // Sit the ridge on the native roof.
    // Replace the brush bar and the three posts of the former snug.
    return !(set.z>=-1.9&&set.z<=-1.4&&set.x>0 || set.z===2&&set.x>=4);
  });
  const box=(x,z,base,w,h,d,color="#533c2f")=>build.push({do:"place",kind:"floor",
    set:{x,z,y:y+base,w,h,d,color,finish:"gray",cladding:"none"}});
  const light=(x,z,height,power,range,color="#ffdeb1")=>build.push({do:"place",kind:"light",set:{x,z,y:y+height,power,range,color}});
  // Every lamp is as strong as it has to be in finished light, by eye beside the guard room: all of them count there, and the walls throw
  // light back. The taproom's own two and the one by its door first.
  const [first,second,door,...others]=steps.filter(({asset})=>asset==="light").map(({set})=>set);
  for(const [set,power] of [[first,8],[second,7],[door,8]])build.push({do:"place",kind:"light",set:{...set,power}});
  for(const set of others)build.push({do:"place",kind:"light",set});
  // Window bays and the guest room over the yard.
  // The posts start 1 cm under the room's own trim: undersides in one plane flicker.
  for(const z of [-3.8,3.8]){
    for(const x of [4.14,5.87,9.13,10.86])box(x,z,-.01,.16,6.01,.26);
    for(const height of [2.87,5.78])box(7.5,z,height,7.24,.2,.27);
  }
  for(const z of [-3.69,-1.5,1.5,3.69])box(11,z,-.01,.24,6.01,.18);
  // Guests’ ledgers kept on the back shelf beside Mara.
  for(const [x,h,color] of [[1.98,.34,"#754534"],[2.12,.29,"#345754"],[2.26,.35,"#995b3b"]])
    box(x,-4.16,1.467,.14,h,.21,color);
  box(2.72,-4.16,1.467,.38,.1,.22,"#573e31");
  box(2.75,-4.16,1.567,.38,.1,.22,"#805337");
  // Boarded shutters either side of the yard window. Keep the full opening.
  for(const x of [5.99,9.01])for(const a of [0,3.18]){
    box(x,3.99,a+1.03,.51,1.28,.11,"#41615a");
    for(const h of [1.24,1.98])box(x,4.06,a+h,.54,.1,.1,"#684632");
  }
  // The ceiling beams carry through into the cellar, clear of both flights.
  for(const x of [5.46,7.5,9.54]){
    box(x,0,5.96,.17,.2,7.22);
    box(x,.99,-.37,.19,.18,5.2);
  }
  for(const x of [4.32,10.68])box(x,3.42,-3,.22,2.77,.22);
  // Raised sleeping platform with low posts, headboard, linen and a folded blanket.
  const up=3.18;
  for(const x of [6.4,8.6])for(const z of [-3.38,-1.98])box(x,z,up,.13,.76,.13);
  box(7.5,-2.68,up+.22,2.24,.21,1.43);
  box(8.57,-2.68,up+.34,.12,.58,1.36);
  box(7.5,-2.68,up+.43,2.07,.16,1.33,"#d9c3a1");
  box(7.12,-2.68,up+.59,1.35,.1,1.39,"#44635b");
  box(8.21,-2.68,up+.59,.39,.14,1.02,"#fff2ce");
  box(9.22,-1.45,up,.61,.65,.54);
  // A striped runner beside the bed. Only 12 mm stands above the boards.
  box(7.36,-1,up-.09,2.6,.102,1.04,"#8f4538");
  for(const x of [6.23,8.49])box(x,-1,up-.085,.105,.102,1.05,"#ecbd7c");
  for(const h of [.12,.35])box(9.22,-1.17,up+h,.45,.14,.1,"#9d724f");
  // Sill and curtain rails at either end of the sleeping alcove.
  box(7.5,-3.52,up+.73,2.39,.11,.23);
  for(const x of [6.22,8.78])box(x,-3.49,up+.64,.19,1.84,.15,"#41615a");
  box(7.5,-3.51,up+2.43,2.91,.1,.1);
  light(9.22,-1.45,up+1.08,13,4.8);
  light(7.15,.1,1.45,13,5);
  light(2.17,2.08,1.28,7,3);
  light(7.55,.25,-1.1,15,5.8);
  light(0,.2,2.13,6,5.4);
  light(-2.24,-3.39,.79,13,3.8,"#ff9f54");
  light(-.8,5.15,2.1,13,4.5);
  // A worn path, threshold stones and the cart's standing.
  for(let i=0;i<8;i++)box(i%2?.06:-.04,6+i*1.05,-y-.094,1.53,.109,1.01,i%2?"#887863":"#7b705f");
  for(const [x,z,size] of [[-8.38,7,120],[-9,11,90],[-5,14,79],[11,7,110],[10,12,95],[13,14,109],[-9,-4,87]])
    build.push({do:"place",kind:"plant",set:{x,z,size,species:"pine"}});
  const trial=await run("inspect",{steps:build});
  if(!trial.ok)throw Error(trial.error+" at "+JSON.stringify(build[trial.step]));
  const answer=await run("build",{id:"inn-1",job:"inn",steps:build});
  if(!answer.ok)throw Error(answer.error);
  return {r,steps,y,page};
}

export async function wayfarer(){
  const prior=[roomFittings.open,faceCuts.open];
  roomFittings.open=faceCuts.open=true;
  try{
    const {r,steps,y,page}=await plan(grounds());
    const {Draft}=await import("./src/workshop.ts");
    const names=new Names();
    names.start(r.studio,names.author({kind:"agent",name:"Inn builder"}));
    let n=0;
    const d=new Draft(read(r.studio,names),page,()=>true,()=>"inn-"+(++n));
    bartender(d,{...steps.find(a=>a.asset==="bartender").set,
      text:"Welcome to the Lantern. Are you here for a bed, or looking for work?"});
    for(const plaque of steps.filter(a=>a.kind==="sign"))d.apply(plaque);
    const s=write(d.state);
    for(const [field,v] of d.lists.rest)s[field]=v.is;
    // Stable IDs for the three local signs and Mara across preview builds.
    s.signs.forEach((sign,i)=>{
      const next="a1100000000"+i;
      if(s.ranger.actor.station===sign.id)s.ranger.actor.station=next;
      sign.id=next;
    });
    s.ranger.actor.id="a1100000000f";
    s.effects=steps.filter(a=>a.asset?.startsWith("effect:")).map(({asset,set:p})=>{
      const lamp=asset==="effect:Lamp";
      return {...site(lamp?"Lamp":"Emitter"),x:Math.round(p.x*1000),y:Math.round(p.y*1000),z:Math.round(p.z*1000),
        ...(lamp?{h:Math.round(p.range*1000)}:{}),channel:p.channel??0,burst:asset==="effect:Smoke"?"Smoke":"Fire"};
    });
    const reward=steps.find(a=>a.asset==="effect:Lamp").set;
    s.paint.effects={...s.paint.effects,light:{...lighting,power:reward.power,tint:parseInt(reward.color.slice(1),16),shadow:0}};
    const put=(model,x,z,yaw=0,height=y,solid=true,lift=0)=>{
      s.models=putModel(s.models,model,{x:Math.round(x*1000),z:Math.round(z*1000),y:Math.round(height*1000),
        scale:100,yaw,...solid?{solid:1}:{},...lift?{liftMm:lift}:{}});
    };
    put(assembly([tavern.bar],[tavern.bottles,623,1070,-201],[tavern.tankard,-785,1070,147]),1.74,-1.83);
    const meal=assembly([tavern.trestle],[tavern.bench,0,0,-745],[tavern.bench,0,0,745],[tavern.tankard,555,772,93],[tableLantern,-320,772,0]);
    put(meal,-2.16,.4,90);
    put(meal,2.17,1.76,90);
    put(meal,7.47,.06);
    put(tavern.chandelier(),0,.2,0,y,false,2425);
    const cask=tavern.barrel();
    for(const x of [5.05,5.84,6.63,7.42,8.21,9])put(cask,x,3.01,180,y-3);
    for(const z of [-.9,0,.9,1.8])put(cask,10.12,z,270,y-3);
    put(cask,3.28,-3.64);
    put(village.well(),-3.56,8.49,25,0);
    put(village.cart(),3.98,7.64,335,0);
    const fence=village.fence();
    for(const side of [-1,1]){
      for(const dx of [1.86,3.92,5.98])put(fence,side*dx,12.52,0,0);
      for(const z of [11.48,9.42,7.36])put(fence,side*6.95,z,90,0,true,5); // 5 mm up: at the corner two caps meet.
    }
    put(village.gate(),-.9,11.715,90,.015);
    const done=checked({...r,studio:s});
    validateClearance(done.studio);
    return done;
  }finally{[roomFittings.open,faceCuts.open]=prior;}
}
