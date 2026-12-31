import { maySeeLogic } from "./logic-view.js";
import { buildView } from "./build-view.js";
import {decalPicture} from "./build-choices.js";
import {freeShapes} from "./new-kinds.js";
import {picture} from "./shape-tools.js";
import { buildMode,drawsPieces,chooseMode,modes,parts,type Workspace } from "./build-mode.js";
import { gridName,grids,partFits,partTool,projection,rack,recent,reuse,stepGrid,symbols,tabName,tabs,toolOn,useTool } from "./build-tools.js";
import { forField } from "./list-keys.js";
import { roomLooks } from "./room-looks.js";
import { toolPaths } from "./tool-icons.js";
import type { inspector } from "./inspector.js";
import type { Forge } from "./forge.js";
import type { ArmTool } from "./arm-workspace.js";
import type { WorldKit } from "../../shared/world.js";

export function buildDesk(f:Forge,kit:WorldKit,host:HTMLElement,root:ShadowRoot,wide:MediaQueryList,
  sheet:ReturnType<typeof inspector>,buttons:Map<ArmTool,HTMLButtonElement>){
  const s=buildMode(f),b=f.blockout;
  const style=document.createElement("style");
  style.textContent=`
    /* Over Studio's panels too. */
    :host([data-menu]) {z-index:13}
    .bm {background:var(--panel);border:1px solid var(--line);border-radius:10px;display:flex;gap:3px;padding:5px;pointer-events:auto}
    .bm button,.mode-pick {display:flex;align-items:center;white-space:nowrap;gap:7px;min-height:32px;border-radius:6px;flex:none}
    .bm button:is([aria-pressed=true],.over),button.mode-pick,.mode button.mode-pick {background:#eee;color:#171717}
    .bm button[hidden]{display:none}
    .bm button svg,.mode-pick svg{width:18px;height:18px;flex:none}
    .bm.menu {position:fixed;z-index:30;flex-direction:column;box-shadow:0 8px 24px #0005}
    .bm.menu button {width:174px;justify-content:start;min-height:42px}
    .bm.rack {flex-direction:column;overflow:auto;scrollbar-width:thin}
    .bm.rack button {justify-content:start;width:100%}
    .bm.rack .fold {color:#bbb;font-weight:600;font-size:12px;border-top:1px solid #444;border-radius:0}
    /* No scroll bar: the edge fades where there's more. */
    .bm.bar,.bm.recent{overflow:auto hidden;scrollbar-width:none;--from:0px;--to:0px;
      mask-image:linear-gradient(90deg,transparent,#000 var(--from),#000 calc(100% - var(--to)),transparent)}
    .bm[data-before]{--from:36px}
    .bm[data-after]{--to:36px}
    .bm.recent button {min-height:38px}
    .bm.recent i {width:24px;height:24px;border-radius:5px}
    .bm.bar button:nth-child(5),.bm.bar button:nth-child(8){margin-left:7px}
    .bm.plan {flex-direction:column;align-items:stretch}
    .bm.plan canvas {width:210px}
    :host([data-expanded]) .bm:not(.menu),:host([data-explore]) .bm,:host([data-drawing]) .bm.menu {display:none}
    :host([data-drawing]) .bm {pointer-events:none;opacity:.6}
    :host([data-bm]) :is(.rail,.grips) {display:none}
    @media not all and ${wide.media}{
      :host([data-bm]){width:calc(100vw - 96px);overflow:visible}
      :host([data-bm]) nav{box-sizing:border-box;max-width:100%;overflow-x:auto}
      :host([data-bm]) nav hr{display:none}
      :host([data-bm]) nav :is(.mode-pick,.drawer-toggle){order:-2;min-height:44px}
      /* Undo is among the first four, also with "Done" there. */
      :host([data-bm]) nav [data-tool=Undo]{order:-1}
      /* Undo stands before the door, also with something in hand. */
      :host([data-bm][data-in-hand]) nav [data-tool=Turn]{order:0}
      /* It stands in the drawer among Build's tools. */
      :host([data-bm]) nav [data-tool=Library]{display:none}
      /* Four a row, and a strip stops at whole buttons. */
      :host([data-bm]) nav,.bm.bar,.bm.recent{--across:4;scroll-snap-type:x mandatory;scroll-padding:0 6px}
      .bm.rack{--across:4}
      :host([data-bm]) nav button,.bm:is(.bar,.recent) button{flex:0 0 calc((100% - (var(--across) - 1)*3px)/var(--across));
        box-sizing:border-box;min-width:0;margin:0!important;padding:0 2px;scroll-snap-align:start}
      .bm:not(.menu){box-sizing:border-box;max-width:100%;border:0;border-top:1px solid var(--line);border-radius:0;background:none}
      .bm:not(.menu,.plan) button{min-height:44px;gap:2px;white-space:normal;line-height:1.15}
      .bm.recent i{width:18px;height:18px}
      .bm.rack{display:grid;grid-template-columns:repeat(var(--across),minmax(0,1fr));overflow:visible}
      .bm.rack button{justify-content:center;padding:2px;min-height:48px}
      .bm.rack p{grid-column:1/-1;margin:3px 5px 0;color:#bbb;font-size:12px;font-weight:600}
      .bm.plan button{flex-direction:row;justify-content:start}
      .bm.plan canvas{width:100%;height:auto}
      :host([data-bm][data-tools-open]){overflow-y:auto;overscroll-behavior:contain}
      :host([data-bm][data-tools-open]) :is(.told,output),:host([data-bm]:not([data-tools-open])) :is(.bm.rack,output,.where:not([data-warn])){display:none}
      /* What a low screen has no room for below the bar stands in the open drawer. */
      @media(min-height:701px){:host([data-bm][data-tools-open]) .bm.recent{display:none}}
      @media(min-height:441px){:host([data-bm][data-tools-open]) .bm:is(.bar,.plan){display:none}}
      :host([data-bm]:not([data-tools-open])){overflow:hidden}
      @media(min-width:520px){:host([data-bm]) nav,.bm:not(.menu,.plan){--across:8}}
      @media(max-height:700px){:host([data-bm]:not([data-tools-open])) .bm.recent{display:none}}
      @media(max-height:440px){
        :host([data-bm]:not([data-tools-open])) .bm:not(.menu){display:none}
        :host([data-bm][data-tools-open]){max-height:calc(100dvh - 20px)}
        .bm.plan canvas{width:210px}
      }
      :host([data-bm][data-drawing]),:host([data-bm][data-drawing]) *{pointer-events:none!important}
    }
    @media ${wide.media}{
      .bm:not(.menu){position:fixed;box-sizing:border-box;box-shadow:0 3px 10px #0002}
      .bm.rack{left:var(--edge);top:var(--below);bottom:var(--edge);width:168px}
      .bm.bar,.bm.recent{left:184px;right:16px;width:fit-content;max-width:calc(100vw - 210px)}
      :host([data-beside]) :is(.bm.bar,.bm.recent,.told){max-width:calc(100vw - 212px - var(--side))}
      .bm.bar{top:var(--below)}
      .bm.recent{bottom:58px}
      :host([data-bm]) output{left:184px;transform:none;max-width:calc(100vw - 320px);white-space:nowrap}
      :host([data-bm]) output span{overflow:hidden;text-overflow:ellipsis}
      :host([data-bm]) .told{left:184px;transform:none;bottom:calc(66px + var(--strip,50px))}
      /* The bar has the first row to itself. */
      :host([data-bm]) .options{left:184px;top:calc(var(--below) + 52px)}
      :host([data-bm]) .steer{top:calc(var(--below) + 52px)}
      :host([data-bm]) [data-id=forge-building][data-apart]{top:calc(var(--below) + 106px)}
      .bm.plan{left:184px;top:calc(var(--below) + 112px)}
      @media(max-width:1080px){.bm.bar [data-build^="Grid"] span{display:none}.bm.bar{gap:0}.bm.bar button{padding:0 5px}.bm.bar button:is(:nth-child(5),:nth-child(8)){margin-left:3px}}
    }
  `;
  function box(cls:string){
    const e=document.createElement("div");e.className="bm "+cls;e.hidden=true;return e;
  }
  const menu=box("menu"),rail=box("rack"),bar=box("bar"),strip=box("recent"),plan=box("plan");
  root.append(style,menu,bar,rail,strip,plan);
  const edges=(el:HTMLElement)=>{
    el.toggleAttribute("data-before",el.scrollLeft>1);
    el.toggleAttribute("data-after",el.scrollWidth-el.clientWidth-el.scrollLeft>1);
  };
  const sized=typeof ResizeObserver==="function"?new ResizeObserver(all=>all.forEach(e=>edges(e.target as HTMLElement))):undefined;
  for(const el of [bar,strip]){
    sized?.observe(el);
    el.addEventListener("scroll",()=>edges(el),{passive:true});
    el.addEventListener("wheel",e=>{
      if(e.deltaX||e.ctrlKey||el.scrollWidth<=el.clientWidth)return;
      e.preventDefault();el.scrollLeft+=e.deltaY;
    },{passive:false});
  }
  function button(label:string,fn:()=>void,on?:boolean,icon?:ArmTool){
    const el=document.createElement("button");el.type="button";el.dataset.build=label;
    if(icon)el.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="'+toolPaths[icon]+'"/></svg>';
    el.append(label);el.onclick=()=>{el.blur();fn();};
    if(on!==undefined)el.setAttribute("aria-pressed",String(on));
    return el;
  }
  const native=(k:ArmTool)=>buttons.get(k)?.click();
  const pick=button("",()=>{});pick.className="mode-pick editing";pick.style.touchAction="none";
  pick.setAttribute("aria-haspopup","true");
  const drawer=button("Tools",()=>setDrawer(!host.hasAttribute("data-tools-open")));
  drawer.className="drawer-toggle";
  drawer.setAttribute("aria-expanded","false");
  function setDrawer(open:boolean){
    if(wide.matches && !host.hasAttribute?.("data-tools-open"))return;
    host.toggleAttribute("data-tools-open",open);
    drawer.setAttribute("aria-expanded",String(open));
    host.scrollTop=0;
  }
  function mount(nav:HTMLElement){
    setDrawer(false);
    if(wide.matches)nav.querySelector(".mode")!.replaceChildren(pick);
    else nav.prepend(pick,drawer);
  }
  s.desk={
    remember(name){if(!f.inXR)s.panel[name]={shown:!sheet.host.hidden,focus:sheet.focus()};},
    restore(name,page,tool,asked){
      if(f.inXR)return;
      queueMicrotask(()=>{
        if(s.name!==name||f.inXR)return;
        const saved=s.panel[name];
        if(f.elevation?.open)sheet.open(false,"Heightmap");
        // A phone keeps the world in sight. The panel opens for a tool that needs it, and from Properties.
        else if(!wide.matches&&name==="Build"&&!(asked&&b.selectedBlock))sheet.dismiss();
        else if(page==="Materials"&&b.selectedBlock&&b.selectedBlock.type!=="room")sheet.open(true,"Surfaces");
        else if(tool||name==="Build"&&!saved)sheet.open(true);
        else if(saved?.shown)sheet.open(false,saved.focus);
        else sheet.dismiss();
      });
    }
  };
  const close=()=>{menu.hidden=true;host.toggleAttribute("data-menu",false);pick.setAttribute("aria-expanded","false");};
  const choose=(mode:Workspace)=>{
    close();setDrawer(false);
    if(f.worldsShown?.())f.closeWorlds?.();
    chooseMode(f,mode,()=>native("Studio"));
  };
  const place=(el:HTMLElement)=>{
    const r=el.getBoundingClientRect();
    menu.hidden=false;host.toggleAttribute("data-menu",true);menu.style.left=Math.min(innerWidth-menu.offsetWidth-8,r.left)+"px";
    menu.style.top=Math.min(innerHeight-menu.offsetHeight-8,r.bottom+5)+"px";
  };
  function open(){
    menu.replaceChildren();
    modes.forEach((mode,i)=>{
      const row=button(mode,()=>choose(mode),mode===s.name,mode==="Build"?"Room":mode);
      row.setAttribute("aria-keyshortcuts","Shift+"+(i+1));
      if(mode===s.name)row.append(" ✓");menu.append(row);
    });
    pick.setAttribute("aria-expanded","true");place(pick);
  }
  // On a phone the small plan takes half the screen: closed until somebody opens it there, and this device remembers.
  const planKey="forge:phone-plan";
  let phonePlan:typeof s.projection;
  try{const kept=localStorage.getItem(planKey);if(kept==="Top"||kept==="Side")phonePlan=kept;}catch{/* It starts closed. */}
  const shownPlan=()=>wide.matches?s.projection:phonePlan;
  function showPlan(view:typeof s.projection){
    if(wide.matches)s.projection=view;
    else{
      phonePlan=view;
      try{if(view)localStorage.setItem(planKey,view);else localStorage.removeItem(planKey);}catch{/* For this visit only. */}
    }
    s.update();
    // On a phone on its side the plan is the last thing in the drawer.
    if(view&&!wide.matches){sync();plan.scrollIntoView({block:"nearest"});}
  }
  let held:number|undefined;
  pick.onpointerdown=e=>{
    if(e.button)return;
    e.preventDefault();
    if(!menu.hidden){close();return;}
    held=e.pointerId;pick.setPointerCapture(e.pointerId);open();
  };
  pick.onclick=e=>{if(!e.detail)menu.hidden?open():close();};
  function hover(e:PointerEvent){
    let choice:HTMLButtonElement|undefined;
    for(const row of menu.querySelectorAll("button")){
      const r=row.getBoundingClientRect();
      const hit=e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom;
      row.classList.toggle("over",hit);if(hit)choice=row;
    }
    return choice;
  }
  pick.onpointermove=e=>{if(e.pointerId===held)hover(e)};
  pick.onpointerup=e=>{
    if(e.pointerId!==held)return;
    held=undefined;
    const target=hover(e);
    if(target)target.click();
    else if(e.clientY>pick.getBoundingClientRect().bottom)close();
  };
  pick.onpointercancel=()=>{held=undefined;close();};
  window.addEventListener("pointerdown",e=>{
    if(!menu.hidden&&![menu,pick].some(el=>e.composedPath().includes(el)))close();
    if(!wide.matches && host.hasAttribute("data-tools-open") && !e.composedPath().includes(host))setDrawer(false);
  },true);
  window.addEventListener("keydown",e=>{
    if(host.hidden||f.playing||f.inXR||f.transitioning||kit.editorCovered?.()||e.isComposing||e.metaKey||e.ctrlKey||e.altKey||forField(e))return;
    if(e.code==="Escape"&&host.hasAttribute("data-tools-open")){setDrawer(false);e.stopImmediatePropagation();return;}
    if(e.code==="Escape"&&!menu.hidden){close();e.stopImmediatePropagation();return;}
    if((e.code==="BracketLeft"||e.code==="BracketRight")&&!e.shiftKey&&f.mode==="off"&&!f.exploring&&b.building){
      e.preventDefault();e.stopImmediatePropagation();
      stepGrid(b,e.code==="BracketLeft"?-1:1);
      s.update();
      return;
    }
    const i=Number(/^Digit([1-4])$/.exec(e.code)?.[1])-1;
    if(!(e.shiftKey?modes[i]:s.name==="Build"&&parts[i])||f.exploring)return;
    e.preventDefault();e.stopImmediatePropagation();
    if(!e.repeat)e.shiftKey?choose(modes[i]):partTool(f,parts[i]);
  },true);
  function viewMenu(el:HTMLElement){
    menu.replaceChildren();
    for(const name of ["Top","Side"] as const)menu.append(button(name,()=>{showPlan(shownPlan()===name?undefined:name);close();},name===shownPlan()));
    menu.append(button("On the table",()=>{close();buildView(f,false);}),button("Stand inside",()=>{close();buildView(f,true);}));
    if(b.hasRoof)menu.append(button("Look inside",()=>{b.cutaway(!b.roofs.cutaway);s.update();close();},b.roofs.cutaway));
    place(el);
  }
  function gridMenu(el:HTMLElement){
    menu.replaceChildren();
    for(const mm of [0,...grids])menu.append(button(mm?mm/1000+" m":"Off",()=>{b.free=!mm;if(mm)b.snap=mm;close();s.update();},mm?!b.free&&b.snap===mm:b.free));
    place(el);
  }
  function paint(){
    const at=[bar,strip].map(el=>el.scrollLeft);
    rail.replaceChildren();bar.replaceChildren();strip.replaceChildren();plan.replaceChildren();
    for(const [group,tools] of rack){
      const shut=wide.matches&&s.folded.has(group);
      if(wide.matches){
        const fold=button((shut?"▸ ":"▾ ")+group,()=>{if(shut)s.folded.delete(group);else s.folded.add(group);s.update();});
        fold.className="fold";fold.setAttribute("aria-expanded",String(!shut));rail.append(fold);
      }else{
        const head=document.createElement("p");head.textContent=group;rail.append(head);
      }
      if(!shut)for(const name of tools)if(name!=="Logic"||maySeeLogic(f))rail.append(button(name,()=>{setDrawer(false);useTool(f,name,native);},toolOn(f,name),symbols[name]??name as ArmTool));
      if(group==="Tools"&&!wide.matches&&b.selectedBlock)
        rail.append(button("Properties",()=>{setDrawer(false);sheet.open();},undefined,"Settings"));
    }
    for(const part of parts){
      const on=b.tool==="select"&&s.part===part;
      const el=button(part,()=>{setDrawer(false);partTool(f,part);},on);
      el.hidden=!on&&!partFits(f,part);bar.append(el);
    }
    for(const tool of ["move","scale","rotate"] as const)bar.append(button(tool[0].toUpperCase()+tool.slice(1),()=>{setDrawer(false);f.setTransformTool(tool);},tool===f.gripTool));
    const grid=button(gridName(b),()=>gridMenu(grid),!b.free);grid.setAttribute("aria-haspopup","true");
    // In a narrow window its size stands in the menu and in the line at the foot only, or View has no room.
    const size=document.createElement("span");size.textContent=grid.textContent!.slice(5);
    grid.setAttribute("aria-label",grid.textContent!);grid.replaceChildren("Grid",size);bar.append(grid);
    bar.append(button(f.view.active?"Stand inside":"On the table",()=>{setDrawer(false);buildView(f,f.view.active);}));
    const views=button("View ▾",()=>viewMenu(views));views.setAttribute("aria-haspopup","true");bar.append(views);
    const view=shownPlan();
    if(view){
      const canvas=document.createElement("canvas");canvas.width=420;canvas.height=270;
      projection(f,canvas.getContext("2d")!,420,270,view);
      plan.append(button(view+"  ×",()=>showPlan(undefined)),canvas);
    }
    for(const tab of tabs)strip.append(button(tabName(tab),()=>{s.recent=tab;s.update();},s.recent===tab));
    for(const label of recent(f,s.recent).slice(0,5)){
      const el=button(label,()=>{setDrawer(false);reuse(f,s.recent,label,native,id=>kit.controls.run(id));},undefined,s.recent==="Pieces"&&!freeShapes.open?symbols[label as keyof typeof symbols]??label as ArmTool:undefined);
      if(s.recent==="Materials"){
        const tile=document.createElement("i");
        tile.style.backgroundColor="#"+roomLooks[label as keyof typeof roomLooks].tint.toString(16).padStart(6,"0");
        el.prepend(tile);
      }else if(s.recent==="Decals"){
        const tile=decalPicture(label);
        tile.style.cssText="width:26px;height:26px;border-radius:5px";
        el.prepend(tile);
      }
      else if(freeShapes.open){
        const tile=document.createElement("canvas"),drawn=picture(label.toLowerCase())();
        tile.width=drawn.width;tile.height=drawn.height;tile.getContext("2d")!.drawImage(drawn,0,0);
        tile.style.cssText="width:26px;height:26px;border-radius:5px";
        el.prepend(tile);
      }
      strip.append(el);
    }
    [bar,strip].forEach((el,i)=>{el.scrollLeft=at[i];edges(el);});
  }
  let last="",state:typeof b.state|undefined;
  function sync(){
    const active=s.name==="Build"&&!f.exploring&&!f.playing&&!f.inXR;
    drawer.hidden=!active||wide.matches;
    if((!active||b.drawing)&&host.hasAttribute("data-tools-open"))setDrawer(false);
    const stamp=[maySeeLogic(f),s.name,s.revision,!!f.library?.active,s.page,f.view.active,b.pick?.index,b.tool,b.tracing,f.digging,f.editing,partFits(f,"Edge"),partFits(f,"Point"),f.panel,f.gripTool,b.free,b.snap,active,wide.matches].join("/");
    if(stamp===last&&(!shownPlan()||state===b.state))return;
    last=stamp;state=b.state;
    const name=s.name;
    if(pick.dataset.build!==name){
      close();pick.dataset.build=name;
      pick.replaceChildren(...button(name+" ▾",()=>{},true,name==="Build"?"Room":name).childNodes);
    }
    host.toggleAttribute("data-bm",active);
    for(const el of [rail,bar,strip])el.hidden=!active;
    plan.hidden=!active||!shownPlan();
    if(active)paint();
  }
  return {strip,mount,sync,afterRelease:()=>s.afterRelease()};
}
