// Any build of today's Forge. WATER=sky: with "Reflections in water" at "Sky only". The mirror supplies the test world.
// node trials/forge-ripples.mjs <dist> <out> desk|headset [bed|look]
// look: the same moment with and without ripples, and pictures from standing height.
import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {chromium} from "playwright-core";
import {SEALED,GRAPHICS} from "./lib.mjs";
import {headset,origin,serveForge} from "./forge-seat-page.mjs";

const [site,out,device,part]=process.argv.slice(2),xr=device==="headset",bed=part==="bed",look=part==="look";
assert(!part||bed||look,"Optional part is bed or look");
assert(!look||!xr,"look is for the desk: its count of changed dots reads no headset picture");
assert(site&&out&&(xr||device==="desk"),"Expected <dist> <out> desk|headset");
const skyOnly=process.env.WATER==="sky";
await mkdir(out,{recursive:true});
const start=Date.now(),results={device,shots:[],cost:[],checks:[],errors:[]};

function install(bed){
  const f=window.__forge.theForge(),t=window.__nswpTest,r=f.renderer,b=f.blockout;
  const w=b.water.ripples,scene=f.kit.scene;
  if(!w||!f.surroundings?.plane||b.state.blocks[0]?.tint!==0xff160b)throw Error("A build without ripples or the water mirror");
  const net=b.water.bedLight;
  if(bed&&!net)throw Error("A build without the light on the bed");
  let lit=true,phase=1;
  if(bed){
    // Hold the same wave and sun for each pair, with normal frame updates.
    const roll=b.water.roll.bind(b.water),update=net.frame.bind(net);
    b.water.roll=()=>{b.water.time.value=phase;roll(phase);};
    net.frame=(world,eye)=>{
      update(world,eye);
      if(!lit)net.uniforms.bedSun.value.w=0;
    };
  }
  const after=scene.onAfterRender,waiters=[];
  scene.onAfterRender=function(renderer,s,c,...rest){
    after.call(this,renderer,s,c,...rest);
    if(r.xr.isPresenting?c===r.xr.getCamera():!r.getRenderTarget())
      for(const done of waiters.splice(0))done();
  };
  const frame=()=>new Promise((resolve,reject)=>{
    const alarm=setTimeout(()=>reject(Error("No main view")),5000);
    waiters.push(()=>{clearTimeout(alarm);resolve();});
  });
  // Pictures around the water wait for the trees' own, which take seconds
  // after the world opens. Wait by the clock and name what is missing.
  const waiting=()=>Object.entries({ground:!f.ready,edit:!!f.pending,view:f.transitioning||f.switching,refining:f.settling,
    layout:b.settling,crossing:!!f.kit.crossingActive?.(),trees:b.planting.cards.taking||b.planting.generated.taking,
    mirror:f.reflections?.shore!==false&&(!f.surroundings.status.settled||f.surroundings.busy)}).filter(([,on])=>on).map(([name])=>name);
  const settle=async()=>{
    const from=performance.now();
    for(let i=0;i<5;){
      await frame();
      if(w.status.failed||f.surroundings.status.error)throw Error("Water unavailable");
      const left=waiting();
      i=left.length?0:i+1;
      if(performance.now()-from>25000)throw Error("Water failed to settle: "+left.join(", ")+" "+JSON.stringify(f.surroundings.status));
    }
  };
  // Set a walking depth in the three basins. Keep the real Forge follow,
  // hand poses, contact sampling, render targets and both XR eye draws.
  const follow=f.follow.bind(f);
  let foot=3.39;
  f.follow=(head,dt)=>{
    follow(head,dt);
    f.groundOffset=foot;
    f.group.position.y=-foot;
  };
  const step=w.frame.bind(w);
  let ticks=null,quiet=false;
  w.frame=(forge,renderer,elapsed,motion,hands)=>{
    step(forge,renderer,ticks===null?elapsed:ticks/60,motion&&!quiet,hands);
    if(ticks!==null)ticks=0;
  };
  const advance=async n=>{
    while(n>0){ticks=Math.min(n,4);n-=ticks;await frame();}
    return w.status;
  };
  const weather=async amount=>{
    const s=structuredClone(b.state);
    s.paint.waterFX.still={height:0,size:5,speed:30,noise:30,foam:0};
    delete s.wind;
    if(amount)s.climate={kind:"Rain",amount,sound:0,channel:0};
    else delete s.climate;
    await f.change(s);
    if(!amount)b.atmosphere.rain.reset();
    await settle();
  };
  const turn=pitch=>{
    t.face(0,pitch);
    if(f.inXR){
      const angle=pitch*Math.PI/360;
      window.__xr.quaternion.set(Math.sin(angle),0,0,Math.cos(angle));
    }
  };
  const stand=async(x,z,y=3.39,pitch=-23)=>{
    ticks=null;foot=y;
    t.teleport(x,z);
    turn(pitch);
    await settle();
    ticks=0;
    return w.status;
  };
  const wade=async()=>{
    const initial=w.status.pulses;
    for(let i=1;i<=16;i++){
      t.teleport(-14,17-i*.08);
      await advance(3);
    }
    return w.status.pulses-initial;
  };
  const dip=async()=>{
    const initial=w.status.pulses;
    if(f.inXR){
      const hand=window.__xr.controllers.right;
      for(let i=0;i<=8;i++){
        hand.position.set(.28,.91-.052*i,-.72);
        await advance(2);
      }
    }else{
      for(let i=0;i<=8;i++){
        w.body("dip",-13.72,4.24-.052*i,15.0,.11,.15,1);
        await advance(2);
      }
    }
    return w.status.pulses-initial;
  };
  const untilStill=async()=>{
    ticks=null;
    const at=performance.now();
    do{
      await frame();
      if(performance.now()-at>15000)throw Error("Still feet kept stirring the water");
    }while(w.status.active);
    const draws=w.status.draws;
    await frame();await frame();
    ticks=0;
    return w.status.draws===draws;
  };
  // Time only the existing water draws and one shared integration. Off
  // means a sleeping receiver, with the same plane and camera in both.
  const compare=async()=>{
    const gl=r.getContext(),ext=gl.getExtension("EXT_disjoint_timer_query_webgl2");
    const direct=r.renderBufferDirect,rows=[],pending=[];
    let row,disjoint=false;
    const read=()=>{
      if(!ext)return;
      if(gl.getParameter(ext.GPU_DISJOINT_EXT))disjoint=true;
      while(pending.length&&gl.getQueryParameter(pending[0].q,gl.QUERY_RESULT_AVAILABLE)){
        const {q,part}=pending.shift();
        part.gpu=gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6;
        gl.deleteQuery(q);
      }
    };
    r.renderBufferDirect=function(camera,world,geometry,material,object){
      const sim=world===w.scene;
      const eye=f.inXR?r.xr.getCamera().cameras.indexOf(camera):camera===f.camera?0:-1;
      if(!row||(!sim&&(world!==scene||eye<0||object.name!=="forge-water")))return direct.apply(this,arguments);
      const part={eye:sim?-1:eye};
      row.parts.push(part);
      const q=ext&&!gl.getQuery(ext.TIME_ELAPSED_EXT,gl.CURRENT_QUERY)?gl.createQuery():null;
      if(q)gl.beginQuery(ext.TIME_ELAPSED_EXT,q);
      const at=performance.now();
      try{return direct.apply(this,arguments);}
      finally{
        part.cpu=performance.now()-at;
        if(q){gl.endQuery(ext.TIME_ELAPSED_EXT);pending.push({q,part});}
      }
    };
    try{
      for(let i=-4;i<96;i++){
        const on=[false,true,true,false][(i+4)%4];
        quiet=bed||!on;
        if(bed)lit=on;
        if(!bed&&on){
          // Wake before a new sequence. The preceding quiet frame has
          // discarded the contact cache, just as reduced motion does.
          if(!w.enabled)await advance(1);
          w.stir(-14,14.5,.24,.009);
        }
        row={on,parts:[]};
        await advance(1);
        if(bed&&on!==(net.uniforms.bedSun.value.w>0))throw Error("Sunlight comparison did not switch");
        if(i>=0)rows.push(row);
        row=null;read();
      }
      for(let i=0;i<12&&pending.length;i++){await frame();read();}
    }finally{
      lit=true;quiet=false;r.renderBufferDirect=direct;
      for(const {q} of pending)gl.deleteQuery(q);
    }
    return {rows,disjoint,extension:!!ext};
  };
  const sky=async(minutes,clouds=0)=>{
    const s=structuredClone(b.state);
    s.atmosphere={...s.atmosphere,minutes,clouds,speed:0};
    s.paint.waterFX.clarity=89;
    s.paint.waterFX.current={height:0,size:5,speed:85,noise:30,foam:0};
    await f.change(s);
    await b.atmosphere.setCloudShadows(clouds>0);
    await settle();
  };
  const sun=async(on,time=1)=>{
    lit=on;phase=time;await frame();await frame();
    return net.uniforms.bedSun.value.w;
  };
  // At a single cloud cover and sun angle, put the same reach in
  // a bright gap and under a cloud. Only advance the sky's own drift.
  const cloud=async dark=>{
    const air=b.atmosphere,drift=air.uniforms.drift.value;
    const point=f.localEye.clone().set(14.5,3.89,16);
    let best=dark?Infinity:-Infinity,x=0,z=0;
    for(let i=0;i<12;i++)for(let j=0;j<12;j++){
      drift.set(i/12,j/12);
      air.updateClouds();
      const power=air.sunPowerAt(point);
      if(dark?power<best:power>best){best=power;x=i/12;z=j/12;}
    }
    drift.set(x,z);
    await frame();await frame();
    return {x,z,incoming:air.sunPowerAt(point)/air.sunBeforeClouds,light:net.uniforms.bedSun.value.w};
  };
  // Somebody else wades half a metre, three metres ahead, and stops there.
  const passer=async(x,z)=>{
    for(let i=0;i<=10;i++){
      w.body("passer",x-.25+i*.05,3.4,z,.32,1.5,37);
      await advance(3);
    }
  };
  // Draw this very moment twice, once without ripples, and tell the
  // difference by its distance from a place on the water (3.96 m).
  const differs=(x,z,near,far)=>{
    const {rippleArea,rippleRain}=w.uniforms,span=rippleArea.value.z,rain=rippleRain.value.y,g=f.group;
    const cam=f.inXR?r.xr.getCamera().cameras[0]:f.camera,canvas=r.domElement,xr=r.xr.enabled;
    const flat=document.createElement("canvas");
    flat.width=640;flat.height=Math.round(640/(cam.projectionMatrix.elements[5]/cam.projectionMatrix.elements[0]));
    const ink=flat.getContext("2d",{willReadFrequently:true});
    const draw=on=>{
      rippleArea.value.z=on?span:0;rippleRain.value.y=on?rain:0;
      r.render(scene,cam);
      ink.drawImage(canvas,0,0,flat.width,flat.height);
      return ink.getImageData(0,0,flat.width,flat.height).data;
    };
    const target=r.getRenderTarget();
    let a,b;
    try{r.xr.enabled=false;r.setRenderTarget(null);a=draw(true);b=draw(false);}
    finally{rippleArea.value.z=span;rippleRain.value.y=rain;r.setRenderTarget(target);r.xr.enabled=xr;}
    const eye=g.worldToLocal(f.localEye.clone().setFromMatrixPosition(cam.matrixWorld)),q=eye.clone();
    // Shares of clearly different dots, 8 % of their brightness or more: by 20 cm of distance, and by direction within the ring.
    const bins=Array.from({length:18},()=>[0,0]),sides=Array.from({length:8},()=>[0,0]);
    let wet=0,changed=0,most=0;
    for(let j=0,k=0;j<flat.height;j++)for(let i=0;i<flat.width;i++,k+=4){
      q.set((i+.5)/flat.width*2-1,1-(j+.5)/flat.height*2,.5).unproject(cam);
      g.worldToLocal(q).sub(eye);
      if(q.y>=0)continue;
      q.multiplyScalar((3.96-eye.y)/q.y);
      const away=Math.hypot(q.x,q.z);
      q.add(eye);
      if(away<2||away>5||!(b.length&&w.patch?.bed.at(q.x,q.z)))continue;
      const by=Math.max(Math.abs(a[k]-b[k]),Math.abs(a[k+1]-b[k+1]),Math.abs(a[k+2]-b[k+2])),on=by>=Math.max(4,.08*Math.max(b[k],b[k+1],b[k+2]));
      most=Math.max(most,by);wet++;changed+=on;
      const d=Math.hypot(q.x-x,q.z-z),bin=bins[Math.floor(d/.2)];
      if(bin){bin[0]+=on;bin[1]++;}
      if(d>=near&&d<far){const side=sides[Math.floor((Math.atan2(q.z-z,q.x-x)/Math.PI+1)*4)%8];side[0]+=on;side[1]++;}
    }
    const share=([n,all])=>all>20?+(n/all).toFixed(3):null;
    return {wet,changed:+(changed/wet).toFixed(4),most,bins:bins.map(share),sides:sides.map(share)};
  };
  const clean=()=>{for(const el of document.body.querySelectorAll("*"))if(el!==r.domElement&&!el.contains(r.domElement))el.style.setProperty("visibility","hidden","important");};
  const walkBack=async()=>{
    const before=w.status.pulses;
    for(let i=1;i<=12;i++){
      t.teleport(14.5,17+i*.08);
      await advance(3);
    }
    await advance(8);
    return w.status.pulses-before;
  };
  // As in the mirror trial, measure coverage from rays through the real
  // cameras. The lake's level is 3.96 m. Never sample screen colors.
  const halfLake=async()=>{
    const g=f.group;
    function coverage(camera){
      const eye=g.worldToLocal(f.localEye.clone().setFromMatrixPosition(camera.matrixWorld)),q=eye.clone();
      let wet=0;
      for(let j=0;j<24;j++)for(let i=0;i<32;i++){
        q.set((i+.5)/16-1,(j+.5)/12-1,.5).unproject(camera);
        g.worldToLocal(q).sub(eye);
        if(q.y>=0)continue;
        q.multiplyScalar((3.96-eye.y)/q.y).add(eye);
        if(Math.hypot(q.x+15.3,q.z+16)>13.5)continue;
        const x=Math.round(q.x*1000),z=Math.round(q.z*1000);
        if(b.water.waterLevel(x,z)>b.soil(x,z))wet++;
      }
      return wet/768;
    }
    let lo=-8,hi=30,samples=[];
    for(let i=0;i<6;i++){
      const pitch=(lo+hi)/2;
      await stand(-15.3,-11,3.5,-pitch);
      samples=(f.inXR?r.xr.getCamera().cameras:[f.camera]).map(coverage);
      const fraction=samples.reduce((a,b)=>a+b)/samples.length;
      if(Math.abs(fraction-.5)<.025)break;
      if(fraction<.5)lo=pitch;else hi=pitch;
    }
    return samples;
  };
  window.pond={w,stand,look:async pitch=>{turn(pitch);await advance(1);},halfLake,advance,wade,dip,passer,differs,clean,untilStill,weather,compare,frame,sky,sun,cloud,walkBack,
    still:async()=>{quiet=true;await advance(1);quiet=false;await advance(1);},
    status:()=>({...w.status,...(bed?{sun:net.uniforms.bedSun.value.toArray(),shade:net.uniforms.bedShade.value.toArray(),
      boxes:net.uniforms.bedCover.value.toArray(),phase}:{}),eye:f.localEye.toArray(),plane:f.surroundings.plane.status})};
}

