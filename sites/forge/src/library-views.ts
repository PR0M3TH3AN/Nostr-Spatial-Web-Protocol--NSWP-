import type { WorldButton, WorldSheet } from "nswp-sdk/ui";
import type { Library } from "./library-panel.js";
import { keysGoTo } from "./library-keys.js";
import { plantGroups, libraryTabs as sections, type Card } from "./library-list.js";

const tabs=["All",...sections];
/** Behind a square picture on a wider card, so that no pale stripes stand at its sides. */
const behind=(c:Card):[number,string][]=>c.cast?[[0,"#425359"],[1,"#425359"]]:c.plant?[[0,"#aec6cf"],[.68,"#e0e4ca"],[1,"#80926b"]]:c.piece?[[0,"#d8d5cc"],[1,"#e4e1d8"]]:[[0,"#1f2425"],[1,"#1f2425"]];
const style=`
:host{position:fixed;inset:0;display:grid;place-items:center;z-index:12;background:#080c10a8;color:#f6f7f7;font:500 15px/1.35 system-ui,sans-serif}
*{box-sizing:border-box}
article{display:flex;flex-direction:column;width:min(970px,95vw);height:min(785px,94dvh);background:#1c2021;border:1px solid #555b5d;border-radius:18px;overflow:hidden;box-shadow:0 20px 80px #0008}
header,nav,footer{display:flex;align-items:center;gap:9px;padding:16px 20px;flex:none}
nav[hidden]{display:none}
h1{font-size:26px;letter-spacing:-.6px;margin:0 auto 0 0}
button,input{font:inherit;color:inherit;border:0;background:#33393b;padding:8px 14px;min-height:44px;border-radius:10px;cursor:pointer}
button:hover:not([aria-pressed=true]){background:#464d50}
button:focus-visible,input:focus-visible{outline:3px solid #a5eed9;outline-offset:2px}
[aria-pressed=true]{background:#b7eed8;color:#123028}
input{background:#111516;border:1px solid #576265;cursor:text;min-width:0;width:min(55%,435px);color-scheme:dark}
header button{font-size:24px;padding:0;width:44px}
nav{padding-top:0;flex-wrap:wrap}
nav+nav{margin-top:-6px}
nav+nav button{min-height:36px;padding:5px 12px;font-size:14px;border-radius:18px;background:none;box-shadow:inset 0 0 0 1px #576265}
nav+nav [aria-pressed=true]{background:#b7eed8;box-shadow:none}
main{border-top:1px solid #414849}
main{overflow:auto;overscroll-behavior:contain;flex:1 1 0;min-height:0;padding:0 20px 18px;scrollbar-color:#67716f transparent}
section{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}
section button{padding:0;display:flex;flex-direction:column;overflow:hidden;text-align:left;box-shadow:0 0 0 1px #475051}
section button:hover{box-shadow:0 0 0 2px #b7eed8}
figure{margin:0;width:100%;aspect-ratio:4/3;background:#d7dedb;display:grid;place-items:center;overflow:hidden;flex:none}
canvas{width:100%;height:100%;object-fit:contain;min-height:0;min-width:0}
[data-fills] canvas{object-fit:cover}
strong{font-weight:600;padding:10px 12px;overflow-wrap:anywhere}
h2{display:flex;align-items:center;justify-content:space-between;font-size:16px;font-weight:550;margin:17px 0 11px;color:#b7eed8}
h2 button{color:inherit;font-size:14px;margin:-6px 0}
footer{border-top:1px solid #414849;font-size:14px;color:#ccd2d3;padding-block:11px}
output{margin-right:auto}
small{display:block;color:#bbe5d5;margin:0 10px 10px;font-size:13px}
.detail{max-width:540px;margin:15px auto;display:grid;gap:10px}
.detail figure{height:min(32dvh,300px);aspect-ratio:auto;border-radius:12px}
.detail div{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.detail input{min-width:0;flex:1}
.detail button{min-height:44px}
.detail button:first-child{background:#b7eed8;color:#123028}
.detail p{margin:0;color:#c8d7d2;overflow-wrap:anywhere}
aside button{width:100%;text-align:left;color:#b7eed8;margin-top:12px}
@media(max-width:775px){
 header,nav,footer,main{padding-inline:12px;gap:7px}nav button{padding:6px 9px;font-size:14px}section{grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
}
@media(max-width:555px){
 h1{font-size:20px}section{grid-template-columns:repeat(2,minmax(0,1fr))}
 header{padding-block:12px}nav{padding-bottom:10px}
 nav:not(nav+nav){display:grid;grid-template-columns:repeat(4,1fr)}nav:not(nav+nav) button{padding:6px 2px}nav:not(nav+nav) button:last-child:nth-child(4n+3){grid-column:span 2}
 nav+nav{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}nav+nav button{flex:none;min-height:44px;border-radius:22px}
 button,footer{font-size:13px}input{font-size:16px;padding:8px}
 footer button{padding:5px 9px}strong{padding:8px}
}
@media(max-height:480px){article{height:100dvh;width:100vw;border-radius:0}header,nav,footer{padding-block:4px}nav{flex-wrap:nowrap;overflow:auto}nav button{white-space:nowrap}}
/* The arch of BitPortal stays at the top right, 12 to 60 px from the edges: where the panel reaches under it, its heading ends before it. */
header{padding-right:max(20px,calc(68px + env(safe-area-inset-right) - (100vw - min(970px,95vw))/2))}
@media(max-height:480px){header{padding-right:calc(68px + env(safe-area-inset-right))}}
`;

