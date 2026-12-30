import type { UiAction } from "nswp-sdk/ui";
import { elevationControls } from "./elevation-controls.js";
import { initialSea, terrainChoices, type TerrainChoice } from "./landscape-world.js";
import { mapSides, type MapSide } from "./map-size.js";
import { heightLimit, type LandscapeSettings } from "./new-landscape.js";
import { layersNew } from "./layers-new.js";
import { newWorldView } from "./new-world-view.js";
import { sliderStep, sliderText, withTypedRows } from "./slider-steps.js";
import { identityCurve, type ElevationCurve } from "./voxel/elevation-curve.js";
import type { Recipe } from "./voxel/recipe.js";
import { regions } from "./voxel/regions.js";

declare const __forgeLayers:boolean;
const shapes = {
  Gentle: [-160,-70,0,150,300,460,620],
  "Steep cliffs": [-250,-125,0,70,810,930,1000],
  Terraces: [-250,-125,0,250,500,750,1000],
  Plateau: [-250,-100,0,390,610,620,630],
  "Deep valleys": [-250,-220,-90,80,490,820,1000],
};
function defaults(kind:TerrainChoice) {
  const regional=Object.hasOwn(regions,kind);
  return {side:64 as MapSide,relief:100,roughness:60,erosion:regional?60:0,
    rivers:regional,vegetation:regional,sea:initialSea(kind)??null,curve:identityCurve()};
}
const random=()=>crypto.getRandomValues(new Uint32Array(1))[0];

