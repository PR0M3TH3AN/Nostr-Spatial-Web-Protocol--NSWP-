import { uxFixes } from "./ux-fixes.js";
import { landscapeWriter } from "./landscape-writer.js";
import {specimenKey} from "./voxel/studio.js";
import {coverPictures} from "./grass-sprigs.js";
import {covers,type Cover} from "./grass-covers.js";
import {portraits} from "./plant-pictures.js";
import {matches,existing,available,named,ownDesign,reserve,usedPlants,families,library,type Choice} from "./plant-shelf.js";
import type {Garden} from "./growth.js";
import fernFalls from "../examples/fern-falls.wood.json" with {type:"json"};
import forestRecipes from "../examples/forest-recipes.json" with {type:"json"};
import seasons from "./tree-seasons.json" with {type:"json"};
declare const __treePrompt:string;
import { sketchTools } from "./tree-sketch-tools.js";
import { surfaceTools } from "./tree-surface-tools.js";
import { plantFile, openPlant, openWood, woodFile, saveDesign } from "./tree-files.js";
import { sites } from "./tree-slots.js";
import type { Forge } from "./forge.js";
import type { UiAction } from "nswp-sdk/ui";
import type { plantTools } from "./garden-tools.js";
import { growth, growthRanges, type Growth } from "./growth.js";
import { species, isLow, type Species } from "./flora.js";
import { woodDesigns,woods,axes, finishes, limbSettings, idOf, isSlot, models, plants, slots, title, trees, variants, type Slot } from "./tree-design.js";
import { original } from "./catalog.js";
import type { Sow } from "./sown.js";

