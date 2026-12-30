import type { UiItemView,WorldButton,WorldSheet } from "nswp-sdk/ui";
import { exampleRow,moreOrder } from "./worlds-library.js";
import { EXACT_ROW, isExactRow } from "./slider-steps.js";
import { OPEN_NOW } from "./standing.js";

// Match the editor's logical sheet and return every hit box to the kit.
// The model and Create stay in place while the right hand scrolls.
export function worldsSheet(key:string):WorldSheet {
  const width=1190,height=760;
  return {width,height,key,draw(g,section,hot,offset,track){
    const fixed:WorldButton[]=[],rows:WorldButton[]=[];
    const items=new Map(section.items.map(i=>[i.id,i]));
    const editor=items.has("fg-terrain-preview"),gallery=items.has("fg-landscapes");
    const viewport={y:74,h:666};
    const mint="#6ae5cc",ink="#eee",muted="#c2cbcd";
    function rect(x:number,y:number,w:number,h:number,fill:string,stroke?:string){
      g.beginPath();g.roundRect(x,y,w,h,10);g.fillStyle=fill;g.fill();
      if(stroke){g.strokeStyle=stroke;g.lineWidth=2;g.stroke();}
    }
    function text(s:string,x:number,y:number,w:number,color=ink,size=19){
      g.font="550 "+size+"px system-ui";g.fillStyle=color;
      g.textAlign="left";g.textBaseline="middle";g.fillText(s,x,y,w);
    }
    function lines(s:string,w:number){
      const out:string[]=[];
      g.font="550 18px system-ui";
      for(const word of s.split(" ")){
        const last=out.at(-1);
        if(last && g.measureText(last+" "+word).width<w)out[out.length-1]+=" "+word;
        else out.push(word);
      }
      return out;
    }
    const button=(box:WorldButton,label:string,active=false,primary=false)=>{
      const {x,y,w,h,id}=box;
      rect(x,y,w,h,primary?ink:hot===id?"#51585b":"#34393b",active||hot===id?mint:undefined);
      text(label,x+12,y+h/2,w-24,primary?"#171717":ink);
    };
    function tab(id:string,label:string,x:number,w:number){
      const box={id,label,x,y:13,w,h:48};fixed.push(box);button(box,label);
    }
    function picture(item:UiItemView,x:number,y:number,w:number,h:number){
      const canvas=item.picture?.() as HTMLCanvasElement|null;
      if(!canvas?.width)return;
      const scale=Math.min(w/canvas.width,h/canvas.height),a=canvas.width*scale,b=canvas.height*scale;
      g.drawImage(canvas,x+(w-a)/2,y+(h-b)/2,a,b);
    }
    rect(1,1,width-2,height-2,"#1d2022","#53585a");
    tab("tab:forge","Editor",16,98);tab("tab:world-settings","World Settings",124,179);
    const tour=items.has("fg-tour-back");
    text(section.id==="forge-speed" ? "Speed tests" : tour?"Dev Worlds":editor||gallery?"New world":"My Worlds",329,37,260,ink,24);
    tab("close","Done",1074,98);
    function pinned(id:string,x:number,y:number,w:number,h=49){
      const i=items.get(id);if(!i)return;
      const box={id:"act:"+id,x,y,w,h,label:i.label};
      fixed.push(box);items.delete(id);
      if(i.picture && id!=="fg-flat"){
        rect(x,y,w,h,"#18242b",hot===box.id?mint:undefined);
        picture(i,x,y,w,h);
      }else button(box,i.label+(i.holds?" · "+i.holds:""),false,i.tone==="primary");
    }
    const library=items.has("fg-flat");
    pinned("fg-dev",661,13,195);
    pinned("fg-tour-back",828,13,230);
    if(tour){
      // Keep the way into the halls and the search reachable while scrolling through the doors.
      pinned("fg-dev-halls",16,73,300,50);
      const find=items.get("dev-find");
      if(find){
        const box={id:"act:dev-find",label:find.label,x:330,y:73,w:items.has("dev-all")?500:842,h:50};
        fixed.push(box);items.delete("dev-find");
        rect(box.x,box.y,box.w,box.h,"#16191a",box.id===hot?mint:"#475150");
        text(find.label+(find.holds?" · "+find.holds:"")+"  ✎",box.x+14,box.y+26,box.w-28,muted);
      }
      pinned("dev-all",844,73,328,50);
      viewport.y+=60;
      viewport.h-=60;
    }
    if(items.has("fg-tile-0"))pinned("fg-flat",873,13,186);
    pinned("fg-worlds-home",873,13,186);
    if(editor){
      pinned("fg-choose-landscape",18,80,531);
      pinned("fg-terrain-preview",18,137,531,348);
      const detail=items.get("fg-landscape-details")!;
      lines(detail.label,527).slice(0,3).forEach((s,j)=>text(s,22,501+j*21,525,muted,17));
      items.delete(detail.id);
      pinned("fg-seed",18,568,241);pinned("fg-copy-seed",267,568,124);
      pinned("fg-another",399,568,150);
      pinned("fg-seed-back",18,624,176);pinned("fg-seed-reset",202,624,147);
      pinned("fg-preview-retry",355,624,194);
      const note=items.get("fg-replace-note")!;
      lines(note.label,290).slice(0,3).forEach((s,j)=>text(s,22,691+j*21,287,muted,17));
      items.delete(note.id);
      if(!items.has("fg-new")&&!items.has("fg-save-first")){
        rect(318,688,231,49,"#303436");
        text("Create world",338,712,190,"#a5abad");
      }
      pinned("fg-new",318,688,231);pinned("fg-save-first",318,688,231);
    }
    const x=editor?572:18,w=width-x-20;
    const draw:(()=>void)[]=[];
    let y=viewport.y+6;
    function note(s:string){
      for(const line of lines(s,w-20)){
        const top=y;
        draw.push(()=>text(line,x+8,top+13,w-16,muted,18));y+=25;
      }
      y+=6;
    }
    const expanded=items.get("fg-worlds-more")?.on;
    const list=Array.from(items.values()).filter(i=>!isExactRow(i.id, i, k => items.get(k)) && (!library || expanded || !moreOrder(i.id)));
    if(editor){
      // The terrain and gradient come first. Put view adjustments and
      // finer handle controls lower down, never ahead of the landscape.
      const priority=(id:string)=>id==="fg-new-elevation-graph"?2:id.startsWith("fg-shape-")?3:
        /^fg-new-elevation-/.test(id)?4:/^fg-(spin|tilt|reset-all)/.test(id)?5:1;
      list.sort((a,b)=>priority(a.id)-priority(b.id));
    }else if(library){
      const priority=(id:string)=>/^fg-(status|undelete|since|undone|taken|down|waits|lost|agent|retry|saving-on|saving-end)/.test(id)?0:
        id==="fg-sort"||id==="fg-flat"?1:/^fg-(count|tile-|prev$|next$)/.test(id)?2:
        id.startsWith("fg-browse-")?4:id==="fg-worlds-more"?5:moreOrder(id)?5+moreOrder(id):3;
      list.sort((a,b)=>priority(a.id)-priority(b.id));
    }
    if(section.note && !items.has("fg-status") && !gallery)note(section.note);
    const slot=(i:UiItemView,x:number,y:number,w:number,h:number)=>{
      const box={id:"act:"+i.id,label:i.label,x,y,w,h};rows.push(box);return box;
    };
    let examples=false,explore=false,saves=false;
    const short=(i?:UiItemView)=>i?.kind==="button" && i.id!=="fg-flat" && i.id!=="fg-worlds-more" && i.label.length<45 && !i.detail &&
      i.tone==="normal" && !i.id.startsWith("fg-browse-") && !exampleRow(i.id);
    const primary=list.find(i=>i.tone==="primary");
    function action(i:UiItemView,box:WorldButton){
      const label=i.label+(i.holds?" · "+i.holds:"");
      if(i.kind==="field"){
        rect(box.x,box.y,box.w,box.h,"#16191a",box.id===hot?mint:"#475150");
        text(label+"  ✎",box.x+14,box.y+26,box.w-28,muted);
      }else if(i.tone==="warn"){
        rect(box.x,box.y,box.w,box.h,"#302323",box.id===hot?ink:"#ba746b");
        text(label,box.x+14,box.y+26,box.w-28,"#ffb3a5");
      }else button(box,label,!!i.on,i===primary);
    }
    for(let k=0;k<list.length;k++){
      const i=list[k],id=i.id;
      if(tour && id.startsWith("dev-door-")){
        const cell=w/3,row:UiItemView[]=[i];
        while(row.length<3 && list[k+1]?.id.startsWith("dev-door-"))row.push(list[++k]);
        const said=row.map(item=>lines(item.detail??"",cell-39)),h=43+22*Math.max(...said.map(s=>s.length));
        row.forEach((item,col)=>{
          const b=slot(item,x+cell*col,y,cell-9,h);
          draw.push(()=>{
            rect(b.x,b.y,b.w,b.h,hot===b.id?"#304d4c":"#263336",hot===b.id?mint:"#415254");
            text(item.label,b.x+15,b.y+23,b.w-30,mint,21);
            said[col].forEach((s,n)=>text(s,b.x+15,b.y+50+n*22,b.w-30,muted,17));
          });
        });
        y+=h+9;continue;
      }
      if(id==="fg-flat"){
        const b=slot(i,x,y,w,144);
        draw.push(()=>{
          rect(b.x,b.y,b.w,b.h,"#24353b",hot===b.id?mint:"#486469");
          text("+ "+i.label,b.x+28,b.y+49,b.w-320,mint,26);
          text("Pick a landscape and shape the land.",b.x+28,b.y+92,b.w-320);
          picture(i,b.x+b.w-292,b.y,264,b.h);
        });
        y+=152;continue;
      }
      if(id==="fg-worlds-more"){
        const b=slot(i,x,y,w,53);
        draw.push(()=>button(b,(i.on?"▾  ":"▸  ")+i.label));
        y+=61;continue;
      }
      if(!saves && library && /^(fg-login|fg-secure|fg-save|fg-as)$/.test(id)){note("Open world");saves=true;}
      if(!examples && exampleRow(id)){note("Demo maps");examples=true;}
      if(!explore && id.startsWith("fg-browse-")){note("Explore");explore=true;}
      if(i.kind==="line"){note(i.label);continue;}
      if(i.kind==="tile" && i.picture){
        const graph=id==="fg-new-elevation-graph",cols=graph?1:gallery?5:4;
        const cell=w/cols,h=graph?240:gallery?197:226;
        for(let col=0;col<cols;col++){
          const tile=list[k];
          if(!tile?.picture || tile.kind!=="tile")break;
          const b=slot(tile,x+col*cell,y,cell-8,h);
          draw.push(()=>{
            rect(b.x,b.y,b.w,h,"#273037",hot===b.id||tile.label.includes(" · "+OPEN_NOW+" · ")?mint:undefined);
            picture(tile,b.x,b.y,b.w,h-(graph?0:gallery?36:65));
            if(graph)return;
            const parts=tile.label.split(" · ");
            text(parts[0],b.x+10,b.y+h-(gallery?20:45),b.w-20);
            if(parts.length>1)text(parts.slice(1).join(" · "),b.x+10,b.y+h-19,b.w-20,muted,16);
          });
          if(col+1<cols&&list[k+1]?.kind==="tile")k++;else break;
        }
        y+=h+8;continue;
      }
      if(id==="fg-world-size"){
        const reset=items.get("fg-world-size-reset"),cell=(w-(reset?64:0))/3;
        for(let col=0;col<3;col++){
          const item=list[k+col],b=slot(item,x+cell*col,y,cell-7,59);
          draw.push(()=>{
            const [size,side,testing]=item.label.split(" · ");
            rect(b.x,b.y,b.w,b.h,"#31383b",hot===b.id||item.on?mint:undefined);
            text(size+" · "+side,b.x+10,b.y+(testing?18:29),b.w-20,item.on?mint:ink,17);
            if(testing)text(testing,b.x+10,b.y+40,b.w-20,muted,15);
          });
        }
        k+=2;
        if(reset){
          const b=slot(reset,x+w-57,y,57,59);
          draw.push(()=>button(b,"↺"));k++;
        }
        y+=67;continue;
      }
      if(id==="fg-auto-rivers"){
        for(let col=0;col<2;col++){
          if(col)k++;
          const item=list[k],left=x+col*w/2,reset=items.get(item.id+"-reset");
          const b=slot(item,left,y,w/2-(reset?72:8),53);
          draw.push(()=>{
            text(item.label,b.x+8,b.y+25,b.w-95);
            rect(b.x+b.w-77,b.y+10,68,32,item.on?mint:"#555",hot===b.id?ink:undefined);
            g.beginPath();g.arc(b.x+b.w-(item.on?26:60),b.y+26,12,0,Math.PI*2);
            g.fillStyle=item.on?"#202020":ink;g.fill();
          });
          if(reset){
            const r=slot(reset,left+w/2-64,y,57,53);
            draw.push(()=>button(r,"↺"));k++;
          }
        }
        y+=61;continue;
      }
      if(id.startsWith("fg-shape-") || id.startsWith("fg-browse-")){
        const prefix=id.startsWith("fg-shape-")?"fg-shape-":"fg-browse-";
        const cell=w/3;
        for(let col=0;col<3;col++){
          const item=list[k],box=slot(item,x+cell*col,y,cell-8,51);
          draw.push(()=>button(box,item.label+(prefix==="fg-browse-"?"  ›":""),!!item.on));
          if(col<2&&list[k+1]?.id.startsWith(prefix))k++;else break;
        }
        y+=59;continue;
      }
      const top=y,next=list[k+1];
      if(!editor && short(i) && short(next)){
        const a=slot(i,x,y,w/2-4,53),b=slot(next,x+w/2+4,y,w/2-4,53);
        draw.push(()=>{action(i,a);action(next,b);});
        k++;y+=61;continue;
      }
      const reset=next?.id===id+"-reset"?next:undefined;
      if(reset)k++;
      const span=w-(reset?64:0);
      if(reset){
        const box=slot(reset,x+w-57,y,57,53);
        draw.push(()=>button(box,"↺"));
      }
      if(i.slider){
        const slider=i.slider,number=items.get(id+EXACT_ROW),exact=number?.kind==="field"?number:undefined,side=exact?64:0;
        // The number keys, for a value that a held-out hand can't hit.
        if(exact){
          const keys=slot(exact,x+span-57,y,57,54);
          draw.push(()=>button(keys,"123"));
        }
        const box=slot(i,x,y,span-side,54);
        draw.push(()=>{
          const value=slider.text?.()??"",t=track(box,value);
          const end=t.left+t.wide*slider.value()/Math.max(1,slider.max());
          text(i.label,box.x+8,top+13,box.w-132,ink,17);
          text(value,box.x+box.w-118,top+13,115,mint,16);
          rect(t.left,top+37,t.wide,6,"#596163");
          g.beginPath();g.arc(end,top+40,10,0,Math.PI*2);g.fillStyle=mint;g.fill();
        });
        y+=61;continue;
      }
      const height=id==="fg-speed-start" || id==="fg-speed-stop" ? 82 : 53;
      const box=slot(i,x,y,span,height);
      draw.push(()=>action(i,box));
      y+=height+8;
      if(i.detail)note(i.detail);
    }
    const content=y-viewport.y+6,scroll=Math.min(offset,Math.max(0,content-viewport.h));
    g.save();g.beginPath();g.rect(x,viewport.y,w,viewport.h);g.clip();g.translate(0,-scroll);
    for(const paint of draw)paint();
    g.restore();
    if(content>viewport.h)rect(width-12,viewport.y+scroll*viewport.h/content,5,viewport.h**2/content,"#939ca0");
    return {fixed,rows,viewport,content};
  }};
}
