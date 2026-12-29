import type { Controls, UiAction, UiItemView } from "nswp-sdk/ui";
import { showing, sliderRow, sliderStep, sliderText } from "./slider-steps.js";
import { curveValue, identityCurve, type ElevationCurve } from "./voxel/elevation-curve.js";

type Options = {
  prefix: string;
  wideGraph?(): boolean;
  get(): ElevationCurve;
  set(c:ElevationCurve): void;
  hidden(): boolean;
  refresh(): void;
};
type Point = ElevationCurve["points"][number];
const clamp=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,Math.round(n)));
const percent=(v:number)=>Math.round(v)/10+"%";
const W=320,H=207,X=45,Y=29,span=255,rise=145;
const px=(x:number)=>X+(x+250)*span/1250;
const py=(y:number)=>Y+(1000-y)*rise/1250;
type Drag = {start(x:number,y:number):void; move(x:number,y:number):void};
// Keep the picker local to its own controls instance. Menu tiles use the
// same bitmap as the desktop pointer editor, with sliders for wrist input.
const pickers=new WeakMap<NonNullable<UiAction["picture"]>,Drag>();

export function elevationControls(add:(a:UiAction)=>void,options:Options) {
  const {prefix,get,set,hidden,refresh}=options;
  let selected=2;
  const index=()=>Math.min(selected,get().points.length-1);
  const point=()=>get().points[index()];
  function bounds(axis:0|1):Point {
    const {points}=get(), i=index();
    if(!axis && (!i || i===points.length-1))return [points[i][0],points[i][0]];
    return axis ? [points[i-1]?.[1]??-250,points[i+1]?.[1]??1000]
      : [points[i-1][0]+1,points[i+1][0]-1];
  }
  function move(x:number,y:number) {
    const curve=get(),i=index(), points=curve.points.slice();
    const a=clamp(x,...bounds(0)),b=clamp(y,...bounds(1));
    if(a===points[i][0] && b===points[i][1])return;
    points[i]=[a,b];
    set({...curve,points});
    refresh();
  }
  function select(i:number) {
    selected=clamp(i,0,get().points.length-1);
    refresh();
  }
  let canvas:HTMLCanvasElement|undefined, key="";
  function picture() {
    // The wide wrist graph needs a longer axis, not stretched lettering.
    const width=options.wideGraph?.()?509:W;
    const curve=get(), next=JSON.stringify([curve,index(),width]);
    if(canvas && next===key)return canvas;
    if(!canvas) {
      canvas=document.createElement("canvas");
      canvas.height=H*2;
    }
    if(canvas.width!==width*2)canvas.width=width*2;
    draw(canvas,curve,index(),prefix==="fg-new-elevation",width);
    key=next;
    return canvas;
  }
  pickers.set(picture,{
    start(x,y) {
      let best=Infinity,nearest=0;
      get().points.forEach(([a,b],i)=>{
        const d=(px(a)-x)**2+(py(b)-y)**2;
        if(d<best){nearest=i;best=d;}
      });
      select(nearest);
    },
    move(x,y){move((x-X)*1250/span-250,1000-(y-Y)*1250/rise);}
  });
  const id=(name:string)=>prefix+"-"+name;
  add({id:id("graph"),kind:"tile",icon:"raise",hidden,picture,
    label:()=>"Point "+(index()+1)+" · Next",act:()=>select((index()+1)%get().points.length)});
  function slider(name:string,label:string,limits:()=>Point,value:()=>number,
    show:(v:number)=>string,apply:(v:number)=>void,step=1){
    const row=id(name);
    sliderStep.set(row,step);
    sliderText.set(row,v=>show(v+limits()[0]));
    add({id:row,label,hidden,kind:"slider",slider:{
      value:()=>value()-limits()[0],max:()=>limits()[1]-limits()[0],text:()=>show(value()),
    },act(input){
      if(!input || !Number.isFinite(+input))return;
      const [lo,hi]=limits(),v=clamp(+input+lo,lo,hi);
      if(value()!==v)apply(v);
    }});
  }
  slider("point","Point",()=>[0,get().points.length-1],index,i=>(i+1)+" / "+get().points.length,select);
  slider("output","Height",()=>bounds(1),()=>point()[1],percent,y=>move(point()[0],y),10);
  slider("input","Original",()=>bounds(0),()=>point()[0],percent,x=>move(x,point()[1]),10);
  slider("scale","Vertical scale",()=>[25,200],()=>get().scale,n=>n+"%",scale=>{set({...get(),scale});refresh();},5);
  if(prefix==="fg-new-elevation")add({id:id("scale-reset"),label:"Reset vertical scale",hidden:()=>hidden()||get().scale===100,
    act(){set({...get(),scale:100});refresh();}});
  slider("terraces","Terraces",()=>[0,32],()=>get().terraces,n=>n?String(n):"Off",terraces=>{set({...get(),terraces});refresh();});

  if(prefix==="fg-new-elevation")add({id:id("terraces-reset"),label:"Reset terraces",hidden:()=>hidden()||get().terraces===0,
    act(){set({...get(),terraces:0});refresh();}});

  function gap() {
    const points=get().points;
    if(points.length>=16)return -1;
    for(let k=0;k<points.length-1;k++) {
      const i=(index()+k)%(points.length-1);
      if(points[i+1][0]-points[i][0]>=2)return i;
    }
    return -1;
  }
  add({id:id("add"),label:"Add point",hidden:()=>hidden() || gap()<0,act(){
    const i=gap();
    if(i<0)return;
    const c=get(),points=c.points.slice(),x=Math.round((points[i][0]+points[i+1][0])/2);
    const y=Math.round(curveValue({...c,scale:100,terraces:0},x));
    points.splice(i+1,0,[x,y]);
    selected=i+1;
    set({...c,points});refresh();
  }});
  const endpoint=()=>index()===0 || index()===get().points.length-1;
  add({id:id("remove"),label:"Remove point",hidden:()=>hidden() || endpoint(),act(){
    if(endpoint())return;
    const c=get(),points=c.points.slice();
    points.splice(index(),1);
    selected=index()-1;
    set({...c,points});refresh();
  }});
  add({id:id("reset"),label:"Reset curve",
    hidden:()=>hidden()||(prefix==="fg-new-elevation" && JSON.stringify(get())===JSON.stringify(identityCurve())),act(){
    selected=2;
    set(identityCurve());refresh();
  }});
}

