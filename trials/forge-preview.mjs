// node --import tsx sites/forge/build.mjs --preview
// node --import tsx trials/forge-preview.mjs desk|phone|headset [lantern]
import assert from "node:assert/strict";
import {existsSync,mkdirSync,readFileSync} from "node:fs";
import {extname,join,resolve} from "node:path";
import {chromium} from "playwright-core";
import {ROOT,SHOTS,SEALED,GRAPHICS,fulfill,siteRules} from "./lib.mjs";
import {headset} from "./forge-seat-page.mjs";
import {innViews} from "./forge-inn-views.mjs";
import {stops} from "../sites/forge/src/preview-speed.ts";
import {stairPlan} from "../sites/forge/src/voxel/storeys.ts";

import { furnitureModels } from "../sites/forge/src/furniture-models.ts";
const device=process.argv[2];
assert(["phone","headset","desk"].includes(device),"Choose desk, phone or headset");
const phone=device==="phone",xr=device==="headset";
const origin="https://localhost",dist=resolve(process.env.DIST??join(ROOT,"sites/forge/dist-preview"));
const types={".js":"text/javascript",".html":"text/html",".json":"application/json",".svg":"image/svg+xml",
  ".ogg":"audio/ogg",".png":"image/png",".wasm":"application/wasm",".webp":"image/webp",".glb":"model/gltf-binary"};
