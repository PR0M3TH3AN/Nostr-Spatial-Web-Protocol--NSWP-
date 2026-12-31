// Sealed, local guard tour. node trials/forge-bullet-holes.mjs <dist> <out> desk|headset
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, GRAPHICS, SEALED, fulfill, siteRules } from "./lib.mjs";
import { LIMITS, watch } from "./program-limits.mjs";

const [folder, out, mode] = process.argv.slice(2);
if (!folder || !out || !["desk","headset"].includes(mode)) throw Error("Expected <dist> <out> desk|headset");
const dist = resolve(folder), headset = mode === "headset", origin = "https://forge.bitblocks.network", headers = siteRules(dist);
mkdirSync(out, {recursive:true});
const types = {".html":"text/html", ".js":"text/javascript", ".json":"application/json", ".css":"text/css", ".webp":"image/webp", ".png":"image/png", ".jpg":"image/jpeg", ".ogg":"audio/ogg", ".glb":"model/gltf-binary", ".svg":"image/svg+xml", ".wasm":"application/wasm"};
const quest = "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.0 Chrome/146.0.0.0 VR Safari/537.36";
const started = Date.now(), result = {mode, hits:[], pictures:[], errors:[]};
const browser = await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
const deadline = setTimeout(()=>{result.errors.push("Exceeded 190 seconds");void browser.close();},190000);

// Positions in the one tour recipe, in metres. Face the open side along the corridor at 3 m.
const targets = [
  ["concrete",[7.2,1.64,7.05],[-1,0,0],0],
  ["vent",[6.1,2.05,4.39],[0,0,1],0],
  ["box-edge",[4.266,.26,7.0225],[0,0,-1],-36],
  ["moving",[5.65,1.28,5.26],[0,0,1],-40],
  ["door-frame",[.793,1.47,8.04],[0,0,1],0],
  ["pipe",[-1.028,2.62,-6.46],[1,0,0],58],
];