export function desktopLibrary(l:Library){
  const host=document.createElement("aside"),root=host.attachShadow({mode:"open"});
  host.setAttribute("aria-label","Forge Library");
  root.innerHTML=`<style>${style}</style><article role="dialog" aria-modal="true" aria-label="Library">
    <header><h1>Library</h1><input type="search" placeholder="Search all" aria-label="Search the Library" maxlength="80">
    <button aria-label="Close Library">×</button></header>
    <nav aria-label="Sections"></nav><nav aria-label="Kinds of plants" hidden></nav><main></main>
    <footer><output aria-live="polite"></output><button>Back</button><button>Next</button></footer></article>`;
  const [nav,kinds]=root.querySelectorAll<HTMLElement>("nav"),main=root.querySelector("main")!;
  const search=root.querySelector("input")!,output=root.querySelector("output")!;
  const [prev,next]=root.querySelectorAll<HTMLButtonElement>("footer button");
  const opener=document.activeElement as HTMLElement;
  const state=l.browse;
  const button=(parent:HTMLElement,text:string,act:()=>void)=>{
    const b=document.createElement("button");b.textContent=text;b.onclick=act;parent.append(b);return b;
  };
  const undo=button(output.parentElement!,"Undo",()=>l.undoCard());
  const choices=tabs.map(name=>button(nav,name,()=>l.filter(name)));
  const groups=plantGroups.map(name=>button(kinds,name==="All"?"All plants":name,()=>l.filter("Plants","",name)));
  search.oninput=()=>l.filter(state.section,search.value);
  root.querySelector("header button")!.addEventListener("click",()=>l.close());
  prev.onclick=()=>l.move(-1);next.onclick=()=>l.move(1);
  host.addEventListener("click",e=>{if(e.composedPath()[0]===host)l.close();});
  keysGoTo({close:()=>l.close(),has:e=>e.composedPath().includes(host),tab(back,inside){
    const list=[...root.querySelectorAll<HTMLElement>("button:not([hidden]),input")].filter(n=>!n.closest("[hidden]"));
    const first=list[0],last=list[list.length-1];
    if(inside&&root.activeElement!==(back?first:last))return false;
    (back?last:first).focus();
    return true;
  }});
  document.body.append(host);
  // At a desk one can type at once. On a phone that would bring the keyboard up over the pictures.
  if(matchMedia("(pointer:coarse)").matches)choices[0].focus();
  else search.focus();
  function paint(){
    const {items,total,recent}=l.page;
    if(search.value!==state.query)search.value=state.query;
    choices.forEach((b,i)=>b.setAttribute("aria-pressed",String(tabs[i]===(state.query.trim()?"All":state.section))));
    kinds.hidden=!l.grouped;
    groups.forEach((b,i)=>b.setAttribute("aria-pressed",String(plantGroups[i]===state.group)));
    undo.hidden=!l.undoMine;
    const selected=l.detail;
    if(selected&&main.dataset.detail===selected.id){output.textContent=l.mineMessage;return;}
    main.dataset.detail=selected?.id??"";
    main.replaceChildren();
    if(selected){
      const card=selected,box=document.createElement("div"),picture=document.createElement("figure");
      box.className="detail";main.append(box);
      button(box,"Back to models",()=>void l.modelAction("back"));
      const image=l.picture(card,0);if(image instanceof HTMLCanvasElement)picture.append(image);box.append(picture);
      const title=document.createElement("strong");title.textContent=card.title;box.append(title);
      const description=(words:string)=>{const p=document.createElement("p");p.textContent=words;box.append(p);};
      description(card.size+" · "+(card.why??"Fits"));
      const actions=document.createElement("div");box.append(actions);
      button(actions,"Place",()=>void l.modelAction("place")).disabled=!!card.why;
      if(l.writable){
        for(const action of ["Change","Duplicate","Delete"])button(actions,action,()=>void l.modelAction(action.toLowerCase()));
        description("Change opens Studio. Copies already in a world stay as they are.");
        const field=document.createElement("input"),row=document.createElement("div");
        field.value=card.title;field.setAttribute("aria-label","Model name");row.append(field);box.append(row);
        const rename=button(row,"Rename",()=>void l.modelAction("rename",field.value));
        field.onkeydown=e=>{if(e.key==="Enter"&&!e.isComposing)rename.click();};
      }
      output.textContent=l.mineMessage;
      prev.hidden=next.hidden=true;main.scrollTop=0;
      return;
    }
    if(l.destination){
      const row=document.createElement("aside");main.append(row);
      button(row,"See our models, characters and rooms · Look around only",()=>l.destinationPress());
    }
    function group(label:string,rows:typeof items,start:number,all=""){
      if(!rows.length)return;
      const title=document.createElement("h2"),grid=document.createElement("section");
      title.textContent=label;main.append(title,grid);
      if(all)button(title,"See all",()=>l.filter(all)).setAttribute("aria-label","See all "+all);
      rows.forEach((c,i)=>{
        const b=button(grid,"",()=>void l.choose(c));
        b.dataset.card=c.id;if(c.mine)b.setAttribute("aria-label",c.title);
        const picture=document.createElement("figure"),name=document.createElement("strong");
        const image=l.picture(c,start+i);
        const fill=behind(c);
        picture.style.background="linear-gradient("+fill.map(([at,color])=>color+" "+at*100+"%")+")";
        picture.toggleAttribute("data-fills",c.section==="Materials");
        if(image instanceof HTMLCanvasElement){
          if(!image.isConnected)picture.append(image);
          else{
            const copy=document.createElement("canvas");
            copy.width=image.width;copy.height=image.height;copy.getContext("2d")!.drawImage(image,0,0);picture.append(copy);
          }
        }
        name.textContent=c.title;b.append(picture,name);
        if(c.mine){const info=document.createElement("small");info.textContent=c.size+" · "+(c.why??"Fits");b.append(info);}
      });
    }
    group("Last used",recent,0);
    if(state.front)for(const section of sections){
      const rows=items.filter(c=>c.section===section);
      group(section,rows,recent.length+items.indexOf(rows[0]!),section);
    }else group(state.query.trim()?"Search results":l.grouped&&state.group!=="All"?state.group:state.section,items,recent.length);
    if(!total)main.append(state.section==="Mine"&&!state.query?"Models you make in Studio appear here.":"No matches. Try another word or choose All.");
    output.textContent=state.front?"Choose a section, or search everything.":total>l.size?(state.offset+1)+"–"+(state.offset+items.length)+" of "+total:
      total+(total===1?" choice":" choices");
    if(state.section==="Mine"&&l.mineMessage)output.textContent+=" · "+l.mineMessage;
    prev.hidden=!state.offset;next.hidden=state.front||state.offset+l.size>=total;
    main.scrollTop=state.scroll;
  }
  return {paint,close(){
    keysGoTo();
    state.scroll=main.scrollTop;host.remove();opener?.focus({preventScroll:true});
  }};
}

