import * as T from "three"; import fs from "fs";
import {open,canvasFor,pixels} from "./webgl.mjs";
import { ParticleStage } from "../../../sites/forge/src/particle-stage.js"; import { LocalReflection } from "../../../sites/forge/src/local-reflection.js";
import { EffectEditor, parts, toTrack, spoken } from "../../../sites/forge/src/effect-editor.js"; import { costOf, costWords } from "../../../sites/forge/src/effect-cost.js";
import { starters } from "../../../sites/forge/src/effect-starters.js"; import { styleOf } from "../../../sites/forge/src/effect-style.js"; import { defaults } from "../../../sites/forge/src/particle-tool.js";
import { topGroups, railGroups } from "../../../sites/forge/src/workspace.js"; import { toolPaths } from "../../../sites/forge/src/tool-icons.js"; import { studio } from "../../../sites/forge/src/voxel/studio.js"; import * as Panel from "../../../sites/forge/src/particle-panel.js";
const {createCanvas,Path2D,GlobalFonts}=(await import("module")).createRequire("/opt/node-tools/")("@napi-rs/canvas");
const [,,name,secs,out,opened="",layer="0",phone=""]=process.argv; const W=phone?390:1600,H=phone?844:1000,S=phone?2:1;
const world:any={...studio(),paint:undefined};
if(name==="mine"){}
const ed=new EffectEditor({world:()=>world,async change(f){f(world);},seen(){}});
const st0=starters.find(s=>s.name===name);ed.open(st0??(name as any));ed.pick(Number(layer));
const edge=12,below=70,rail=132,beside=156;
const fx=phone?0:beside,fy=phone?0:below,fw=W-fx-(phone?0:edge),fh=H-fy-(phone?0:edge),side=phone?W:Math.min(450,Math.max(350,W*.31)),shelfH=phone?68:88;
const vw=phone?W:fw-side,vh=phone?Math.round((H-shelfH)*.46):fh-shelfH;
// the effect, by the real engine and a real graphics driver
const gl=open(W*S,H*S);(globalThis as any).self=globalThis;const r=new T.WebGLRenderer({canvas:canvasFor(gl) as any,context:gl as any});r.setSize(W*S,H*S,false);r.toneMapping=T.ACESFilmicToneMapping;
const scene=new T.Scene();scene.add(new T.HemisphereLight(0xffffff,0x888888,.8));const cam=new T.PerspectiveCamera(70,W/H,.05,200);cam.position.y=1.6;scene.add(cam);cam.updateMatrixWorld();
const st=new ParticleStage(new LocalReflection());st.play(ed.shown,true,true);st.show(scene);const hole={x:fx/W,y:fy/H,w:vw/W,h:vh/H};
for(let i=0;i<Number(secs)*60;i++){st.place(cam,cam.position,false,hole);scene.updateMatrixWorld();st.tick(1/60,cam);}
r.render(scene,cam);const c=createCanvas(W*S,H*S),g=c.getContext("2d");const im=g.createImageData(W*S,H*S);im.data.set(pixels(gl));g.putImageData(im,0,0);gl.close();
g.scale(S,S);
const F="Inter, DejaVu Sans";const hex=(n:number)=>"#"+n.toString(16).padStart(6,"0");
const box=(x:number,y:number,w:number,h:number,rad:number,fill?:any,line?:string)=>{g.beginPath();g.roundRect(x,y,w,h,rad);if(fill){g.fillStyle=fill;g.fill();}if(line){g.strokeStyle=line;g.lineWidth=1;g.stroke();}};
const text=(s:string,x:number,y:number,size=13,color="#f1f1f1",weight=500,max?:number)=>{g.font=(weight>=700?700:weight>=570?600:500)+" "+size+"px "+F;g.fillStyle=color;g.textBaseline="middle";let t=s;if(max)while(t.length>1&&g.measureText(t).width>max)t=t.slice(0,-2)+"…";g.fillText(t,x,y);return g.measureText(t).width;};
const icon=(d:string,x:number,y:number,size:number,color="#f1f1f1",w=1.6)=>{g.save();g.translate(x,y);g.scale(size/24,size/24);g.strokeStyle=color;g.lineWidth=w;g.lineCap=g.lineJoin="round";g.stroke(new Path2D(d));g.restore();};
if(!phone){
  box(edge,edge,W-74-edge,46,10,"#202020","#484848");text("F O R G E",edge+16,35,13,"#fff",740);let x=edge+110;
  for(const [n,keys] of topGroups){for(const k of keys){if(["Jump","Bag"].includes(k))continue;icon((toolPaths as any)[k],x,26,17);x+=22;if(!["Undo","Redo"].includes(k))x+=text(k==="View"?"Ground":k,x,35,12)+14;else x+=8;}if(n==="View")x=W-74-560;else x+=10;}
  box(edge,below,rail,H-below-edge,10,"#202020","#484848");let y=below+6;
  for(const [n,keys] of railGroups){text(n.toUpperCase(),edge+12,y+14,10,"#bbb",650);y+=26;keys.forEach((k,i)=>{const bx=edge+7+(i%2)*60,by=y+Math.floor(i/2)*46;const wideKey=k==="Heightmap";const on=k==="Particles";if(on)box(bx,by,58,44,6,"#eee");icon((toolPaths as any)[k],wideKey?bx+10:bx+20,by+5,18,on?"#181818":"#f1f1f1");g.font="500 11px "+F;const label=k==="Clear"?"Pan":k;const tw=g.measureText(label).width;text(label,wideKey?bx+34:bx+29-tw/2,wideKey?by+14:by+34,11,on?"#181818":"#f1f1f1",520);});y+=Math.ceil(keys.length/2)*46+4;}
}
const sx=phone?0:fx+vw,sy=phone?vh+shelfH:fy,sw=phone?W:side,sh=phone?H-sy:fh;
box(fx,fy+vh,vw,shelfH,0,"#202020");g.fillStyle="#424242";g.fillRect(fx,fy+vh,vw,1);
box(sx,sy,sw,sh,phone?0:[0,10,10,0] as any,"#202020");
if(!phone)box(fx,fy,fw,fh,10,undefined,"#484848");if(!phone){g.fillStyle="#484848";g.fillRect(sx,fy,1,fh);}
// view's own bar
box(fx+10,fy+10,238,38,9,"#202020e6");const I=(Panel as any).icons;icon("M7 4v16M17 4v16",fx+22,fy+20,17);icon("M20 12a8 8 0 1 1-2.4-5.7M20 3v5h-5",fx+58,fy+20,17);icon("M3 9h11a3 3 0 1 0-3-3M3 13h16a3 3 0 1 1-3 3M3 17h7",fx+94,fy+20,17);text("Wind",fx+118,fy+29);text("Dark",fx+172,fy+29);icon("M7 10l5 5 5-5",fx+214,fy+21,16);
// the shelf
g.save();g.beginPath();g.rect(fx,fy+vh,vw,shelfH);g.clip();
const pw=phone?58:72,ph=phone?34:46;let x=fx+10;const top=fy+vh+(phone?7:9);
const orb=(sty:any,px:number,py:number)=>{box(px,py,pw,ph,5,"#121316");g.save();g.beginPath();g.roundRect(px,py,pw,ph,5);g.clip();
  const seen=[...sty.layers].sort((a:any,b:any)=>b.opacity*(1+b.glow)-a.opacity*(1+a.glow)).slice(0,3).reverse();const n=seen.length;
  seen.forEach((l:any,j:number)=>{const i=n-1-j,at=[[.5,.62],[.32,.3],[.7,.26]][i],far=[62,34,30][i]/100;const cx=px+at[0]*pw,cy=py+at[1]*ph;const R=Math.hypot(Math.max(at[0],1-at[0])*pw,Math.max(at[1],1-at[1])*ph);const gr=g.createRadialGradient(cx,cy,0,cx,cy,R);const o=Math.max(.35,l.opacity/100);const ink=(c:number,a:number)=>`rgba(${c>>16},${(c>>8)&255},${c&255},${a*o})`;gr.addColorStop(0,ink(l.tint,1));gr.addColorStop(far*.55,ink(l.mid??l.fade,.8));gr.addColorStop(far,ink(l.fade,0));g.fillStyle=gr;g.fillRect(px,py,pw,ph);});g.restore();};
