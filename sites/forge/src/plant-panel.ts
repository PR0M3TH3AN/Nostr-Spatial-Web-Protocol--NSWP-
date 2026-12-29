// One set of controls for mouse, touch and the wrist. On a flat screen the
// registered rows can sit beside one another in the Worlds panel's frame.
export const plantStyle=`
:host([data-plants]) {color:#f4f4f4;background:#202020fa;--accent:#9aecd7}
:host([data-plants]) header{padding:12px 18px;font-size:17px}
:host([data-plants]) main{padding:14px 20px 20px}
@media(max-width:940px){
:host([data-plants=library]),:host([data-plants=forests]),:host([data-plants=mix]),:host([data-plants=shape]){
 inset:5dvh 0 auto;margin:auto;width:min(1180px,91vw);height:min(90dvh,95dvh - var(--notice-space,0px) - max(8px,env(safe-area-inset-bottom)));max-height:none}
:host([data-plants=season]){top:12dvh;width:min(408px,90vw)}
:host([data-plants=brush]){width:268px;right:14px;top:68px;bottom:auto;max-height:calc(100dvh - 84px)}
}
:host([data-plants=brush]) main{padding:8px 12px 14px}
:host([data-plants]) .pbar{display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin-bottom:12px}
:host([data-plants]) .pbar:empty,:host([data-plants]) .pgrid:empty{display:none}
:host([data-plants]) .pbar button{padding:7px 12px;text-align:center}
:host([data-plants]) [aria-pressed=true],:host([data-plants]) [data-tone=primary]{background:#a5f1dc;color:#122820}
:host([data-plants]) .pbar form{width:auto;flex:1;margin:0 0 0 auto;max-width:410px;min-width:212px;padding:0}
:host([data-plants]) form input{min-height:42px}
:host([data-plants]) .pbar label{display:none}
:host([data-plants]) .pbar p{margin:0 0 0 auto;font-variant-numeric:tabular-nums}
:host([data-plants]) .pbar button[data-id^=fg-plant-family-]{background:transparent;color:#d1d1d1;border:1px solid #494949;min-height:35px;font-size:13px;border-radius:18px}
:host([data-plants]) .pbar button[data-id^=fg-plant-family-][aria-pressed=true]{color:#a5f1dc;border-color:#73b4a3;background:#233932}
:host([data-plants]) .pgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(156px,1fr));gap:13px}
:host([data-plants=forests]) .pgrid{grid-template-columns:repeat(3,minmax(0,1fr))}
:host([data-plants]) .pgrid button,:host([data-plants]) button[data-id=fg-plant-preview]{width:100%;padding:0;display:flex;flex-direction:column;align-items:stretch;overflow:hidden;border-radius:13px;background:#303030;transition:border-color .13s}
:host([data-plants]) .pgrid button:hover,:host([data-plants]) .pbar button:hover{border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)}
:host([data-plants]) .pgrid canvas,:host([data-plants]) button[data-id=fg-plant-preview] canvas{width:100%;height:auto;margin:0;border-radius:0;object-fit:cover}
:host([data-plants]) .pgrid span,:host([data-plants]) button[data-id=fg-plant-preview] span{padding:10px 11px;font-size:14px;font-weight:600}
:host([data-plants]) .pgrid small{display:block;font-size:12px;color:#b3c9c1;margin:4px 0 0;text-transform:capitalize}
:host([data-plants]) .pfoot{display:flex;justify-content:center;gap:10px;margin:16px 0 4px}
:host([data-plants]) .pfoot button{padding-inline:30px}
:host([data-plants]) .pbench{display:grid;grid-template-columns:minmax(300px,40%) 1fr;align-items:start;gap:22px}
:host([data-plants]) .pview{position:sticky;top:0}
:host([data-plants]) .pcontrols{min-width:0}
:host([data-plants]) .pcontrols .pbar{border-bottom:1px solid #444;padding-bottom:12px;margin:12px 0;gap:5px}
:host([data-plants]) .pcontrols .pbar button{margin:0;min-height:32px;font-size:13px}
:host([data-plants=shape]) .pcontrols>p:first-child{font-weight:650;color:var(--accent);font-size:15px}
:host([data-plants]) .pstages{display:flex;flex-wrap:wrap;gap:5px;margin:16px 0}
:host([data-plants]) .pstages button{padding:5px 9px;min-height:32px;text-transform:capitalize}
:host([data-plants]) .pstages strong{width:100%;color:#bdcdc7;font-size:13px;margin-bottom:3px}
:host([data-plants]) .pcontrols>button,:host([data-plants]) .pview>button{display:inline-block;margin:3px;padding:8px 10px}
:host([data-plants]) .pcontrols label{font-size:14px;margin:10px 0 1px}
:host([data-plants]) .pcontrols button[data-id^=fg-plant-section]{width:auto;text-align:center}
:host([data-plants=brush]) button[data-id=fg-plant-preview]{display:flex;flex-direction:row;align-items:center;margin:0 0 8px;width:100%;padding:0;grid-column:1/-1}
:host([data-plants=brush]) button[data-id=fg-plant-preview] canvas{flex:none;width:64px;height:64px}
:host([data-plants=brush]) button[data-id=fg-plant-back]{width:100%;margin:0 0 5px;text-align:center;background:#29473f;color:#baf4e4}
:host([data-plants=brush]) .pcontrols>button:where(:not([data-id=fg-plant-preview],[data-id=fg-plant-back])){margin:2px;width:calc(50% - 4px);font-size:12px;text-align:center}
@media(max-width:820px){
:host([data-plants]) header{padding-right:68px}
:host([data-plants]:not([data-plants=brush])){inset:2dvh 0 auto;width:96vw;margin:auto;height:min(95dvh,98dvh - var(--notice-space,0px) - max(8px,env(safe-area-inset-bottom)));max-height:95dvh}
:host([data-plants]) main{padding:10px}
:host([data-plants]) .pbar{gap:5px}
:host([data-plants]) .pbar button{padding:6px 9px;font-size:13px}
:host([data-plants]) .pbar form{max-width:100%;flex-basis:100%}
:host([data-plants]) .pgrid,:host([data-plants=forests]) .pgrid{grid-template-columns:repeat(auto-fill,minmax(137px,1fr));gap:8px}
:host([data-plants]) .pbench{grid-template-columns:1fr;gap:8px}
:host([data-plants]) .pview{position:static}
:host([data-plants]) .pview button[data-id=fg-plant-preview]{width:min(100%,240px);margin:auto}
:host([data-plants=brush]){top:auto;bottom:8px;right:8px;width:calc(100vw - 18px);max-height:36dvh}
:host([data-plants=brush]) header{padding:5px 10px}
:host([data-plants=brush]) .pcontrols{display:grid;grid-template-columns:1fr 1fr;align-items:center}
:host([data-plants=brush]) .pcontrols>label,:host([data-plants=brush]) .slider-row{grid-column:1/-1}
:host([data-plants=brush]) .pcontrols>button{width:auto}
:host([data-plants=brush]) .pcontrols>div{min-width:0}
}
`;
export function layoutPlants(main:HTMLElement,page:string){
  const div=(style:string)=>{const d=document.createElement("div");d.className=style;return d;};
  const nav=div("pbar"),filters=div("pbar"),grid=div("pgrid"),foot=div("pfoot"),controls=div("pcontrols"),view=div("pview"),bench=div("pbench");
  const sections=div("pbar"),stages=div("pstages");
  const advanced=page==="shape"||page==="mix";
  for(const el of Array.from(main.children) as HTMLElement[]){
    const key=(el.dataset.id??el.querySelector<HTMLElement>("[data-id]")?.dataset.id??"").replace("fg-plant-","");
    if(el.matches("nav,h3"))continue;
    if(el.tagName==="FORM"){
      const input=el.querySelector("input")!;
      input.placeholder=key==="search"?"Search all plants…":key==="mix-name"?"Name this forest":"";
    }
    if(el.matches("button")&&el.querySelector("canvas")){
      const span=document.createElement("span");
      span.append(el.lastChild!);
      if(el.title){const detail=document.createElement("small");detail.textContent=el.title;span.append(detail);}
      el.append(span);
    }
    if(/^(nav-|select|custom|search|clear-search|load-mix)/.test(key))nav.append(el);
    else if(key==="back"&&page!=="brush")nav.prepend(el);
    else if(key.startsWith("family-")||el.tagName==="P"&&page==="library")filters.append(el);
    else if(/^(result-|stored-|wood-|fern-falls)/.test(key))grid.append(el);
    else if(/^page-/.test(key))foot.append(el);
    else if(advanced&&/^(preview|turn|done|mix-use|mix-add|mix-name|mix-save|save-mix)$/.test(key))view.append(el);
    else if(key.startsWith("section-")){
      if(!sections.childElementCount)controls.append(sections);
      sections.append(el);
    }else if(key.startsWith("stage-")){
      if(!stages.childElementCount){
        const title=document.createElement("strong");title.textContent="Growth & character";stages.append(title);
      }
      stages.append(el);
    }else if(key==="preview")controls.prepend(el);
    else controls.append(el);
  }
  if(stages.childElementCount)controls.append(stages);
  if(advanced)bench.append(view,controls);
  main.replaceChildren(nav,filters,grid,advanced?bench:controls,foot);
}