export function wristLibrary(l:Library):WorldSheet{
  return {width:1190,height:760,key:"library-"+l.revision,draw:(g,section,hot)=>{
    const fixed:WorldButton[]=[];
    const button=(key:string,title:string,x:number,y:number,w:number,h:number,on=false,index?:number)=>{
      const id="fg-library-"+key;
      if(!section.items.some(r=>r.id===id))return;
      fixed.push({id:"act:"+id,label:title,x,y,w,h});
      g.fillStyle=on?"#b7eed8":hot==="act:"+id?"#477366":"#343a3c";
      g.beginPath();g.roundRect(x,y,w,h,11);g.fill();
      if(index!==undefined){
        const image=l.picture(l.visible[index],index);
        const height=h-(l.visible[index].mine?78:50);
        const card=l.visible[index],fill=g.createLinearGradient(0,y+6,0,y+6+height);
        for(const [at,color] of behind(card))fill.addColorStop(at,color);
        g.fillStyle=fill;g.fillRect(x+6,y+6,w-12,height);
        if(image instanceof HTMLCanvasElement&&(card.section==="Materials"||card.piece&&!card.mine&&(w-12)/height<1.7)){
          // Bricks may be cut at the edge, and so may the empty rim around a model. A tree may not.
          const k=Math.max((w-12)/image.width,height/image.height),sw=(w-12)/k,sh=height/k;
          g.drawImage(image,(image.width-sw)/2,(image.height-sh)/2,sw,sh,x+6,y+6,w-12,height);
        }else if(image instanceof HTMLCanvasElement){
          const k=Math.min((w-12)/image.width,height/image.height);
          g.drawImage(image,x+(w-image.width*k)/2,y+6+(height-image.height*k)/2,image.width*k,image.height*k);
        }
      }
      g.textAlign="center";g.fillStyle=on?"#123028":"#fff";g.font="600 23px system-ui";
      const mine=index===undefined?undefined:l.visible[index].mine&&l.visible[index];
      g.fillText(title,x+w/2,y+(index===undefined?h/2:h-(mine?48:22)),w-14);
      if(mine){g.font="500 18px system-ui";g.fillText(mine.size+" · "+(mine.why?"See why":"Fits"),x+w/2,y+h-20,w-12);}
    };
    const text=(s:string,x:number,y:number,size=24)=>{
      g.textAlign="left";g.fillStyle="#b7eed8";g.font="600 "+size+"px system-ui";g.fillText(s,x,y);
    };
    g.textBaseline="middle";g.fillStyle="#1c2021";g.fillRect(0,0,1190,760);
    const b=l.browse,p=l.page;
    text("Library",40,48,36);
    button("search",b.query||"Search all",237,18,l.undoMine?365:522,60);
    button("clear","Clear",l.undoMine?614:770,18,145,60);
    button("close","All tools",948,18,200,60);
    if(l.detail){
      const c=l.detail;
      button("mine-back","Back to models",40,110,265,64);
      const image=l.picture(c,0)!;
      g.fillStyle="#e4e1d8";g.fillRect(40,200,472,354);
      g.drawImage(image,40,200,472,354);
      g.fillStyle="#fff";g.textAlign="left";g.font="600 30px system-ui";g.fillText(c.title,552,188,588);
      text(c.size!,552,240);
      g.fillText(c.why??"Fits",552,284,585);
      if(!c.why)button("mine-place","Place",552,338,268,66,true);
      button("mine-change","Change",842,338,268,66);
      if(l.writable){
        text("Change opens Studio.",552,448);
        text("Copies in worlds stay as they are.",552,485);
        button("mine-duplicate","Duplicate",552,531,268,66);
        button("mine-rename","Rename",842,531,268,66);
        button("mine-delete","Delete",842,634,268,66);
      }
      button("mine-undo","Undo",40,640,235,66);
      g.fillText(l.mineMessage,40,598,465);
      return {fixed,rows:[],viewport:{y:0,h:760},content:760};
    }
    let x=40;
    tabs.forEach((name,i)=>{
      const w=i===0?106:Math.floor((1108-106-10*sections.length)/(sections.length+.5)*(name==="Sky and weather"?1.5:1));
      button("section-"+i,name,x,94,w,57,(b.query.trim()?"All":b.section)===name);x+=w+10;
    });
    let y=165;
    if(l.grouped){
      const wide=(name:string)=>name==="All"?130:name==="Water plants"?180:name==="More"?100:130;
      let x=40;
      plantGroups.forEach((name,i)=>{const w=wide(name);button("group-"+i,name==="All"?"All plants":name,x,y,w,50,b.group===name);x+=w+9;});
      y+=60;
    }
    if(l.destination){
      button("destination","See our models, characters and rooms · Look around only",40,y,1106,54);y+=62;
    }
    const lane=(start:number,count:number,h:number)=>{
      for(let i=0;i<count;i++){
        const at=start+i;
        button("card-"+at,l.visible[at].title,40+(i%4)*280,y+Math.floor(i/4)*h,267,h-10,false,at);
      }
    };
    if(p.recent.length){
      text("Last used",40,y+10);y+=30;lane(0,p.recent.length,141);y+=141;
    }
    if(!p.total)text(b.section==="Mine"&&!b.query?"Models you make in Studio appear here.":"No matches. Try another word or choose All.",40,y+60);
    if(b.section==="Mine"&&l.mineMessage){text("",310,709,19);g.fillText(l.mineMessage,310,709,453);}
    button("mine-undo","Undo",778,18,150,60);
    lane(p.recent.length,p.items.length,(677-y)/2);
    if(p.total)text(p.total<=l.size?p.total+(p.total===1?" choice":" choices"):(b.offset+1)+"–"+(b.offset+p.items.length)+" of "+p.total,40,710);
    button("previous","Back",785,681,174,62);button("next","Next",973,681,174,62);
    return {fixed,rows:[],viewport:{y:0,h:760},content:760};
  }};
}