box(x+4,top+2,pw,ph,5,"#121316");icon("M12 5v14M5 12h14",x+4+pw/2-9,top+2+ph/2-9,18);text("New",x+4,top+ph+13,12);x+=pw+12;g.fillStyle="#4a4a4a";g.fillRect(x+4,top,1,shelfH-18);x+=12;
for(const it of [{n:"Fire",s:styleOf(undefined,"Fire")},...starters.map(s=>({n:s.name,s:styleOf({own:[{...s.recipe,id:1,name:s.name}]},{burst:"Smoke",own:1})})),...defaults.slice(1).map(k=>({n:k as string,s:styleOf(undefined,k)}))]){const on=it.n===ed.name;if(on)box(x,top-2,pw+8,ph+24,8,"#eee");orb(it.s,x+4,top+2);text(it.n,x+4,top+ph+13,12,on?"#181818":"#f1f1f1",500,pw);x+=pw+12;}
g.restore();
// the settings
let y=sy+10;text(ed.name,sx+17,y+16,17,"#fff",650);box(sx+sw-74,y,62,32,7,"#eee");text("Done",sx+sw-59,y+16,13,"#181818",650);y+=38;
text("Make a copy",sx+16,y+14,13,"#cfcfcf");y+=36;
const cw=costWords(costOf(ed.shown)),co=costOf(ed.shown);box(sx+16,y,sw-32,5,3,"#3a3a3a");box(sx+16,y,(sw-32)*Math.min(1,Math.max(.01,co.share)),5,3,({Heavy:"#ffc46b","Too heavy":"#ff8f7e"} as any)[co.level]??"#8fd694");y+=20;const lw=text(cw.level,sx+16,y,12,"#f1f1f1",650);text(cw.numbers,sx+20+lw,y,12,"#bdbdbd",500,sw-40-lw);y+=20;
const foot=57;g.save();g.beginPath();g.rect(sx+1,y,sw-1,sy+sh-foot-y);g.clip();
const rule=()=>{g.fillStyle="#3a3a3a";g.fillRect(sx+1,y,sw,1);};
rule();text("Layers",sx+16,y+20,13,"#f1f1f1",650);y+=40;
ed.style.layers.forEach((l,i)=>{if(i===ed.layer)box(sx+8,y,sw-16,32,7,"#383838");const gr=g.createLinearGradient(sx+16,y+8,sx+32,y+24);gr.addColorStop(0,hex(l.tint));gr.addColorStop(1,hex(l.fade));box(sx+16,y+8,16,16,8,gr);text(ed.titleOf(i),sx+39,y+16,13,"#f1f1f1",i===ed.layer?600:500);if(ed.style.layers.length>1)icon("M2 12c5-8 15-8 20 0-5 8-15 8-20 0zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6",sx+sw-36,y+7,17);y+=32;});
y+=4;let ax=sx+16;for(const w of ["Add a layer","Copy",...(ed.style.layers.length>1?["Delete layer"]:[])])ax+=text(w,ax,y+14,13,"#cfcfcf")+16;y+=38;
const src=fs.readFileSync(new URL("../../../sites/forge/src/particle-panel.ts",import.meta.url),"utf8");const outline=(o:string)=>new RegExp(o+': "([^"]+)"').exec(src)![1];
const only=opened?opened.split(","):undefined;
for(const p of parts){rule();const on=only?only.includes(p.id):p.open;icon(on?"M7 10l5 5 5-5":"M10 7l5 5-5 5",sx+13,y+12,16,"#aaa",2);text(p.title,sx+34,y+20,13,"#f1f1f1",650);
  if(p.of==="effect"){const s=ed.style,n=p.id==="light"?(s.light?"On":"Off"):p.id==="haze"?(s.haze?"On":"Off"):p.id==="sound"?s.sound:s.burns?"Burns":"";g.font="500 12px "+F;text(n,sx+sw-16-g.measureText(n).width,y+20,12,"#a9a9a9");}
  y+=40;if(!on)continue;
  for(const k of p.controls){if(!ed.applies(k.id))continue;const v=ed.value(k.id),lx=sx+16,cx=sx+144,full=sw-32-128;
    if(k.kind==="choice"&&k.drawn){const w=(sw-32-16)/5;k.options.forEach((o,i)=>{const bx=lx+(i%5)*(w+4),by=y+Math.floor(i/5)*58,on=o===v;box(bx,by,w,54,7,on?"#eee":"#2a2a2a");icon(outline(o),bx+8,by+7,20,on?"#181818":"#f1f1f1");text(o,bx+8,by+42,12,on?"#181818":"#f1f1f1",500);});y+=58*Math.ceil(k.options.length/5)+7;continue;}
    text(k.label,lx,y+14,13,"#d6d6d6",500,124);
    if(k.kind==="number"){const t=toTrack(k,Number(v))/1000,tw=full-88;box(cx,y+12,tw,4,2,"#4a4a4a");box(cx,y+12,Math.max(2,tw*t),4,2,"#e6e6e6");g.beginPath();g.arc(cx+7+(tw-14)*t,y+14,7,0,7);g.fillStyle="#fff";g.fill();const vx=sx+sw-16-78;box(vx,y,78,28,6,"#141414","#3f3f3f");text(spoken(k,Number(v)),vx+8,y+14.5,13);if(k.unit){g.font="500 11px "+F;text(k.unit,vx+71-g.measureText(k.unit).width,y+14.5,11,"#9d9d9d");}}
    else if(k.kind==="colour"){if(v===undefined)text("Add one",cx+8,y+14,13,"#bbb");else{box(cx,y,52,28,6,hex(Number(v)),"#555");box(cx+60,y,88,28,6,"#141414","#3f3f3f");text(hex(Number(v)),cx+68,y+14.5,13);if(k.id==="mid")text("Remove",cx+164,y+14,13,"#bbb");}}
    else if(k.kind==="switch"){box(cx,y+5,18,18,4,v?"#eee":"#141414","#777");if(v)icon("M5 12l5 5 9-10",cx+1,y+6,16,"#181818",3);}
    else{box(cx,y-1,full,30,6,"#141414","#3f3f3f");text(String(v),cx+9,y+14.5,13);icon("M7 10l5 5 5-5",cx+full-24,y+6,16);}
    y+=35;}
  y+=5;}
g.restore();
const by=sy+sh-foot;g.fillStyle="#3a3a3a";g.fillRect(sx+1,by,sw-1,1);g.font="600 13px "+F;const w1=g.measureText("Place in the world").width+28;box(sx+16,by+11,w1,36,7,"#eee");text("Place in the world",sx+30,by+29,13,"#181818",650);g.font="500 13px "+F;const w2=g.measureText("Paint a patch").width+28;box(sx+24+w1,by+11,w2,36,7,"#343434");text("Paint a patch",sx+38+w1,by+29);
fs.writeFileSync(out,c.toBuffer("image/png"));process.exit();
