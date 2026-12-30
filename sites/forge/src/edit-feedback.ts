import { CanvasTexture, Sprite, SpriteMaterial, SRGBColorSpace, Vector3 } from "three";
import type { Forge } from "./forge.js";
import type { WorldKit } from "../../shared/world.js";
import { firstStroke, noticeAt } from "./ux-fixes.js";

/** One transient edit message. A later gesture owns the same space. */
export function editFeedback(f:Forge,kit:WorldKit,host:HTMLElement) {
  const root=host.shadowRoot!;
  const label=document.createElement("div"), tip=document.createElement("div");
  label.id="forge-placement";
  label.setAttribute("role","status");
  label.style.cssText="pointer-events:none;position:fixed;z-index:6;max-width:min(300px,80vw);padding:8px 12px;border-radius:8px;background:#15212b;color:white;font:14px/1.4 system-ui";
  tip.id="forge-stroke-tip";
  tip.style.cssText="position:fixed;top:max(80px,calc(var(--top-height,46px) + 24px));left:50%;transform:translateX(-50%);width:max-content;max-width:min(430px,78vw);background:#212121;color:white;font:14px/1.4 system-ui;padding:8px 12px;border-radius:8px;pointer-events:auto";
  const words=document.createElement("span"), done=document.createElement("button");
  done.type="button";
  done.textContent="Got it";
  done.style.cssText="background:#eee;color:#111;margin-left:8px;min-height:40px";
  done.onclick=()=>{firstStroke.dismiss();tip.hidden=true;kit.controls.add();};
  tip.append(words,done);
  label.hidden=tip.hidden=true;
  root.append(label,tip);
  let x=0,y=0,timer=0,shown="",preview=false,tipWidth=0,mark:Sprite|undefined,ctx:CanvasRenderingContext2D|undefined;
  const at=new Vector3();
  function clear(){
    if(!shown)return;
    clearTimeout(timer);
    if(mark)mark.visible=false;
    shown="";preview=false;label.hidden=true;
  }
  function pointer(e:PointerEvent){
    x=document.pointerLockElement?innerWidth/2:e.clientX;
    y=document.pointerLockElement?innerHeight/2:e.clientY;
    if(e.type==="pointerdown")clear();
  }
  for(const event of ["pointerdown","pointermove","pointerup"] as const)window.addEventListener(event,pointer,true);
  window.addEventListener("keydown",clear,true);
  window.addEventListener("resize",clear);
  kit.controls.onSignal(s=>{if(s==="press")clear();});
  function display(text:string,during=false){
    if(!text)return;
    const changed=shown!==text;
    preview=during;
    shown=text;
    if(!during){clearTimeout(timer);timer=window.setTimeout(clear,5000);}
    if(f.inXR){
      if(!mark){
        const canvas=document.createElement("canvas");
        canvas.width=768;canvas.height=112;
        ctx=canvas.getContext("2d")!;
        const map=new CanvasTexture(canvas);
        map.colorSpace=SRGBColorSpace;
        map.generateMipmaps=false;
        mark=new Sprite(new SpriteMaterial({map,depthTest:false,depthWrite:false,toneMapped:false}));
        mark.center.set(.5,-.45);
        // Over the marks on the map, and behind the headset's menu (MENU_ORDER).
        mark.renderOrder=29.5;
        mark.name="forge-placement";
        f.group.add(mark);
      }
      if(changed && ctx){
        ctx.fillStyle="#15212b";ctx.fillRect(0,0,768,112);
        ctx.fillStyle="#fff";ctx.font="600 33px system-ui";
        const mid=text.length>39?text.lastIndexOf(" ",Math.ceil(text.length/2)+5):-1;
        if(mid>0){ctx.fillText(text.slice(0,mid),20,47,728);ctx.fillText(text.slice(mid+1),20,91,728);}
        else ctx.fillText(text,20,68,728);
        mark.material.map!.needsUpdate=true;
      }
      const width=Math.min(1.7,Math.max(.18,f.group.localToWorld(mark.position.copy(at)).distanceTo(kit.head)*.43))/f.group.scale.x;
      mark.scale.set(width,width*112/768,1);
      mark.position.copy(at);
      mark.visible=true;
      return;
    }
    if(changed || label.hidden){label.hidden=false;label.textContent=text;}
    const strip=root.querySelector<HTMLElement>(".told:not([hidden])");
    const pos=noticeAt(x,y,innerWidth,innerHeight,label.offsetWidth,label.offsetHeight,strip?.getBoundingClientRect().top || innerHeight);
    label.style.left=pos.left+"px";
    label.style.top=Math.max(pos.top,(root.querySelector(".where")?.getBoundingClientRect().bottom??0)+6)+"px";
  }
  return {
    clear,display,
    point(p:Vector3){at.copy(p);},
    finish(){if(preview)clear();},
    update(hide:boolean){
      const visible=!hide && !shown && !f.inXR && firstStroke.active && !f.exploring && !f.bench?.active && !f.hudInspect;
      if(tip.hidden===visible)tip.hidden=!visible;
      if(visible){
        if(tipWidth!==innerWidth){
          tipWidth=innerWidth;
          tip.style.top=innerWidth<=940?"var(--forge-tools-end,80px)":"max(80px,calc(var(--top-height,46px) + 24px))";
        }
        const message=firstStroke.words(f.keeping?.said()?.line);
        if(words.textContent!==message)words.textContent=message;
      }
    }
  };
}
