// node trials/forge-landforms.mjs --measure       (CPU only)
// node trials/forge-landforms.mjs <dist> <out> desk|headset [mountain|wear|rocks]
import "tsx/esm";
import * as T from "three";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
const { MountainSheet, texels } = await import("../sites/forge/src/voxel/mountain-sheet.ts");
const { Crags, triangleLimit } = await import("../sites/forge/src/crags.ts");
const { RockTool } = await import("../sites/forge/src/rock-tool.ts");
const { kinds, specimen, seated } = await import("../sites/forge/src/rock-shape.ts");
const { MountainDraw } = await import("../sites/forge/src/voxel/mountain-draw.ts");
const { hillGrid, tilePlan } = await import("../sites/forge/src/voxel/residency.ts");
const { Peak } = await import("../sites/forge/src/voxel/mountain-path.ts");
const { landscapeTexture } = await import("../sites/forge/src/voxel/forms.ts");
const { landscapePitch, LARGE_BOUNDS, normalize } = await import("../sites/forge/src/voxel/recipe.ts");
const { fieldReader } = await import("../sites/forge/src/voxel/field.ts");
const { transport } = await import("../sites/forge/src/voxel/transport.ts");
const { sculptBudget } = await import("../sites/forge/src/voxel/sculpt-budget.ts");

const valley = normalize({ seed:1, terrain:{ heightMm:0,baseMm:4000 }, boundsMm:LARGE_BOUNDS });
const mountain = radius => {
  const radiusMm=radius*1000, pitchMm=landscapePitch(radiusMm);
  const height=Math.min(pitchMm?320000:2000,radiusMm*.4);
  const profile={curve:"round",form:"mountain",core:25,height,...landscapeTexture(height,3000,60,pitchMm),...(pitchMm?{pitchMm}:{})};
  return {id:1,op:"add",profile,radiusMm,pointsMm:[[0,4000,0]]};
};
const withEdits = (...edits) => normalize({...valley,edits});
const sheet = () => new MountainSheet(new Float32Array(texels*2));
const metric = n => +n.toFixed(4);

