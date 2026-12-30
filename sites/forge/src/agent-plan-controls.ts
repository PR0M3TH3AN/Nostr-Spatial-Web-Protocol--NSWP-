// The same three decisions on the desktop strip and the editor's wrist page.
// The worker, shelf, outlines and scripted builder load on first use.
import { Vector3 } from "three";
import type { UiAction } from "nswp-sdk/ui";
import type { Forge } from "./forge.js";
import { registerPlanCommands } from "./workshop.js";
import type { LocalPlans, Phase } from "./agent-ask.js";

type Press="ask"|"build"|"change"|"no"|"move"|"vary"|"stop"|"back"|"keep"|"retry";
const labels:Record<Press,string>={
  ask:"Ask an agent",build:"Build it",change:"Change something",no:"No",move:"Move it",
  vary:"Next design",stop:"Stop",back:"Take it back",keep:"Keep it",retry:"Check here"
};
const choices:Record<Phase,Press[]>={
  idle:["ask"],checking:["stop"],review:["build","change","no"],
  change:["vary","move","no"],building:["stop"],done:["back","keep"],
  removing:[],problem:["retry","move","no"]
};


function controls(f:Forge){
  let job:LocalPlans|undefined,loading=false,demo=false,offered=false,ask:(()=>void)|undefined;
  const phase=():Phase=>job?.phase??"idle";
  const line=()=>phase()==="idle"?"":job?.line??"";
  const editing=()=>!f.published&&!f.playing&&!f.bench?.active&&!f.guest?.standing&&!f.pen.finishing&&!f.pen.reviews.open;
  const visible=()=>editing()&&(offered||phase()==="idle"&&!!(ask&&f.guest?.welcome));
  const keys=()=>choices[phase()].filter(k=>k!=="vary"||demo);
  registerPlanCommands(f,async(command,input)=>{
    if(!editing()||loading)return {ok:false,error:"Return to the world editor and finish the current step."};
    if(!job){
      const before=f.recipe(),session=f.gameSession;
      loading=true;
      try{
        const {LocalPlans}=await import("./agent-ask.js");
        if(session!==f.gameSession||before!==f.recipe()||!editing())return {ok:false,error:"The world changed. Try again."};
        job=new LocalPlans(f,()=>{
          if(phase()==="idle")offered=false;
          else if(phase()==="review"||demo&&phase()==="problem")offered=true;
          updateRows();f.refreshActions();
        });
      }catch{return {ok:false,error:"The plan tools couldn’t open. Try again."};}
      finally{loading=false;}
    }
    if(command==="camp"){
      if(job.phase!=="idle")return {ok:false,error:"Finish this plan first."};
      demo=true;
      await job.ask(here());
      return phase()==="review"?{ok:true,approval:true,summary:line()}:{ok:false,error:line()};
    }
    if(command==="propose"&&(job.phase==="idle"||job.phase==="change"))demo=false;
    return job.run(command,input);
  });
  function here(){
    const standing=f.standing;
    if(standing){
      const front=f.editorCamera?.getWorldDirection(new Vector3()).setY(0).normalize();
      return {x:standing.x+4.5*(front?.x??0),z:standing.z+4.5*(front?.z??-1)};
    }
    const p=f.performancePlace();
    return {x:p?.x??0,z:p?.z??0};
  }
  const revision=()=>job?.revision??0;
  async function press(key:Press,shown:number){
    if(!visible()||revision()!==shown||!keys().includes(key))return;
    if(key==="ask")return ask?.();
    if(key==="retry")return job?.retry(here());
    if(key==="build")return job?.build();
    if(key==="change")return job?.change();
    if(key==="vary")return job?.vary();
    if(key==="move")return job?.move();
    if(key==="back")return job?.takeBack();
    job?.stop();
  }
  // Register only a live decision. The id belongs to this particular offer,
  // so an old hit dispatched after a repaint cannot approve its replacement.
  const rows:UiAction[]=[];
  let changed:((rows:UiAction[])=>void)|undefined,drawn="";
  function updateRows(){
    const shown=revision(),state=visible()?phase()+shown:"";
    if(state===drawn)return;
    drawn=state;
    rows.length=0;
    if(state){
      const hidden=()=>!f.inXR||!visible();
      if(phase()!=="idle")rows.push({id:"fg-agent-plan-line",section:"forge",kind:"line",hidden,label:line,act(){}});
      for(const key of keys())rows.push({
        id:"fg-agent-plan-"+key+(key==="stop"?"":"-"+shown),section:"forge",label:labels[key],
        hidden:()=>hidden()||revision()!==shown||!keys().includes(key),
        tone:key==="stop"?"warn":key==="build"||key==="ask"?"primary":"normal",
        act:()=>press(key,shown)
      });
    }
    changed?.(rows);
  }
  function connect(show:(rows:UiAction[])=>void,invite:()=>void){
    changed=show;ask=invite;updateRows();
  }
  return {phase,line,visible,press,revision,rows,keys,updateRows,connect};
}
const editors=new WeakMap<Forge,ReturnType<typeof controls>>();
function editor(f:Forge){
  let entry=editors.get(f);
  if(!entry)editors.set(f,entry=controls(f));
  return entry;
}
export function planRows(f:Forge):UiAction[]{
  return editor(f).rows;
}