function prepare() {
  const f=window.__forge.it(), kit=f.kit, scene=kit.scene, t=window.__nswpTest;
  const V=f.group.position.constructor, G=f.group.constructor, v=a=>new V(...a);
  f.frameBudget.hold();
  const lens=new G(), lamp=new G();
  lens.name="flashlight";lamp.add(lens);scene.add(lamp);kit.lamps.hold("",lamp);
  // A movable test block, using the world's own Three constructors, in clear air.
  // All other targets are the actual fittings, surfaces and furniture.
  let box, Mesh, paint;
  scene.traverse(o=>{
    if(o.geometry?.type==="BoxGeometry")box??=o.geometry;
    if(o.isMesh && Object.hasOwn(o.constructor.prototype,"raycast") && o.type==="Mesh" && !o.isInstancedMesh && !o.isSkinnedMesh) Mesh??=o.constructor;
    if(o.material?.isMeshLambertMaterial)paint??=o.material;
  });
  if(!box || !Mesh || !paint)throw Error("No box, mesh or lit material in the tour");
  const material=new paint.constructor({color:0x886644,name:"wood"});
  const moving=new Mesh(new box.constructor(.48,.52,.12),material);
  moving.position.set(5.65,1.28,5.20);moving.receiveShadow=true;moving.userData.nswpMadeOf="wood";
  scene.add(moving);moving.updateMatrixWorld(true);
  const last=()=>{
    const mesh=scene.getObjectByName("nswp-bullet-holes");
    if(!mesh?.visible || !mesh.geometry.drawRange.count)return null;
    const {attributes:a,index,drawRange}=mesh.geometry, i=index.getX(drawRange.count-1);
    const rotation=kit.drawnWith.camera.quaternion.clone().fromBufferAttribute(a.holeTurn,i);
    const p=new V().fromBufferAttribute(a.position,i).sub(new V().fromBufferAttribute(a.holeAt,i).applyQuaternion(rotation));
    return {at:p.toArray(),normal:new V(0,0,1).applyQuaternion(rotation).toArray(),radius:a.holeHow.getX(i),seed:a.holeHow.getY(i)};
  };
  const target=(point,out,away,degrees)=>{
    const n=v(out), side=new V().crossVectors(new V(0,1,0),n).normalize(), a=degrees*Math.PI/180;
    return v(point).addScaledVector(n,away*Math.cos(a)).addScaledVector(side,away*Math.sin(a));
  };
  window.holes={
    last,
    stand([name,at,out,angle]) {
      const e=target(at,out,1.05,angle);
      t.teleport(e.x,e.z);
      t.face((Math.atan2(out[0],out[2])*180/Math.PI+360)%360,0);
      lamp.position.copy(e);lamp.lookAt(v(at));lamp.rotateY(Math.PI);lamp.updateMatrixWorld(true);
    },
    fire([name,at,out]){
      const old=last(), point=v(at), n=v(out);
      const kind=t.strike(point.clone().addScaledVector(n,.23).toArray(),point.clone().addScaledVector(n,-.045).toArray());
      if(!["metal","concrete","wood"].includes(kind))throw Error(name+" missed or left a flat mark: "+kind);
      return {name,kind,previous:old?.seed};
    },
    move(){moving.position.x+=.28;moving.updateMatrixWorld(true);},
    light(){
      const place=f.blockout.coatings.shade.rooms.place.shown;
      if(!place)throw Error("No finished light");
      const dim=Uint8Array.from({length:256},(_,v)=>Math.round(Math.log2(1+(2**(10*v/255)-1)*.05)*25.5));
      for(const picture of [place.walls,place.pieces,place.sky]){
        const d=picture.image.data;
        for(let i=0;i<d.length;i++)if(i%4!==3)d[i]=dim[d[i]];
        picture.needsUpdate=true;
      }
      kit.lamps.set("",{lamp:true});
    },
    photo({at,normal},distance,side) {
      const r=f.renderer, gl=r.getContext(), c=kit.drawnWith.camera.clone(false);
      const mesh=scene.getObjectByName("nswp-bullet-holes"), prior=r.getRenderTarget(), xr=r.xr.enabled;
      const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
      c.matrixAutoUpdate=true;c.position.copy(target(at,normal,distance,side));c.up.set(0,1,0);c.lookAt(v(at));
      c.fov=distance===3?29:42;c.near=.012;c.aspect=w/h;c.updateProjectionMatrix();c.updateMatrixWorld(true);
      const read=()=>{
        r.render(scene,c);
        const d=new Uint8Array(64*64*4);
        gl.readPixels((w-64)>>1,(h-64)>>1,64,64,gl.RGBA,gl.UNSIGNED_BYTE,d);
        return d;
      };
      const torch=f.torch, beforeTorch=torch.before;
      // The cloned camera is a photograph. In XR, additional cameras default
      // to mirror captures, for which Forge deliberately suppresses the lamp.
      torch.before=function(...args){
        if(args[1]===c)args[8]=true;
        return beforeTorch.apply(this,args);
      };
      try {
        // Same instant, same camera. Read only the patch surrounding this hit.
        r.xr.enabled=false;r.setRenderTarget(null);
        mesh.visible=false;const before=read();
        mesh.visible=true;const after=read();
        let changed=0,peak=0;
        for(let y=24;y<40;y++)for(let x=24;x<40;x++){
          const i=(y*64+x)*4;
          const d=Math.max(...[0,1,2].map(j=>Math.abs(before[i+j]-after[i+j])));
          peak=Math.max(peak,d);if(d>3)changed++;
        }
        return {changed,peak,lit:torch.shines,data:r.domElement.toDataURL("image/png")};
      } finally {torch.before=beforeTorch;mesh.visible=true;r.setRenderTarget(prior);r.xr.enabled=xr;}
    }
  };
}