function measure() {
  const results=[];
  for (const radius of [8,24,55,120]) {
    const s=mountain(radius), live=sheet(), t=performance.now();
    live.update(valley,s);
    const firstMs=performance.now()-t;
    const primed=sheet();
    let prepared=false;
    for(let i=0;i<256&&!prepared;i++)prepared=primed.prime(valley,s.profile,s.radiusMm,0,0);
    assert.ok(prepared);
    const pressed=performance.now();
    primed.update(valley,s);
    const warmedMs=performance.now()-pressed;
    const world=withEdits(s), top=fieldReader(world).top;
    sculptBudget(world);
    let high=0, max=0, total=0, n=0;
    for(let i=-20;i<=20;i++) for(let j=-20;j<=20;j++) {
      const x=Math.round(radius*i/5)*250,z=Math.round(radius*j/5)*250;
      const actual=top(x,z)-4000;
      assert.equal(primed.lift(x/1000,4,z/1000),live.lift(x/1000,4,z/1000));
      const cm=Math.abs(live.lift(x/1000,4,z/1000)*1000-actual)/10;
      high=Math.max(high,actual);
      max=Math.max(max,cm);
      total+=cm;
      n++;
    }
    assert.equal(live.lift(radius+1,4,0),0);
    assert.ok(max<.2,"peak max cm "+max);
    results.push({radius,requested:s.profile.height/1000,high:high/1000,n,maxCm:metric(max),meanCm:metric(total/n),firstMs:metric(firstMs),warmedMs:metric(warmedMs),bytes:JSON.stringify(s).length});
  }
  console.table(results);

  // World boundary in two quadrants. Compare a second press on top of a
  // prior edit with the ordered replay, including two overlapping pages.
  let edgeCm=0;
  for(const sign of [-1,1]){
    const first=mountain(24),second=mountain(55),x=sign*314000,z=sign*317000;
    first.pointsMm=[[x,4000,z]];
    const one=withEdits(first);
    second.id=2;
    second.pointsMm=[[x,fieldReader(one).top(x,z),z]];
    const two=withEdits(first,second),top=fieldReader(two).top,draw=new MountainDraw();
    draw.show(1,valley,first);draw.show(2,one,second);
    for(let i=0;i<56;i++)for(let j=0;j<56;j++){
      const a=sign*(320000-i*1000),b=sign*(320000-j*1000);
      edgeCm=Math.max(edgeCm,Math.abs(4000+1000*draw.sample(a/1000,4,b/1000)-top(a,b))/10);
    }
    draw.hide(2);draw.hide(1);
    assert.equal(draw.sample(x/1000,4,z/1000),0);
  }
  console.log("opposite corners and overlapping presses max cm",edgeCm);
  assert.ok(edgeCm<.21);
  const run = hz => {
    const s=mountain(55), peak=new Peak(s,.002), live=sheet();
    peak.lift(1);
    peak.lift(1.15);
    assert.equal(s.profile.height,55000);
    peak.lift(1);
    assert.equal(s.profile.height,22000);
    const times=[];
    let warmMs=0;
    for(let i=0;i<100;i++){
      const now=performance.now(), done=live.prime(valley,s.profile,s.radiusMm,0,0);
      warmMs=Math.max(warmMs,performance.now()-now);
      if(done)break;
    }
    for(let i=0;i<=hz;i++) {
      const t=i/hz, start=performance.now();
      const points=peak.move([Math.round(t*120000),4000,Math.round(30000*(1-Math.abs(2*t-1)))]);
      if(points)s.pointsMm=points;
      peak.lift(1+.02*t);
      live.update(valley,s);
      times.push(performance.now()-start);
    }
    const pressMs=times[0], a=performance.now();
    peak.lift(1.01);
    assert.equal(live.update(valley,s),false);
    const liftMs=performance.now()-a;
    times.sort((a,b)=>a-b);
    console.log({hz,warmMs:metric(warmMs),preparedPressMs:metric(pressMs),p50:metric(times[Math.floor(hz*.5)]),p95:metric(times[Math.floor(hz*.95)]),maxMs:metric(times.at(-1)),liftMs:metric(liftMs)});
    const world=withEdits(s);
    const reader=fieldReader(world);
    let worst=0;
    for(let i=-20000;i<=140000;i+=1250)for(let j=-20000;j<=60000;j+=1750) {
      const delta=reader.top(i,j)-4000;
      worst=Math.max(worst,Math.abs(delta-1000*live.lift(i/1000,4,j/1000))/10);
    }
    console.log("range max cm",metric(worst),"bytes",JSON.stringify(s).length);
    assert.ok(worst<.2);
    return s;
  };
  const ridge=run(30);
  for(const hz of [72,120])assert.deepEqual(run(hz),ridge);
  assert.equal(ridge.pointsMm.length,3);
  const draw=new MountainDraw(), tiles=tilePlan(valley,[{x:128,z:0,minSpan:16}]);
  draw.show(ridge.id,valley,ridge);
  draw.frame(new Map(),tiles);
  let vertices=0, maxCm=0, seams=0;
  const ground=withEdits(ridge);
  for(const p of tiles.values()){
    if(p.x+p.span<55 || p.x>170 || p.z+p.span<-30 || p.z>65)continue;
    const xyz=hillGrid(ground,p).positions;
    for(let j=0;j<xyz.length;j+=3){
      const x=xyz[j],z=xyz[j+2],y=draw.sample(x,4,z)+4;
      maxCm=Math.max(maxCm,100*Math.abs(y-xyz[j+1]));
      if((x===p.x || x===p.x+p.span || z===p.z || z===p.z+p.span) && y>4)seams++;
      vertices++;
    }
  }
  console.log({vertices,seams,maxCm:metric(maxCm)});
  assert.ok(seams && maxCm<.2);
  draw.hide(ridge.id);
  assert.equal(draw.sample(0,4,0),0);
  const hill=mountain(24), r=withEdits(hill), top=fieldReader(r).top;
  const wear={id:2,op:"erode",pattern:"hydraulic",strength:3,radiusMm:6000,
    profile:{curve:"round",height:900,noise:65,scale:3000,core:45},
    pointsMm:[6000,9000,12000,15000].map(z=>[0,top(0,z),z])};
  const t=performance.now();
  wear.flow=transport(r,wear);
  const transportMs=performance.now()-t;
  const worn=withEdits(hill,wear), after=fieldReader(worn).top;
  const live=sheet(), start=performance.now();
  live.update(r,wear);
  const paintMs=performance.now()-start;
  let cut=0,deposit=0,max=0;
  for(let x=-6000;x<=6000;x+=250)for(let z=0;z<=21000;z+=250) {
    const y=top(x,z), diff=after(x,z)-y;
    cut=Math.min(cut,diff);deposit=Math.max(deposit,diff);
    max=Math.max(max,Math.abs(live.lift(x/1000,y/1000,z/1000)*1000-diff)/10);
  }
  console.log({cut,deposit,maxCm:metric(max),transportMs:metric(transportMs),paintMs:metric(paintMs),bytes:JSON.stringify(wear).length});
  assert.ok(cut<0 && deposit>0 && max<.2);
  assert.equal(top(6500,9000),after(6500,9000));
  assert.equal(wear.flow.reduce((a,b)=>a+b,0),0);
}

