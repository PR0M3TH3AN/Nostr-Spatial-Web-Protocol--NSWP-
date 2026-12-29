import type {WorldKit} from "../../shared/world.js";
import type {Forge} from "./forge.js";
import {previewLevel,start,type Level} from "./preview-levels.js";
import {entrance} from "./entities.js";
import {localNotice} from "./preview-offline.js";
import {SpeedRun,summary,type Stop,type Result,type Photo} from "./preview-speed.js";
import {saveJSON} from "./test-readout.js";
import {picture} from "./preview-art.js";
import {furnitureModels,type Furniture} from "./furniture-models.js";
import {assetId} from "./studio-assets.js";
import {furnitureTitle} from "./furniture-labels.js";
import type {Recipe} from "./voxel/recipe.js";
import type {UiAction} from "nswp-sdk/ui";

const wait=async(test:()=>boolean)=>{
  for(let i=0;i<240;i++){
    if(test())return;
    await new Promise(done=>setTimeout(done,50));
  }
  throw Error("Wait for the editor to finish, then try again.");
};
const storage="forge.preview.speed.v2";
const section="my-worlds";
const title={cabin:"Lake house",bunker:"Bunker",lantern:"The Wayfarer's Lantern"};
const prefix=(key:Level)=>"forge:preview:"+key+":";
type Page="home"|"models"|"results";
/** The host keeps this in the running preview. No URL, global or trial bridge. */
export interface BuildingTour {
  readonly level:Level;
  readonly busy:boolean;
  openSample(to:Level):Promise<void>;
  returnToTour():Promise<void>;
}
export function previewMenu(kit:WorldKit,f:Forge,showTour?:()=>void){
  const c=kit.controls;
  let level:Level="cabin",page:Page="home",busy=false,run:SpeedRun|undefined,result:Result|undefined;
  let report:string[]=[];
  try{
    const raw=localStorage.getItem(storage);
    if(raw){
      const saved:Result=JSON.parse(raw);
      report=summary(saved);
      result=saved;
    }
  }catch{}
  let origin:Level|undefined,opening="";
  const copies=new Map<Level,{recipe:Recipe;restore:()=>void}>();
  c.onSignal(name=>{
    if(name==="menuClose"&&!busy&&f.inXR&&page!=="home"){page="home";c.add();}
  });
  const host=document.createElement("aside"),root=host.attachShadow({mode:"open"});
  host.setAttribute("aria-label","Preview worlds");
  root.innerHTML=`<style>
  :host{position:fixed;z-index:30;left:50%;top:50%;transform:translate(-50%,-50%);width:min(670px,94vw);max-height:84dvh;overflow:auto;
  font:15px/1.45 system-ui;color:#fafafa;background:#1e2224;border:1px solid #535958;box-shadow:0 16px 80px #0008;border-radius:22px;box-sizing:border-box;padding:20px}
  :host([hidden]){display:none}header,footer{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
  h2,p{margin:0}p{color:#c5d9d5}main{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:16px 0}
  main p,.wide,[data-id=preview-tour]{grid-column:1/-1}button{border:1px solid #495050;background:#2a3134;color:inherit;cursor:pointer;min-height:44px;border-radius:12px;overflow:hidden;padding:8px 15px;font:600 15px system-ui}
  button:hover,button:focus-visible{border-color:#a9ead7;background:#384c49}button.tile{padding:0 0 10px;text-align:left}canvas{display:block;width:100%;margin-bottom:8px}
  .tile span,.tile small{display:block;padding:1px 12px}.tile small{font-weight:400;color:#c7d3cf}
  button[data-id=preview-lantern]{grid-column:1/-1;display:grid;grid-template-columns:min(27%,138px) 1fr;align-items:end;padding:0}
  [data-id=preview-lantern] canvas{grid-row:span 2;margin:0;align-self:center}
  [data-id=preview-lantern] small{align-self:start}
  @media(max-height:840px){main.home canvas{max-height:16dvh;object-fit:cover}}
  @media(max-width:580px){:host{padding:14px}main{gap:8px}h2{font-size:20px}.tile small{font-size:12px}}
  :host([data-running]:not([hidden])){display:flex;gap:15px;align-items:center;top:auto;bottom:14px;transform:translateX(-50%);width:max-content;max-width:94vw;padding:6px 8px 6px 18px;border-radius:16px}
  :host([data-running]) header,:host([data-running]) main{display:none}
  :host([data-running]) footer button{background:#92382b}
  </style><header><h2></h2><button id="close">Close</button></header><p role="status"></p><main></main><footer></footer>`;
  const main=root.querySelector("main")!,foot=root.querySelector("footer")!;
  const workspace=document.querySelector('[aria-label="Forge workspace"]')!.shadowRoot!;
  for(const name of ["Team","Comments","Bag"])workspace.querySelector('[data-tool="'+name+'"]')?.remove();

  const close=()=>{host.hidden=true;kit.closeEditor?.();};
  root.querySelector<HTMLButtonElement>("#close")!.onclick=close;
  const show=(next:Page)=>{
    page=next;
    if(f.inXR)c.signal("show:"+section);
    else {document.exitPointerLock?.();host.hidden=false;}
    draw();
  };
  f.openWorlds=()=>show("home");
  f.worldsShown=()=>!host.hidden&&!run;
  f.closeWorlds=close;
  document.body.append(host);
  const actions:UiAction[]=[];
  const info=new Map<string,string>();
  function button(where:Page,key:string,label:string,act:()=>void|Promise<void>,description?:string){
    const id="preview-"+(where==="models" && key!=="back" ? "piece-" : "")+key;
    if(description)info.set(id,description);
    const art=description?picture(key,where==="models"):undefined;
    actions.push({section,id,label,...art?{kind:"tile",picture:()=>art}:{},
      hidden:()=>where!==page||busy&&key!=="stop"||!busy&&key==="stop"||key==="last"&&!result||key==="tour"&&!origin,
      act:async()=>{try{await act();}catch(e){c.say((e as Error).message);}}});
  }
  function draw(){
    host.toggleAttribute("data-running",!!run);
    if(run)host.hidden=f.inXR;
    c.add();
    root.querySelector("h2")!.textContent=page==="home"?"Forge preview":page==="models"?"Models · Edit copy":"Speed test";
    root.querySelector("p")!.textContent=busy?run?.progress||opening||"Opening…":localNotice;
    main.className=page;main.replaceChildren();foot.replaceChildren();
    if(page==="results"&&result)for(const line of report){
      main.append(Object.assign(document.createElement("p"),{textContent:line}));
    }
    for(const a of actions){
      if(a.hidden?.())continue;
      const el=document.createElement("button");
      el.dataset.id=a.id;
      const label=String(a.label),desc=info.get(a.id);
      el.setAttribute("aria-label",label);
      if(desc){
        el.className="tile";
        el.append(a.picture!() as HTMLCanvasElement,Object.assign(document.createElement("span"),{textContent:label}),
          Object.assign(document.createElement("small"),{textContent:desc}));
      }else el.textContent=label;
      el.onclick=()=>c.run(a.id);
      (desc?main:foot).append(el);
    }
    if(!busy&&page==="home"&&c.has("vr")&&c.view().sections.find(s=>s.id==="view")?.items.some(a=>a.id==="vr")){
      const vr=document.createElement("button");vr.textContent="Enter VR";vr.onclick=()=>{host.hidden=true;c.run("vr");};foot.append(vr);
    }
    host.scrollTop=0;
  }

  function checkEditor(changing=false){
    if(!f.previewLanding||(changing&&f.prefix!==prefix(level))||f.stream||f.team?.active)
      throw Error("Open the building samples in the standalone preview.");
    const pen=f.blockout.penFace;
    if(!f.ready||f.unfinished||f.placing||f.elevation.open||pen.editing&&pen.size||
      f.bench?.edit.dragging||f.bench?.transform.active)
      throw Error("Finish the edit first.");
  }
  async function leaveTools(){
    checkEditor();
    close();
    f.wrist.home();f.setMode("off");
    if(f.exploring)f.explore(false);
    await wait(()=>f.ready);
  }
  async function install(to:Level,recipe:Recipe,valid:()=>boolean){
    const from=level,source=f.recipe(),all=f.world(),restore=f.undoMark(),saved=copies.get(to);
    const destination=prefix(to);
    let timedOut=false;
    // Forge checks validity after the workers answer, before installing.
    // Allow the leaf worker's 15 s fallback before abandoning a slow swap.
    // Don't race a second load against the first or time out a local save.
    const timer=setTimeout(()=>{
      if(!valid())return;
      timedOut=true;
      f.previewPass?.fade.clear();
      f.roomLight(true,true);
      const note="Opening took too long. Keeping "+title[from]+" while the loader finishes.";
      if(!run){opening=note;draw();}
      c.say(note);
    },16000);
    try{
      await f.load(recipe,destination,()=>{
        clearTimeout(timer);
        return !timedOut&&valid();
      });
    }catch(error){
      clearTimeout(timer);
      // A rejected worker already rolls back. A failure during installation
      // can leave the new prefix, cleared history and partially built meshes.
      // Rebuild the drawing Forge actually owns once, then restore its history.
      if(f.prefix===destination){
        const active=f.recipe()===source?from:to;
        f.prefix=prefix(active);
        await f.load(f.recipe(),f.prefix);
      }
      throw error;
    }finally{
      clearTimeout(timer);
      if(f.prefix===destination&&f.recipe()!==source){
        copies.set(from,{recipe:all,restore});
        level=to;
        saved?.restore();
        copies.delete(level);
      }else restore();
    }
  }
  async function land(p:Stop,prepared?:Recipe){
    let {x,y,z,yaw}=p;
    const fade=f.previewPass?.fade;
    const task=run;
    let expired=false;
    const valid=()=>!expired&&!task?.stopped;
    const changing=level!==p.level;
    try{
      if(changing){
        const saved=copies.get(p.level);
        const source=f.recipe();
        const recipe=saved?.recipe??prepared??await previewLevel(p.level);
        if(!valid())return;
        fade?.cover(performance.now());
        await wait(()=>!valid()||!fade||fade.covered);
        if(!valid())return;
        // A new edit can start while the static asset or comfort fade is pending.
        checkEditor(true);
        if(source!==f.recipe())throw Error("The world changed. Open the sample again.");
        f.roomLight(false);
        await install(p.level,recipe,valid);
      }
      await wait(()=>!valid()||f.ready&&!f.transitioning);
      if(!valid())return;
      // A wall or a changed floor can occupy the original sample pose.
      // Keep benchmark poses exact. For an edited visit use a clear
      // position at the authored entrance, or leave the map editable.
      if(!task&&f.worked){
        const spawn=entrance(f.recipe().studio?.entities);
        const spot=f.checkEntrance(spawn).spots.find(s=>!s.issue);
        if(!spot){
          if(!f.view.active)f.toggleView(true);
          await wait(()=>f.ready);
          f.roomLight(true,true);
          fade?.clear();
          c.say("Entrance blocked. Choose a place to walk on the map.");
          return;
        }
        x=spot.x/1000;y=spot.y/1000;z=spot.z/1000;yaw=spawn.yaw;
      }
      let placed=false;
      kit.editView!(()=>{
        if(!valid())return false;
        f.previewLanding!(y);
        if(changing){
          f.roomLight(true,true);
          fade?.arrived(performance.now());
        }
        placed=true;
      },[x,z],yaw);
      await wait(()=>!valid()||placed);
      if(!valid())return;
      if(!f.canStand(x,z))throw Error("The landing is blocked. Clear it and try again.");
      if(changing&&!run)await wait(()=>!fade||fade.open);
    }catch(error){
      if(valid()){fade?.clear();f.roomLight(true,true);}
      expired=true;
      throw error;
    }
  }
  async function travel(to:Level,returning=false){
    if(busy)throw Error("Wait for the current visit to finish.");
    if(typeof to!=="string"||!Object.hasOwn(title,to))throw Error("Unknown building sample.");
    const from=level;
    busy=true;
    try{
      checkEditor(to!==from);
      opening="Opening "+title[to]+"…";
      draw();
      const source=f.recipe();
      // Keep the previous view and tools if the local asset is missing.
      const prepared=to!==from&&!copies.has(to)?await previewLevel(to):undefined;
      if(source!==f.recipe())throw Error("The world changed. Open the sample again.");
      await leaveTools();
      await land({...start[to],level:to,name:title[to]},prepared);
      if(returning)origin=undefined;
      else origin??=from;
    }catch(error){
      // A changed landing can be blocked even after a successful load.
      if(level!==from)origin??=from;
      throw error;
    }finally{busy=false;opening="";page="home";draw();}
  }
  const openSample=(to:Level)=>travel(to);
  async function returnToTour(){
    if(busy)throw Error("Wait for the current visit to finish.");
    checkEditor();
    if(origin&&origin!==level)await travel(origin,true);
    else origin=undefined;
    if(showTour){close();c.add();showTour();}
    else show("home");
  }
  async function model(key:Furniture){
    if(busy)return;
    busy=true;
    try{
      await leaveTools();
      if(!f.view.active)f.toggleView(true);
      await wait(()=>f.ready&&f.view.active);
      if(!c.run("fg-tab-studio"))throw Error("Open Studio from the editor.");
      await wait(()=>!!f.bench?.active);
      const draft=furnitureModels[key]();
      f.bench!.draft.restore(JSON.stringify(draft),furnitureTitle(assetId(draft)));
      f.bench!.update();
      f.wrist.open();
      if(f.inXR)c.signal("show:forge");
      else f.openInspector?.();
    }finally{busy=false;page="home";draw();}
  }
  async function speed(){
    if(busy)return;
    busy=true;
    try{
      await leaveTools();
      const trial=location.hostname==="localhost"&&(window as Window&{__shortPreview?:boolean}).__shortPreview===true;
      run=new SpeedRun(f,land,trial,trial?(window as Window&{__previewPhoto?:Photo}).__previewPhoto:undefined);
      run.onProgress=message=>{
        root.querySelector("p")!.textContent=message;
        c.add();
        if(f.inXR)c.say(message+" · Stop in Worlds");
      };
      page="home";draw();
      result=undefined;report=[];
      try{localStorage.removeItem(storage);}catch{}
      try{result=await run.run();}
      finally{if(run.stopped){f.previewPass?.fade.clear();f.roomLight(true,true);}}
      report=summary(result);
      try{localStorage.setItem(storage,JSON.stringify(result));}catch{}
    }finally{
      busy=false;run=undefined;
      show(result?"results":"home");
    }
  }
  button("home","tour","Back to tour",returnToTour);
  button("home","cabin",title.cabin,()=>openSample("cabin"),"Two floors, cellar and dining room");
  button("home","bunker",title.bunker,()=>openSample("bunker"),"Guard desk, locker and lower level");
  button("home","models","Models",()=>show("models"),"Edit one of "+Object.keys(furnitureModels).length+" Studio pieces");
  button("home","speed","Speed test",speed,"Stand still and look ahead · Under 4 min in VR");
  button("home","lantern",title.lantern,()=>openSample("lantern"),"Visit Mara’s inn, guest room and cellar");
  button("home","last","Last result",()=>show("results"));
  button("home","stop","Stop",()=>run?.cancel());
  for(const key of Object.keys(furnitureModels) as Furniture[]){
    button("models",key,furnitureTitle(assetId(furnitureModels[key]()))!,()=>model(key),"Edit copy");
  }
  button("models","back","Back to worlds",()=>show("home"));
  button("results","copy","Copy",async()=>{
    await navigator.clipboard.writeText(report.join("\n"));c.say("Copied");
  });
  button("results","file","Save as a file",()=>saveJSON(result!,"forge-preview-speed.json"));
  button("results","done","Back to worlds",()=>show("home"));
  c.addSection({id:section,label:"Worlds",icon:"room",note:()=>run?.progress||opening||localNotice});
  const lines:UiAction[]=Array.from({length:16},(_,i)=>({
    section,id:"preview-line-"+i,kind:"line",label:()=>report[i]??"",
    hidden:()=>page!=="results"||!report[i],act(){}
  }));
  c.add(...lines,...actions);
  host.hidden=f.inXR;
  draw();
  let vr=false;
  c.subscribe(()=>{
    if(host.hidden)return;
    const offered=!!c.view().sections.find(s=>s.id==="view")?.items.some(a=>a.id==="vr");
    if(offered!==vr){vr=offered;draw();}
  });
  return {
    openSample,returnToTour,
    get level(){return level;},get result(){return result;},get busy(){return busy;},
    frame(){
      run?.frame();
      if(f.inXR&&!host.hidden)host.hidden=true;
      else if(run&&!f.inXR&&host.hidden)host.hidden=false;
    }
  };
}