declare const __treeGenWrite:boolean;
// First deployment reads the format. Enable writing in preview builds, then after the reader has shipped.
export const treeGenWrite = typeof __treeGenWrite !== "undefined" && __treeGenWrite;
const groups = {
  "Shape": {height:"Height",spread:"Width",foliage:"Fullness",age:"Age",hue:"Leaf colour",lean:"Lean",yaw:"Rotation",seed:"Seed"},
  "Trunk": {girth:"Thickness",flare:"Flare",bendBy:"Bend",noise:"Surface",roots:"Surface roots",barkHue:"Bark hue"},
  "Bark": {scars:"Scars",lichen:"Lichen",grain:"Grain lean",grooves:"Groove depth",peel:"Peeling"},
  "Branches": {limbs:"Main limbs",divisions:"Forks",startAt:"First branch",lift:"Lift",rough:"Irregularity",cut:"Cut height"},
  "Leaves": {blade:"Leaf size",hang:"Droop",autumn:"Autumn"},
  "Leaf shape": {curl:"Curl",fold:"Fold",tilt:"Twist",cup:"Cup",teeth:"Teeth",spacing:"Spacing"},
  "Site": {years:"Years",water:"Water",sunlight:"Sunlight",sunAngle:"Sun angle",fertility:"Fertility",wind:"Prevailing wind"},
  "Roots": {slope:"Slope",heading:"Downhill",exposure:"Exposure",rootReach:"Reach",branching:"Forks"},
  "Habitat": {stubs:"Dead branches",stubLength:"Stub length",epiphytes:"Epiphytes",hostScale:"Host plant size"},
  "Details": {day:"Season day",bloom:"Fruit or flowers",bloomSize:"Size"},
} as const;
const sections=[...Object.keys(groups),"Describe","Custom limb","Draw","Surface","Files"] as const;
type Group=typeof sections[number];
const treeOnly=["Describe","Custom limb","Draw","Site","Roots","Habitat"];
export function mixWeights(weights:[Species,number][]):Sow["plants"]{
  const out:Sow["plants"]=[];
  for(const low of [false,true]){
    const list=weights.filter(([k,w])=>isLow(k)===low && w>0);
    const total=list.reduce((n,[,w])=>n+w,0);
    let sum=0,used=0;
    for(const [k,w] of list){
      // Reserve a percent for each selected species.
      const n=Math.round((sum+=w)*(100-list.length)/total);
      out.push([k,1+n-used]);used=n;
    }
  }
  return out;
}
export function treeTools(f:Forge,add:(a:UiAction)=>void,slider:Parameters<typeof plantTools>[2],
  change:Parameters<typeof plantTools>[3],plant:(kind:Species)=>void,refresh:()=>void,remove:()=>void,say:(s:string)=>void){
  if(!treeGenWrite)return;
  const b=f.blockout;
  const garden=()=>b.state.paint?.garden??{};
  const selected=()=>b.selectedPlant;
  const slot=()=>b.seed as Slot;
  let group=false;
  const form=():Growth=>(mode==="shape"&&group?undefined:selected()?.form)??garden()[slot()]??{};
  const id=()=>idOf(slot(),form());
  let tab:Group="Shape",donor:"barkFrom"|"leafFrom"|undefined;
  const active=()=>b.tool==="plant"||b.tool==="land"&&["forest","grow","shrink","clear"].includes(b.layer);
  const setting=()=>active()&&mode==="shape"&&isSlot(b.seed);
  const write=(patch:Growth,reset=false)=>change(s=>{
    const next=reset?{...patch}:{...form(),...patch};
    for(const k of Object.keys(next) as (keyof Growth)[])if(next[k]===undefined)delete next[k];
    const p=s.plants?.find(q=>q.form && specimenKey(q)===b.specimen);
    // The group is a default. The picked plant may have its own unrelated design.
    if(p && (!group || !uxFixes.open))p.form=next;
    if(!p||group)s.paint={...(s.paint??original),garden:{...s.paint?.garden,[slot()]:next}};
  });
  type Page="library"|"forests"|"season"|"brush"|"mix"|"shape";
  let mode:Page="brush",last:Page="library",category="All",query="",page=0,adding=false,turn=0;
  let found:Choice[]=[],weight:[Species,number][]=[],mixName="";
  const pageSize=24;
  const pics=portraits(()=>{if(f.inXR&&active()){b.plantPictureRevision++;refresh();}},()=>{b.plantPictureRevision++;});
  const at=(i:number)=>found[page*pageSize+i];
  const selectedKind=()=>b.seed==="erase"?"oak":b.seed;
  const designed=(k:Species)=>({...existing(k,garden()[k]),name:named(k,garden())});
  const one=()=>!selected()||mode==="shape"&&group?designed(selectedKind()):existing(selectedKind(),form());
  const current=()=>designed(selectedKind());
  const planted=(k:Species)=>usedPlants(b.state,b.forestSow).has(k);
  const wood=()=>b.tool==="land"&&b.layer==="forest";
  const search=()=>{
    // What stands in the world, and what somebody shaped and hasn't planted yet.
    const here=usedPlants(b.state);
    for(const k of slots)if(ownDesign(garden()[k]))here.add(k);
    const local=Array.from(here,k=>({...designed(k),local:true}));
    found=matches(query,category,local);
    if(donor)found=found.filter(p=>p.model!==undefined&&p.family==="tree");
    if(page*pageSize>=found.length)page=0;
    pics.reset();refresh();
  };
  function show(next:Page){
    mode=next;pics.reset();
    if(mode==="library"){search();return;}
    refresh();
  }
  function open(next:Page){
    donor=undefined;adding=false;
    if(next==="library"||next==="forests")last=next;
    f.panel="terrain";
    if(!active())plant("oak");
    show(next);
  }
  const row=(key:string,label:UiAction["label"],visible:()=>boolean,act:UiAction["act"],opts:Partial<UiAction>={})=>
    add({id:"fg-plant-"+key,label,hidden:()=>!visible(),act,...opts});
  const inMenu=()=>active()&&["library","forests","season"].includes(mode)&&!adding&&!donor;
  const brushing=()=>active()&&mode==="brush";
  const shaping=()=>active()&&mode==="shape";
  const editingMix=()=>active()&&mode==="mix";
  const picking=()=>active()&&mode==="library";
  row("open","Plant library",()=>true,()=>open(last));
  for(const [key,label] of [["library","Plants"],["forests","Forests"],["season",landscapeWriter.open?"Season & wind":"Wind"]] as const)
    row("nav-"+key,label,inMenu,()=>open(key),{on:()=>mode===key});
  row("back",()=>adding?"Back to mix":donor?"Back to shaping":"Change plant",()=>active()&&!inMenu(),()=>{
    if(adding){adding=false;show(weight.length?"mix":"forests");}
    else if(donor){donor=undefined;show("shape");}
    else open(last);
  });
  row("select","Edit a plant in the world",()=>picking()&&!adding&&!donor,()=>{
    plant("oak");b.pickPlant=true;show("brush");
  });
  row("search","Search all plants",picking,v=>{query=(v??"").trim().slice(0,64);category="All";page=0;search();},
    {kind:"field",holds:()=>query,fits:"plain"});
  row("clear-search","Clear search",()=>picking()&&!!query,()=>{query="";page=0;search();});
  for(const key of ["All",...Object.keys(families),"In this world"])
    row("family-"+key.toLowerCase().replaceAll(" ","-"),key,()=>picking()&&!donor,()=>{
      category=key;query="";page=0;search();
    },{on:()=>category===key});
  const pageText=()=>!found.length?"No plants found. Try All.":(page*pageSize+1)+"–"+Math.min((page+1)*pageSize,found.length)+" of "+found.length;
  row("count",pageText,picking,()=>{},{kind:"line"});
  const saveGarden=async(next:Garden)=>{
    const removed=Object.keys(garden()).filter(k=>!(k in next));
    if(JSON.stringify(garden())===JSON.stringify(next))return true;
    await change(s=>{s.paint={...(s.paint??original),garden:next};});
    // While building together it is in once the host has said so.
    if(f.team?.active)await f.team.settled();
    return !removed.some(k=>k in garden()) && Object.keys(next).every(k=>{
      const key=k as Species,actual=garden()[key];
      return JSON.stringify(growth(next[key]!,key))===JSON.stringify(growth(actual??{},key));
    });
  };
  let working=false;
  async function choose(p:Choice, fromLibrary=false){
    if(!p||working)return false;
    working=true;
    try{
      if(!fromLibrary&&donor){await write({[donor]:p.model});donor=undefined;show("shape");return true;}
      const {next,taken}=available(b.state,b.forestSow);
      const key=reserve(p,next,taken);
      if(!p.kind&&!await saveGarden(next))return false;
      if(fromLibrary){
        if(!f.library?.active)return false;
        donor=undefined;adding=false;
      }
      if(adding){
        if(!weight.some(([k])=>k===key))weight.push([key,50]);
        adding=false;mix();show("mix");
      }else{
        plant(key);last="library";show("brush");
      }
      return true;
    }catch(e){f.refuse((e as Error).message);return false;}
    finally{working=false;}
  }
  const preview=f.coverPreview;
  const drawCover=coverPictures(), coverPicture=(key:Cover)=>drawCover(key,turn);
  for(const key of Object.keys(covers) as Cover[]){
    row("result-cover-"+key,covers[key].name,
      ()=>picking()&&!adding&&!donor&&category==="Grasses"&&!page&&b.planting.grassCover,
      ()=>{
        plant("grass");preview.choose(key);last="library";turn=0;show("brush");
        say("This visit only. Cover previews are left out of saves.");
      },{kind:"tile",picture:()=>coverPicture(key),detail:"Paint cover · This visit only"});
  }
  for(let i=0;i<pageSize;i++){
    row("result-"+i,()=>at(i)?.name??"",()=>picking()&&!!at(i),async()=>{await choose(at(i));},{
      kind:"tile",picture:()=>at(i)?pics.picture([[at(i),1]]):null,
      detail:()=>at(i)?.local?planted(at(i).kind!)?"In this world":"Your variation":at(i)?.family??""});
  }
  for(const [key,label,delta] of [["back","Previous",-1],["next","More plants",1]] as const)
    row("page-"+key,label,()=>picking()&&(delta<0?page>0:(page+1)*pageSize<found.length),()=>{page+=delta;search();});

  row("preview",()=>preview.selected?covers[preview.selected].name:wood()?mixName||"Forest":one().name,
    ()=>shaping()||editingMix()||brushing()&&!b.pickPlant&&b.seed!=="erase",()=>{turn=(turn+1)%8;refresh();},{
      kind:"tile",picture:()=>preview.selected?coverPicture(preview.selected):editingMix()||wood()?mixPicture():shaping()?pics.shaping(one(),turn):pics.picture([[one(),1]],false,turn)});
  row("turn","Turn preview",shaping,()=>{turn=(turn+1)%8;refresh();});
  row("done",()=>shaping()?"Plant "+one().name:"Back to brush",()=>shaping()||inMenu()&&mode==="season",()=>open("brush"),{tone:"primary"});
  const paintingCover=()=>brushing()&&!!preview.selected;
  row("cover-note","This visit only · left out of saves",paintingCover,()=>{},{kind:"line"});
  for(const [key,label,min,max] of [["height","Height",30,180],["thickness","Thickness",25,180],["dryness","Dryness",0,100]] as const)
    slider("fg-plant-cover-"+key,label,()=>!paintingCover(),()=>preview[key],n=>{preview[key]=n;refresh();},max,min,n=>n+"%");
  row("cover-undo","Undo cover stroke",()=>paintingCover()&&preview.canUndo,()=>{preview.undo();refresh();});
  row("cover-clear","Clear preview",()=>paintingCover()&&!!preview.size,()=>{preview.clear();refresh();});
  const paintable=()=>brushing()&&!preview.selected&&b.tool==="plant"&&!b.pickPlant&&b.seed!=="erase";
  row("single",()=>b.singlePlant?"Cancel placement":"Place one",()=>paintable()&&!selected(),()=>{
    b.copyPlant=undefined;b.singlePlant=!b.singlePlant;refresh();
  },{on:()=>b.singlePlant});
  row("new-group","Start a variation",()=>paintable()&&!selected()&&isSlot(b.seed),async()=>{
    const {next,taken}=available(b.state,b.forestSow);
    const pool=isLow(slot())?plants:trees;
    // One after its own, so that the numbers in their names stay as they are.
    const later=pool.slice(pool.indexOf(slot() as never)+1);
    const key=later.find(k=>!next[k])??pool.find(k=>k!==slot()&&!next[k])??pool.find(k=>k!==slot()&&!taken.has(k));
    if(!key)return f.refuse("Every plant design is in use. Remove a planting or a variation, or shape one plant instead.");
    // Another tree each time, also when several are begun from the same one.
    const grown=new Set(pool.filter(k=>next[k]&&idOf(k,next[k])===id()).map(k=>next[k]!.seed??359));
    let seed=((form().seed??359)+1)%1000;
    while(grown.has(seed))seed=(seed+1)%1000;
    next[key]={...form(),seed};
    if(await saveGarden(next)){plant(key);group=true;tab="Shape";show("shape");}
  });
  row("forget",()=>"Remove "+current().name+" from the shelf",()=>paintable()&&!selected()&&isSlot(b.seed)&&ownDesign(garden()[slot()])&&!planted(slot()),async()=>{
    const next={...garden()};
    delete next[slot()];
    if(await saveGarden(next)){plant(isLow(slot())?"plantA":"treeA");open("library");}
  });
  row("shape-one","Shape this one",()=>paintable()&&!!selected(),()=>{group=false;tab="Shape";show("shape");});
  row("shape-all",()=>selected()?"Shape all of these":"Shape plants",paintable,()=>{
    group=true;b.singlePlant=false;tab="Shape";show("shape");
  });
  row("scope",()=>!group&&selected()?"Only this "+one().name:"All "+current().name+" plants · "+(uxFixes.open?"":"other ")+"individually shaped plants stay as they are",shaping,()=>{},{kind:"line"});
  row("copy","Duplicate",()=>paintable()&&!!selected(),()=>{
    b.copyPlant=structuredClone(selected()!.form!);b.specimen=undefined;b.singlePlant=true;show("brush");
  });
  row("remove","Remove",()=>paintable()&&!!selected(),()=>{remove();});
  for(const group of sections)
    row("section-"+group.toLowerCase().replace(" ","-"),group==="Surface"?"Paint bark & leaves":group==="Draw"?"Draw branches":group,
      ()=>setting()&&!(isLow(slot())&&treeOnly.includes(group))&&!(group==="Files"&&f.inXR),
      ()=>{tab=group;refresh();},{on:()=>tab===group});
  for(let i=0;i<14;i++)row("stage-"+i,()=>variants(id())[i]??"",()=>setting()&&tab==="Shape"&&!!variants(id())[i],
    ()=>write({variant:i}),{on:()=>(form().variant??0)===i});
  sketchTools(f,add,slider,()=>!setting()||tab!=="Draw"||isLow(slot()),form,write,refresh);
  surfaceTools(f,add,slider,()=>!setting()||tab!=="Surface",form,write,refresh);
  for(const [key,name] of [["soil","Soil"],["terrain","Land"],["host","Epiphyte"]] as const){
    const options=sites[key];
    options.forEach((option,index)=>add({id:"fg-plant-site-"+key+"-"+index,label:name+" · "+option,
      hidden:()=>!setting()||isLow(slot())||(key==="host"?tab!=="Habitat"||!form().epiphytes:tab!=="Site"||!form().years),
      on:()=>(form()[key]??0)===index,act:()=>write({[key]:index})}));
  }
  const describing=()=>setting()&&tab==="Describe"&&!isLow(slot());
  let hint="",proposal:Growth|undefined,request=0,predicting=false;
  add({id:"fg-plant-prompt",hidden:()=>!describing(),kind:"field",holds:()=>hint,fits:"plain",
    label:"Describe a tree in English",
    act(v){hint=(v??"").slice(0,256);proposal=undefined;request++;refresh();}});
  add({id:"fg-plant-suggest",hidden:()=>!describing()||!hint.trim(),
    label:()=>predicting?"Growing an idea…":"Suggest design",
    async act(){
      if(predicting)return;
      const ticket=++request;
      let worker:Worker|undefined,timer=0;
      predicting=true;refresh();
      try{
        worker=new Worker(new URL(__treePrompt,document.baseURI),{type:"module"});
        const job=worker;
        const next=await new Promise<Growth|null>((resolve)=>{
          timer=window.setTimeout(()=>resolve(null),12000);
          job.onmessage=e=>resolve(e.data);
          job.onerror=()=>resolve(null);
          job.postMessage(hint);
        });
        if(ticket!==request)return;
        if(!next)throw Error("Try a short description such as a tall English oak.");
        proposal=next;
      }catch(e){f.refuse((e as Error).message);}
      finally{clearTimeout(timer);worker?.terminate();predicting=false;refresh();}
    }});
  add({id:"fg-plant-apply",hidden:()=>!describing()||!proposal||predicting,
    label:()=>proposal?"Apply · "+title("treeA",proposal)+" · "+(proposal.height??100)/10+" m":"Apply",
    act:()=>write({...proposal,...(selected()?{fixed:1}:{})},true)});
  for(const [key,group,part] of [["barkFrom","Bark","Bark"],["leafFrom","Leaves","Leaves"]] as const){
    const hidden=()=>!setting()||isLow(slot())||group!==tab;
    add({id:"fg-plant-donor-"+key,hidden,label:()=>part+" · "+(models[form()[key]??-1]?.[0]??"Original"),
      act(){donor=key;category="Trees";query="";page=0;show("library");}});
    add({id:"fg-plant-original-"+key,hidden:()=>hidden()||form()[key]===undefined,label:"Restore original "+part.toLowerCase(),
      act:()=>write({[key]:undefined})});
    add({id:"fg-plant-suggest-"+key,hidden:()=>!describing()||proposal?.[key]===undefined,kind:"line",
      label:()=>part+" · "+models[proposal?.[key]??-1]?.[0],act(){}});
  }
  const files=()=>!setting()||tab!=="Files"||f.inXR;
  let busy=false;
  const read=async(file?:Blob)=>{
    if(!file||file.size>524288)throw Error("Choose a Forge design up to 512 KB.");
    return file.text();
  };
  add({id:"fg-plant-save",label:"Save editable plant",hidden:files,
    act:()=>saveDesign(title(slot(),form())+".plant",plantFile(slot(),form()))});
  add({id:"fg-plant-load",label:"Replace with plant file",kind:"file",hidden:files,
    async act(_,file){
      try{
        const target=b.state,key=slot(),specimen=b.specimen;
        const patch=openPlant(await read(file),key);
        if(!files()&&target===b.state&&key===slot()&&specimen===b.specimen)await write(patch,true);
      }catch(e){f.refuse((e as Error).message);}
    }});
  for(const format of ["glb","png"] as const)add({id:"fg-plant-export-"+format,hidden:files,
    label:()=>busy?"Preparing file…":format==="glb"?"Save textured mesh · GLB":"Save sprite sheet · PNG",
    async act(){
      if(busy)return;
      const job={key:title(slot(),form()),kind:slot(),form:form()};
      busy=true;refresh();
      try{await (await import("./tree-export.js")).exportPlant(job,format);}
      catch(e){f.refuse((e as Error).message);}
      finally{busy=false;refresh();}
    }});
  const finishLabels={barkType:["Bark","Bark"],leafForm:["Leaf shape","Outline"],margin:["Leaf shape","Edge"],
    venation:["Leaf shape","Veins"],arrangement:["Leaves","Arrangement"],organ:["Details","Flower or fruit"]};
  for(const key of Object.keys(finishes) as (keyof typeof finishes)[]){
    const options=finishes[key], [group,text]=finishLabels[key];
    options.forEach((name,i)=>add({id:"fg-plant-finish-"+key+"-"+i,hidden:()=>!setting()||tab!==group,
      label:text+" · "+(i?name:"Original"),on:()=>(form()[key]??0)===i,act:()=>write({[key]:i})}));
  }
  let axis:typeof axes[number]="a";
  const limbClosed=()=>!setting()||tab!=="Custom limb"||isLow(slot());
  for(const a of axes)row("axis-"+a,"Limb "+a.toUpperCase(),()=>!limbClosed(),()=>{
    axis=a;refresh();
  },{on:()=>axis===a});
  const limbNames={span:"Length",at:"Attach height",angle:"Direction",rise:"Rise",arch:"Arch",width:"Thickness",shoots:"Shoots"};
  // While a slider is held only the picture follows it. The world changes once it is let go.
  const tries=new Map<string,(n:number)=>void>();
  const tried=(id:string,key:string,min:number)=>tries.set(id,n=>{
    if(shaping())pics.shaping({...one(),form:{...form(),[key]:n+min}},turn);
  });
  for(const key of Object.keys(limbSettings) as (keyof typeof limbSettings)[]){
    const [min,max,base]=limbSettings[key];
    tries.set("fg-plant-axis-"+key,n=>{if(shaping())pics.shaping({...one(),form:{...form(),[`${axis}${key}`]:n+min}},turn);});
    slider("fg-plant-axis-"+key,limbNames[key],()=>limbClosed()||key!=="span"&&!form()[`${axis}span`],
      ()=>form()[`${axis}${key}`]??base,n=>write({[`${axis}${key}`]:n}),max,min,
      n=>!n&&key==="span"?"Off":n+(key==="angle"?"°":key==="shoots"?"":"%"));
  }
  add({id:"fg-plant-exact",hidden:()=>!setting()||tab!=="Shape",label:"Exact rotation and size",on:()=>!!form().fixed,
    act:()=>write({fixed:form().fixed?0:1})});
  for(const [group,items] of Object.entries(groups))for(const [name,text] of Object.entries(items)){
    const k=name as keyof typeof growthRanges;
    const [min,max,base]=growthRanges[k];
    tried("fg-plant-tg-"+k,k,min);
    slider("fg-plant-tg-"+k,text,()=>!setting() || group!==tab || (k==="day"&&!seasons.includes(id())) || (treeOnly.includes(group)&&isLow(slot())) ||
      (group==="Site"&&k!=="years"&&!form().years) || (k==="stubLength"&&!form().stubs) || (k==="hostScale"&&!form().epiphytes),
      ()=>form()[k]??Math.max(min,base),n=>write({[k]:n}),k==="roots"?100:max,min,
      n=>["years","day","water"].includes(k)?(!n&&k!=="water"?"Off":String(n)):form()[k]===undefined && base<min?"Auto":n+(["yaw","hue","barkHue","sunAngle","slope","heading"].includes(k)?"°":["seed","limbs","divisions","teeth"].includes(k)?"":"%"));
  }
  add({id:"fg-plant-revert",hidden:()=>!setting(),label:"Reset adjustments",act:()=>write({model:id()},true)});
  add({id:"fg-plant-share",hidden:()=>!setting()||!selected(),label:"Apply this look to all",
    act:()=>change(s=>{s.paint={...(s.paint??original),garden:{...s.paint?.garden,[slot()]:{...form()}}};})});

  const forests=()=>active()&&mode==="forests";
  const recipeKey="forge:forest-mixes:v1";
  const saved=new Map<string,string>();
  try{
    const pairs=JSON.parse(localStorage.getItem(recipeKey)??"[]");
    if(Array.isArray(pairs))for(const pair of pairs.slice(0,16)){
      if(Array.isArray(pair)&&pair.length===2&&pair.every(v=>typeof v==="string"))saved.set(pair[0],pair[1]);
    }
  }catch{/* Device storage may be unavailable. */}
  const prepared=Object.entries(woods).map(([name,rows])=>({name,rows:rows.map(([i,n]):[Choice,number]=>[typeof i==="string"?existing(i):library[i],n])}));
  function scene(mix:Sow,g:Garden,source=""){
    return pics.picture(mix.plants.map(([k,n])=>[existing(k,g[k]),n]),true,turn,source);
  }
  const mixPicture=()=>b.forestSow?scene(b.forestSow,garden()):null;
  function forest(){
    f.setMode("off","land");b.layer="forest";f.resize(0);
  }
  function mix(){
    b.forestSow=weight.length?{...(b.forestSow??{v:1,seed:359}),plants:mixWeights(weight)}:undefined;
    refresh();
  }
  function load(s:Sow,name:string){
    forest();mixName=name;weight=structuredClone(s.plants);b.forestSow=structuredClone(s);
    last="forests";show("brush");
  }
  async function use(name:string,text?:string){
    if(working)return;
    working=true;
    try{
      const {next,taken}=available(b.state);
      const pick=(g:Garden)=>{
        if(text)return openWood(text,g);
        const plan=woodDesigns(name as keyof typeof woods,g);
        return {next:plan.next,sow:{v:1 as const,seed:359,plants:plan.mix}};
      };
      let result;
      try{result=pick(next);}
      catch{
        const free={...next};
        for(const k of slots)if(!taken.has(k))delete free[k];
        result=pick(free);
      }
      if(await saveGarden(result.next))load(result.sow,name);
    }catch(e){f.refuse((e as Error).message);}
    finally{working=false;}
  }
  row("custom","Make your own",forests,()=>{
    forest();weight=[];mixName="";b.forestSow=undefined;adding=true;category="All";page=0;query="";show("library");
  });
  for(const [i,{name,rows}] of prepared.entries())
    row("wood-"+i,name,forests,()=>use(name),{kind:"tile",picture:()=>pics.picture(rows,true)});
  row("fern-falls","Fern Falls",forests,()=>use("Fern Falls",JSON.stringify(fernFalls)),{
    kind:"tile",picture:()=>scene(fernFalls.sow as Sow,fernFalls.designs)});
  for(const [i,[name,wood]] of Object.entries(forestRecipes).entries())
    row("recipe-"+i,name,forests,()=>use(name,JSON.stringify(wood)),{kind:"tile",picture:()=>scene(wood.sow as Sow,wood.designs)});
  const names=()=>[...saved.keys()];
  for(let i=0;i<16;i++){
    const name=()=>names()[i];
    row("stored-"+i,()=>name()??"",()=>forests()&&!!name(),()=>use(name(),saved.get(name())),{kind:"tile",picture:()=>{
      try{const v=openWood(saved.get(name())!,{});return scene(v.sow,v.next,"stored-"+i);}catch{return null;}
    }});
  }
  row("edit-mix","Edit mix",()=>brushing()&&wood()&&!!b.forestSow,()=>{
    weight=structuredClone(b.forestSow!.plants);show("mix");
  });
  row("mix-add","Add plants",editingMix,()=>{adding=true;query="";category="All";page=0;show("library");});
  row("mix-use","Paint forest",()=>editingMix()&&!!b.forestSow,()=>open("brush"),{tone:"primary"});
  row("mix-name","Forest name",editingMix,v=>{mixName=v?.trim().slice(0,48)??"";refresh();},{kind:"field",fits:"plain",holds:()=>mixName});
  row("mix-save","Save on this device",()=>editingMix()&&!!b.forestSow,()=>{
    const name=mixName||"My forest "+(saved.size+1);
    if(saved.size>=16&&!saved.has(name))return f.refuse("Your shelf is full. Download this mix or replace a saved one.");
    try{
      const text=JSON.stringify(woodFile(garden(),b.forestSow!)),store=new Map(saved);
      store.set(name,text);localStorage.setItem(recipeKey,JSON.stringify([...store]));
      saved.set(name,text);mixName=name;refresh();say("Saved "+name+" on this device.");
    }catch{f.refuse("Could not save here. Download the mix instead.");}
  });
  for(let i=0;i<species.length;i++){
    const plant=()=>weight[i];
    const visible=()=>editingMix()&&!!plant();
    row("ratio-"+i,()=>plant()?existing(plant()[0],garden()[plant()[0]]).name:"",visible,v=>{
      const n=Number(v);if(!Number.isInteger(n)||n<0||n>100||!plant())return;
      if(!n&&weight.length===1)return f.refuse("Keep at least one plant.");
      if(!n)weight.splice(i,1);else plant()[1]=n;
      mix();
    },{kind:"slider",slider:{value:()=>plant()?.[1]??0,max:()=>100,text:()=>String(plant()?.[1]??0)}});
  }
  row("weight-help","Set a weight to zero to remove a plant. Trees and ground cover mix separately.",editingMix,()=>{},{kind:"line"});
  const mixed=()=>!!b.forestSow&&(editingMix()||brushing()&&wood());
  for(const [key,name,min,max,base] of [["gap","Spacing",50,200,100],["vary","Size variation",0,50,20],["seed","Forest seed",0,999,359]] as const)
    slider("fg-plant-sow-"+key,name,()=>!editingMix()||!b.forestSow,()=>b.forestSow?.[key]??base,
      n=>{b.forestSow![key]=n;refresh();},max,min,n=>String(n)+(key==="seed"?"":"%"));
  slider("fg-plant-density","Density",()=>!brushing()||!!preview.selected||!!selected()||b.pickPlant||!(mixed()||b.tool==="plant"&&b.seed!=="erase"),
    ()=>wood()?250-(b.forestSow?.gap??100):b.plantDensity,n=>{
      if(wood()&&b.forestSow)b.forestSow.gap=250-n;else b.plantDensity=n;refresh();
    },200,50,n=>Math.round(n*100/150)+"%");
  row("save-mix","Download mix",()=>editingMix()&&!!b.forestSow&&!f.inXR,
    ()=>saveDesign((mixName||"Forest")+".wood",woodFile(garden(),b.forestSow!)));
  row("load-mix","Import mix",()=>forests()&&!f.inXR,async(_,file)=>{
    try{const state=b.state,text=await read(file);if(state===b.state&&forests())await use(file instanceof File?file.name.split(".")[0]:"Imported forest",text);}
    catch(e){f.refuse((e as Error).message);}
  },{kind:"file"});
  let previous=0;
  const painted=()=>b.state.marks?.filter(m=>m.sow)??[];
  const lastPaint=()=>painted().at(-1-previous%painted().length);
  row("prev-mix",()=>"Painted mix "+(painted().length-previous%painted().length)+" of "+painted().length,
    ()=>forests()&&painted().length>1,()=>{previous++;refresh();});
  row("reuse","Use painted mix",()=>forests()&&!!lastPaint(),()=>{const {without,...s}=lastPaint()!.sow!;load(s,"Painted forest");});
  row("retouch","Update painted mix",()=>editingMix()&&!!b.forestSow&&!!lastPaint(),()=>change(s=>{
    const m=s.marks![b.state.marks!.indexOf(lastPaint()!)];m.sow={...structuredClone(b.forestSow!),without:m.sow?.without};
  }));
  const visible=(id:string)=>{
    if(!active())return false;
    if(paintingCover())return id==="fg-range-plant";
    if(/^fg-plant-(season-|wind-)/.test(id))return mode==="season";
    if(/^fg-plant-(style-|shape-|reset$|fixed$|promote$)/.test(id))return shaping();
    if(id==="fg-plant-fringe")return editingMix()||brushing()&&wood()&&!b.forestSow;
    if(/^fg-plant-(mix$|weight-|real$|replant$)/.test(id))return brushing()&&wood()&&!b.forestSow;
    return brushing()&&/^fg-(size-terrain|range-plant|plant-(erase$|pick$|pose$|pad-|ground$|rejoin$|area-))/.test(id);
  };
  return {visible,group:()=>shaping()&&group,
    /** A slider's place while it is still held. False: this one isn't tried out. */
    trying(id:string,value:number){const t=tries.get(id);t?.(value);return !!t;},
    /** "Done" while a plant is shaped goes back to the brush, with that plant in hand. */
    leave(){if(!shaping()&&!editingMix())return false;open("brush");return true;},
    fromLibrary(p: Choice){return choose(p,true);}};
}