// The axes always span the editable range before vertical scale. A
// dashed ramp marks the original terrain, including below the datum.
function draw(canvas:HTMLCanvasElement,c:ElevationCurve,i:number,fill:boolean,width:number) {
  const span=width-X-20;
  const px=(x:number)=>X+(x+250)*span/1250;
  const g=canvas.getContext("2d")!;
  g.setTransform(2,0,0,2,0,0);
  g.fillStyle="#131b20";g.fillRect(0,0,width,H);
  g.fillStyle="#153040";g.fillRect(X,py(0),span,py(-250)-py(0));
  g.font="11px system-ui";
  for(let v=-250;v<=1000;v+=250){
    g.strokeStyle=v===0?"#659db5":"#34434b";
    g.beginPath();
    g.moveTo(px(v),Y);g.lineTo(px(v),Y+rise);
    g.moveTo(X,py(v));g.lineTo(X+span,py(v));g.stroke();
    g.textAlign="right";g.fillStyle=v===0?"#9adaff":"#bfccd1";
    g.fillText(percent(v),X-7,py(v)+4);
    if(v===-250 || v===0 || v===1000){
      g.textAlign="center";g.fillText(percent(v),px(v),H-11);
    }
  }
  g.textAlign="left";g.fillStyle="#cbd9df";g.font="600 12px system-ui";
  g.fillText("Height",X,16);
  g.fillText("Original →",width/2-7,H-11);
  g.textAlign="right";g.fillStyle="#ffca73";
  g.fillText(percent(c.points[i][0])+" → "+percent(c.points[i][1]),X+span,16);
  g.setLineDash([4,4]);g.strokeStyle="#9dacb0";
  g.beginPath();g.moveTo(X,Y+rise);g.lineTo(X+span,Y);g.stroke();g.setLineDash([]);
  const raw={...c,scale:100};
  g.beginPath();
  for(let j=0;j<=span;j++){
    const x=j*1250/span-250;
    g.lineTo(px(x),py(curveValue(raw,x)));
  }
  if(fill){
    const gradient=g.createLinearGradient(0,Y+rise,0,Y);
    for(const [stop,tone] of [[0,"#2384b1"],[.2,"#51b7c5"],[.24,"#70b080"],[.65,"#ba9961"],[1,"#deded8"]] as const)
      gradient.addColorStop(stop,tone);
    g.save();g.lineTo(X+span,Y+rise);g.lineTo(X,Y+rise);g.closePath();
    g.fillStyle=gradient;g.globalAlpha=.55;g.fill();g.restore();
    g.beginPath();
    for(let j=0;j<=span;j++){
      const x=j*1250/span-250;
      g.lineTo(px(x),py(curveValue(raw,x)));
    }
  }
  g.lineWidth=2.3;g.strokeStyle="#6ae5cc";g.stroke();
  g.lineWidth=1;
  for(const n of [...c.points.keys(),i]){
    const [x,y]=c.points[n];
    g.fillStyle=n===i?"#ffca73":"#ecf9f7";
    g.strokeStyle="#131b20";
    g.beginPath();g.arc(px(x),py(y),n===i?6:4,0,2*Math.PI);g.fill();g.stroke();
  }
}

