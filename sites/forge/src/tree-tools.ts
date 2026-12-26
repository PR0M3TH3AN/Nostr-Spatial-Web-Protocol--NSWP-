import {specimenKey} from "./voxel/studio.js";
import {browserPictures} from "./tree-browser.js";
import fernFalls from "../examples/fern-falls.wood.json" with {type:"json"};
import seasons from "./tree-seasons.json" with {type:"json"};
declare const __treePrompt:string;
import { sketchTools } from "./tree-sketch-tools.js";
import { surfaceTools } from "./tree-surface-tools.js";
import { plantFile, openPlant, openWood, woodFile, saveDesign } from "./tree-files.js";
import { sites } from "./tree-slots.js";
import type { Forge } from "./forge.js";
import type { UiAction } from "nswp-sdk/ui";
import type { plantTools } from "./garden-tools.js";
import { growthRanges, type Growth } from "./growth.js";
import { flora, isLow, type Species } from "./flora.js";
import { woodDesigns,woods,designHeight,axes, finishes, limbSettings, idOf, isSlot, models, plants, slots, title, trees, variants, type Slot } from "./tree-design.js";
import { original } from "./catalog.js";
import type { Sow } from "./sown.js";

declare const __treeGenWrite:boolean;
// First deployment reads the format. Enable writing in preview builds, then after the reader has shipped.
export const treeGenWrite = typeof __treeGenWrite !== "undefined" && __treeGenWrite;
const groups = {
  "Shape": {height:"Height",spread:"Spread",lean:"Lean",yaw:"Rotation",seed:"Seed"},
  "Trunk": {girth:"Thickness",flare:"Flare",bendBy:"Bend",noise:"Surface",roots:"Surface roots",barkHue:"Bark hue"},
  "Bark": {scars:"Scars",lichen:"Lichen",grain:"Grain lean",grooves:"Groove depth",peel:"Peeling"},
  "Branches": {limbs:"Main limbs",divisions:"Forks",startAt:"First branch",lift:"Lift",rough:"Irregularity",cut:"Cut height"},
  "Leaves": {foliage:"Density",blade:"Leaf size",hang:"Droop",hue:"Leaf hue",autumn:"Autumn"},
  "Leaf shape": {curl:"Curl",fold:"Fold",tilt:"Twist",cup:"Cup",age:"Age",teeth:"Teeth",spacing:"Spacing"},
  "Site": {years:"Years",water:"Water",sunlight:"Sunlight",sunAngle:"Sun angle",fertility:"Fertility",wind:"Prevailing wind"},
  "Roots": {slope:"Slope",heading:"Downhill",exposure:"Exposure",rootReach:"Reach",branching:"Forks"},
  "Habitat": {stubs:"Dead branches",stubLength:"Stub length",epiphytes:"Epiphytes",hostScale:"Host plant size"},
  "Details": {day:"Season day",bloom:"Fruit or flowers",bloomSize:"Size"},
} as const;
const sections=[...Object.keys(groups),"Describe","Custom limb","Draw","Surface","Files"] as const;
type Group=typeof sections[number];
const treeOnly=["Describe","Custom limb","Draw","Site","Roots","Habitat"];
const around=<T>(list:readonly T[],v:T,delta=1)=>list[(list.indexOf(v)+list.length+delta)%list.length];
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
  change:Parameters<typeof plantTools>[3],plant:(kind:Species)=>void,refresh:()=>void){
  if(!treeGenWrite)return ()=>false;
  const b=f.blockout;
  const garden=()=>b.state.paint?.garden??{};
  const selected=()=>b.selectedPlant;
  const slot=()=>b.seed as Slot;
  const form=():Growth=>selected()?.form??garden()[slot()]??{};
  const id=()=>idOf(slot(),form());
  const label=(k:Slot)=>k.slice(-1)+" · "+title(k,garden()[k]);
  let choosing=false,open=false,browse=false,query="",page=0,category="All",tab:Group="Shape";
  let found:number[]=[];
  let donor:"barkFrom"|"leafFrom"|undefined;
  const active=()=>b.tool==="plant" && !b.pickPlant;
  const editing=()=>active() && isSlot(b.seed) && (open||!!selected());
  const list=()=>isLow(slot())?plants:trees;
  const searching=()=>editing() && browse;
  const categories=()=>["All",...new Set(models.map(r=>r[1]).filter(k=>k!=="tree"))];
  const search=()=>{
    page=0;
    const words=query.toLowerCase().trim().split(/\s+/);
    found=[];
    for(const [i,[name,kind]] of models.entries()){
      if(isLow(slot())===(kind==="tree") || (category!=="All" && kind!==category))continue;
      const text=(name+" "+kind).toLowerCase();
      if(words.every(w=>text.includes(w)))found.push(i);
    }
    refresh();
  };
  const write=(patch:Growth,reset=false)=>change(s=>{
    const next=reset?{...patch}:{...form(),...patch};
    for(const k of Object.keys(next) as (keyof Growth)[])if(next[k]===undefined)delete next[k];
    const p=s.plants?.find(q=>q.form && specimenKey(q)===b.specimen);
    if(p)p.form=next;
    else s.paint={...(s.paint??original),garden:{...s.paint?.garden,[slot()]:next}};
  });
  let returnKind:Species|undefined;
  const cancelNew=()=>{
    if(returnKind!==undefined && browse && !selected() && !garden()[slot()])plant(returnKind);
    returnKind=undefined;
  };
  const enter=(k:Slot,pick=false,filter="All")=>{
    returnKind=pick && b.seed!=="erase"?b.seed:undefined;
    plant(k);donor=undefined;choosing=false;open=true;browse=pick;category=filter;query="";tab="Shape";search();
  };
  const start=(kinds:readonly Slot[])=>kinds.find(k=>garden()[k])??kinds[0];
  const size=6;
  const picture=browserPictures(i=>searching() && found.slice(page*size,page*size+size).includes(i),refresh);
  for(const [type,caption] of [["tree","Browse trees"],["plant","Browse plants"],["grass","Grasses"]] as const){
    add({id:"fg-plant-library-"+type,label:caption,hidden:()=>!active()||editing(),
      act(){
        const pool=type==="tree"?trees:plants;
        const free=pool.find(k=>!garden()[k]);
        if(!free)return f.refuse("All designs in use. Open Tree Gen to edit a design.");
        enter(free,true,type==="grass"?"grass":"All");
      }});
  }
  // A short list of already planted species lets artists reuse a design
  // without allocating another slot or cycling through all 26.
  let designsOpen=false,designPage=0;
  const designed=()=>(b.seed!=="erase"&&isLow(b.seed)?plants:trees).filter(k=>garden()[k]);
  const libraryClosed=()=>!active()||editing()||!!selected()||b.seed==="erase";
  const savedPage=()=>designPage%Math.max(1,Math.ceil(designed().length/4));
  add({id:"fg-plant-garden",hidden:()=>libraryClosed()||!designed().length,
    label:()=>"My designs · "+designed().length,on:()=>designsOpen,
    act(){designsOpen=!designsOpen;designPage=0;refresh();}});
  for(let row=0;row<4;row++){
    const at=()=>designed()[savedPage()*4+row];
    add({id:"fg-plant-garden-"+row,hidden:()=>libraryClosed()||!designsOpen||!at(),
      label:()=>at()?label(at()):"",on:()=>at()===b.seed,
      act(){const k=at();if(k){designsOpen=false;open=false;browse=false;plant(k);refresh();}}});
  }
  add({id:"fg-plant-garden-more",hidden:()=>libraryClosed()||!designsOpen||designed().length<=4,
    label:()=>"More designs · "+(savedPage()+1)+" / "+Math.ceil(designed().length/4),
    act(){designPage=savedPage()+1;refresh();}});
  add({id:"fg-plant-studio",label:()=>editing()?"Done designing":"Tree Gen Studio",
    hidden:()=>!active() || !!selected() && !isSlot(b.seed),on:editing,
    act(){
      if(editing()){cancelNew();open=false;choosing=false;browse=false;b.specimen=undefined;b.singlePlant=false;refresh();return;}
      const k=isSlot(b.seed)?b.seed:start(b.seed!=="erase"&&isLow(b.seed)?plants:trees);
      enter(k,!garden()[k]);
    }});
  const setting=()=>editing()&&!browse&&!choosing;

  add({id:"fg-plant-cancel-browse",hidden:()=>!searching(),
    label:"Close library",act(){cancelNew();browse=false;donor=undefined;choosing=false;open=!!selected()||!!garden()[slot()];refresh();}});
  const used=()=>list().filter(k=>garden()[k] || k===slot());
  add({id:"fg-plant-single",hidden:()=>!setting()||!!selected(),
    label:()=>b.singlePlant?"Tap ground · Cancel":"Place one and edit",on:()=>b.singlePlant,
    act(){b.singlePlant=!b.singlePlant;refresh();}});
  add({id:"fg-plant-slot",hidden:()=>!setting()||!!selected()||used().length<2,
    label:()=>"Next design · "+label(slot()),act:()=>enter(around(used(),slot()))});
  add({id:"fg-plant-next-empty",hidden:()=>!setting()||!!selected()||!list().some(k=>!garden()[k]),
    label:"New design",act:()=>enter(list().find(k=>!garden()[k])!,true)});
  add({id:"fg-plant-catalog",hidden:()=>!editing()||choosing||browse&&!selected()&&!garden()[slot()],
    label:()=>browse?"Edit · "+title(slot(),form()):(selected()?"Only this plant · ":"Change all "+slot().slice(-1)+" · ")+title(slot(),form()),
    act(){donor=undefined;browse=!browse;query="";category="All";search();}});
  add({id:"fg-plant-search",kind:"field",label:"Search plants",holds:()=>query,fits:"plain",hidden:()=>!searching(),
    act(v){query=(v??"").slice(0,64);search();}});
  add({id:"fg-plant-family",label:()=>"Type · "+category,hidden:()=>!searching()||!isLow(slot()),
    act(){category=around(categories(),category);search();}});
  for(const type of ["All","grass","flower","fern","shrub","aquatic"]){
    add({id:"fg-plant-filter-"+type,hidden:()=>!searching()||!isLow(slot()),
      label:type[0].toUpperCase()+type.slice(1),on:()=>category===type,act(){category=type;search();}});
  }
  add({id:"fg-plant-count",kind:"line",act(){},hidden:()=>!searching(),
    label:()=>!found.length?"No matches · clear search":(page*size+1)+"–"+Math.min(page*size+size,found.length)+" of "+found.length});
  for(let i=0;i<size;i++){
    const row=()=>found[page*size+i];
    add({id:"fg-plant-result-"+i,kind:"tile",picture:()=>picture(row()),hidden:()=>!searching()||row()===undefined,
      label:()=>models[row()]?.[0]??"",on:()=>id()===row(),
      act(){
        const model=row();
        if(model===undefined || !searching())return;
        // Normalize to the species' native scale inside the existing Forge placement envelope.
        const height=designHeight(model);
        returnKind=undefined;
        browse=false;
        const source=donor;
        donor=undefined;
        if(source)return write({[source]:model});
        if(selected())return write({model,height,fixed:1},true);
        return write({model,height},true);
      }});
  }
  for(const delta of [-1,1])add({id:"fg-plant-page-"+(delta>0?"next":"back"),label:delta>0?"More results":"Previous results",
    hidden:()=>!searching()||found.length<=size,act(){const n=Math.ceil(found.length/size);page=(page+delta+n)%n;refresh();}});
  add({id:"fg-plant-variant",hidden:()=>!setting(),label:()=>"Growth · "+variants(id())[form().variant??0],
    act:()=>write({variant:((form().variant??0)+1)%variants(id()).length})});
  add({id:"fg-plant-part",hidden:()=>!editing()||browse,label:()=>choosing?"Back · "+tab:"Adjust · "+tab,
    act(){choosing=!choosing;refresh();}});
  for(const group of sections)add({id:"fg-plant-section-"+group.toLowerCase().replace(" ","-"),label:group,
    hidden:()=>!editing()||!choosing||isLow(slot())&&treeOnly.includes(group)||group==="Files"&&f.inXR,
    on:()=>tab===group,act(){tab=group;choosing=false;refresh();}});
  sketchTools(f,add,slider,()=>!setting()||tab!=="Draw"||isLow(slot()),form,write,refresh);
  surfaceTools(f,add,slider,()=>!setting()||tab!=="Surface",form,write,refresh);
  for(const [key,name] of [["soil","Soil"],["terrain","Land"],["host","Epiphyte"]] as const){
    const options=sites[key];
    add({id:"fg-plant-site-"+key,label:()=>name+" · "+options[form()[key]??0],
      hidden:()=>!setting()||isLow(slot())||(key==="host"?tab!=="Habitat"||!form().epiphytes:tab!=="Site"||!form().years),
      act:()=>write({[key]:((form()[key]??0)+1)%options.length})});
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
    add({id:"fg-plant-donor-"+key,hidden,label:()=>part+" · "+(models[form()[key]??-1]?.[0]??"Native"),
      act(){donor=key;browse=true;query="";category="All";search();}});
    add({id:"fg-plant-original-"+key,hidden:()=>hidden()||form()[key]===undefined,label:"Restore native "+part.toLowerCase(),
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
    add({id:"fg-plant-tg-"+key,hidden:()=>!setting()||tab!==group,
      label:()=>text+" · "+options[form()[key]??0],
      act:()=>write({[key]:((form()[key]??0)+1)%options.length})});
  }
  let axis:typeof axes[number]="a";
  const limbClosed=()=>!setting()||tab!=="Custom limb"||isLow(slot());
  add({id:"fg-plant-axis",hidden:limbClosed,label:()=>"Limb · "+axis.toUpperCase(),
    act(){axis=around(axes,axis);refresh();}});
  const limbNames={span:"Length",at:"Attach height",angle:"Direction",rise:"Rise",arch:"Arch",width:"Thickness",shoots:"Shoots"};
  for(const key of Object.keys(limbSettings) as (keyof typeof limbSettings)[]){
    const [min,max,base]=limbSettings[key];
    slider("fg-plant-axis-"+key,limbNames[key],()=>limbClosed()||key!=="span"&&!form()[`${axis}span`],
      ()=>form()[`${axis}${key}`]??base,n=>write({[`${axis}${key}`]:n}),max,min,
      n=>!n&&key==="span"?"Off":n+(key==="angle"?"°":key==="shoots"?"":"%"));
  }
  add({id:"fg-plant-pose",hidden:()=>!setting()||tab!=="Shape",label:"Exact rotation and size",on:()=>!!form().fixed,
    act:()=>write({fixed:form().fixed?0:1})});
  for(const [group,items] of Object.entries(groups))for(const [name,text] of Object.entries(items)){
    const k=name as keyof typeof growthRanges;
    const [min,max,base]=growthRanges[k];
    slider("fg-plant-tg-"+k,text,()=>!setting() || group!==tab || (k==="day"&&!seasons.includes(id())) || (treeOnly.includes(group)&&isLow(slot())) ||
      (group==="Site"&&k!=="years"&&!form().years) || (k==="stubLength"&&!form().stubs) || (k==="hostScale"&&!form().epiphytes),
      ()=>form()[k]??Math.max(min,base),n=>write({[k]:n}),k==="roots"?100:max,min,
      n=>["years","day","water"].includes(k)?(!n&&k!=="water"?"Off":String(n)):form()[k]===undefined && base<min?"Auto":n+(["yaw","hue","barkHue","sunAngle","slope","heading"].includes(k)?"°":["seed","limbs","divisions","teeth"].includes(k)?"":"%"));
  }
  add({id:"fg-plant-revert",hidden:()=>!setting(),label:"Reset adjustments",act:()=>write({model:id()},true)});
  add({id:"fg-plant-share",hidden:()=>!setting()||!selected(),label:()=>"Copy to design "+slot().slice(-1),
    act:()=>change(s=>{s.paint={...(s.paint??original),garden:{...s.paint?.garden,[slot()]:{...form()}}};})});

  const forest=()=>b.tool==="land"&&b.layer==="forest";
  const mixing=()=>forest()&&!!b.forestSow;
  let weights:[Species,number][]=[];
  add({id:"fg-plant-ingredients",hidden:()=>!mixing(),kind:"line",act(){},
    label:()=>{
      const mix=b.forestSow?.plants??[];
      return mix.slice(0,4).map(([k])=>isSlot(k)?title(k,garden()[k]):flora[k].name).join(" · ")+(mix.length>4?" +"+(mix.length-4):"");
    }});
  const defaults=()=>slots.filter(k=>garden()[k]).map((k):[Species,number]=>[k,50]);
  const load=(s:Sow)=>{mixPage=0;b.forestSow=structuredClone(s);weights=structuredClone(s.plants);refresh();};
  add({id:"fg-plant-sow",hidden:()=>!forest(),label:()=>mixing()?"Custom mix · On":"Custom mix",on:mixing,
    act(){
      if(mixing()){b.forestSow=undefined;refresh();return;}
      const rows=defaults();
      load({v:1,seed:359,plants:mixWeights(rows.length?rows:[["treeA",50],["pine",50]])});
    }});
  let presets=false;
  add({id:"fg-plant-groves",hidden:()=>!forest(),label:()=>presets?"Hide forest recipes":"Choose forest recipe",
    act(){presets=!presets;refresh();}});
  for(const [i,name] of (Object.keys(woods) as (keyof typeof woods)[]).entries()){
    add({id:"fg-plant-wood-"+i,label:name,hidden:()=>!forest()||!presets,
      async act(){
        try{
          const {next,mix}=woodDesigns(name,garden());
          await change(s=>{s.paint={...(s.paint??original),garden:next};});
          if(!mix.every(([k])=>garden()[k]?.model===next[k as Slot]?.model))return;
          presets=false;
          load({v:1,seed:359,plants:mix});
        }catch(e){f.refuse((e as Error).message);}
      }});
  }
  const applyMix=async(text:string)=>{
    const {next,sow}=openWood(text,garden());
    await change(s=>{s.paint={...(s.paint??original),garden:next};});
    if(sow.plants.every(([k])=>!isSlot(k)||JSON.stringify(garden()[k])===JSON.stringify(next[k]))){
      presets=false;
      load(sow);
    }
  };
  add({id:"fg-plant-fern-falls",hidden:()=>!forest()||!presets,label:"Fern Falls · Pacific Northwest",
    async act(){
      try{await applyMix(JSON.stringify(fernFalls));}
      catch(e){f.refuse((e as Error).message);}
    }});
  const choices=[...slots,"oak","pine","fern","grass","coconut","treefern","banana","swordfern","longgrass","elephantear","bamboo"] as const;
  const visible=()=>choices.filter(k=>!isSlot(k)||garden()[k]||weights.some(([key])=>key===k));
  let mixPage=0;
  const mixSize=4;
  const pages=()=>Math.ceil(visible().length/mixSize);
  add({id:"fg-plant-more-weights",hidden:()=>!mixing()||pages()===1,
    label:()=>"Mix plants · "+(1+mixPage%pages())+" / "+pages(),
    act(){mixPage=(mixPage+1)%pages();refresh();}});
  for(let rowIndex=0;rowIndex<mixSize;rowIndex++){
    const at=()=>visible()[mixPage%pages()*mixSize+rowIndex];
    const weight=()=>weights.find(([key])=>at()===key);
    const hidden=()=>!mixing()||!at();
    // Slider labels are constant in both palettes. Put the species and its normalized share beside each.
    add({id:"fg-plant-share-"+rowIndex,hidden,kind:"line",act(){},label:()=>{const k=at();return !k?"":(isSlot(k)?label(k):flora[k].name)+" · "+(b.forestSow?.plants.find(([key])=>key===k)?.[1]??0)+"%";}});
    slider("fg-plant-ratio-"+rowIndex,"Weight",hidden,()=>weight()?.[1]??0,n=>{
      const k=at(),row=weight();if(!k)return;
      if(!n && !weights.some(([key,w])=>key!==k&&w))return f.refuse("Keep one plant in this mix.");
      if(row)row[1]=n;else weights.push([k,n]);
      b.forestSow!.plants=mixWeights(weights);refresh();
    },100,0,String);
  }
  for(const [key,name,min,max,base] of [["gap","Spacing",50,200,100],["vary","Size variation",0,50,20],["seed","Forest seed",0,999,359]] as const)
    slider("fg-plant-sow-"+key,name,()=>!mixing(),()=>b.forestSow?.[key]??base,
      n=>{b.forestSow![key]=n;refresh();},max,min,n=>String(n)+(key==="seed"?"":"%"));
  add({id:"fg-plant-save-mix",label:"Save forest mix",hidden:()=>!mixing()||f.inXR,
    act:()=>saveDesign("Forest.wood",woodFile(garden(),b.forestSow!))});
  add({id:"fg-plant-load-mix",label:"Open forest mix",kind:"file",hidden:()=>!forest()||f.inXR,
    async act(_,file){
      try{
        const target=b.state;
        const text=await read(file);
        if(!forest()||target!==b.state)return;
        await applyMix(text);
      }catch(e){f.refuse((e as Error).message);}
    }});
  let previous=0;
  const saved=()=>b.state.marks?.filter(m=>m.sow)??[];
  const last=()=>saved().at(-1-previous%saved().length);
  add({id:"fg-plant-prev-mix",hidden:()=>!forest()||saved().length<2,
    label:()=>"Painted mix · "+(saved().length-previous%saved().length)+" of "+saved().length,
    act(){previous=(previous+1)%saved().length;refresh();}});
  add({id:"fg-plant-reuse",hidden:()=>!forest()||!last(),label:"Load painted mix",
    act(){const {without,...s}=last()!.sow!;load(s);}});
  add({id:"fg-plant-retouch",hidden:()=>!mixing()||!last(),label:"Update painted mix",
    act:()=>change(s=>{const m=s.marks![b.state.marks!.indexOf(last()!)];m.sow={...structuredClone(b.forestSow!),without:m.sow?.without};})});
  return editing;
}