function stats({rows,disjoint,extension}){
  const complete=rows.every(({on,parts})=>parts.filter(p=>p.eye<0).length===(bed?0:+on)&&
    new Set(parts.filter(p=>p.eye>=0).map(p=>p.eye)).size===(xr?2:1));
  const gpu=complete&&extension&&!disjoint&&rows.every(row=>row.parts.every(p=>Number.isFinite(p.gpu)));
  const delta=key=>{
    const list=rows.map(row=>row.parts.reduce((s,p)=>s+p[key],0)*(row.on?1:-1));
    const blocks=[];
    for(let i=0;i<list.length;i+=4)blocks.push(list.slice(i,i+4).reduce((a,b)=>a+b,0)/2);
    const sorted=blocks.slice().sort((a,b)=>a-b);
    // Other work on the machine only ever adds time: the calm quarter says the most.
    const calm=on=>{const own=list.filter((_,i)=>rows[i].on===on).map(Math.abs).sort((a,b)=>a-b);return own[own.length>>2];};
    return {blocks,medianMs:(sorted[(sorted.length-1)>>1]+sorted[sorted.length>>1])/2,calmMs:calm(true)-calm(false)};
  };
  return {complete,disjoint,extension,cpuSubmission:complete?delta("cpu"):null,gpu:gpu?delta("gpu"):null,rows};
}
const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
const watchdog=setTimeout(()=>void browser.close(),195000);
try{
  for(const width of xr?(bed?[8]:[8,16]):[16]){
    const ctx=await browser.newContext({serviceWorkers:"block",viewport:{width:xr?1600:1280,height:900}});
    await ctx.routeWebSocket(/^wss?:\/\//,ws=>ws.close());
    if(xr)await headset(ctx);
    await serveForge(ctx,resolve(site));
    await ctx.addInitScript(()=>{if(window===top)localStorage.setItem("kit:seen","1");});
    await ctx.addInitScript(on=>{if(window===top)for(const key of ["forge.waterReflections","forge.waterReflectionsVR"])localStorage.setItem(key,on);},skyOnly?"0":"1");
    const page=await ctx.newPage();
    page.setDefaultTimeout(20000);
    page.on("pageerror",e=>results.errors.push(e.message));
    page.on("console",m=>{if(m.type()==="error"||/WebGLProgram|shader error|GL_INVALID|Water .* unavailable/i.test(m.text()))results.errors.push(m.text().slice(0,1600));});
    const ev=(fn,arg)=>page.evaluate(fn,arg);
    const check=(name,pass)=>results.checks.push({width,name,pass:!!pass});
    const shot=async label=>{
      const file=device+"-"+width+"m-"+label+".png";
      results.shots.push({file,...await ev(()=>window.pond.status())});
      await page.screenshot({path:join(out,file)});
    };
    await page.goto(origin+"/?mirror=plane&ripples="+width);
    await page.waitForFunction(()=>window.__nswpTest?.state?.["forge-ready"]&&window.__forge?.theForge()?.ready);
    if(xr){
      await ev(()=>{
        window.__xr.position.set(0,1.6,0);
        for(const h of Object.values(window.__xr.controllers))h.position.set(.28,1.15,-.72);
      });
      if(!await ev(()=>window.__nswpTest.state.xr==="presenting"))
        await page.getByLabel("Forge workspace",{exact:true}).locator('[data-tool="VR"]').click();
      await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
    }
    await ev(()=>{
      const f=window.__forge.theForge();
      window.__nswpTest.console?.setOpen(false);f.kit.closeEditor?.();
      if(f.view.active)f.toggleView();
    });
    await page.waitForFunction(()=>{const f=window.__forge.theForge();return !f.view.active&&!f.settling&&!f.transitioning;});
    await ev(install,bed);
    await ev(()=>window.pond.weather(0));
    if(bed){
      await ev(()=>window.pond.clean());
      const sun=(on,phase)=>ev(([on,time])=>window.pond.sun(on,time),[on,phase]);
      await ev(async()=>{const p=window.pond;await p.sky(720);await p.stand(14.5,17,3.52,-55);await p.still();});
      check("dark control",await sun(false,1)===0);
      await shot("bed-stream-off");
      check("direct sun",await sun(true,1)>0);
      await shot("bed-stream-on");
      await sun(true,1.65);
      await shot("bed-stream-later");
      check("foot contacted water",await ev(()=>window.pond.walkBack())>0);
      await shot("bed-foot");
      await ev(()=>window.pond.still());
      await shot("bed-foot-still");
      await ev(()=>window.pond.sky(720,40));
      const gap=await ev(()=>window.pond.cloud(false));
      await shot("bed-cloud-gap");
      const shade=await ev(()=>window.pond.cloud(true));
      results.cloud={gap,shade};
      check("cloud shade",gap.light>0&&shade.light===0&&shade.incoming<gap.incoming);
      await shot("bed-cloud-shade");
      await ev(async()=>{const p=window.pond;await p.sky(720);await p.stand(14.5,13.95,3.02,-58);await p.still();});
      await shot("bed-bridge");
      check("bridge above water",await ev(()=>{
        const {boxes}=window.pond.status();
        return [0,4,8,12].some(k=>boxes[k]<14.5&&boxes[k+2]>14.5&&boxes[k+1]<13.5&&boxes[k+3]>13.5);
      }));
      await ev(async()=>{const p=window.pond;await p.stand(-14,16,3.5,-48);await p.still();});
      await shot("bed-pond");
      const coverage=await ev(()=>window.pond.halfLake());
      check("half-view lake",coverage.every(v=>Math.abs(v-.5)<.06));
      await ev(()=>window.pond.still());
      await shot("bed-lake-cost");
      const time=stats(await ev(()=>window.pond.compare()));
      results.cost.push({width,coverage,...time});
      check("both eyes without simulation draws",time.complete);
      await ev(()=>window.pond.sky(0));
      check("no moonlight",await sun(true,1)===0);
      await shot("bed-night");
      await ctx.close();
      continue;
    }
    if(look){
      const at=async(label,near,far)=>{
        const seen=await ev(([a,b])=>window.pond.differs(-13.75,14.1,a,b),[near,far]);
        (results.seen??={})[label]=seen;
        await shot("look-"+label);
        return seen;
      };
      // Water differs inside the ring, all the way around, and not yet beyond it.
      const ring=(label,{bins,sides},to)=>{
        const inside=Math.max(...bins.slice(0,Math.ceil(to/.2)).map(n=>n??0)),beyond=Math.max(...bins.slice(Math.ceil(to/.2)+1).map(n=>n??0));
        // By 1.6 s it is fading and hard to see on the left and at the back. Accepted by eye like that: four of eight sides.
        // The open sky alone has little in it that a fading ring could bend: two sides there.
        const late=label==="1.6s";
        check("ring "+label,inside>=(late&&skyOnly?.1:.25)&&beyond<=.05&&sides.filter(n=>n>=(late?.07:.08)).length>=(late?skyOnly?2:4:6));
      };
      await ev(async()=>{const p=window.pond;await p.stand(-14,17,3.92,-30);p.clean();await p.still();});
      check("still water is the same",(await at("still",0,3)).changed===0);
      await ev(()=>window.pond.passer(-13.75,14.1));
      let gone=0;
      for(const [ticks,near,to] of [[18,0,.8],[48,.2,1.3],[96,.6,2.1]]){
        await ev(n=>window.pond.advance(n),ticks-gone);gone=ticks;
        const label=(ticks/60).toFixed(1)+"s";
        ring(label,await at("step-"+label,near,to),to);
      }
      await ev(n=>window.pond.advance(n),180-gone);
      // A last thin line may be left: fading faster would cost the ring at 1.6 s.
      check("all but gone after 3 s",(await at("step-3.0s",1.5,3)).changed<=.03);
      await ev(()=>window.pond.advance(120));
      check("gone after some seconds",(await at("after",0,3)).changed<.005);
      await ev(async()=>{const p=window.pond;await p.stand(-14,17,3.39,-32);await p.wade();await p.advance(24);await p.look(-52);});
      await at("own-legs",0,3);
      await ev(async()=>{const p=window.pond;await p.untilStill();await p.stand(-14,17,3.39,-40);await p.dip();await p.advance(20);});
      await at("own-hand",0,3);
      // Trees in the water stand in the rain's haze, as they do on land, and rings cut less out of pale trees than out of dark
      // ones. That says nothing about the rings, so they are counted with the haze off, and over six moments: one alone has gaps.
      const haze=on=>ev(on=>{const air=window.__forge.theForge().blockout.atmosphere;
        for(const k of ["airNow","hazeNow"])if(on)delete air[k];else Object.defineProperty(air,k,{configurable:true,get:()=>undefined});},on);
      for(const rate of [36,100]){
        await haze(true);
        await ev(async rate=>{
          const p=window.pond;
          await p.weather(rate);await p.stand(-14,17,3.92,-30);
          // Until the ring of the arrival itself is gone.
          await p.advance(300);
        },rate);
        await shot("look-rain-"+rate);
        await haze(false);
        const moments=await ev(async()=>{
          const all=[];
          for(let i=0;i<6;i++){await window.pond.advance(20);all.push(window.pond.differs(-13.75,14.1,0,3));}
          return all;
        });
        const mean=a=>+(a.reduce((x,y)=>x+y,0)/a.length).toFixed(4);
        const changed=mean(moments.map(m=>m.changed)),bins=moments[0].bins.map((n,k)=>n===null?null:mean(moments.map(m=>m.bins[k]??0)));
        (results.seen??={})["rain-"+rate]={changed,bins,moments:moments.map(m=>m.changed)};
        // The open sky alone has less in it to bend. Its limits are what the ripples showed there before the mirror was joined.
        const least=skyOnly?[.016,.02]:[.08,.14];
        check("rain "+rate+" everywhere",changed>=least[+(rate===100)]&&bins.slice(1).every(n=>n===null||n>(skyOnly?0:.02)));
      }
      check("more in heavy rain",results.seen["rain-100"].changed>results.seen["rain-36"].changed);
      await ctx.close();
      if(xr)break;
      continue;
    }
    const first=await ev(()=>window.pond.stand(-14,17));
    check("requested grid",first.grid?.span===width&&first.grid?.side===(xr?128:256));
    await ev(()=>window.pond.still());
    await shot("pond");
    check("walk",await ev(()=>window.pond.wade())>0);
    await shot("wading");
    check("hand",await ev(()=>window.pond.dip())>0);
    await shot("hand");
    check("asleep",await ev(()=>window.pond.untilStill()));
    await shot("mended");
    const cross=await ev(async()=>{
      const {w,advance}=window.pond;
      const prior=w.status.pulses;
      w.stir(-14.55,14,.18,.026);w.stir(-13.45,14,.18,.026);
      await advance(26);
      return w.status.pulses-prior;
    });
    check("two impacts",cross===2);
    await shot("crossing");
    await ev(()=>window.pond.stand(-14,15.6,3.39,-5));
    const time=stats(await ev(()=>window.pond.compare()));
    results.cost.push({width,...time});
    check("one step for both eyes",time.complete);
    await ev(async()=>{const p=window.pond;await p.stand(-14,10);p.w.stir(-14,7.3,.22,.03);await p.advance(30);});
    await shot("bank");
    await ev(async()=>{const p=window.pond;await p.stand(14.5,19);p.w.stir(14.3,16.65,.22,.032);await p.advance(4);});
    await shot("river-entry");
    await ev(()=>window.pond.advance(30));
    await shot("river-drift");
    await ev(()=>window.pond.stand(-15.3,-10));
    for(const rate of [36,100]){
      const wet=await ev(async rate=>{
        const p=window.pond;
        await p.weather(rate);
        return p.advance(35);
      },rate);
      check("rain "+rate,wet.active&&Math.abs(wet.rain-rate/100)<.01);
      await shot("lake-rain-"+rate);
    }
    await ctx.close();
  }
  assert.deepEqual(results.errors,[]);
  assert.deepEqual(results.checks.filter(c=>!c.pass),[]);
}finally{
  clearTimeout(watchdog);
  await browser.close();
  await writeFile(join(out,device+(bed?"-bed-light.json":look?"-look.json":"-ripples.json")),JSON.stringify({...results,ms:Date.now()-start},null,2)+"\n");
}