export function newWorld(options:{
  refresh():void; blocked():boolean; xr():boolean; unsaved():boolean; pause?():string; save():unknown;
  create(r:Recipe):Promise<void>; name():string;
}) {
  const rows:UiAction[]=[], plain=newWorldView(options.refresh);
  const layers=typeof __forgeLayers!=="undefined" && __forgeLayers && new URLSearchParams(location.search).get("layers")==="1"
    ? layersNew(plain,options.refresh) : undefined;
  const view=layers??plain;
  let page:"library"|"gallery"|"edit"="library",kind:TerrainChoice="flat";
  let settings=defaults(kind),start=random(),seed=start,turn=32,tilt=38,invalid="",making=false;
  let entered="";
  const history:number[]=[];
  const editing=()=>page==="edit";
  const lacksMap=()=>!editing() || kind==="flat" || kind==="rolling";
  const needsPlacement=()=>!!layers&&!lacksMap()&&(settings.rivers||settings.vegetation)&&!layers.placed;
  const limit=()=>heightLimit(settings.side,settings.curve.scale);
  const show=()=>{
    const {side,relief,roughness,...features}=settings;
    view.show([seed,side,kind,Math.min(limit(),relief),roughness,features],turn,tilt);
    options.refresh();
  };
  // The two camera axes arrive together during a drag. Draw the combined
  // pose once, without asking the worker for a discarded half turn.
  let turning=false;
  function turnView(){
    if(turning)return;
    turning=true;
    queueMicrotask(()=>{turning=false;if(editing())show();});
  }
  function choose(next:number) {
    invalid="";
    if(seed!==next){history.unshift(seed);history.length=Math.min(history.length,10);seed=next;}
    show();
  }
  function close(){
    page="library";view.close();invalid="";history.length=0;
  }
  const add=(a:UiAction)=>rows.push({ ...a,section:"my-worlds",
    hidden:()=>options.blocked() || (a.hidden?a.hidden():!editing()) });
  add({id:"fg-flat",label:"New world",icon:"raise",picture:()=>view.tile([73,64,"volcano"]),hidden:()=>page!=="library",
    act(){page="gallery";seed=start=random();}});
  add({id:"fg-worlds-home",label:"‹ Your worlds",hidden:()=>page==="library",act:close});
  add({id:"fg-landscapes",label:"Choose a landscape",kind:"line",hidden:()=>page!=="gallery",act(){}});
  for(const choice of Object.keys(terrainChoices) as TerrainChoice[]) {
    const tile:LandscapeSettings=[73,64,choice];
    add({id:"fg-terrain-"+choice,kind:"tile",label:terrainChoices[choice],
      hidden:()=>page!=="gallery",picture:()=>view.tile(tile),
      act(){kind=choice;settings=defaults(kind);turn=32;tilt=38;page="edit";invalid="";show();}});
  }
  add({id:"fg-choose-landscape",label:()=>"‹ Landscapes · "+terrainChoices[kind],act(){page="gallery";}});
  add({id:"fg-terrain-preview",kind:"tile",label:()=>"Turn "+terrainChoices[kind]+(options.xr()?"":" · Drag or use arrow keys"),picture:view.picture,
    act(){turn=(turn+30)%360;show();}});
  add({id:"fg-landscape-details",kind:"line",act(){},label(){
    const r=view.recipe;
    if(view.error)return view.error;
    if(!r)return "Shaping the land…";
    const words=[view.summary];
    if(needsPlacement())words.push("Place what you chose before creating the world.");
    const rivers=r.studio?.marks?.filter(m=>m.kind==="river").length;
    if(settings.rivers && (!layers||layers.placed))words.push(rivers?rivers+(rivers===1?" stream":" streams"):"No downhill route in range. Lower the height or sea.");
    if(settings.vegetation && (!layers||layers.placed))words.push((r.studio?.plants?.length??0)+" plants");
    if(limit()<settings.relief)words.push("Height limited to "+limit()+"%. Reduce vertical scale or choose a larger map.");
    return words.join(" · ");
  }});
  add({id:"fg-preview-retry",label:"Retry preview",hidden:()=>!editing()||!view.error,act:show});
  function slider(id:string,label:string,value:()=>number,max:number,format:(v:number)=>string,
    set:(v:number)=>void,initial:()=>number,hidden=lacksMap,step=5){
    sliderStep.set(id,step);
    sliderText.set(id,format);
    add({id,label,kind:"slider",hidden,slider:{value,max:()=>max,text:()=>format(value())},act(v){
      if(v===undefined || !Number.isFinite(+v))return;
      set(Math.max(0,Math.min(max,Math.round(+v))));
      if(id==="fg-spin"||id==="fg-tilt")turnView();else show();
    }});
    add({id:id+"-reset",label:"Reset "+label.toLowerCase(),hidden:()=>hidden()||value()===initial(),act(){set(initial());show();}});
  }
  const angle=(n:number)=>n+"°",percent=(n:number)=>n+"%";
  slider("fg-spin","Turn",()=>turn,360,angle,v=>turn=v,()=>32,()=>!editing(),15);
  slider("fg-tilt","Look down",()=>tilt-15,65,v=>angle(v+15),v=>tilt=v+15,()=>23,()=>!editing());
  add({id:"fg-reset-view",label:"Reset view",hidden:()=>!editing()||options.xr(),
    act(){turn=32;tilt=38;turnView();}});
  if(!layers)add({id:"fg-seed",kind:"field",holds:()=>invalid?entered:String(seed),fits:"number",label:"Seed",act(s){
    entered=s??"";
    if(!s || !/^\d{1,10}$/.test(s.trim()) || +s>0xffffffff){invalid="Enter a seed from 0 to 4294967295.";return;}
    choose(+s);
  }});
  if(!layers)add({id:"fg-seed-issue",kind:"line",label:()=>invalid,hidden:()=>!editing()||!invalid,act(){}});
  if(!layers)add({id:"fg-copy-seed",kind:"copy",label:"Copy seed",hidden:()=>!editing()||!!invalid,copy:()=>String(seed),act(){}});
  add({id:"fg-another",label:"Another one",icon:"shuffle",act(){choose(random());}});
  if(!layers)add({id:"fg-seed-back",label:"Previous seed",hidden:()=>!editing()||!history.length,act(){
    if(history.length){seed=history.shift()!;invalid="";show();}
  }});
  if(!layers)add({id:"fg-seed-reset",label:"Reset seed",hidden:()=>!editing()||(!invalid&&seed===start),act(){choose(start);}});
  for(const [i,side] of mapSides.entries()){
    add({id:i?"fg-world-size-"+side:"fg-world-size",
      label:["Small","Medium","Large"][i]+" · "+side+" m"+(i?" · still being tested":""),
      on:()=>side===settings.side,act(){settings.side=side;show();}});
  }
  add({id:"fg-world-size-reset",label:"Reset map size",hidden:()=>!editing()||settings.side===64,
    act(){settings.side=64;show();}});
  slider("fg-relief","Mountain height",()=>settings.relief-25,125,v=>percent(Math.min(limit(),v+25)),
    v=>settings.relief=v+25,()=>75);
  slider("fg-roughness","Roughness of the slopes",()=>settings.roughness,100,percent,
    v=>settings.roughness=v,()=>60);
  slider("fg-rainfall","Erosion from rain",()=>settings.erosion,100,v=>v?percent(v):"Off",
    v=>settings.erosion=v,()=>defaults(kind).erosion);
  const seaPosition=(sea:number|null)=>sea===null?0:(sea+8000)/100+1;
  slider("fg-sea-level","Sea level",()=>seaPosition(settings.sea),321,
    v=>v?(v-81)/10+" m":"Off",v=>settings.sea=v?(v-81)*100:null,()=>seaPosition(defaults(kind).sea),lacksMap,1);
  for(const key of ["rivers","vegetation"] as const){
    const label=key==="rivers"?"Rivers":"Plants";
    add({id:"fg-auto-"+key,label,hidden:lacksMap,on:()=>settings[key],act(){settings[key]=!settings[key];show();}});
    add({id:"fg-auto-"+key+"-reset",label:"Reset "+label.toLowerCase(),hidden:()=>lacksMap()||settings[key]===defaults(kind)[key],act(){settings[key]=defaults(kind)[key];show();}});
  }
  if(layers)add({id:"fg-place-woods",label:()=>settings.rivers?settings.vegetation?"Place rivers and woods":"Place rivers":"Place woods",
    hidden:()=>!needsPlacement()||layers.busy||!view.recipe,
    act:layers.place});
  add({id:"fg-new-curve",kind:"line",hidden:lacksMap,label:()=>options.xr()?"Height gradient · Choose a point and adjust its height":"Height gradient · Drag a point or adjust it below",act(){}});
  for(const [i,[label,values]] of Object.entries(shapes).entries()){
    const curve:ElevationCurve=identityCurve();
    curve.points.forEach((p,j)=>p[1]=values[j]);
    if(label==="Terraces")curve.terraces=8;
    add({id:"fg-shape-"+i,label,hidden:lacksMap,on:()=>JSON.stringify(curve)===JSON.stringify(settings.curve),
      act(){settings.curve=curve;show();}});
  }
  elevationControls(add,{prefix:"fg-new-elevation",wideGraph:options.xr,hidden:lacksMap,get:()=>settings.curve,
    set:curve=>{settings.curve=curve;},refresh:show});
  add({id:"fg-reset-all",label:"Reset all settings",act(){
    settings=defaults(kind);turn=32;tilt=38;choose(start);
  }});
  const paused=()=>options.pause?.()??"";
  add({id:"fg-replace-note",kind:"line",label:()=>paused()||(options.unsaved()
    ?"Unsaved changes in "+options.name()+". Save first to keep them."
    :"This will close "+options.name()+" and open the new world."),act(){}});
  add({id:"fg-save-first",label:"Save first",tone:"primary",hidden:()=>!editing()||!!paused()||!options.unsaved(),
    async act(){if(editing()&&!paused()&&options.unsaved())await options.save();}});
  add({id:"fg-new",label:"Create world",tone:"primary",
    hidden:()=>!editing()||!!paused()||options.unsaved()||needsPlacement()||!view.recipe||!!view.error||!!invalid||making,
    async act(){
      if(!editing()||paused()||options.blocked()||making||needsPlacement()||!view.recipe||view.error||invalid||options.unsaved())return;
      making=true;
      try{await options.create(view.recipe);}finally{making=false;}
    }});
  return {rows:withTypedRows(rows,options.xr),close,get page(){return page;},get revision(){return view.revision;}};
}
