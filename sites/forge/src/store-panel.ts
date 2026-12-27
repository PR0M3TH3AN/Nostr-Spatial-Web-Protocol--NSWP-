import * as T from "three";
import type { UiAction, WorldButton, WorldSheet } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import type { Model } from "./studio-model.js";
import { Parts } from "./studio-mesh.js";
import { categories, fits, full, matches, shelf, type Entry, type Category } from "./store-shelf.js";

const style = `
:host{position:fixed;inset:0;z-index:11;background:#0c11146e;display:grid;place-items:center;color:#eee;font:500 15px/1.4 system-ui,sans-serif}
*{box-sizing:border-box}
article{display:flex;flex-direction:column;overflow:hidden;width:min(1010px,95vw);height:min(780px,91dvh);background:#202222;border:1px solid #595c5b;border-radius:19px;box-shadow:0 24px 85px #0006}
header,nav,footer{flex:none;display:flex;align-items:center;gap:10px;padding:17px 23px}
header{padding-bottom:7px}
h1{font-size:26px;letter-spacing:-.7px;margin:0 7px 0 0}
p{margin:0;color:#a6e4cc;font-size:14px}
button,input{font:inherit;cursor:pointer;background:#313535;color:inherit;border:none;border-radius:10px;min-height:42px;padding:9px 16px}
header button{margin-left:auto;font-size:22px;padding:0;width:42px}
nav{border-bottom:1px solid #434747}
input{cursor:text;margin-left:auto;min-width:0;width:min(36%,330px);background:#171918;border:1px solid #505655}
input::placeholder{color:#b2b6b4}
button:hover{background:#48504e}
button[aria-pressed=true]{background:#c1f1df;color:#13332b}
:is(button,input):focus-visible{outline:3px solid #90e0c6;outline-offset:2px}
main{flex:1 1 0;min-height:0;display:grid;grid-auto-rows:max-content;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;align-content:start;overflow:auto;overscroll-behavior:contain;padding:19px 23px;scrollbar-color:#727675 transparent}
main button{display:flex;flex-direction:column;align-items:stretch;white-space:normal;min-width:0;text-align:left;overflow:hidden;padding:0;box-shadow:0 0 0 1px #414544}
main button:hover{box-shadow:0 0 0 2px #a0e8d2}
main img{display:block;flex:none;width:100%;height:auto;aspect-ratio:4/3;background:#d8d6ce}
strong{display:block;flex:none;overflow-wrap:anywhere;padding:10px 12px;font-size:15px;font-weight:560}
footer{font-size:14px;border-top:1px solid #434747;color:#c7cac9}
output{margin-left:auto}
output[data-warning]{color:#ffd397}
@media(max-width:810px){
 main{grid-template-columns:repeat(3,minmax(0,1fr))}
 header,nav,footer,main{padding:12px;gap:9px}
 nav{flex-wrap:wrap}input{width:100%}nav button{flex:1;padding:5px;font-size:14px}
}
@media(max-width:560px){
 main{grid-template-columns:repeat(2,minmax(0,1fr))}
 h1{font-size:22px}p,footer{font-size:13px}strong{padding:9px;font-size:14px}
}
`;

const pageSize=8;
export class Store {
  readonly entries=shelf();
  private category:Category="All";
  private query="";
  private page=0;
  private message="";
  private overlay?:HTMLElement;
  private pictures=new Map<Entry,HTMLImageElement>();
  private revision=0;
  private filtered=this.entries;
  private shown=this.entries.slice(0,pageSize);
  private preview?:Parts;
  get previewing(){return !!this.preview;}
  private brush?:T.Mesh;
  private turned=false;
  private opener?:HTMLElement;
  active=false;
  constructor(private f:Forge,private kit:WorldKit) {}

  get results() {return this.filtered;}
  get visible() {return this.shown;}

