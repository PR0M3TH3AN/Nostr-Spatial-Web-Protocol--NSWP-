// The pond of ?mirror=plane at headset size, from fixed places with one clock, so that two builds can be laid side by side.
//   sh scripts/heavy.sh node trials/forge-water-touch.mjs <out> before=<dist> after=<dist>
// ONLY=angles,clarity,bed,touch,film (all without it), LIGHTS=sun,dull,lamp,room, FILM=dull,room (a folder of pictures for ffmpeg).
// MOVES=legs,tap: only those of slap, drawn and falls too. WALK=1: the film is a walk of four seconds, looking down.
// ONLY=cost OLD=<file with the earlier fragment shader of the water>: both shaders in turn within one page. DESK=1 without the headset.
import {mkdir,writeFile} from "node:fs/promises";
import {readFileSync} from "node:fs";
import {join,resolve} from "node:path";
import {chromium} from "playwright-core";
import {SEALED,GRAPHICS} from "./lib.mjs";
import {headset,origin,serveForge} from "./forge-seat-page.mjs";
const [out,...builds]=process.argv.slice(2),only=process.env.ONLY;
const OLD=process.env.OLD&&readFileSync(process.env.OLD,"utf8"),DESK=!!process.env.DESK;
const began=Date.now(),all={};
function install(){
  const f=window.__forge.theForge(),t=window.__nswpTest,r=f.renderer,b=f.blockout,w=b.water.ripples,scene=f.kit.scene;
  const nap=ms=>new Promise(d=>setTimeout(d,ms));
  const after=scene.onAfterRender,waiters=[];
  scene.onAfterRender=function(rr,s,c,...rest){after.call(this,rr,s,c,...rest);if(r.xr.isPresenting?c===r.xr.getCamera():!rr.getRenderTarget())for(const d of waiters.splice(0))d();};
  const frame=()=>new Promise((ok,no)=>{const a=setTimeout(()=>no(Error("No main view")),8000);waiters.push(()=>{clearTimeout(a);ok();});});
  let phase=1,ticks=null,foot=3.39;
  const roll=b.water.roll.bind(b.water);b.water.roll=()=>{b.water.time.value=phase;roll(phase);};
  const follow=f.follow.bind(f);f.follow=(h,dt)=>{follow(h,dt);f.groundOffset=foot;f.group.position.y=-foot;};
  const step=w.frame.bind(w);w.frame=(a,c,dt,m,hands)=>{step(a,c,ticks===null?dt:ticks/60,m,hands);if(ticks!==null)ticks=0;};
  const settle=async()=>{const t0=performance.now();let n=0;
    while(n<5){await frame();
      const left=!f.ready||f.pending||f.transitioning||f.switching||f.settling||b.settling||b.planting.cards.taking||b.planting.generated.taking||(f.surroundings&&(!f.surroundings.status.settled||f.surroundings.busy));
      n=left?0:n+1;if(performance.now()-t0>25000)break;}};
  const advance=async n=>{while(n>0){ticks=Math.min(n,4);beat=ticks/60;n-=ticks;phase+=ticks/60;await frame();}};
  const turn=p=>{t.face(0,p);const a=p*Math.PI/360;window.__xr.quaternion.set(Math.sin(a),0,0,Math.cos(a));};
  const stand=async(x,z,y,p)=>{ticks=null;foot=y;t.teleport(x,z);turn(p);await settle();ticks=0;await advance(4);};
  // Every light starts from the empty pond: no lamps, room or crate of the one before.
  const bare={lights:structuredClone(b.state.lights),blocks:structuredClone(b.state.blocks)};
  const sky=async(minutes,clouds=0,rain=0)=>{const s=Object.assign(structuredClone(b.state),structuredClone(bare));delete s.effects;s.atmosphere={...s.atmosphere,minutes,clouds,speed:0};delete s.wind;
    if(rain)s.climate={kind:"Rain",amount:rain,sound:0,channel:0};else delete s.climate;
    s.paint.waterFX.still={height:0,size:5,speed:30,noise:30,foam:0};await f.change(s);if(!rain)b.atmosphere.rain.reset();await settle();};
  const reflect=async(reflect,rough,clarity)=>{const s=structuredClone(b.state);Object.assign(s.paint.finishes.water,{reflect,rough});s.paint.waterFX.clarity=clarity;await f.change(s);await settle();};
    // Two lamps over the water in the night, or a day without sun.
  const lamps=async on=>{const s=structuredClone(b.state);s.lights=on?[{x:-14000,y:6300,z:15200,power:8,color:0xffc98a,range:11000},{x:-11800,y:6300,z:17600,power:6,color:0xffc98a,range:11000}]:[];await f.change(s);await settle();};
  const crate=async()=>{const s=structuredClone(b.state);s.effects=[{kind:"Crate",x:-14250,y:5400,z:15000,w:450,h:450,d:450,yaw:20,channel:0,burst:"Fire",mode:"Loop"}];await f.change(s);};
  let bottom=9;const body=w.body.bind(w);w.body=(o,x,y,...a)=>{if(Math.abs(x+14.25)<1&&o?.id!==undefined&&o.m)bottom=y;return body(o,x,y,...a);};
  const room=async()=>{const s=structuredClone(b.state);s.blocks=[...s.blocks,{type:'room',x:-17500,y:2200,z:12300,w:6500,d:8200,h:4300,thickness:200,finish:'gray',roof:true,roofStyle:'flat'}];await f.change(s);await settle();};
  // Things move by the same clock as the water.
  let beat=null,root=null;const machines=f.mechanics.tick.bind(f.mechanics);f.mechanics.tick=(dt,eye,at,...a)=>{const d=beat===null?dt:beat;beat=ticks===null?null:0;return machines(d,eye,root??at,...a);};
  const things=async on=>{root=on?"trial":null;for(let i=0;on&&!f.mechanics.running&&i<200;i++)await frame();};
  const quiet=async()=>{w.stop?.();ticks=0;await frame();};
  const hand=(x,y,z,side="right")=>window.__xr.controllers[side].position.set(x,y,z);
  // Depth in metres at a place in the lake or the pond.
  const depth=(x,z)=>b.water.waterLevel(x*1000,z*1000)/1000-b.soil(Math.round(x*1000),Math.round(z*1000))/1000;
  const find=(want,x,z0,z1)=>{let best=9,at=z0;for(let z=z0;z<=z1;z+=.1){const d=Math.abs(depth(x,z)-want);if(d<best){best=d;at=z;}}return {x,z:at,depth:depth(x,at)};};
  for(const el of document.body.querySelectorAll("*"))if(el!==r.domElement&&!el.contains(r.domElement))el.style.setProperty("visibility","hidden","important");
  window.look={f,w,things,room,low:()=>bottom,lamps,crate,frame,settle,advance,turn,stand,sky,reflect,quiet,hand,depth,find,move:(x,z)=>t.teleport(x,z),pulses:()=>w.status.pulses,free:()=>{ticks=null;}};
}
await mkdir(out,{recursive:true});
for(const entry of builds){
  const [name,dist]=entry.split("="),said=all[name]={errors:[],notes:{},t:0},t0=Date.now();
  const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
  const dog=setTimeout(()=>void browser.close(),460000);
  try{
    const ctx=await browser.newContext({serviceWorkers:"block",viewport:DESK?{width:1280,height:800}:{width:1600,height:900}});
    await ctx.routeWebSocket(/^wss?:\/\//,ws=>ws.close());
    if(!DESK)await headset(ctx);await serveForge(ctx,resolve(dist));
    await ctx.addInitScript(()=>{if(window===top){localStorage.setItem("kit:seen","1");localStorage.setItem("forge.waterReflections","1");localStorage.setItem("forge.waterReflectionsVR","1");}});
    const page=await ctx.newPage();page.setDefaultTimeout(30000);
    page.on("pageerror",e=>said.errors.push(e.message));
    page.on("console",m=>{if(m.type()==="error"||/WebGLProgram|shader error|GL_INVALID|unavailable/i.test(m.text()))said.errors.push(m.text().slice(0,900));});
    const ev=(fn,a)=>page.evaluate(fn,a);
    // The left eye only.
    const clip={x:0,y:0,width:800,height:900};
    const shot=async(label,note)=>{await page.screenshot({path:join(out,label+"-"+name+".png"),clip});if(note)said.notes[label]=note;};
    await page.goto(origin+"/?mirror=plane");
    await page.waitForFunction(()=>window.__nswpTest?.state?.["forge-ready"]&&window.__forge?.theForge()?.ready);
    if(DESK)await ev(()=>{const none={set(){}};window.__xr={position:none,quaternion:none,controllers:{left:{position:none},right:{position:none}}};});
    else{
    await ev(()=>{window.__xr.position.set(0,1.6,0);for(const h of Object.values(window.__xr.controllers))h.position.set(.3,1.3,-.1);window.__nswpTest.controls.run("vr");});
    await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
    }
    await ev(()=>{const f=window.__forge.theForge();window.__nswpTest.console?.setOpen(false);f.kit.closeEditor?.();if(f.view.active)f.toggleView();});
    await page.waitForFunction(()=>{const f=window.__forge.theForge();return !f.view.active&&!f.settling&&!f.transitioning;});
    await ev(install);
    const move=n=>!process.env.MOVES||process.env.MOVES.split(",").includes(n),walk=!!process.env.WALK;
    const want=n=>only?only.split(",").includes(n):n!=="cost";
    await ev(()=>window.look.sky(720));
    const kinds={sun:async()=>ev(()=>window.look.sky(720)),dull:async()=>ev(()=>window.look.sky(720,100)),lamp:async()=>ev(async()=>{await window.look.sky(1380);await window.look.lamps(true);}),room:async()=>ev(async()=>{await window.look.sky(1080);await window.look.lamps(true);await window.look.room();})};
    const place=(z=17.4,p=-42)=>ev(async([z,p])=>{const l=window.look;l.hand(.3,1.3,-.1);await l.stand(-14,z,3.39,p);await l.quiet();},[z,p]);
    if(want("strong")||want("angles"))for(const [kind,...set] of [["strong",72,9,47],["usual",36,46,65]]){
      await ev(a=>window.look.reflect(...a),set);
      for(const [label,pitch] of [["down",-88],["45",-45],["along",-10]]){await ev(async p=>{const l=window.look;l.hand(.3,1.3,.6);await l.stand(-14,18.6,4.02,p);await l.quiet();},pitch);await shot(kind+"-"+label);}
    }
    if(want("clarity")){
      await ev(()=>window.look.sky(720,100));
      for(const c of name==="after"?[47,65,85]:[65]){
        await ev(c=>window.look.reflect(36,46,c),c);
        for(const d of [.4,1.2]){await ev(async d=>{const l=window.look,p=l.find(d,-14,13,20.5);l.hand(.3,1.3,.6);await l.stand(p.x,p.z+.9,3.96-.35,-62);await l.advance(150);await l.quiet();},d);await shot("clear-"+d+"-"+c);}
      }
    }
    await ev(()=>window.look.reflect(36,46,65));
    if(want("bed")||want("touch"))for(const light of (process.env.LIGHTS??"sun,dull,lamp,room").split(",")){
      await kinds[light]();
      if(want("bed"))for(const d of [.4,1,2]){
        const at=await ev(async d=>{const l=window.look,p=d<1.5?l.find(d,-14,13,20.5):l.find(d,-15.3,-16,-2.6);await l.stand(p.x,p.z+.9,3.96-.35,-62);await l.quiet();return p;},d);
        await shot(light+"-bed-"+d,at);
      }
      if(want("touch")){
        if(move("legs")){await place(17.4,-80);await shot(light+"-legs-stand");
        await ev(async()=>{const l=window.look;for(let i=1;i<=24;i++){l.move(-14,17.4-i*.06);await l.advance(3);}});
        await shot(light+"-legs-walk");}
        for(const [label,speed] of [["tap",.5],["slap",3]]){
          if(!move(label))continue;
          await place();
          await ev(async v=>{const l=window.look;let y=.75;l.hand(.1,y,-.75);await l.advance(2);while(y>.5){y-=v/60*2;l.hand(.1,y,-.75);await l.advance(2);}await l.advance(16);},speed);
          await shot(light+"-"+label);
        }
        if(move("drawn")){
        await place();
        await ev(async()=>{const l=window.look;l.hand(-.6,.52,-.8);await l.advance(4);for(let i=0;i<=26;i++){l.hand(-.6+i*.04,.52,-.8);await l.advance(2);}});
        await shot(light+"-drawn",{pulses:await ev(()=>window.look.pulses())});}
        if(!move("falls"))continue;
        // A thing falls in, and floats.
        await place(17.4,-34);
        await ev(async()=>{const l=window.look;await l.crate();await l.things(true);for(let i=0;i<260;i++){await l.advance(1);if(l.low()<3.9)break;}await l.advance(20);});
        await shot(light+"-falls",{y:await ev(()=>window.look.low())});
        await ev(()=>window.look.advance(200));await shot(light+"-floats");
        await ev(async()=>{const l=window.look,s=structuredClone(l.f.blockout.state);delete s.effects;await l.things(false);await l.f.change(s);await l.settle();});
      }
    }
    if(want("film")){for(const light of (process.env.FILM??"dull").split(",")){await kinds[light]();

      await ev(async p=>{const l=window.look;l.hand(.3,1.3,-.1);await l.stand(-14,17.6,3.39,p);await l.quiet();},walk?-58:-38);
      // Stand still, wade, tap, tap, slap, draw along, lift out, watch.
      let n=0;const dir=join(out,"film-"+light+"-"+name);await mkdir(dir,{recursive:true});
      const path=s=>{
        if(walk)return {z:17.6-1.2*Math.max(0,s-.4),x:.3,y:1.3,hz:-.1};
        const z=17.6-1.1*Math.max(0,Math.min(1.8,s-.6));let x=.15,y=1.0,hz=-.75;
        const down=(at,v,low=.46)=>{if(s>=at&&s<at+.5){y=Math.max(low,.95-v*(s-at)*2);if(s>at+.35)y=Math.min(1,low+(s-at-.35)*3);}};
        down(3,.6);down(3.9,.6);if(s>=4.8&&s<5.4){y=s<5?.95-(s-4.8)*2.6:Math.min(1,.46+(s-5.1)*2);if(s>=5&&s<5.1)y=.44;}
        if(s>=6.2&&s<7.6){x=.55-Math.min(1,(s-6.2))*1.1;y=s<7.2?.5:.5+(s-7.2)*1.2;}
        return {z,x,y,hz};
      };
      for(let i=0;i<(walk?4.2:8.6)*30;i++){
        await ev(async p=>{const l=window.look;l.move(-14,p.z);l.hand(p.x,p.y,p.hz);await l.advance(2);},path(i/30));
        await page.screenshot({path:join(dir,String(n++).padStart(4,"0")+".jpg"),type:"jpeg",quality:88,clip});
        if(Date.now()-t0>440000){said.notes.film="stopped at "+n;break;}
      }
    }}
    if(OLD&&want("cost")){
    await ev(()=>window.look.reflect(36,46,65));
    const cost=await ev(async old=>{
      const l=window.look,f=l.f,r=f.renderer,b=f.blockout,gl=r.getContext(),ext=gl.getExtension("EXT_disjoint_timer_query_webgl2");
      const mesh=f.group.getObjectByName("forge-water"),mats=[mesh.material].flat(),now=mats.map(m=>m.fragmentShader);
      let timing,q;const pre=mesh.onBeforeRender,post=mesh.onAfterRender,main=(rr,c)=>r.xr.isPresenting?c===r.xr.getCamera()||r.xr.getCamera().cameras.includes(c):!r.getRenderTarget();
      mesh.onBeforeRender=function(...a){pre.apply(this,a);if(timing&&!q&&main(a[0],a[2])){q=gl.createQuery();gl.beginQuery(ext.TIME_ELAPSED_EXT,q);}};
      mesh.onAfterRender=function(...a){if(q){gl.endQuery(ext.TIME_ELAPSED_EXT);timing.push(q);q=undefined;}post.apply(this,a);};
      const kind=async(k)=>{mats.forEach((m,i)=>{m.fragmentShader=k==="old"?old:now[i];m.needsUpdate=true;});await l.advance(4);};
      const one=async k=>{await kind(k);for(let i=0;i<6;i++)await l.frame();timing=[];for(let i=0;i<24;i++){await l.advance(1);}const qs=timing;timing=undefined;const ms=[];
        for(const x of qs){for(let n=0;n<400&&!gl.getQueryParameter(x,gl.QUERY_RESULT_AVAILABLE);n++)await new Promise(d=>setTimeout(d,3));ms.push(gl.getQueryParameter(x,gl.QUERY_RESULT)/1e6);}
        ms.sort((a,b)=>a-b);return ms[ms.length>>1];};
      const rows={},med=a=>a.sort((x,y)=>x-y)[a.length>>1];
      for(const [name,sky,z,p] of [["sun, 60 down",()=>l.sky(720),17.4,-60],["sun, along",()=>l.sky(720),18.6,-18],["lamps, 60 down",async()=>{await l.sky(1380);await l.lamps(true);},17.4,-60]]){
        await sky();await l.stand(-14,z,3.39,p);const t={old:[],now:[]};
        for(let i=0;i<5;i++)for(const k of ["old","now","now","old"]){l.w.stir(-14,z-1,.3,.05);t[k].push(await one(k));}
        const d=t.now.map((x,i)=>x-t.old[i]);rows[name]={old:+med(t.old).toFixed(3),now:+med(t.now).toFixed(3),more:+med(d).toFixed(3)};
      }
      return {rows,gpu:gl.getParameter(gl.RENDERER),size:[r.domElement.width,r.domElement.height],ripples:l.w.status.active};
    },OLD);
    said.cost=cost;
    }
    said.status=await ev(()=>window.look.w.status);
  }catch(e){said.errors.push(String(e).slice(0,600));}
  finally{clearTimeout(dog);await browser.close().catch(()=>{});said.t=Date.now()-t0;}
}
await writeFile(join(out,"said.json"),JSON.stringify(all,null,1));
console.log(JSON.stringify(all,null,1).slice(0,3000),Date.now()-began);
process.exit(Object.values(all).some(a=>a.errors.length)?1:0);
