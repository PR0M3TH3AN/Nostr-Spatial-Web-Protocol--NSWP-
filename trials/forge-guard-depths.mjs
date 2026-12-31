// node trials/forge-guard-depths.mjs <dist> <out> desk|headset
// A joined --quest-tour build, Play On. No server, account or remote resources.
// The walking test uses normal head height / swimming. Here a tripod holds
// eye height for repeatable exposures, including the close shot at the water.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, GRAPHICS, SEALED, fulfill, siteRules } from "./lib.mjs";

const [folder, output, mode] = process.argv.slice(2);
if (!folder || !output || !["desk","headset"].includes(mode)) throw Error("Give <dist> <out> desk|headset");
const dist=resolve(folder), out=resolve(output), xr=mode==="headset", headers=siteRules(dist);
const origin="https://forge.bitblocks.network";
const types={".html":"text/html",".js":"text/javascript",".json":"application/json",".css":"text/css",
  ".webp":"image/webp",".jpg":"image/jpeg",".png":"image/png",".svg":"image/svg+xml",".ogg":"audio/ogg",
  ".glb":"model/gltf-binary",".wasm":"application/wasm",".woff2":"font/woff2"};
mkdirSync(out,{recursive:true});
const errors=[];
const browser=await chromium.launch({channel:"chrome",headless:true,timeout:12000,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
const deadline=setTimeout(()=>{errors.push("Time limit reached");void browser.close();},177000);
try {
  const context=await browser.newContext({viewport:{width:1100,height:720},serviceWorkers:"block",
    ...(xr?{userAgent:"Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.0 Chrome/146.0.0.0 VR Safari/537.36"}:{})});
  if(xr)await context.addInitScript(readFileSync(join(ROOT,"node_modules/iwer/build/iwer.min.js"),"utf8")+
    "; window.__xr=new IWER.XRDevice(IWER.metaQuest3,{stereoEnabled:true});window.__xr.installRuntime({forceInstall:true});");
  await context.route("**/*",route=>{
    const u=new URL(route.request().url());
    if(["blob:","data:"].includes(u.protocol))return route.continue();
    const file=resolve(dist,"."+u.pathname+(u.pathname.endsWith("/")?"index.html":""));
    if(u.origin!==origin||!file.startsWith(dist+sep)||!existsSync(file))return route.abort();
    let body=readFileSync(file);
    // Same inspection hook as forge-guard-close, in this response only.
    if(u.pathname==="/app.js")body=body.toString().replace(/groundHere:\(\)=>([\w$]+)\?\./,"theForge:()=>$1,$&");
    return fulfill(route,{headers:headers(u.pathname),contentType:types[extname(file)]??"application/octet-stream",body});
  });
  const page=await context.newPage();
  page.on("console",m=>{if(m.type()==="error")errors.push(m.text().slice(0,300));});
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto(origin+"/?tour=guard",{waitUntil:"load"});
  await page.waitForFunction(()=>window.__nswpTest?.state["forge-ready"],null,{timeout:65000});
  if(xr){
    await page.evaluate(()=>window.__nswpTest.controls.run("vr"));
    await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting",null,{timeout:18000});
  }
  await page.evaluate(()=>{
    const f=window.__forge.theForge(),s=f.recipe().studio;
    if(!s.blocks.some(b=>b.type==="room"&&b.y===-7500)||!s.rules?.some(r=>r.channel===16))
      throw Error("Build the Guard tour with guardDepths and Play On");
    if(!f.playing)f.explore(true);
    const follow=f.follow.bind(f);
    f.follow=(head,dt)=>{
      if(window.photoY===undefined)return follow(head,dt);
      f.groundOffset=window.photoY-head.y;
      f.group.position.y=-f.groundOffset;
      follow(head,0);
    };
  });
  // Coordinates in the recipe frame, eye height in metres, yaw and pitch in degrees.
  const stand=async(x,y,z,yaw,pitch=0)=>{
    await page.evaluate(([x,y,z,yaw,pitch])=>{
      window.photoY=y;
      window.__nswpTest.teleport(x,z);
      window.__nswpTest.face(yaw,pitch);
      const a=pitch*Math.PI/360;
      window.__xr?.quaternion.set(Math.sin(a),0,0,Math.cos(a));
    },[x,y,z,yaw,pitch]);
    await page.waitForFunction(([x,y,z])=>{
      const f=window.__forge.theForge(),p=f.lastHead;
      return p&&Math.hypot(p.x-x,p.y+f.groundOffset-y,p.z-z)<.13;
    },[x,y,z],{timeout:5000,polling:100});
  };
  const shot=async(name,...pose)=>{
    await stand(...pose);
    await page.waitForTimeout(850);
    const reading=await page.evaluate(()=>{
      const f=window.__forge.theForge(),w=f.blockout.water;
      return {wet:w.submerged,ripples:w.ripples?.status,view:window.__nswpTest.headLook()};
    });
    console.log(name,reading);
    if(reading.wet!==["gallery","light"].includes(name))errors.push("Wrong side of water at "+name);
    await page.screenshot({path:join(out,mode+"-"+name+".png"),timeout:8000});
  };
  const press=async ch=>page.evaluate(ch=>{
    const f=window.__forge.theForge(),c=f.displays.signals,s=f.recipe().studio;
    const p=s.signs.find(p=>p.channel===ch&&p.action==="start"&&Math.hypot(f.lastHead.x-p.x/1000,f.lastHead.z-p.z/1000)<2);
    if(p)c.press(p);
    else {
      const e=s.effects.find(e=>e.channel===ch&&(e.kind==="Valve"||e.kind==="Gate"));
      if(!e||e.unlock&&!c.active(e.unlock))throw Error("Control unreachable or locked "+ch);
      c.send(ch,!c.active(ch),e.kind);
    }
    if(!c.steady(ch))throw Error("Press did not latch "+ch+" "+JSON.stringify(c.trace));
  },ch);
  // Wait for the passage itself to clear. A gate can receive its signal
  // while the leaf is still moving or blocked by a crate.
  const on=async ch=>{
    try{
      await page.waitForFunction(ch=>{
        const f=window.__forge.theForge();
        if(!f.displays.signals.active(ch))return false;
        const gate=f.fx.list.find(e=>e.kind==="Gate"&&e.channel===ch);
        return !gate||f.fx.clear(gate.x/1000,(gate.y-gate.h/2)/1000,gate.z/1000,1.9);
      },ch,{timeout:7000,polling:100});
    }catch(error){
      const state=await page.evaluate(()=>{
        const f=window.__forge.theForge(),c=f.displays.signals;
        return {room:f.mechanics.running,levels:c.levels,travel:[...f.fx.travel],trace:c.trace};
      });
      throw Error("Waiting for "+ch+" "+JSON.stringify(state),{cause:error});
    }
  };
  await shot("generator",-4.4,1.6,1.65,56,-8);
  await shot("valve",-8.1,1.6,1.5,90,-5);
  await press(12);
  await shot("start",-8.1,1.6,0,57,-12);
  await press(5);await on(9);
  await stand(0,-1.4,-22.5,270);await press(2);await on(2);
  for(let x=1.9;x<3.2;x+=.1)await stand(x,-1.4,-22.5,270);
  await shot("west",3.25,-1.4,-22.5,270,-8);
  await shot("shaft",8.25,-1.32,-25.5,90,-42);
  await shot("edge",7.55,-2.22,-25.5,90,-15);
  await shot("light",8.1,-5.95,-25.5,270,0);
  await stand(12.8,-5.9,-25.5,270);await press(6);await on(10);
  await shot("gallery",13.8,-4.78,-29.36,112,-18);
  await stand(6.2,-5.9,-25.5,90);
  await stand(8.26,-.85,-26.96,90);await on(16);
  await stand(7.5,-1.4,-22.5,180);await press(13);await on(13);
  await shot("vault",7.5,-1.4,-20.15,180,-8);
  await stand(7.5,-1.4,-18.4,180);await press(11);await on(11);
  await shot("east",12.95,-1.4,-22.5,90,-8);
  await stand(15,-1.4,-22.5,180);
  await stand(15,1.6,-13.5,270);await press(4);await on(4);
  if(errors.length)throw Error(errors.join("\n"));
} finally {
  clearTimeout(deadline);
  await browser.close();
}