const isElevationGraph=(id:string)=>/^fg-(new-)?elevation-graph$/.test(id);
const drags=new WeakMap<HTMLElement,()=>void>();
const redraw=new WeakMap<HTMLCanvasElement,()=>void>();

// The worker paints into its original thumbnail. Retain that last useful
// frame while it prepares another, even with the pointer still captured.
export function watchRelief(thumb:HTMLCanvasElement,row:UiItemView){
  redraw.set(thumb,()=>{
    // The model canvas keeps the last frame until its replacement is ready.
    const pic=row.picture?.();
    const ctx=thumb.getContext("2d");
    if(pic&&ctx){
      ctx.clearRect(0,0,thumb.width,thumb.height);
      ctx.drawImage(pic,0,0,thumb.width,thumb.height);
    }
  });
  redraw.get(thumb)!();
}

// The inspector normally rebuilds its controls after every edit. Keep
// captured inputs alive until release, even across asynchronous previews.
export function draggingElevation(main:HTMLElement) {
  const sync=drags.get(main);
  if(!sync)return false;
  sync();
  return true;
}
export function elevationRow(main:HTMLElement,row:UiItemView,c:Controls,worldEditor=false) {
  if(!/^fg-(new-)?elevation-/.test(row.id) && !(worldEditor && row.slider))return false;
  const finish=()=>{
    if(drags.delete(main))c.add();
  };
  const sync=()=>{
    const graph=main.querySelector<HTMLCanvasElement>("canvas[data-elevation]");
    if(graph)redraw.get(graph)?.();
    const thumb=main.querySelector<HTMLCanvasElement>('[data-id="fg-terrain-preview"] canvas');
    if(thumb)redraw.get(thumb)?.();
  };
  const slider=row.slider;
  if(slider) {
    const label=document.createElement("label"), control=document.createElement("input");
    control.id=label.htmlFor=control.dataset.id=row.id;
    control.type="range";control.min="0";control.max=String(slider.max());
    control.value=control.defaultValue=String(slider.value());
    control.disabled=slider.max()===0;
    control.style.cssText="cursor:ew-resize;padding:0;accent-color:#6ae5cc;height:24px";
    label.textContent=row.label;
    const box=sliderRow({label,range:control,name:row.label,show:showing(row.id,slider),step:sliderStep.get(row.id)});
    control.oninput=()=>{
      drags.set(main,()=>{
        // The curve may allow less than was asked: a point stays between its neighbours.
        control.value=String(slider.value());
        box.draw();sync();
      });
      c.run(row.id,control.value);
    };
    control.onblur=control.onchange=control.onpointerup=control.onpointercancel=finish;
    main.append(box.el);
    return true;
  }
  if(!isElevationGraph(row.id)||!row.picture)return false;
  const picker=pickers.get(row.picture),canvas=row.picture();
  if(!picker || !(canvas instanceof HTMLCanvasElement))return false;
  redraw.set(canvas,row.picture);
  canvas.dataset.id=row.id;
  canvas.dataset.elevation="";
  canvas.style.cssText="display:block;width:100%;height:auto;margin:5px 0;border-radius:8px;touch-action:none;cursor:crosshair";
  canvas.setAttribute("aria-label","Elevation curve. Drag a point or use the sliders below.");
  canvas.title="Drag a point to reshape the terrain";
  let active:number|undefined;
  const position=(e:PointerEvent):Point=>{
    const r=canvas.getBoundingClientRect();
    return [(e.clientX-r.left)*W/r.width,(e.clientY-r.top)*H/r.height];
  };
  canvas.onpointerdown=e=>{
    if(active!==undefined || e.button!==0)return;
    e.preventDefault();
    active=e.pointerId;
    canvas.setPointerCapture(active);
    drags.set(main,sync);
    picker.start(...position(e));
    row.picture!();
  };
  canvas.onpointermove=e=>{
    if(active!==e.pointerId)return;
    picker.move(...position(e));
    row.picture!();
  };
  canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=(e:PointerEvent)=>{
    if(active!==e.pointerId)return;
    active=undefined;
    finish();
  };
  main.append(canvas);
  return true;
}

