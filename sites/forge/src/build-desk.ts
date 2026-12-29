import { buildView } from "./build-view.js";
import {decalPicture} from "./build-choices.js";
import { buildMode,chooseMode,modes,parts,type Workspace } from "./build-mode.js";
import { partTool,projection,rack,recent,reuse,symbols,tabs,toolOn,useTool } from "./build-tools.js";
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
    :host(:has(.bm.menu:not([hidden]))) {z-index:13}
    .bm {background:var(--panel);border:1px solid var(--line);border-radius:10px;display:flex;gap:3px;padding:5px;pointer-events:auto}
    .bm button,.mode-pick {display:flex;align-items:center;white-space:nowrap;gap:7px;min-height:32px;border-radius:6px;flex:none}
    .bm button:is([aria-pressed=true],.over),button.mode-pick,.mode button.mode-pick {background:#eee;color:#171717}
    .bm button svg,.mode-pick svg{width:18px;height:18px;flex:none}
    .bm.menu {position:fixed;z-index:30;flex-direction:column;box-shadow:0 8px 24px #0005}
    .bm.menu button {width:174px;justify-content:start;min-height:42px}
    .bm.rack {flex-direction:column;overflow:auto;scrollbar-width:thin}
    .bm.rack button {justify-content:start;width:100%}
    .bm.rack button:last-child{position:sticky;bottom:0;background:#343434;color:#eee;box-shadow:0 3px 0 4px var(--panel)}
    .bm.rack button:last-child[aria-pressed=true]{background:#eee;color:#171717}
    .bm.rack {scroll-padding-bottom:46px}
    .bm.rack .fold {color:#bbb;font-weight:600;font-size:12px;border-top:1px solid #444;border-radius:0}
    .bm.bar,.bm.recent{overflow:auto;scrollbar-width:thin}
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
      :host([data-bm]) nav :is(.mode-pick,.drawer-toggle){order:-2;min-height:44px}
      :host([data-bm]) :is(.bm.rack,.bm.bar,.bm.recent,.bm.plan){display:none}
      :host([data-bm][data-tools-open]:not([data-drawing])) .bm:not(.menu):not([hidden]){
        display:flex;box-sizing:border-box;max-width:100%;min-width:0}
      :host([data-bm][data-tools-open]){overflow-y:auto;overscroll-behavior:contain}
      .bm.rack{max-height:clamp(130px,45dvh,420px)}
      .bm button{min-height:44px}
      .bm.plan canvas{max-width:100%;height:auto}
      :host([data-bm]:not([data-tools-open])){max-height:min(96px,26dvh);overflow:hidden}
      :host([data-bm][data-drawing]),:host([data-bm][data-drawing]) *{pointer-events:none!important}
    }
    @media ${wide.media}{
      .bm:not(.menu){position:fixed;box-sizing:border-box;box-shadow:0 3px 10px #0002}
      .bm.rack{left:var(--edge);top:var(--below);bottom:var(--edge);width:168px}
      .bm.bar,.bm.recent{left:184px;right:16px;width:fit-content;max-width:calc(100vw - 210px)}
      :host([data-properties]) :is(.bm.bar,.bm.recent){max-width:calc(100vw - 212px - var(--side))}
      .bm.bar{top:var(--below)}
      .bm.recent{bottom:58px}
      :host([data-bm]) .options{left:184px;top:calc(var(--below) + 52px)}
      .bm.plan{left:184px;top:calc(var(--below) + 112px)}
    }
  `;
  function box(cls:string){
    const e=document.createElement("div");e.className="bm "+cls;e.hidden=true;return e;
  }
  const menu=box("menu"),rail=box("rack"),bar=box("bar"),strip=box("recent"),plan=box("plan");
  root.append(style,menu,rail,bar,strip,plan);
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
    restore(name,page,tool){
      if(f.inXR)return;
      queueMicrotask(()=>{
        if(s.name!==name||f.inXR)return;
        const saved=s.panel[name];
        if(f.elevation?.open)sheet.open(false,"Heightmap");
        else if(page==="Materials"&&b.selectedBlock&&b.selectedBlock.type!=="room")sheet.open(true,"Surfaces");
        else if(tool||name==="Build"&&!saved)sheet.open(true);
        else if(saved?.shown)sheet.open(false,saved.focus);
        else sheet.dismiss();
      });
    }
  };
  const close=()=>{menu.hidden=true;pick.setAttribute("aria-expanded","false");};
  const choose=(mode:Workspace)=>{
    close();setDrawer(false);
    if(f.worldsShown?.())f.closeWorlds?.();
    chooseMode(f,mode,()=>native("Studio"));
  };
  const place=(el:HTMLElement)=>{
    const r=el.getBoundingClientRect();
    menu.hidden=false;menu.style.left=Math.min(innerWidth-menu.offsetWidth-8,r.left)+"px";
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
    if(host.hidden||f.playing||f.inXR||f.transitioning||kit.editorCovered?.()||e.isComposing||e.metaKey||e.ctrlKey||e.altKey||
       e.composedPath().some(el=>el instanceof HTMLElement&&(el.isContentEditable||/INPUT|TEXTAREA|SELECT/.test(el.tagName))))return;
    if(e.code==="Escape"&&host.hasAttribute("data-tools-open")){setDrawer(false);e.stopImmediatePropagation();return;}
    if(e.code==="Escape"&&!menu.hidden){close();e.stopImmediatePropagation();return;}
    const i=Number(/^Digit([1-4])$/.exec(e.code)?.[1])-1;
    if(!(e.shiftKey?modes[i]:s.name==="Build"&&parts[i])||f.exploring)return;
    e.preventDefault();e.stopImmediatePropagation();
    if(!e.repeat)e.shiftKey?choose(modes[i]):partTool(f,parts[i]);
  },true);
  function viewMenu(el:HTMLElement){
    menu.replaceChildren();
    for(const name of ["Top","Side"] as const)menu.append(button(name,()=>{s.projection=s.projection===name?undefined:name;s.update();close();},name===s.projection));
    menu.append(button("On the table",()=>{close();buildView(f,false);}),button("Stand inside",()=>{close();buildView(f,true);}));
    if(b.hasRoof)menu.append(button("Look inside",()=>{b.cutaway(!b.roofs.cutaway);s.update();close();},b.roofs.cutaway));
    place(el);
  }
  function paint(){
    rail.replaceChildren();bar.replaceChildren();strip.replaceChildren();plan.replaceChildren();
    for(const [group,tools] of rack){
      const shut=s.folded.has(group);
      const fold=button((shut?"▸ ":"▾ ")+group,()=>{if(shut)s.folded.delete(group);else s.folded.add(group);s.update();});
      fold.className="fold";fold.setAttribute("aria-expanded",String(!shut));rail.append(fold);
      if(!shut)for(const name of tools)rail.append(button(name,()=>{setDrawer(false);useTool(f,name,native);},toolOn(f,name),symbols[name]??name as ArmTool));
    }
    const lock=button(s.anchor==="piece"?"Stays on the piece":"Stays in the world",()=>{
      s.anchor=s.anchor==="world"?"piece":"world";s.update();
    },s.anchor==="piece");
    lock.title="Keep fitted room materials on the piece or fixed in the world";
    rail.append(lock);
    for(const part of parts)bar.append(button(part,()=>{setDrawer(false);partTool(f,part);},b.tool==="select"&&s.part===part));
    for(const tool of ["move","scale","rotate"] as const)bar.append(button(tool[0].toUpperCase()+tool.slice(1),()=>{setDrawer(false);f.setTransformTool(tool);},tool===f.gripTool));
    bar.append(button("Grid",()=>{b.free=!b.free;s.update();},!b.free));
    bar.append(button(f.view.active?"Stand inside":"On the table",()=>{setDrawer(false);buildView(f,f.view.active);}));
    const view=button("View ▾",()=>viewMenu(view),!!s.projection);bar.append(view);
    if(s.projection){
      const canvas=document.createElement("canvas");canvas.width=420;canvas.height=270;
      projection(f,canvas.getContext("2d")!,420,270);
      plan.append(button(s.projection+"  ×",()=>{s.projection=undefined;s.update();}),canvas);
    }
    for(const tab of tabs)strip.append(button(tab,()=>{s.recent=tab;s.update();},s.recent===tab));
    for(const label of recent(f,s.recent).slice(0,5)){
      const el=button(label,()=>{setDrawer(false);reuse(f,s.recent,label,native,id=>kit.controls.run(id));},undefined,s.recent==="Pieces"?label as ArmTool:undefined);
      if(s.recent==="Materials"){
        const tile=document.createElement("i");
        tile.style.backgroundColor="#"+roomLooks[label as keyof typeof roomLooks].tint.toString(16).padStart(6,"0");
        el.prepend(tile);
      }else if(s.recent==="Decals"){
        const tile=decalPicture(label);
        tile.style.cssText="width:26px;height:26px;border-radius:5px";
        el.prepend(tile);
      }
      strip.append(el);
    }
  }
  let last="",state:typeof b.state|undefined;
  function sync(){
    const active=s.name==="Build"&&!f.exploring&&!f.playing&&!f.inXR;
    drawer.hidden=!active||wide.matches;
    if((!active||b.drawing)&&host.hasAttribute("data-tools-open"))setDrawer(false);
    const stamp=[s.name,s.revision,s.page,f.view.active,b.pick?.index,b.tool,f.panel,f.gripTool,b.free,active,wide.matches].join("/");
    if(stamp===last&&(!s.projection||state===b.state))return;
    last=stamp;state=b.state;
    const name=s.name;
    if(pick.dataset.build!==name){
      close();pick.dataset.build=name;
      pick.replaceChildren(...button(name+" ▾",()=>{},true,name==="Build"?"Room":name).childNodes);
    }
    host.toggleAttribute("data-bm",active);
    for(const el of [rail,bar,strip])el.hidden=!active;
    plan.hidden=!active||!s.projection;
    if(active)paint();
  }
  return {mount,sync,afterRelease:()=>s.afterRelease()};
}