function measureStones(){
  const base=()=>4000;
  const results=[];
  for(const kind of kinds){
    const shape=specimen(kind,27);
    assert.deepEqual(shape,specimen(kind,27));
    assert.notDeepEqual(shape,specimen(kind,28));
    const pose={kind,seed:27,x:-7200,z:2400,yaw:75,radius:1770};
    const a=seated(shape,pose,base);
    const b=seated(shape,pose,(x,z)=>4000+(z-pose.z)*.91);
    const cs=Math.cos(pose.yaw*Math.PI/180),sn=Math.sin(pose.yaw*Math.PI/180);
    let foot=0,worst=0;
    for(let i=0;i<a.length;i+=3) {
      if(a[i+1]!==b[i+1]){assert.ok(shape.feet.includes(i/3));foot++;}
      const x=a[i]*1000-pose.x,z=a[i+2]*1000-pose.z;
      const err=Math.hypot(x*cs-z*sn-shape.xyz[i]*pose.radius,a[i+1]*1000-base()-shape.xyz[i+1]*pose.radius,
        x*sn+z*cs-shape.xyz[i+2]*pose.radius);
      worst=Math.max(worst,err);
    }
    assert.ok(worst<.001 && foot>0);
    assert.ok(shape.indices.every(i=>i>=0&&i<a.length/3));
    results.push({kind,points:a.length/3,foot,triangles:shape.indices.length/3,maxMm:worst});
  }
  console.table(results);
  const group=new T.Group(),crags=new Crags(group),steps=[];
  const f={group,blockout:{water:{crags},terrainRevision:0,soil:base,halfExtent:320000,interval:50},ready:true,
    note(){},setMode(){},rockStep(fn){steps.push(fn);},refuse(){},editorCamera:new T.PerspectiveCamera(),
    handles:{show(s){this.source=s;}}};
  const rocks=new RockTool(f,()=>{}),menu=new Map();
  rocks.actions(row=>menu.set(row.id,row));
  menu.get("fg-form-rock").act();
  const original=kinds.map((_,i)=>rocks.choice(i));
  menu.get("fg-rock-next").act();
  assert.ok(original.every((r,i)=>r.seed!==rocks.choice(i).seed));
  const pt=(x,z)=>new T.Vector3(x,4,z);
  for(let i=0;i<6;i++){menu.get("fg-rock-"+kinds[i]).act();rocks.begin(pt(i*5,0));rocks.end();}
  const mesh=group.getObjectByName("forge-chosen-rocks"), read=()=>mesh.geometry.attributes.position.array.slice();
  const before=read();
  for(const [op,value] of [["z",2800],["turn",65],["size",1.3]]){
    rocks.handles(false);
    f.handles.source.preview(op,value);
    f.handles.source.commit(op,value);
  }
  const r=rocks.selected;
  assert.equal(r.radius,1885);
  assert.equal(r.yaw,65);
  assert.equal(r.z,2800);
  const hit=rocks.aim(pt(25,2.8).setY(20),new T.Vector3(0,-1,0),pt(25,2.8));
  assert.ok(hit.y>4);
  assert.equal(rocks.pieces.pick(hit).id,5);
  assert.ok(Math.abs(crags.floor(25,2.8,24)-hit.y)<.001);
  assert.equal(crags.clear(25,4,2.8,1.6),false);
  menu.get("fg-rock-copy").act();rocks.begin(pt(30,3));rocks.end();
  assert.deepEqual(rocks.shape(r),rocks.shape(rocks.selected));
  menu.get("fg-rock-group").act();rocks.begin(pt(30,9));
  for(let i=1;i<=40;i++)rocks.move(pt(30+4*i,9));
  rocks.end();
  assert.ok(rocks.pieces.triangles<=triangleLimit && rocks.state.list.length>10);
  console.log("crowded",rocks.state.list.length,"pieces",rocks.pieces.triangles,"triangles");
  for(let i=0;i<5;i++)steps.pop()(false);
  assert.deepEqual(read(),before);
  rocks.reset();
  assert.equal(crags.floor(25,0,24),-Infinity);
}
async function measureEditor(){
  // Real Forge stroke, cancellation, validation and Undo. Substitute the
  // scheduler and scene only. Browser mode below uses the real workers.
  const {groundMaterial}=await import("../sites/forge/src/weathering.ts");
  const ground=groundMaterial(), render=new MountainDraw();
  render.bind(ground);
  const source={...T.ShaderLib.lambert,uniforms:{}};
  ground.onBeforeCompile(source);
  assert.ok(source.vertexShader.includes("transformed.y += hill.x;"));
  assert.ok(source.vertexShader.includes("vLand = vec4(transformed,"));
  assert.ok(source.vertexShader.includes("vUp = objectNormal.y;"));
  const slots=src=>Array.from(src.matchAll(/uniform (?:highp )?sampler\w+ ([^;]+);/g),m=>m[1].split(",").length).reduce((a,b)=>a+b,0);
  const vertex=slots(source.vertexShader),fragment=slots(source.fragmentShader);
  console.log("Declared terrain samplers before renderer chunks",{vertex,fragment});
  assert.ok(vertex+fragment<=15);
  const {Forge}=await import("../sites/forge/src/forge.ts");
  const {Landforms}=await import("../sites/forge/src/voxel/mountain-tool.ts");
  const f=Object.create(Forge.prototype), group=new T.Group();
  const noop=()=>{}, material=new T.MeshLambertMaterial();
  const base=structuredClone(valley);
  let transports=0;
  Object.assign(f,{
    displayed:{recipe:base,history:[],work:0}, requested:0, group, built:true, view:{active:true},
    pen:{enabled:false,cancel:noop},elevation:{open:false,cancel:noop},building:null,fx:{},
    gizmo:{dragging:false,cancel:noop}, stroke:null, changes:[],cursor:0,
    kit:{controls:{add:noop,say:noop}},jobs:{async run(r,_,__,s){transports++;return [{fieldMs:1,flow:transport(r,s)}];}},
    blockout:{soil:(x,z)=>fieldReader(f.recipe()).top(x,z),halfExtent:320000,tool:null,
      terrainMaterial:()=>material,water:{crags:new Crags(group)}},
    strokeClock:{begin:noop,point:noop,drop:noop,release:noop},terrainSample:{invalidate:noop},radii:{},
    profile:{curve:"round",core:25,scale:3000,noise:60,height:1600},sculptScale:"Auto",softenPeaks:true,strength:2,
    setMode(mode){this.mode=mode;this.landforms.rocks.close();},note(){this.landforms.sync();},clearPreviews:noop,
    async schedule(history){this.displayed={recipe:withEdits(...history.slice(0,this.requested)),history,work:0};},
    refuse(why){throw Error(why);},toMm:p=>p.toArray().map(n=>Math.round(n*1000)),
  });
  group.scale.setScalar(.005);
  const l=f.landforms=new Landforms(f,noop);
  const frame=()=>l.frame(f.jobs,new Map(),{visible:false});
  const start=new T.Vector3(0,4,0);
  f.useForm("mountain");
  assert.equal(f.brushHeight,9600);
  l.toggle();f.radiusM=55;f.note();
  assert.equal(f.brushHeight,9600);
  l.toggle();
  assert.equal(f.brushHeight,22000);
  assert.ok(f.begin(start,0));
  l.hand(1);l.hand(1.1);
  assert.equal(l.peak.stroke.profile.height,42000);
  l.hand(1.02);
  assert.equal(l.peak.stroke.profile.height,26000);
  frame();
  assert.ok(l.draw.sample(0,4,0)>0);
  await f.undo();
  assert.equal(l.draw.sample(0,4,0),0);
  assert.equal(f.recipe(),base);
  assert.ok(f.begin(start,"mouse"));
  l.peak.turn(1);f.extend(new T.Vector3(35,4,0));frame();
  await f.end();
  assert.equal(f.strokes,1);
  assert.equal(f.recipe().edits[0].pointsMm.length,2);
  assert.equal(l.draw.sample(0,4,0),0);
  await f.undo();assert.equal(f.strokes,0);
  await l.apply({tool:"mountain",radiusMm:24000,heightMm:9600,pathMm:[[0,0]]});
  assert.equal(f.strokes,1);
  l.wear();
  assert.ok(f.begin(new T.Vector3(0,f.blockout.soil(0,6000)/1000,6),"mouse"));
  f.extend(new T.Vector3(0,f.blockout.soil(0,14000)/1000,14));
  frame();
  await Promise.resolve();
  assert.equal(l.costs.storms,1);
  await f.end();
  assert.equal(transports,1);
  assert.ok(f.recipe().edits[1].flow.some(Boolean));
  await f.undo();assert.equal(f.strokes,1);
  await l.apply({tool:"rock",radiusMm:1450,kind:"basalt",seed:12,yaw:45,pathMm:[[45000,0]]});
  assert.equal(l.rocks.selected.seed,12);
  await f.undo();assert.equal(l.rocks.state.list.length,0);
  await f.redo();assert.equal(l.rocks.selected.seed,12);
  await f.undo();await f.undo();assert.equal(f.strokes,0);
  await l.apply({tool:"rock",radiusMm:1450,kind:"slate",seed:12,yaw:45,group:true,pathMm:[[45000,0],[55000,0]]});
  assert.equal(l.rocks.state.list.length,5);
  await f.undo();assert.equal(l.rocks.state.list.length,0);
  console.log("Forge gesture, cancel, release, cached transport, local commands and undo passed with in-memory scheduler");
}