  close() {
    this.active=false;
    this.overlay?.remove();
    this.overlay=undefined;
    this.opener?.focus({preventScroll:true});
    this.opener=undefined;
  }
  reset() {
    if(this.active)this.close();
    if(this.preview) {
      this.preview.group.removeFromParent();
      this.preview.dispose();
      if(this.brush)(this.brush.material as T.Material).visible=true;
      this.preview=this.brush=undefined;
    }
    this.turned=false;
  }
  // Parent the full-size stock to the ordinary editor cursor. It follows
  // the same hits, visibility, cancellation and overview transforms.
  aim(brush:T.Mesh) {
    if(!this.preview || !this.f.placing)return;
    if(this.brush!==brush) {
      this.brush=brush;
      (brush.material as T.Material).visible=false;
      brush.add(this.preview.group);
    }
    this.preview.group.scale.setScalar(1/brush.scale.x);
    this.preview.group.rotation.y=this.f.placing.yaw*Math.PI/180;
  }
  turn(axis:number) {
    if(!this.preview||!this.f.placing)return false;
    if(Math.abs(axis)<.3)this.turned=false;
    if(Math.abs(axis)>.7&&!this.turned){
      this.turned=true;
      this.f.placing.yaw=(this.f.placing.yaw+Math.sign(axis)*15+360)%360;
      if(this.brush)this.aim(this.brush);
    }
    return true;
  }

  open() {
    const f=this.f;
    if(!f.ready||f.transitioning||f.playing||f.busyDrawing||f.stream) {
      f.refuse(f.stream?"Open an editable world to place models.":"Finish the current edit first.");
      return;
    }
    f.setMode("off");
    this.active=true;
    this.page=0;
    this.query=this.message="";
    this.category="All";
    if(f.inXR) this.refresh();
    else this.desktop();
  }

  pick(entry:Entry) {
    const f=this.f;
    if(!this.active||!this.entries.includes(entry))return;
    if(!f.ready||f.transitioning||f.playing||f.stream){
      this.message="Finish the current edit first.";
      return this.refresh();
    }
    let model:Model;
    try { model=entry.load(); }
    catch { this.message="This model couldn’t be opened. Choose another one.";return this.refresh(); }
    if(!fits(f.blockout.state.models,model)){
      this.message=full;
      return this.refresh();
    }
    this.close();
    // Opening the shelf leaves a builder on foot. Only a selection
    // needs overview, whose comfort fade can finish on a later frame.
    if(f.view.active)this.place(model);
    else f.toggleView(true,undefined,false,()=>this.place(model));
  }

  private place(model:Model){
    const f=this.f;
    if(!f.ready||!f.view.active||f.playing||f.stream)return;
    f.placeModel(model,0,100);
    if(f.placing?.model!==model)return;
    this.preview=new Parts();
    this.preview.draw(model);
    for(const mesh of this.preview.meshes)mesh.raycast=()=>{};
    if(f.inXR){
      f.wrist.home();
      this.kit.controls.signal("hide:forge");
    }
  }

  private refresh(){
    this.filtered=matches(this.entries,this.category,this.query);
    this.shown=this.filtered.slice(this.page*pageSize,(this.page+1)*pageSize);
    if(this.overlay) {
      const root=this.overlay.shadowRoot!, main=root.querySelector("main")!, output=root.querySelector("output")!;
      for(const el of root.querySelectorAll("nav button"))el.setAttribute("aria-pressed",String(el.textContent===this.category));
      const results=this.results;
      output.toggleAttribute("data-warning",!!this.message);
      output.textContent=this.message||results.length+(results.length===1?" model":" models");
      if(this.message)return;
      main.replaceChildren();
      main.scrollTop=0;
      for(const entry of results){
        const button=document.createElement("button"),img=new Image(),title=document.createElement("strong");
        button.dataset.model=entry.id;
        img.alt="";
        img.src=entry.src;
        title.textContent=entry.title;
        button.append(img,title);
        button.onclick=()=>this.pick(entry);
        main.append(button);
      }
      if(!results.length)main.textContent="No matches. Try another word or choose All.";
    } else if(this.f.inXR){
      for(const e of this.visible) if(!this.pictures.has(e)){
        const img=new Image();
        this.pictures.set(e,img);
        img.onload=()=>{if(this.active){this.revision++;this.kit.controls.add();}};
        img.src=e.src;
      }
      this.revision++;
      this.kit.controls.add();
    }
  }
  private filter(category:Category,query=this.query) {
    this.category=category;
    this.query=query;
    this.page=0;
    this.message="";
    this.refresh();
  }
  private desktop(){
    const host=this.overlay=document.createElement("aside");
    host.setAttribute("aria-label","Forge Store");
    const root=host.attachShadow({mode:"open"});
    root.innerHTML=`<style>${style}</style><article role="dialog" aria-label="Store" aria-modal="true">
      <header><h1>Store</h1><p>Everything here is free</p><button aria-label="Close Store">×</button></header>
      <nav aria-label="Categories"><input type="search" maxlength="80" placeholder="Search models" aria-label="Search models"></nav>
      <main></main><footer>Choose a model to put it at your pointer.<output aria-live="polite"></output></footer></article>`;
    const input=root.querySelector("input")!;
    for(const name of categories){
      const button=document.createElement("button");
      button.textContent=name;
      button.onclick=()=>this.filter(name);
      input.before(button);
    }
    input.oninput=()=>this.filter(this.category,input.value);
    root.querySelector("header button")!.addEventListener("click",()=>this.close());
    host.onclick=e=>{if(e.composedPath()[0]===host)this.close();};
    host.onkeydown=e=>{
      // A search or card press must not run the editor’s keyboard tools.
      if(!e.ctrlKey&&!e.metaKey&&!e.altKey && !["Backquote","F11"].includes(e.code))e.stopPropagation();
      if(e.key==="Escape"){e.preventDefault();this.close();}
      if(e.key==="Tab"){
        const elements=root.querySelectorAll<HTMLElement>("button,input");
        const first=elements[0],last=elements[elements.length-1];
        if(root.activeElement===(e.shiftKey?first:last)){e.preventDefault();(e.shiftKey?last:first).focus();}
      }
    };
    this.opener=document.activeElement as HTMLElement;
    document.body.append(host);
    this.refresh();
    root.querySelector<HTMLButtonElement>("nav button")!.focus();
  }