export function connectPlans(f:Forge,c:{add(...rows:UiAction[]):void;remove(id:string):void},invite:()=>void){
  let installed:string[]=[];
  editor(f).connect(rows=>{
    const old=installed;
    installed=rows.map(r=>r.id);
    for(const id of old)if(!installed.includes(id))c.remove(id);
    if(rows.length)c.add(...f.wrist.rows(...rows));
  },invite);
}

export function planStrip(f:Forge,root:ShadowRoot){
  const ui=editor(f);
  let strip:ReturnType<typeof mount>|undefined;
  return (hidden:boolean)=>{
    ui.updateRows();
    if(hidden||!ui.visible()){
      strip?.remove();strip=undefined;return;
    }
    (strip??=mount(ui,root)).draw();
  };
}

function mount(ui:ReturnType<typeof controls>,root:ShadowRoot){
  const box=document.createElement("section"),style=document.createElement("style");
  box.className="local-plan";box.setAttribute("aria-label","Agent plan");
  style.textContent=`
  .local-plan{position:fixed;bottom:62px;left:50%;transform:translateX(-50%);z-index:4;
    max-width:calc(100vw - 32px);width:max-content;display:grid;gap:7px;padding:9px;
    background:#19201ffc;color:#f7fcfa;border:1px solid #53736b;border-radius:13px;
    box-shadow:0 4px 16px #0005;pointer-events:auto;text-align:center}
  .local-plan p{margin:1px 6px;max-width:360px;white-space:normal;text-wrap:balance;line-height:1.45}
  .local-plan div{display:flex;gap:6px;flex-wrap:wrap;justify-content:center}
  .local-plan button{padding:0 14px;min-height:42px;justify-content:center;background:#343e3d;font-weight:600}
  .local-plan button:first-child{background:#97f1d8;color:#102b24}
  .local-plan button:hover,.local-plan button:focus-visible{outline:2px solid white}
  .local-plan[data-phase=idle]{padding:3px;border-radius:10px}
  .local-plan[data-phase=idle] button{min-height:34px;color:#aaf6de;background:transparent}
  .local-plan[data-phase=idle] button:before{content:"✧";font-size:20px}
  .local-plan[data-phase=idle] p{font-size:12px;color:#bdc9c5}
  .local-plan[data-phase=building] button{min-width:160px;background:#ffba90}
  @media(max-height:500px){.local-plan{bottom:6px}}
  `;
  const words=document.createElement("p"),bar=document.createElement("div");
  words.setAttribute("aria-live","polite");
  box.append(words,bar);root.append(style,box);
  let last="",revision=-1;
  return {remove(){box.remove();style.remove();},draw(){
    const phase=ui.phase(),line=ui.line();
    if(last!==line){words.textContent=last=line;words.hidden=!line;}
    const shown=ui.revision();
    if(box.dataset.phase===phase&&revision===shown)return;
    revision=shown;
    box.dataset.phase=phase;
    bar.replaceChildren(...ui.keys().map(key=>{
      const button=document.createElement("button");
      button.dataset.id="fg-agent-plan-"+key;button.textContent=labels[key];
      button.onclick=()=>void ui.press(key,shown);
      return button;
    }));
  }};
}