if (process.argv[2]==="--measure") {await measureEditor();measure();measureStones();}

async function trial(dist,folder,device,part) {
  const {chromium}=await import("playwright-core");
  const {SEALED,GRAPHICS,fulfill}=await import("./lib.mjs");
  const {headset,origin,serveForge}=await import("./forge-seat-page.mjs");
  const started=Date.now(), xr=device==="headset";
  const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
  const errors=[], name=s=>join(folder,[device,part,s].join("-"));
  try {
    const ctx=await browser.newContext({serviceWorkers:"block",viewport:{width:xr?1600:1280,height:900}});
    await ctx.routeWebSocket(/^wss?:\/\//,ws=>ws.close());
    if(xr)await headset(ctx);
    await serveForge(ctx,dist);
    const fixture=part==="wear"?withEdits(mountain(24)):structuredClone(valley);
    fixture.studio={blocks:[],lights:[],sky:0x637184,fill:115,sun:195,azimuth:45,elevation:50,surface:"natural"};
    await ctx.route(origin+"/valley.json",route=>fulfill(route,{status:200,contentType:"application/json",body:JSON.stringify(fixture)}));
    await ctx.addInitScript(()=>{if(window===top)localStorage.setItem("kit:seen","1");});
    const page=await ctx.newPage();
    page.setDefaultTimeout(12000);
    page.on("pageerror",error=>errors.push(error.message));
    page.on("console",m=>{if(/THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text()))errors.push(m.text().slice(0,1200));});
    const ev=(fn,arg)=>page.evaluate(fn,arg);
    const settle=()=>page.waitForFunction(()=>{
      const f=window.__forge.theForge();
      return f.ready && !f.refining && !f.switching && !f.pending && !f.transitioning;
    });
    const shot=async label=>{
      await ev(()=>window.frame());
      await page.screenshot({path:name(label)+".png"});
    };
    const look=async ([x,y,z],wide,pitch,turn=0)=>ev(([x,y,z,wide,pitch,turn])=>{
      const f=window.__forge.theForge(), g=f.group, camera=f.camera;
      // Move only the table. Use the same view in both halves of a pair.
      f.view.stopArrival();
      const q=g.quaternion.clone().setFromRotationMatrix(camera.matrixWorld);
      const eye=g.position.clone().setFromMatrixPosition(camera.matrixWorld);
      g.quaternion.copy(q);
      g.rotateX(pitch);
      g.rotateY(turn);
      g.scale.setScalar(2.1/wide);
      g.position.copy(eye).add(eye.clone().set(0,0,-2).applyQuaternion(q))
        .sub(eye.clone().set(x,y,z).applyQuaternion(g.quaternion).multiplyScalar(g.scale.x));
      g.updateMatrixWorld(true);
    },[x,y,z,wide,pitch,turn]);

    const frameView=async enabled=>{
      await page.goto(origin+"/?recipe=/valley.json"+(enabled?"&landforms=1":""));
      await page.waitForFunction(()=>window.__nswpTest?.state?.["forge-ready"]);
      await settle();
      if(xr){
        await ev(()=>window.__xr.position.set(0,1.6,0));
        if(!await ev(()=>window.__nswpTest.state.xr==="presenting"))
          await page.getByLabel("Forge workspace",{exact:true}).locator('[data-tool="VR"]').click();
        await page.waitForFunction(()=>window.__nswpTest.state.xr==="presenting");
        await settle();
      }
      assert.equal(await ev(()=>{
        const f=window.__forge.theForge();
        f.kit.closeEditor?.();
        if(!f.view.active)f.toggleView(true);
        return !!f.landforms;
      }),enabled);
      await page.waitForFunction(()=>window.__forge.theForge().view.active);
      await settle();
      await ev(()=>{
        const f=window.__forge.theForge(), scene=f.kit.scene, previous=scene.onAfterRender;
        f.kit.closeEditor?.();
        const waiting=[];
        window.frame=()=>new Promise(resolve=>waiting.push(resolve));
        scene.onAfterRender=function(renderer,scene,camera,...args){
          previous.call(this,renderer,scene,camera,...args);
          if(renderer.xr.isPresenting ? camera!==renderer.xr.getCamera() : renderer.getRenderTarget())return;
          for(const resolve of waiting.splice(0))resolve(performance.now());
        };
        window.terrainSamplers=()=>{
          const renderer=f.renderer,gl=renderer.getContext(),counts=[];
          const samplers=new Set([gl.SAMPLER_2D,gl.SAMPLER_2D_ARRAY,gl.SAMPLER_3D,gl.SAMPLER_CUBE,
            gl.SAMPLER_2D_SHADOW,gl.SAMPLER_2D_ARRAY_SHADOW,gl.SAMPLER_CUBE_SHADOW,
            gl.INT_SAMPLER_2D,gl.UNSIGNED_INT_SAMPLER_2D]);
          for(const p of renderer.info.programs??[]){
            const program=p.program;
            if(!program||!gl.isProgram(program)||!gl.getUniformLocation(program,"peakMap"))continue;
            let n=0;
            for(let i=0;i<gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS);i++){
              const uniform=gl.getActiveUniform(program,i);
              if(uniform&&samplers.has(uniform.type))n+=uniform.size;
            }
            counts.push(n);
          }
          return counts;
        };
        window.point=(x,z)=>new f.brush.position.constructor(x,f.blockout.soil(x*1000,z*1000)/1000,z);
        window.probes=(x0,z0,radius)=>{
          // Sample actual rendered triangle vertices over the footprint.
          // Evaluating the shader at arbitrary interior points would skip
          // the linear interpolation of the displayed triangles.
          const readings=[];
          for(const mesh of f.meshes.values()){
            const g=mesh.geometry,box=g.boundingBox;
            if(box && (box.min.x>x0+radius||box.max.x<x0-radius||box.min.z>z0+radius||box.max.z<z0-radius))continue;
            const xyz=g.attributes.position.array,ix=g.index.array;
            const start=g.drawRange.start,count=Math.min(g.drawRange.count,ix.length-start);
            const stride=3*Math.max(1,Math.floor(count/240));
            for(let j=start;j<start+count;j+=stride){
              const k=3*ix[j],x=xyz[k],y=xyz[k+1],z=xyz[k+2];
              if(Math.abs(x-x0)>radius||Math.abs(z-z0)>radius)continue;
              readings.push([x,z,y+f.landforms.draw.sample(x,y,z)]);
            }
          }
          return readings.filter((_,i)=>i%Math.max(1,Math.ceil(readings.length/768))===0);
        };
      });
      if(part==="mountain")await look([76,14,0],235,.42);
      if(part==="wear")await look([0,8,10],26,.64);
      if(part==="rocks")await look([0,6,0],38,.2);
      await settle();
      await shot(enabled?"on":"off");
      return ev(()=>window.__nswpTest.drawn?.()?.calls);
    };
    const offDraws=await frameView(false), onDraws=await frameView(true);
    const report={part,device,offDraws,onDraws,source:"scripted Forge contacts, rendered frames, CPU displacement vs finished mesh at probes"};
    if(part==="rocks")await stones(ev,shot,report,look);
    else {
      const peak=part==="mountain";
      await ev(peak=>{
        const f=window.__forge.theForge();
        if(peak){
          f.useForm("mountain");f.radiusM=55;f.note();
          f.brush.position.copy(window.point(16,0));f.brush.visible=true;
        }else f.landforms.wear();
      },peak);
      await page.waitForTimeout(300);
      // Exercise cancellation before a real release. No world or history changes.
      assert.ok(await ev(peak=>{
        const f=window.__forge.theForge(), was=JSON.stringify(f.recipe());
        if(!f.begin(peak?window.point(16,0):window.point(0,6),"mouse"))throw Error(f.refused.why);
        f.cancel();
        return !f.landforms.live && JSON.stringify(f.recipe())===was;
      },peak));
      report.firstMs=await ev(async ({peak,xr})=>{
        const f=window.__forge.theForge(), at=peak?window.point(16,0):window.point(0,6);
        const start=performance.now();
        if(!f.begin(at,"mouse"))throw Error(f.refused.why);
        if(peak&&xr)f.landforms.hand(1);
        let end=await window.frame();
        while(!peak && !f.landforms.costs.storms){
          if(end-start>4000)throw Error("No Wear away preview in four seconds");
          end=await window.frame();
        }
        return end-start;
      },{peak,xr});
      if(peak){
        await shot("lift-1");
        const lift=steps=>ev(async ({steps,xr})=>{
          const f=window.__forge.theForge(), peak=f.landforms.peak;
          let worst=0, last=await window.frame();
          for(const step of steps){
            if(xr)f.landforms.hand(1+step*.05*55*f.group.scale.x);
            else {
              const height=peak.stroke.profile.height;
              f.renderer.domElement.dispatchEvent(new WheelEvent("wheel",{deltaY:-step*120,bubbles:true,cancelable:true}));
              if(peak.stroke.profile.height===height)throw Error("Wheel did not lift");
            }
            const now=await window.frame();
            worst=Math.max(worst,now-last);
            last=now;
          }
          return worst;
        },{steps,xr});
        report.longestLiftMs=await lift(xr?[1,2,3,4]:[1,1,1,1]);
        await shot("lift-2");
        report.longestLiftMs=Math.max(report.longestLiftMs,await lift(xr?[5,6,7,8]:[1,1,1,1]));
        await shot("lift-3");
        await lift(xr?[7,6,5,4]:[-1,-1,-1,-1]);
      }
      report.longestDragMs=await ev(async peak=>{
        const f=window.__forge.theForge();
        let worst=0,last=await window.frame();
        for(let i=1;i<=12;i++){
          f.extend(peak?window.point(16+i*10,-18*(1-Math.abs(i/6-1))):window.point(0,6+i*.75));
          const now=await window.frame();
          worst=Math.max(worst,now-last); last=now;
        }
        return worst;
      },peak);
      if(!peak)await page.waitForFunction(()=>{
        const l=window.__forge.theForge().landforms;
        return !l.storm && !l.waiting;
      });
      await shot("held");
      report.heldDraws=await ev(()=>window.__nswpTest.drawn?.()?.calls);
      Object.assign(report,await ev(async peak=>{
        const f=window.__forge.theForge(), n=f.strokes;
        const points=peak?[...window.probes(16,0,55),...window.probes(76,-18,55),...window.probes(136,0,55)]:window.probes(0,10,6);
        const start=performance.now();
        await f.end();
        const finishMs=await window.frame()-start;
        if(f.strokes!==n+1)throw Error(f.refused.why||"No stroke");
        const diff=points.map(([x,z,y])=>Math.abs(window.point(x,z).y-y)*100);
        if(!diff.length||!diff.every(Number.isFinite))throw Error("Missing surface");
        const counts=window.__nswpTest.drawn?.();
        return {finishMs,probes:diff.length,maxCm:Math.max(...diff),meanCm:diff.reduce((a,b)=>a+b)/diff.length,
          finishedDraws:counts?.calls,
          bytes:JSON.stringify(f.recipe().edits.at(-1)).length,...f.landforms.costs};
      },peak));
      await shot("released");
      if(peak){
        await look([63,13,18],135,.13,-.6); await shot("foot");
        await look([76,14,0],260,.25,.15); await shot("valley");
      }
      assert.deepEqual(await ev(async ()=>{const f=window.__forge.theForge();await f.undo();return f.recipe().edits;}),fixture.edits);
    }
    report.terrainSamplers=await ev(()=>window.terrainSamplers());
    report.errors=errors;
    report.elapsedMs=Date.now()-started;
    writeFileSync(name("measurements")+".json",JSON.stringify(report,null,2)+"\n");
    console.log(report);
    assert.deepEqual(errors,[]);
    assert.ok(report.terrainSamplers.length && Math.max(...report.terrainSamplers)<=16,"Ground sampler count");
  } finally { await browser.close(); }
}

