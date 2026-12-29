import { Color, Vector3 } from "three";
import { noon } from "./environment.js";
import { lighting, preset, type Effects } from "./fx-data.js";
import { Particles } from "./particles.js";
import { resolveSky } from "./solar.js";
import type { Card } from "./library-list.js";
import type { Forge } from "./forge.js";

// Static CPU samples only. No second renderer, clock, room lights or audio.
type G = CanvasRenderingContext2D;
function sky(g:G, c:Card, f:Forge) {
  const s=f.blockout.state;
  const weather=c.weather && c.weather!=="Clear" ? {kind:c.weather,amount:s.climate?.amount??55,sound:0,channel:0} : undefined;
  const light=resolveSky({...s,atmosphere:{...noon,minutes:c.minutes??720}},weather);
  const gradient=g.createLinearGradient(0,0,0,135);
  gradient.addColorStop(0,light.zenith.getStyle());
  gradient.addColorStop(1,light.horizon.getStyle());
  g.fillStyle=gradient;g.fillRect(0,0,240,180);
  let seed=184;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  if(!light.lit)for(let i=0;i<80;i++){
    g.fillStyle="#ffffffe6";g.fillRect(rand()*240,rand()*105,1.3,1.3);
  }
  if(!weather){
    const x=120-light.sun.x*64,y=114-Math.abs(light.sun.y)*70;
    g.fillStyle=light.lit?"#fff3c2":"#c5dbff";
    g.shadowColor=g.fillStyle;g.shadowBlur=25;
    g.beginPath();g.arc(x,y,12,0,Math.PI*2);g.fill();g.shadowBlur=0;
  }
  for(let layer=0;layer<4;layer++){
    const tint=new Color(0x152527).lerp(light.horizon,(3-layer)*.18+(c.weather==="Fog"?.38:0));
    g.fillStyle=tint.getStyle();g.beginPath();g.moveTo(0,180);
    for(let x=0;x<=240;x+=2)g.lineTo(x,105+layer*17+10*Math.sin(x*.032+layer*2)+5*Math.cos(x*.066+layer)+rand()*4);
    g.lineTo(240,180);g.fill();
  }
  if(!weather || c.weather==="Fog")return;
  const rain=c.weather==="Rain";
  g.strokeStyle=({Snow:"#ffffff",Rain:"#d9f0ff",Ash:"#473e36",Dust:"#ecbb83",Fog:""})[weather.kind];
  for(let i=0;i<120;i++){
    const x=rand()*240,y=rand()*180;
    g.globalAlpha=.3+rand()*.7;g.lineWidth=rain?1:1+rand()*3;
    g.beginPath();g.moveTo(x,y);g.lineTo(x+(rain?-4:1),y+(rain?10:2));g.stroke();
  }
}

// Step the actual emitter off-scene, then project its live instance buffers.
function plume(g:G, c:Card, kit:Effects, batch:Particles) {
  const kind=c.burst??"Fire", recipe={...preset(kind),...kit.recipes?.[kind]};
  const paint=c.id==="paint", at=new Vector3();
  batch.reset();
  for(let i=0;i<24;i++){
    if(paint)at.x=.58*Math.sin(11*i);
    batch.emit(kit,kind,at,undefined,Math.max(1,Math.min(10,Math.round(recipe.rate/25))),i+1);
    batch.tick(.04,0,0);
  }
  const {centerFX:p,pigment:a,diameter:d}=batch.mesh.geometry.attributes;
  const color=new Color();
  const bg=g.createLinearGradient(0,0,0,180);
  bg.addColorStop(0,"#171b25");bg.addColorStop(.78,"#343942");bg.addColorStop(.8,"#202328");bg.addColorStop(1,"#121619");
  g.fillStyle=bg;g.fillRect(0,0,240,180);
  let extent=1;
  for(let i=0;i<batch.count;i++)extent=Math.max(extent,p.getY(i)+d.getX(i),Math.abs(p.getX(i))*1.3);
  for(let i=0;i<batch.count;i++){
    const k=122/extent,x=120+p.getX(i)*k,y=142-p.getY(i)*k;
    const r=Math.max(2,d.getX(i)*k*.72),fire=d.getY(i)<0;
    const tint=color.setRGB(a.getX(i),a.getY(i),a.getZ(i)).getHexString();
    g.save();g.translate(x,y);if(fire)g.scale(1,1.8);
    const glow=g.createRadialGradient(0,0,0,0,0,r);
    glow.addColorStop(0,"#"+tint);glow.addColorStop(1,"#"+tint+"00");
    if(fire)g.globalCompositeOperation="lighter";
    g.globalAlpha=a.getW(i);g.fillStyle=glow;g.fillRect(-r,-r,2*r,2*r);g.restore();
  }
}

function light(g:G, spot:boolean, f:Forge){
  const lamp=f.fx.palette.light??lighting,point=f.blockout.light;
  const color=new Color(spot?lamp.tint:point.color);
  const power=spot?lamp.power:point.power, range=spot?5:point.range/1000;
  const pic=g.createImageData(240,180), rgb=new Color();
  for(let i=0;i<240*180;i++){
    const x=(i%240-120)/48,y=(i/240|0)/48, floor=y>2.7;
    const z=floor?1-(y-2.7)*2:1,dy=floor?2.45:y-.25;
    const r=Math.hypot(x,z,dy);
    const cosine=dy/r;
    const beam=spot?Math.max(0,Math.min(1,(cosine-Math.cos(lamp.falloff*Math.PI/180))*12)):1;
    const gain=beam*power*.04*Math.max(0,1-(r/range)**4)**2*(floor?dy:z)/r**3;
    rgb.copy(color).multiplyScalar(gain).addScalar(floor?.045:.019).convertLinearToSRGB();
    pic.data.set([255*rgb.r,255*rgb.g,255*rgb.b,255],i*4);
  }
  g.putImageData(pic,0,0);
  g.fillStyle="#fff7dd";g.beginPath();g.arc(120,16,5,0,Math.PI*2);g.fill();
}

export function samples(f:Forge){
  const cache=new Map<string,HTMLCanvasElement>();
  let batch:Particles|undefined;
  return (c:Card)=>{
    const previous=cache.get(c.id);
    if(previous)return previous;
    const canvas=document.createElement("canvas");
    canvas.width=240;canvas.height=180;
    const g=canvas.getContext("2d")!;
    if(c.weather||c.minutes!==undefined)sky(g,c,f);
    else if(c.burst||c.id==="paint")plume(g,c,f.fx.palette,batch??=new Particles());
    else light(g,c.id==="spot",f);
    cache.set(c.id,canvas);
    return canvas;
  };
}