const errors=[],started=Date.now();
mkdirSync(SHOTS,{recursive:true});
const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
try{
  const ctx=await browser.newContext({serviceWorkers:"block",isMobile:phone,hasTouch:phone,
    viewport:phone?{width:375,height:812}:{width:xr?1600:1280,height:900}});
  await ctx.routeWebSocket(/.*/,ws=>{errors.push(ws.url());return ws.close();});
  await ctx.route("**/*",route=>{
    const req=route.request(),u=new URL(req.url());
    if(["data:","blob:"].includes(u.protocol))return route.continue();
    // The kit asks this of a server on localhost only. The preview's own address never sees it.
    if(u.origin===origin&&u.pathname==="/.well-known/nswp-local.json")return fulfill(route,{status:200,contentType:"application/json",body:"{}"});
    const file=resolve(dist,"."+u.pathname+(u.pathname.endsWith("/")?"index.html":""));
    if(u.origin!==origin||!["GET","HEAD"].includes(req.method())||!file.startsWith(dist+"/")||!existsSync(file)){
      errors.push(req.method()+" "+u.href);return route.abort();
    }
    return fulfill(route,{status:200,headers:siteRules(dist)(u.pathname),contentType:types[extname(file)]??"application/octet-stream",body:readFileSync(file)});
  });
  if(xr)await headset(ctx);
  await ctx.addInitScript(()=>{window.__shortPreview=true;});
  const page=await ctx.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror",e=>errors.push(e.stack??e.message));
  page.on("console",m=>{if(m.type()==="error")errors.push(m.text().slice(0,500));});
  const shot=name=>page.screenshot({path:join(SHOTS,"forge-preview-"+device+"-"+name+".png")});
  const photos=[];
  const places=["hearth","dining","bedroom","guard","passage"];
  await page.exposeFunction("__previewPhoto",async(index,state,calls,triangles,warning)=>{
    assert(calls>0&&triangles>0);
    const name=(index+10)+"-"+places[index]+"-"+state;
    const flags=await page.evaluate(()=>{
      const f=window.__previewTrial.editor,b=f.blockout,u=b.coatings.shade.rooms.uniforms;
      return {simple:b.previewSimple,detail:b.coatings.fine.on,omit:f.previewPass.omit,
        lights:u.fgRoomOn.value&&u.fgRoomIndirect.value,cube:f.fx.probe.uniforms.roomAuto.value};
    });
    assert.equal(flags.simple,state==="off");
    assert.equal(flags.detail,state==="on");
    assert.equal(flags.omit,state==="off"?"All off":undefined);
    if(warning)assert.equal(warning,"Room light didn't start here");
    if(state==="on"&&!warning)assert(flags.lights,"Room light missing in "+name);
    console.log(name,warning??"",calls,"draws",triangles,"triangles",state==="on"?"reflection cube "+flags.cube:"");
    await shot(name);
    photos.push(name);
  });
  const wait=fn=>page.waitForFunction(fn,null,{timeout:18000});
  const press=async id=>{
    if(xr||!id.startsWith("preview-")){
      assert(await page.evaluate(id=>window.__nswpTest.controls.run(id),id),"Unavailable control "+id);
    }else{
      const b=page.locator('[aria-label="Preview worlds"] [data-id="'+id+'"]');
      if(phone)await b.tap();else await b.click();
    }
  };
  const worlds=async()=>{
    if(xr)await page.evaluate(()=>window.__nswpTest.controls.signal("show:my-worlds"));
    else{
      const b=page.locator('[aria-label="Forge workspace"] [data-tool="Worlds"]');
      if(await b.isVisible())await b.click();
      else await page.evaluate(()=>window.__previewTrial.editor.openWorlds());
    }
  };
  const ids=()=>page.evaluate(()=>window.__nswpTest.controls.view().sections.find(s=>s.id==="my-worlds")?.items.map(i=>i.id));
  const ready=()=>wait(()=>!window.__previewTrial.menu.busy&&window.__previewTrial.editor.ready&&!window.__previewTrial.editor.transitioning);
  async function walk(index,dir){
    const block=await page.evaluate(i=>window.__previewTrial.editor.blockout.state.blocks[i],index);
    const {start,run,lane,box,base,rise}=stairPlan(block,dir);
    const route=Array.from({length:201},(_,i)=>{
      const p=box(start-520+i*(run+1040)/200,lane+500,0,0,0,0);
      return [p.x/1000,p.z/1000];
    });
    if(dir==="below")route.reverse();
    // Replay stick-sized steps through the game's walking check and foot smoothing
    // at 72 Hz. Only the initial and final rig placement use the trial harness.
    const height=await page.evaluate(({route,y})=>{
      const f=window.__previewTrial.editor,t=window.__nswpTest;
      t.teleport(...route[0]);f.groundOffset=y;
      f.lastHead=f.lastFoot=f.walkingTarget=null;
      for(let i=0;i<route.length+36;i++){
        const [x,z]=route[Math.min(i,route.length-1)];
        if(!f.canStand(x,z))throw Error("Blocked on stair at "+[x,z]);
        f.follow(f.group.position.clone().set(x,1.7,z),1/72);
      }
      t.teleport(...route.at(-1));
      return f.groundOffset;
    },{route,y:(base+(dir==="above"?0:rise))/1000});
    assert(Math.abs(height-(base+(dir==="above"?rise:0))/1000)<.04,"Wrong landing "+height);
  }
  async function sample(view){
    const cost=await page.evaluate(async({x,y,z,yaw})=>{
      const f=window.__previewTrial.editor;
      return new Promise((resolve,reject)=>{
        const fail=()=>{f.sceneFrame=undefined;reject(Error("No complete view"));};
        const timer=setTimeout(fail,9000);
        f.kit.editView(()=>{
          f.previewLanding(y);
          if(!f.canStand(x,z)){clearTimeout(timer);fail();return false;}
          const start=performance.now(),frames=[];
          f.sceneFrame=(_,calls,triangles,work)=>{
            const elapsed=performance.now()-start;
            if(elapsed<500||(!f.roomLight()&&elapsed<3000))return;
            const lamps=f.blockout.roomLamps.filter(l=>l.intensity>0&&l.visible).length;
            const effects=f.fx.root.children.filter(l=>l.isLight&&l.intensity>0&&l.visible).length;
            frames.push({calls,triangles,work,lamps,effects,lit:f.roomLight()});
            if(frames.length===7){
              clearTimeout(timer);
              f.sceneFrame=undefined;
              resolve(frames.sort((a,b)=>a.triangles-b.triangles)[3]);
            }
          };
        },[x,z],yaw);
      });
    },view);
    console.log(device,view.name,cost);
    assert(cost.calls>0&&cost.triangles>0&&cost.lamps<=4);
    await shot("lantern-"+view.name.toLowerCase().replaceAll(" ","-"));
  }
  async function lantern(){
    await press("preview-lantern");await ready();
    assert.equal(await page.evaluate(()=>window.__previewTrial.menu.level),"lantern");
    await sample(innViews[0]);
    await sample(innViews[1]);
    assert(await page.evaluate(()=>!!window.__previewTrial.editor.group.getObjectByName("forge-station-ranger")),"Mara is behind the counter");
    await walk(1,"above");await sample(innViews[2]);
    await walk(1,"below");await sample(innViews[3]);
    await worlds();await press("preview-bunker");await ready();
    for(const p of stops.filter(p=>p.level==="bunker"))await sample(p);
  }
  async function regular(){
    await press("preview-models");
    assert.equal((await ids()).length,Object.keys(furnitureModels).length+1);
    const illustrated=await page.evaluate(()=>{
      const root=document.querySelector('[aria-label="Preview worlds"]').shadowRoot;
      return [...root.querySelectorAll("main canvas")].filter(tile=>{
        const pixels=new Uint32Array(tile.getContext("2d").getImageData(0,0,tile.width,tile.height).data.buffer);
        return pixels.some(color=>color!==pixels[0]);
      }).length;
    });
    assert.equal(illustrated,Object.keys(furnitureModels).length,"Every model has its own picture");
    await shot("02-models");
    await press("preview-piece-desk");
    await wait(()=>window.__previewTrial.editor.bench?.active&&!window.__previewTrial.menu.busy);
    const draft=()=>page.evaluate(()=>JSON.stringify(window.__previewTrial.editor.bench.draft.model));
    const before=await draft();
    assert.equal(await page.evaluate(()=>window.__previewTrial.editor.bench.draft.name),"Steel desk");
    await shot("03-studio");
    if(xr){await press("fg-wrist-finish");await press("fg-studio-finish-5");}else await press("fg-studio-finish");
    assert.notEqual(await draft(),before);
    await press("forge-undo");
    assert.equal(await draft(),before);
    await worlds();
    await press("preview-cabin");
    await ready();
    await walk(0,"above");await shot("04-bedroom");
    await walk(0,"below");await shot("05-cellar");
    await worlds();
    await press("preview-speed");
    await wait(()=>window.__nswpTest.controls.view().sections.find(s=>s.id==="my-worlds")?.items.some(i=>i.id==="preview-stop"));
    if(!xr)await page.locator('[aria-label="Preview worlds"][data-running] [data-id="preview-stop"]').waitFor();
    await page.waitForFunction(()=>!!window.__previewTrial.menu.result,null,{timeout:45000});
    const report=await page.evaluate(()=>window.__previewTrial.menu.result);
    assert.equal(report.test,"Trial only");
    assert.equal(report.rows.length,35);
    assert.deepEqual(photos.sort(),places.flatMap((n,i)=>["on","off"].map(side=>(i+10)+"-"+n+"-"+side)).sort());
    for(const r of report.rows){
      assert(r.calls>0&&r.triangles>0);
      console.log(r.name,r.without,r.calls,"draws",r.triangles,"triangles");
    }
    // Inspect the linked shaders outside the timed run. Include uniforms
    // supplied by Three, especially the shadow arrays and instance inputs.
    const units=await page.evaluate(()=>{
      const renderer=window.__previewTrial.editor.renderer,gl=renderer.getContext();
      const types=new Set([gl.SAMPLER_2D,gl.SAMPLER_CUBE,gl.SAMPLER_3D,gl.SAMPLER_2D_ARRAY,
        gl.SAMPLER_2D_SHADOW,gl.SAMPLER_CUBE_SHADOW,gl.SAMPLER_2D_ARRAY_SHADOW,
        gl.INT_SAMPLER_2D,gl.INT_SAMPLER_2D_ARRAY,gl.UNSIGNED_INT_SAMPLER_2D,gl.UNSIGNED_INT_SAMPLER_2D_ARRAY]);
      const programs=[];
      for(const {program,cacheKey} of renderer.info.programs){
        if(!/building-grid|trace-grid/.test(cacheKey))continue;
        if(!program||!gl.getProgramParameter(program,gl.LINK_STATUS))continue;
        const count=gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS);
        const names=[],sizes=[];
        for(let i=0;i<count;i++){
          const u=gl.getActiveUniform(program,i);
          if(types.has(u.type)){names.push(u.name);sizes.push(u.size);}
        }
        if(names.includes("buildingTiles")&&names.includes("fineSheet"))
          programs.push({total:sizes.reduce((n,v)=>n+v,0),names});
      }
      return programs.sort((a,b)=>b.total-a.total)[0];
    });
    assert(units,"No linked building program with wall detail");
    console.log("Largest linked building program",units.total,units.names.join(" "));
    assert(units.total<=16,"Building sampler budget");
    await shot("06-speed");
    await press("preview-done");
    await press("preview-bunker");await ready();
    await shot("07-desk");
    await walk(4,"below");
    assert.equal(await page.evaluate(()=>window.__previewTrial.menu.level),"bunker");
    if(xr){
      // The row in the Forge brings people here with their headset on: no press may be needed.
      const arrival=Buffer.from(JSON.stringify({v:"nswp/arrival/0.3",immersive:true})).toString("base64url");
      const next=await ctx.newPage();
      next.on("pageerror",e=>errors.push(e.stack??e.message));
      await next.goto(origin+"/#nswp="+arrival);
      await next.waitForFunction(()=>window.__previewTrial?.editor.ready&&window.__nswpTest.state.xr==="presenting",null,{timeout:18000});
      await next.waitForFunction(()=>window.__previewTrial.editor.previewPass.fade.open);
      await next.screenshot({path:join(SHOTS,"forge-preview-headset-08-arrived.png")});
      assert.equal(await next.evaluate(()=>location.hash),"");
      await next.close();
    }
  }
  try{
    await page.goto(origin+"/");
    await wait(()=>window.__previewTrial?.editor.ready&&window.__previewTrial.editor.previewPass.fade.open);
    await shot("01-home");
    if(xr){
      await page.evaluate(()=>window.__xr.position.set(0,1.6,0));
      await page.locator('[aria-label="Preview worlds"]').getByText("Enter VR",{exact:true}).click();
      await wait(()=>window.__nswpTest.state.xr==="presenting");
      await worlds();
    }
    assert.deepEqual(await ids(),["preview-cabin","preview-bunker","preview-models","preview-speed","preview-lantern"]);
    assert(await page.evaluate(()=>["fg-login","fg-studio-public","fg-tab-comments","fg-tab-team","fg-agent-seat","fg-share"]
      .every(id=>!window.__nswpTest.controls.run(id))));
    if(process.argv[3]==="lantern")await lantern();
    else await regular();
    if(xr)assert.equal(await page.evaluate(()=>window.__nswpTest.state.xr),"presenting");
    assert.deepEqual(errors,[]);
    const seconds=(Date.now()-started)/1000;
    console.log(device,seconds,"s");
    assert(seconds<60,"Preview route took over a minute");
  }catch(error){console.error(errors);await shot("failed").catch(()=>{});throw error;}
}finally{await browser.close();}