if(process.argv[2]!=="--measure"){
  const [dist,out,device,part]=process.argv.slice(2);
  assert.ok(dist && out && ["desk","headset"].includes(device),"Give <dist> <out> desk|headset [mountain|wear|rocks]");
  mkdirSync(out,{recursive:true});
  for(const which of part?[part]:["mountain","wear","rocks"]){
    assert.ok(["mountain","wear","rocks"].includes(which));
    const timer=setTimeout(()=>{console.error(which+" exceeded 59 s");process.exit(2);},59000);
    try {await trial(resolve(dist),resolve(out),device,which);} finally {clearTimeout(timer);}
  }
}

async function stones(ev,shot,report,look) {
  await ev(async ()=>{
    const f=window.__forge.theForge(), rocks=f.landforms.rocks;
    rocks.open();
    window.place=async (r,x,z,group=false)=>{
      rocks.hold(r,group);
      if(!f.begin(window.point(x,z),"mouse"))throw Error("Rock press refused");
      if(group)for(let i=1;i<=5;i++)f.extend(window.point(x+3*i,z));
      await f.end();
    };
    window.rockPose=(op,value)=>{
      f.syncHandles();
      const s=f.handles.source;
      if(!s)throw Error("No handles");
      s.preview(op,value);s.commit(op,value);
    };
    window.rockMesh=()=>f.group.getObjectByName("forge-chosen-rocks");
    window.rockVertices=()=>{
      const {position,specimenPosition}=window.rockMesh().geometry.attributes;
      return {local:Array.from(specimenPosition.array),xyz:Array.from(position.array)};
    };
    window.sameStone=(a,b,r)=>{
      const cs=Math.cos(r.yaw*Math.PI/180),sn=Math.sin(r.yaw*Math.PI/180);
      const n=b.local.length-a.local.length;
      const different=a.local.filter((x,i)=>x!==b.local[n+i]).length;
      let maxCm=0;
      for(let i=n;i<b.xyz.length;i+=3){
        const x=b.local[i],z=b.local[i+2];
        const dx=b.xyz[i]-(r.x+r.radius*(x*cs+z*sn))/1000;
        const dz=b.xyz[i+2]-(r.z+r.radius*(z*cs-x*sn))/1000;
        const dy=b.xyz[i+1]-(4000+r.radius*b.local[i+1])/1000;
        maxCm=Math.max(maxCm,100*Math.hypot(dx,dy,dz));
      }
      return {vertices:a.local.length/3,different,maxCm};
    };
    for(let i=0;i<6;i++)await window.place(rocks.choice(i),i*5-12.5,0);
    if(rocks.state.list.length!==6)throw Error("Incomplete palette");
    rocks.state={...rocks.state,selected:-1};
    f.syncHandles();
  });
  await look([0,6,0],31.5,.14);
  await shot("six");
  await ev(()=>{
    const m=window.rockMesh();
    window.stoneFinish=m.material;
    m.material=new m.material.constructor({color:0x999999,flatShading:true});
  });
  await shot("grey-30m");
  await ev(()=>{
    const m=window.rockMesh();
    m.material.dispose(); m.material=window.stoneFinish;
    window.beforeRock=window.rockVertices();
    const rocks=window.__forge.theForge().landforms.rocks;
    rocks.state={...rocks.state,selected:5};
  });
  await look([12.5,5.4,1.5],9,.4);
  await shot("before");
  Object.assign(report,await ev(()=>{
    const f=window.__forge.theForge(),rocks=f.landforms.rocks;
    window.rockPose("z",2800);
    window.rockPose("turn",65);
    window.rockPose("size",1.3);
    const b=window.rockVertices(),r=rocks.selected;
    if(r.yaw!==65||r.z!==2800||r.radius!==1885)throw Error("Pose unchanged");
    const n=rocks.shape(r).xyz.length;
    const result=window.sameStone({local:window.beforeRock.local.slice(-n)},b,r);
    const neighbours=b.xyz.slice(0,-n).every((x,i)=>x===window.beforeRock.xyz[i]);
    return {result,neighbours,triangles:rocks.pieces.triangles};
  }));
  assert.equal(report.result.different,0);
  assert.ok(report.neighbours && report.result.maxCm<.001);
  await shot("turned");
  Object.assign(report,await ev(async ()=>{
    const f=window.__forge.theForge(),rocks=f.landforms.rocks,r=rocks.selected;
    await window.place(r,7,3);
    const copy=window.sameStone({local:window.beforeRock.local.slice(-rocks.shape(r).xyz.length)},window.rockVertices(),rocks.selected);
    await window.place(r,-9,6,true);
    const seeds=rocks.state.list.slice(7).map(p=>p.seed);
    return {copy,seeds};
  }));
  assert.ok(report.copy.different===0 && report.seeds.length>1 && new Set(report.seeds).size===report.seeds.length);
  await look([0,6,3],34,.59);await shot("group");
  assert.equal(await ev(async ()=>{
    const f=window.__forge.theForge();
    await f.undo();
    if(f.landforms.rocks.state.list.length!==7)return false;
    for(let i=0;i<4;i++)await f.undo();
    return f.strokes===0 && window.rockVertices().xyz.every((x,i)=>x===window.beforeRock.xyz[i]);
  }),true);
}
