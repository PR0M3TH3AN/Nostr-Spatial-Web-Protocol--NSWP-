// A keyboard walk in the laptop build. No teleport or scripted rig positions.
// DIST points to a frozen tour build. OUT holds the timestamped capture.
// LOCAL_HOST=127.0.0.1 sh scripts/heavy.sh node trials/forge-lit-walk.mjs
// Requires ffmpeg with libx264 for recording. NO_RECORD=1 runs timing alone. SHADOWS=baked bakes the lamp shadows first,
// SHADOWS=new the lamps' light from real shapes, with one sharp shadow near by. FLASH=1 reads how bright every frame is, to find
// one that is darker than those around it. That slows the walk down, so it is no timing.
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { origin, serveForge } from "./forge-seat-page.mjs";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";

const dist = resolve(process.env.DIST ?? "sites/forge/dist");
const out = resolve(process.env.OUT ?? ".shots/guard-walk-" + Date.now());
mkdirSync(out,{recursive:true});
const browser = await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
const frames = [];
try {
  const ctx = await browser.newContext({viewport:{width:1128,height:752},deviceScaleFactor:2,serviceWorkers:"block"});
  await ctx.routeWebSocket(/^wss?:\/\//,ws=>ws.close());
  await serveForge(ctx,dist);
  const page=await ctx.newPage();
  page.on("pageerror",e=>console.error(e.message));
  await page.goto(origin+"/?tour=guard&light=old");
  await page.waitForFunction(()=>window.__nswpTest?.state["forge-ready"],null,{timeout:60000});
  await page.waitForFunction(()=>window.__forge.theForge().blockout.coatings.shade.rooms.ready,null,{timeout:15000});
  // SHADOWS=baked walks the same way with the lamp shadows baked (room-mask.ts), once the bake is in place.
  if(process.env.SHADOWS==="baked"){
    await page.evaluate(()=>{window.__forge.theForge().blockout.coatings.shade.rooms.baked=true;});
    await page.waitForFunction(()=>window.__forge.theForge().blockout.coatings.shade.rooms.mask.ready,null,{timeout:120000});
  }
  if(process.env.SHADOWS==="new"){
    await page.evaluate(()=>{window.__forge.theForge().blockout.coatings.shade.rooms.sharp=true;});
    await page.waitForFunction(()=>{const r=window.__forge.theForge().blockout.coatings.shade.rooms;return r.mask.lighted&&r.near.ready;},null,{timeout:300000});
  }
  if(process.env.FLASH)await page.evaluate(()=>{
    const f=window.__forge.theForge(),r=f.renderer,gl=r.getContext(),draw=r.render;
    let root=f.blockout.boxes;while(root.parent)root=root.parent;
    const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,pixels=new Uint8Array(4*w*h);
    r.render=function(scene,camera){
      draw.call(r,scene,camera);
      if(scene!==root || r.getRenderTarget())return;
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      let sum=0,n=0;
      for(let i=0;i<pixels.length;i+=4*61){sum+=pixels[i]+2*pixels[i+1]+pixels[i+2];n+=4;}
      window.bright=sum/n;
    };
  });
  await page.waitForTimeout(2200);
  const cdp=await ctx.newCDPSession(page);
  if(!process.env.NO_RECORD){
    cdp.on("Page.screencastFrame",({data,metadata,sessionId})=>{
      void cdp.send("Page.screencastFrameAck",{sessionId}).catch(()=>{});
      const file="frame"+frames.length+".jpg";
      writeFileSync(join(out,file),Buffer.from(data,"base64"));
      frames.push({file,time:metadata.timestamp});
    });
    await cdp.send("Page.startScreencast",{format:"jpeg",quality:88,maxWidth:1128,maxHeight:752,everyNthFrame:1});
  }
  await page.evaluate(()=>{
    const f=window.__forge.theForge(),k=window.__nswpTest,r=f.blockout.coatings.shade.rooms;
    const start=performance.now(),frames=k.framesDrawn(),log=[];
    window.walk={log,start:Date.now()/1000};
    const tick=()=>{
      const p=f.localEye,u=r.uniforms;
      log.push({ms:Math.round(performance.now()-start),frame:k.framesDrawn()-frames,
        x:+p.x.toFixed(3),z:+p.z.toFixed(3),yaw:k.heading(),direct:u.fgRoomOn.value,bounce:u.fgRoomIndirect.value,
        baked:r.mask?.ready===true,lighted:r.mask?.lighted,lamp:r.near?.owner,sharp:r.near?.strength,faces:r.near?.drawn,bright:window.bright,
        // Which lamps some room still draws from the live depth map: all of them, unless their shadows are baked there.
        fromMap:r.mask?.ready===true?[0,1,2,3].map(i=>r.mask.uniforms.fgMaskSlots.value.some((v,j)=>j%4===i&&v===-1&&r.mask.uniforms.fgMaskCells.value[j>>2].x>0)):undefined,directJob:r.live?.room,indirectJob:r.solved?.room,origin:u.fgRoomOrigin.value.toArray(),
        prior:u.fgRoomPrior?.value.toArray(),progress:r.fieldProgress,
        bulb:u.fgRoomBulbs.value.map(v=>v.toArray()),gain:u.fgRoomGain?.value.toArray(),job:r.reflectionJob?.room,focus:r.reflectionJob?.focus});
      requestAnimationFrame(tick);
    };
    tick();
  });
  const pose=()=>page.evaluate(()=>{const {x,z,yaw,ms}=window.walk.log.at(-1);return {x,z,yaw,ms};});
  const turn=async (to,duration=1150)=>{
    await page.evaluate(([to,ms])=>new Promise(resolve=>{
      const k=window.__nswpTest,from=k.heading(),delta=((to-from)%360+540)%360-180,start=performance.now();
      function spin(){
        const a=Math.min(1,(performance.now()-start)/ms);
        k.face(from+delta*a*a*(3-2*a),-6);
        if(a<1) requestAnimationFrame(spin); else resolve();
      }
      spin();
    }),[to,duration]);
  };
  const stops=[];
  const walk=async (axis,goal)=>{
    const start=await pose(),dir=Math.sign(goal-start[axis]);
    await page.keyboard.down("ArrowUp");
    try {
      await page.waitForFunction(([axis,goal,dir])=>(window.walk.log.at(-1)[axis]-goal)*dir>=-.085,
        [axis,goal,dir],{timeout:Math.abs(start[axis]-goal)*1100+1500});
    }catch(e){console.log("obstruction",e.message.split("\n")[0]);}
    finally{await page.keyboard.up("ArrowUp");}
    const position=await pose();
    stops.push(position);
    console.log("walk",position);
  };
  console.log("start",await pose());
  await turn(360);
  await walk("z",6);
  await turn(90);
  await walk("x",0);
  await turn(0);
  await walk("z",-3);
  await turn(180,1800);
  await walk("z",6);
  await turn(270);
  await walk("x",4.5);
  await page.waitForTimeout(900);
  if(!process.env.NO_RECORD)await cdp.send("Page.stopScreencast");
  const data=await page.evaluate(()=>window.walk);
  const end=data.log.at(-1);
  writeFileSync(join(out,"walk.json"),JSON.stringify({...data,frames,stops}));
  const gaps=data.log.slice(1).map((r,i)=>r.ms-data.log[i].ms).sort((a,b)=>a-b);
  const seconds=[];
  for(let i=0;i<end.ms-1000;i+=100){
    const first=data.log.find(r=>r.ms>=i),last=data.log.find(r=>r.ms>=i+1000);
    seconds.push(last.frame-first.frame);
  }
  const dark=data.log[0].bulb.map((_,slot)=>{
    let start,peak=0;
    for(const r of data.log) {
      const waits=r.bulb[slot][3]<0&&(r.fromMap?.[slot]??true);
      if(waits)start??=r.ms;
      if(start!==undefined)peak=Math.max(peak,r.ms-start);
      if(!waits)start=undefined;
    }
    return peak;
  });
  console.log({framesInSlowestSecond:Math.min(...seconds),lampSuppressedMs:dark});
  if(process.env.SHADOWS==="new"){
    const changes=data.log.filter((r,i)=>i&&r.lamp!==data.log[i-1].lamp).length;
    console.log({lampChanges:changes,facesDrawn:end.faces-data.log[0].faces,framesWithoutBakedLight:data.log.filter(r=>!r.lighted).length});
  }
  if(process.env.FLASH){
    // One entry a drawn frame. A flash is a frame, or a few, darker than what comes shortly before and after.
    const drawn=data.log.filter((r,i)=>r.bright!==undefined&&(!i||r.frame!==data.log[i-1].frame));
    let worst=0,at,count=0;
    for(let i=3;i<drawn.length-3;i++){
      const around=Math.min(...[-3,3].map(d=>drawn[i+d].bright)),dip=100*(around-drawn[i].bright)/around;
      if(dip>2)count++;
      if(dip>worst){worst=dip;at=drawn[i];}
    }
    console.log({darkFlashes:count,darkestDipPercent:+worst.toFixed(1),...(at?{at:[at.x,at.z,at.yaw&&Math.round(at.yaw)],lampThen:at.lamp}:{})});
  }
  console.log({frames:frames.length,drawn:end.frame,elapsed:end.ms,fps:end.frame*1000/end.ms,
    p90:gaps[Math.floor(gaps.length*.9)],worst:gaps.at(-1),lit:data.log.filter(r=>r.direct&&r.bounce).length,baked:data.log.filter(r=>r.baked).length});
  assert.ok(stops[1].x<1 && stops[2].z<-2 && stops[3].z>5 && stops[4].x>4,"Walk did not cross both doorways and return");
  assert.ok(data.log.every(r=>r.direct && r.bounce),"Lighting was disabled during the walk");
  if(process.env.SHADOWS==="baked")assert.ok(data.log.every(r=>r.baked),"The lamp shadows went back to live during the walk");
} finally {await browser.close();}
if(!process.env.NO_RECORD){
  assert.ok(frames.length>2);
  const list=frames.map(({file,time},i)=>"file "+file+"\nduration "+Math.max(.001,i+1<frames.length?frames[i+1].time-time:.2)+"\n").join("");
  writeFileSync(join(out,"frames.txt"),list+"file "+frames.at(-1).file+"\n");
  execFileSync("ffmpeg",["-nostdin","-hide_banner","-loglevel","error","-threads","1","-f","concat","-i","frames.txt",
    "-filter_threads","1","-vf","fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2","-c:v","libx264","-threads","1","-preset","veryfast","-crf","17","-pix_fmt","yuv420p","-movflags","+faststart","walk.mp4"],{cwd:out});
}