try {
  const ctx=await browser.newContext({viewport:{width:900,height:650},serviceWorkers:"block",...(headset&&{userAgent:quest})});
  if(headset)await ctx.addInitScript(readFileSync(join(ROOT,"node_modules/iwer/build/iwer.min.js"),"utf8")+"; window.__xr=new IWER.XRDevice(IWER.metaQuest3,{stereoEnabled:true});window.__xr.installRuntime({forceInstall:true});");
  await ctx.addInitScript(watch,{limits:LIMITS,refuse:false});
  await ctx.route("**/*",route=>{
    const url=new URL(route.request().url());
    if(["blob:","data:"].includes(url.protocol))return route.continue();
    const path=url.pathname,file=resolve(dist,"."+path+(path.endsWith("/")?"index.html":""));
    if(url.origin!==origin || !file.startsWith(dist+sep) || !existsSync(file))return route.abort();
    let body=readFileSync(file);
    if(path==="/app.js"){
      const js=body.toString("utf8");
      body=js.replace(/groundHere:\(\)=>([\w$]+)\?\./,"it:()=>$1,$&");
      if(body===js)throw Error("Forge hook missing");
    }
    return fulfill(route,{headers:headers(path),contentType:types[extname(file)]??"application/octet-stream",body});
  });
  const page=await ctx.newPage();
  page.on("console",m=>{if(m.type()==="error")result.errors.push(m.text().slice(0,1200));});
  page.on("pageerror",e=>result.errors.push(String(e.stack??e).slice(0,1200)));
  page.setDefaultTimeout(12000);
  await page.goto(origin+"/?tour=guard",{waitUntil:"load",timeout:30000});
  await page.waitForFunction(()=>window.__nswpTest?.state["forge-ready"] && window.__nswpTest.state["forge-tour"]==="guard" && window.__forge.it()?.camera,undefined,{timeout:60000});
  if(headset){
    await page.evaluate(()=>window.__nswpTest.controls.run("vr"));
    await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
  }
  await page.evaluate(prepare);
  const frames=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
  const stand=async target=>{
    await page.evaluate(t=>window.holes.stand(t),target);
    await frames();
    await page.waitForTimeout(300);
  };
  const picture=async(hit,light,distance,side,suffix="")=>{
    const name=[mode,hit.name,light,Math.round(100*distance)+"cm",side+"deg"+suffix].join("-");
    const {data,changed,peak,lit}=await page.evaluate(args=>window.holes.photo(...args),[hit,distance,side]);
    result.pictures.push({name,changed,peak,lit});
    if(lit!==(light==="flashlight"))throw Error(name+": wrong lamp state");
    if(!data.startsWith("data:image/png;base64,"))throw Error(name+": no picture");
    writeFileSync(join(out,name+".png"),Buffer.from(data.split(",")[1],"base64"));
    if(!changed)throw Error(name+": no visible hole at the hit");
  };
  for(const light of ["day","flashlight"]){
    if(light==="flashlight"){
      await page.evaluate(()=>window.holes.light());
      await page.waitForFunction(()=>window.__forge.it().torch.shines,undefined,{timeout:35000});
    }
    for(const [i,target] of targets.entries()){
      const [name,at,out,angle]=target;
      await stand(target);
      let hit=result.hits[i];
      if(light==="day"){
        if(!await page.evaluate(()=>window.__nswpTest.playReady()))throw Error("What runs items never came");
        const shot=await page.evaluate(t=>window.holes.fire(t),target);
        await page.waitForFunction(seed=>{const h=window.holes.last();return h && h.seed!==seed;},shot.previous??null);
        hit={...shot,...await page.evaluate(()=>window.holes.last())};
        result.hits.push(hit);
        if(Math.hypot(...at.map((x,k)=>x-hit.at[k]))>.018 || out.reduce((sum,x,k)=>sum+x*hit.normal[k],0)<.85)
          throw Error(name+" hit the wrong face "+JSON.stringify(hit));
        if(name==="moving"){
          await picture(hit,light,.3,0,"-before");
          await page.evaluate(()=>window.holes.move());
          await page.waitForFunction(h=>{const p=window.holes.last();return p?.seed===h.seed && Math.abs(p.at[0]-h.at[0]-.28)<.001;},hit);
          Object.assign(hit,await page.evaluate(()=>window.holes.last()));
          target[1]=hit.at;
        }
      }
      for(const d of [.3,1,3]){
        await picture(hit,light,d,d===3?angle:0);
        if(d===.3 || name==="concrete")await picture(hit,light,d,name==="box-edge"?-45:45);
      }
      if(result.errors.length)throw Error(result.errors[0]);
    }
  }
  result.programs=await page.evaluate(()=>window.__limits().filter(p=>p.holes && p.drawn));
  if(!result.programs.some(p=>p.finished && p.torch) || result.programs.some(p=>p.over.length))throw Error("Missing or oversized lit hole program");
  console.log(mode,result.pictures.length,"pictures",result.hits.map(h=>[h.name,h.kind]));
} catch(e) {
  result.errors.push(String(e.stack??e));
  throw e;
} finally {
  clearTimeout(deadline);
  await browser.close();
  result.elapsed=Date.now()-started;
  writeFileSync(join(out,"holes-"+mode+".json"),JSON.stringify(result,null,2));
  if(result.errors.length) process.exitCode=1;
}