  actions():UiAction[]{
    const row=(id:string,label:UiAction["label"],act:()=>void,hidden=()=>false):UiAction=>({
      id:"fg-store-"+id,label,section:"forge",act,hidden:()=>!this.f.inXR||!this.active||this.f.wrist.focused||!!this.f.guest?.building||hidden(),
    });
    return [
      row("close","All tools",()=>{this.close();this.f.wrist.home();this.kit.controls.add();}),
      ...categories.map(c=>row(c,c,()=>this.filter(c))),
      row("back","Previous",()=>this.move(-1),()=>this.page===0),
      row("next","Next",()=>this.move(1),()=>this.visible.length+this.page*pageSize>=this.results.length),
      ...this.entries.map(e=>({...row(e.id,e.title,()=>this.pick(e),()=>!this.visible.includes(e)),picture:()=>this.pictures.get(e)??null})),
    ];
  }
  private move(by:number) {
    if(this.page+by<0||(this.page+by)*pageSize>=this.results.length)return;
    this.page+=by;
    this.message="";
    this.refresh();
  }

  sheet():WorldSheet {
    const entries=this.visible;
    return {width:1190,height:760,key:"store-"+this.revision,draw:(g,section,hot)=>{
      const fixed:WorldButton[]=[];
      const button=(name:string,label:string,x:number,y:number,w:number,h:number,on=false,img?:HTMLImageElement)=>{
        const id="fg-store-"+name;
        if(!section.items.some(i=>i.id===id))return;
        fixed.push({id:"act:"+id,label,x,y,w,h});
        g.fillStyle=on?"#bcecd8":hot==="act:"+id?"#55726a":"#393c3b";
        g.beginPath();g.roundRect(x,y,w,h,11);g.fill();
        if(img?.naturalWidth)g.drawImage(img,x+6,y+6,w-12,(w-12)*.75);
        g.fillStyle=on?"#162522":"#f5f5f5";g.textAlign="center";g.font="600 23px system-ui";
        g.fillText(label,x+w/2,y+(img?h-28:h/2),w-16);
      };
      g.fillStyle="#202222";g.fillRect(0,0,1190,760);g.textBaseline="middle";
      g.textAlign="left";g.fillStyle="#fff";g.font="600 36px system-ui";g.fillText("Store",45,47);
      g.font="500 24px system-ui";g.fillStyle="#bcecd8";g.fillText("Everything here is free",180,48);
      button("close","All tools",960,20,184,56);
      categories.forEach((c,i)=>button(c,c,45+184*i,94,172,58,c===this.category));
      button("back","Previous",812,94,160,58);
      button("next","Next",984,94,160,58);
      entries.forEach((e,i)=>button(e.id,e.title,45+i%4*278,172+Math.floor(i/4)*264,264,250,false,this.pictures.get(e)));
      g.textAlign="left";g.fillStyle=this.message?"#ffcf8d":"#eee";
      g.fillText(this.message||"Choose a model. Turn with the stick and place with the trigger.",45,717,1100);
      return {fixed,rows:[],viewport:{y:0,h:760},content:760};
    }};
  }
}