// Keep the preview canvas under the pointer through worker replies, as
// with the curve. Arrow and ray controls use the very same two sliders.
export function turnModel(main:HTMLElement,button:HTMLElement,c:Controls){
  const pose=()=>{
    const items=c.view().sections.find(s=>s.id==="my-worlds")!.items;
    const read=(id:string)=>items.find(i=>i.id===id)!.slider!.value();
    return {azimuth:read("fg-spin"),pitch:read("fg-tilt")};
  };
  button.onkeydown=e=>{
    if(!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key))return;
    e.preventDefault();e.stopPropagation();
    const {azimuth,pitch}=pose();
    if(e.key==="ArrowLeft"||e.key==="ArrowRight")
      c.run("fg-spin",String((azimuth+(e.key==="ArrowLeft"?-15:15)+360)%360));
    else c.run("fg-tilt",String(pitch+(e.key==="ArrowDown"?5:-5)));
  };
  let moved=false;
  button.onpointerdown=e=>{
    if(e.button!==0 || !e.isPrimary)return;
    moved=false;
    const x=e.clientX,y=e.clientY,{azimuth,pitch}=pose();
    button.setPointerCapture(e.pointerId);
    let last=-Infinity,latest:PointerEvent|undefined;
    function turn(event:PointerEvent){
      const dx=event.clientX-x,dy=event.clientY-y;
      last=event.timeStamp;
      latest=undefined;
      c.run("fg-spin",String(((Math.round(azimuth+dx*.6)%360)+360)%360));
      c.run("fg-tilt",String(Math.round(pitch+dy*.4)));
    }
    button.onpointermove=event=>{
      if(event.pointerId!==e.pointerId || !button.hasPointerCapture(e.pointerId))return;
      const dx=event.clientX-x,dy=event.clientY-y;
      if(!moved&&Math.hypot(dx,dy)<4)return;
      moved=true;
      drags.set(main,()=>{
        const thumb=button.querySelector("canvas");
        if(thumb)redraw.get(thumb)?.();
      });
      // Leave time for a full frame between moves and flush on release.
      if(event.timeStamp-last>=80)turn(event);else latest=event;
    };
    button.onlostpointercapture=()=>{
      if(latest)turn(latest);
      if(drags.delete(main))c.add();
    };
  };
  button.addEventListener("click",e=>{if(moved&&e.detail)e.stopImmediatePropagation();},true);
}
