// node trials/forge-guard-things.mjs <dist> <out> desk|headset
// Use the joined --quest-tour --library --library-furniture build.
import assert from "node:assert/strict";
import { mkdirSync,writeFileSync } from "node:fs";
import { join,resolve } from "node:path";
import { tsImport } from "tsx/esm/api";
import { chromium } from "playwright-core";
import { SEALED, GRAPHICS } from "./lib.mjs";
import { origin, headset, serveForge } from "./forge-seat-page.mjs";

const [dist,root,device]=process.argv.slice(2);
assert(dist && root && ["desk","headset"].includes(device),"Supply <dist> <out> desk|headset");
const out=resolve(root,device), xr=device==="headset", start=Date.now();
mkdirSync(out,{recursive:true});
const report={device,shots:[],guard:{},errors:[],ok:false};
const save=()=>writeFileSync(join(out,"things.json"),JSON.stringify({...report,elapsedMs:Date.now()-start},null,2));
const timeout=setTimeout(()=>{report.errors.push("190 second deadline");save();process.exit(2);},190000);
const quest="Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.0 Chrome/146.0.0.0 VR Safari/537.36";
// Eye, target, floor in metres. Stay clear of the door leaves and the pads.
const rooms={
  "guard-desk":[[4.4,1.6,7.2],[6.7,1.15,6.4],0],
  "guard-north":[[4.4,1.6,7.2],[4.4,1.6,4.3],0],
  plant:[[-5.55,1.55,1.14],[-7.16,1.04,-1.3],0],
  corridor:[[.64,1.6,-8.65],[-.75,2.08,-11.55],0],
  control:[[3.34,1.55,.89],[5.9,1.02,-1.12],0],
  lab:[[3.67,1.57,-7.77],[6.45,1.01,-11.42],0],
  specimens:[[10.12,1.58,-8.56],[11.42,1.15,-11.29],0],
  store:[[-4.81,1.6,-8.43],[-6.68,1,-9.25],0],
  pumps:[[7.95,-1.7,-24.87],[7,-2.1,-26.85],-3]
};
// Detail target and pitch for the fourth picture, in the model's own frame.
const detail={
  generator:[.4,1.24,.47,.13],pump:[.32,.65,.179,.41],pipe:[0,.148,.22,0],
  lamp:[.31,.048,.085,-.54],bench:[-.54,.98,-.12,.67],tank:[.08,1.1,.35,0],
  cabinet:[0,1.41,.28,.06],shelf:[.16,1.45,.19,.1],desk:[-.12,.883,.19,.64]
};
let browser;
try {
  const {equipmentShelf}=await tsImport("../sites/forge/src/guard-things.ts",import.meta.url);
  const things=equipmentShelf().map(({kind,hash})=>({kind,hash}));
  browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
  const ctx=await browser.newContext({viewport:{width:xr?1240:1040,height:760},serviceWorkers:"block",...(xr?{userAgent:quest}:{})});
  await ctx.routeWebSocket(/^wss?:\/\//,ws=>ws.close());
  if(xr)await headset(ctx);
  await serveForge(ctx,resolve(dist));
  const page=await ctx.newPage();
  page.setDefaultTimeout(9000);
  page.on("pageerror",e=>report.errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error"||/GL_INVALID|shader error|CONTEXT_LOST_WEBGL/i.test(m.text()))report.errors.push(m.text().slice(0,500));});
  await page.goto(origin+"/?tour=guard",{waitUntil:"domcontentloaded"});
  await page.waitForFunction(()=>window.__nswpTest?.state["forge-ready"] && window.__forge?.theForge()?.group.userData.close,null,{timeout:65000});
  if(xr){
    await page.evaluate(()=>window.__nswpTest.controls.run("vr"));
    await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
  }
  await page.waitForFunction(()=>window.__nswpTest.state["forge-fine"]?.state==="drawn",null,{timeout:24000});
  await page.evaluate(things=>{
    const f=window.__forge.theForge(), r=f.renderer, scene=f.kit.scene, t=window.__nswpTest;
    f.frameBudget.hold();
    const sets=new Map(), ids=new Map();
    // Use the placed batches themselves, at their closest tier. Share their
    // materials, shadows and final shader programs. Give each its own pose.
    for(const {kind,hash} of things){
      const batch=f.objects.groups.get(hash);
      if(!batch)throw Error("Missing equipment in tour-guard.json: "+kind);
      ids.set("forge-object-"+hash,kind);
      const group=new f.group.constructor();
      for(const src of batch.levels[2]){
        const draw=new src.constructor(src.geometry,src.material,1);
        draw.setMatrixAt(0,draw.matrix.identity());
        draw.instanceMatrix.needsUpdate=true;
        draw.frustumCulled=false;
        group.add(draw);
      }
      sets.set(kind,{group,center:batch.bounds.center,radius:batch.bounds.radius});
    }
    const state=window.__equipment={frames:0,solo:null,guard:null};
    state.place=([at,to,floor])=>{
      const [x,y,z]=at, dx=to[0]-x,dz=to[2]-z;
      const yaw=Math.atan2(-dx,-dz)*180/Math.PI, pitch=Math.atan2(to[1]-y,Math.hypot(dx,dz));
      f.groundOffset=floor;
      t.teleport(x,z);t.face(yaw,window.__xr?0:pitch*180/Math.PI);
      if(window.__xr){
        window.__xr.position.set(0,y-floor,0);
        window.__xr.quaternion.set(Math.sin(pitch/2),0,0,Math.cos(pitch/2));
      }else f.camera.position.y=y-floor;
    };
    const submit=r.renderBufferDirect;
    r.renderBufferDirect=function(camera,world,g,material,obj,...rest){
      const kind=ids.get(obj.name);
      if(state.guard && kind && obj.count>0 && world===scene &&
        (f.inXR?r.xr.getCamera().cameras.includes(camera):!r.getRenderTarget()&&camera.isPerspectiveCamera))
        state.guard[kind]=(state.guard[kind]??0)+1;
      return submit.call(this,camera,world,g,material,obj,...rest);
    };
    const render=r.render;
    r.render=function(world,camera){
      if(world!==scene || !camera.isPerspectiveCamera || (!f.inXR && r.getRenderTarget()))
        return render.call(this,world,camera);
      state.frames++;
      if(!state.solo)return render.call(this,world,camera);
      const {kind,yaw,close}=state.solo, {group,center,radius}=sets.get(kind);
      const hidden=[];
      world.traverseVisible(o=>{if(o.isMesh||o.isLine||o.isPoints||o.isSprite)hidden.push(o);});
      for(const o of hidden)o.visible=false;
      const eye=f.inXR?r.xr.getCamera():camera;
      group.position.setFromMatrixPosition(eye.matrixWorld);
      group.quaternion.setFromRotationMatrix(eye.matrixWorld);
      const aim=close?center.clone().set(...close.slice(0,3)):center;
      const distance=close?.length ? .30 : radius*Math.max(2.25,1.12*Math.abs(eye.projectionMatrix.elements[5])+1);
      group.translateZ(-distance);
      group.rotateX(close?close[3]:.21);
      group.rotateY(yaw);
      group.translateX(-aim.x);group.translateY(-aim.y);group.translateZ(-aim.z);
      world.add(group);
      try{return render.call(this,world,camera);}
      finally{group.removeFromParent();for(const o of hidden)o.visible=true;}
    };
  },things);
  const settle=async n=>{
    const stop=await page.evaluate(n=>window.__equipment.frames+n,n);
    await page.waitForFunction(n=>window.__equipment.frames>=n,stop,{polling:20});
  };
  async function shot(name){
    const file=name+".png";
    await page.screenshot({path:join(out,file)});
    report.shots.push(file);save();
  }
  for(const [name,view] of Object.entries(rooms)){
    await page.evaluate(v=>window.__equipment.place(v),view);
    await settle(5);
    if(name.startsWith("guard-")){
      await page.evaluate(()=>{window.__equipment.guard={};});
      await settle(2);
      report.guard[name]=await page.evaluate(()=>{const s=window.__equipment,g=s.guard;s.guard=null;return g;});
    }
    await shot(name);
  }
  await page.evaluate(v=>window.__equipment.place(v),rooms.plant);
  await settle(5);
  for(const {kind} of things){
    for(const [side,yaw] of [["front",0],["right",-1.12],["back",2.6],["30cm",0]]){
      await page.evaluate(v=>{window.__equipment.solo=v;},{kind,yaw,close:side==="30cm"?detail[kind]:null});
      await settle(2);
      await shot(kind+"-"+side);
    }
  }
  assert.deepEqual(report.errors,[]);
  assert(Object.values(report.guard).every(g=>!Object.keys(g).length),"New equipment submitted from the guard room. See things.json");
  report.ok=true;
}catch(e){
  report.errors.push(String(e));
  throw e;
}finally{
  save();
  await browser?.close();
  clearTimeout(timeout);
}
