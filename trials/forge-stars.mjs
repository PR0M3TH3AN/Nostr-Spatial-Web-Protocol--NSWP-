// node trials/forge-stars.mjs <dist> <out> desk|headset
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";
import { oldAtlas, oldDome } from "./forge-stars-reference.mjs";

const [folder, output, device] = process.argv.slice(2);
assert.ok(folder && output && ["desk","headset"].includes(device),"Supply dist, out and desk or headset");
const xr=device==="headset", out=resolve(output,device), started=Date.now();
mkdirSync(out,{recursive:true});
const file=name=>join(out,name+".png");
const errors=[], report={device,errors,pairs:[],turns:[]};
const timeout=setTimeout(()=>{console.error("Star trial exceeded 190 seconds");process.exit(2);},190000);
timeout.unref();
const browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
try {
  const ctx=await browser.newContext({serviceWorkers:"block",viewport:{width:xr?1920:1600,height:1000},deviceScaleFactor:1});
  await ctx.routeWebSocket(/^wss?:\/\//,ws=>ws.close());
  if(xr)await headset(ctx);
  await serveForge(ctx,resolve(folder));
  const page=await ctx.newPage();
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{
    if(m.type()==="error"||/THREE\.WebGLProgram|shader error|GL_INVALID|too many active/i.test(m.text()))
      errors.push(m.text().slice(0,1400));
  });
  const press=async id=>assert.ok(await page.evaluate(id=>window.__nswpTest.controls.run(id),id),id);
  await page.goto(origin+"/?recipe=/pump-house.json",{timeout:20000});
  await page.waitForFunction(()=>{
    const f=window.__forge?.theForge?.();
    return window.__nswpTest?.state?.["forge-ready"]&&f?.ready&&f.root&&!f.switching&&!f.transitioning;
  });
  if(xr){
    await page.evaluate(()=>window.__xr.position.set(0,1.6,0));
    if(!await page.evaluate(()=>window.__nswpTest.state.xr==="presenting"))await press("vr");
    await page.waitForFunction(()=>window.__forge.theForge().inXR);
  }
  await press(xr?"arm-explore":"fg-explore");
  await page.waitForFunction(()=>{
    const f=window.__forge.theForge();
    return f.ready&&f.exploring&&!f.view.active&&!f.transitioning;
  });
  const source=oldDome(await page.evaluate(()=>window.__forge.theForge().kit.scene.getObjectByName("forge-daylight").material.fragmentShader));
  report.setup=await page.evaluate(({pixels,source})=>{
    const f=window.__forge.theForge(), b=f.blockout, a=b.atmosphere, r=f.renderer;
    const dome=f.kit.scene.getObjectByName("forge-daylight"), sharp=dome.material;
    window.__nswpTest.teleport(0,9);
    window.__forge.freezeBudget?.(true);
    f.testClock?.gpu?.stop();
    a.resetSkyPreview?.();
    const root=f.root;
    // Use the regular visit's sky and material. Hide the ground only to see
    // the lower airless hemisphere. No edits to the world or its history.
    function sky(space){
      f.group.visible=!space;
      a.apply({...b.state,climate:undefined,atmosphere:{...b.state.atmosphere,space,
        minutes:space?660:0,body:"None",stars:70,clouds:0,speed:0,haze:0}},b.water.sky,b.water.sunlight);
    }
    sky(false);
    const u=sharp.uniforms, current=u.starAtlas.value;
    if(!current?.isCubeTexture||current.generateMipmaps||!(u.starPower.value>0))throw Error("Sharp sky not active");
    const noise=u.skyNoise.value;
    const map=new noise.constructor(Uint8Array.from(atob(pixels),c=>c.charCodeAt(0)),1024,1024,1028); // THREE.RedFormat
    map.minFilter=noise.minFilter;
    map.magFilter=noise.magFilter;
    map.generateMipmaps=true;
    map.needsUpdate=true;
    const old=new sharp.constructor({uniforms:{...u,starAtlas:{value:map}},vertexShader:sharp.vertexShader,
      fragmentShader:source,side:sharp.side,depthWrite:sharp.depthWrite,defines:{...sharp.defines}});
    const gl=r.getContext(), ext=gl.getExtension("EXT_disjoint_timer_query_webgl2");
    const before=dome.onBeforeRender,after=dome.onAfterRender;
    const samples=[],queries=[],programs={};
    let active, timing, draws=0;
    const mainView=camera=>f.inXR?r.xr.getCamera().cameras.includes(camera):camera===f.camera;
    dome.onBeforeRender=function(...args){
      before.apply(this,args);
      if(!timing||!mainView(args[2]))return;
      const q=ext&&!gl.getQuery(ext.TIME_ELAPSED_EXT,gl.CURRENT_QUERY)?gl.createQuery():null;
      if(q)gl.beginQuery(ext.TIME_ELAPSED_EXT,q);
      active={q,block:timing,label:this.material===sharp?"B":"A",start:performance.now()};
    };
    dome.onAfterRender=function(...args){
      if(!mainView(args[2]))return after.apply(this,args);
      if(active){
        const {q,label,block,start}=active;
        const sample={label,block,submitMs:performance.now()-start};
        if(q){gl.endQuery(ext.TIME_ELAPSED_EXT);queries.push({q,sample});}
        samples.push(sample);
        active=undefined;
      }
      const key=this.material===sharp?"B":"A";
      if(!programs[key]){
        const program=gl.getParameter(gl.CURRENT_PROGRAM);
        const n=gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS);
        // Conservative combined count, including vertex matrices.
        let vectors=0,textures=0;
        for(let i=0;i<n;i++){
          const {size,type}=gl.getActiveUniform(program,i);
          if(type===gl.SAMPLER_2D||type===gl.SAMPLER_CUBE)textures+=size;
          else vectors+=size*(type===gl.FLOAT_MAT4?4:type===gl.FLOAT_MAT3?3:type===gl.FLOAT_MAT2?2:1);
        }
        programs[key]={textures,vectors};
      }
      draws++;
      after.apply(this,args);
    };
    window.stars={
      pose(pitch,space,label){
        sky(space);
        dome.material=label==="A"?old:sharp;
        window.__nswpTest.face(0,pitch);
        if(window.__xr){
          const half=pitch*Math.PI/360;
          window.__xr.quaternion.set(Math.sin(half),0,0,Math.cos(half));
        }
        return draws;
      },
      get draws(){return draws;},
      begin(block){timing=block;return draws;},
      stop(){timing=undefined;},
      done(){
        const disjoint=!!ext&&gl.getParameter(ext.GPU_DISJOINT_EXT);
        for(const {q,sample} of queries){
          if(!disjoint&&gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE))
            sample.gpuMs=gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6;
          gl.deleteQuery(q);
        }
        return {disjoint,samples,programs};
      },
      check(){
        const views=f.inXR?r.xr.getCamera().cameras:[f.camera];
        return {eyes:views.length,draws,space:u.airless.value,power:u.starPower.value,
          position:f.localEye.toArray(),views:views.map(c=>c.matrixWorld.toArray()),
          pixelsPerRadian:views[0].projectionMatrix.elements[5]*(views[0].viewport?.w??gl.drawingBufferHeight)*.5,
          width:gl.drawingBufferWidth,height:gl.drawingBufferHeight};
      },
      finish(){
        dome.material=sharp;dome.onBeforeRender=before;dome.onAfterRender=after;
        old.dispose();map.dispose();f.group.visible=true;
        a.apply(b.state,b.water.sky,b.water.sunlight);
        return root===f.root;
      }
    };
    return {gpuTimer:!!ext,atlasBytes:current.images.reduce((n,t)=>n+t.image.data.byteLength,0),
      limits:[gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS),gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_VECTORS)]};
  },{pixels:Buffer.from(oldAtlas()).toString("base64"),source});

  await page.waitForTimeout(550);
  const wait=async (n,frames=3)=>page.waitForFunction(goal=>window.stars.draws>=goal,n+frames*(xr?2:1),{timeout:13000});
  const pose=async(pitch,space,label="B")=>{
    await wait(await page.evaluate(args=>window.stars.pose(...args),[pitch,space,label]));
    const shot=await page.evaluate(()=>window.stars.check());
    assert.equal(shot.eyes,xr?2:1);
    assert.ok(shot.power>0&&shot.space===space);
    return shot;
  };
  const shot=name=>page.screenshot({path:file(name),timeout:10000});
  for(const [name,pitch,space] of [["up",57,false],["horizon",0,false],["zenith",90,true],["nadir",-90,true]]){
    const left=await pose(pitch,space,"A"), a=await shot(name+"-old");
    const right=await pose(pitch,space,"B"), b=await shot(name+"-new");
    assert.deepEqual([left.width,left.height],[right.width,right.height]);
    assert.ok(left.views.every((eye,i)=>eye.every((x,j)=>Math.abs(x-right.views[i][j])<.0001)),
      "Camera moved during "+name+" comparison");
    const {png,changed}=await page.evaluate(async shots=>{
      const images=await Promise.all(shots.map(s=>createImageBitmap(new Blob(
        [Uint8Array.from(atob(s),c=>c.charCodeAt(0))],{type:"image/png"}))));
      const canvas=document.createElement("canvas"), n=512;
      canvas.width=n*2;canvas.height=n;
      const g=canvas.getContext("2d",{willReadFrequently:true});
      images.forEach((im,i)=>{
        const x=Math.round(im.width*(window.__xr ? .25 : .5)-n/2), y=Math.round(im.height/2-n/2);
        g.drawImage(im,x,y,n,n,n*i,0,n,n);im.close();
      });
      const l=g.getImageData(0,0,n,n).data,r=g.getImageData(n,0,n,n).data;
      let changed=0;
      for(let i=0;i<l.length;i+=4)if(Math.abs(l[i+1]-r[i+1])>8)changed++;
      return {png:canvas.toDataURL().split(",")[1],changed};
    },[a,b].map(im=>im.toString("base64")));
    writeFileSync(file(name+"-old-new-1x"),Buffer.from(png,"base64"));
    report.pairs.push({name,left,right,changed});
    if(name!=="horizon"&&changed<50)errors.push("No visible change in "+name);
  }
  const start=await pose(55,false);
  for(let i=0;i<20;i++){
    const pitch=55+i*.1*180/(Math.PI*start.pixelsPerRadian);
    const view=await pose(pitch,false);
    await shot("turn-"+String(i).padStart(2,"0"));
    report.turns.push({pitch,...view});
  }

  // Both programs and textures are warm. Time only dome submissions, one
  // query per eye. No screenshots or readback within these four blocks.
  for(const [i,label] of [..."ABBA"].entries()){
    await pose(57,false,label);
    const first=await page.evaluate(i=>window.stars.begin(i),i+1);
    await wait(first,12);
    await page.evaluate(()=>window.stars.stop());
  }
  await page.waitForTimeout(450);
  const timing=report.timing=await page.evaluate(()=>window.stars.done());
  assert.ok(await page.evaluate(()=>window.stars.finish()),"World changed during preview");
  assert.deepEqual(timing.programs.A,timing.programs.B);
  assert.ok(timing.programs.B.textures<=16&&timing.programs.B.vectors<=224);
  const median=a=>a.length?a.sort((x,y)=>x-y)[Math.floor(a.length/2)]:null;
  timing.blocks=[1,2,3,4].map(block=>{
    const s=timing.samples.filter(v=>v.block===block);
    assert.ok(s.length>=12*(xr?2:1));
    const valid=s.map(v=>v.gpuMs).filter(t=>t>0);
    return {label:s[0].label,draws:s.length,valid:valid.length,submitMs:median(s.map(v=>v.submitMs)),
      gpuMs:valid.length>=12*(xr?2:1)?median(valid):null};
  });
  if(timing.blocks.every(b=>b.gpuMs)){
    const [a,b,c,d]=timing.blocks.map(t=>t.gpuMs);
    timing.ratio=(b+c)/(a+d);
    if(timing.ratio>1)errors.push("Sharp dome GPU time exceeds the old dome. Check the four blocks.");
  }else timing.unverified="No complete, non-disjoint GPU measurements. CPU submission time cannot establish GPU cost.";
  console.log(timing.blocks,timing.ratio??timing.unverified);
} finally {
  report.elapsed=Date.now()-started;
  writeFileSync(join(out,"results.json"),JSON.stringify(report,null,2));
  await browser.close();
}
assert.deepEqual(errors,[]);
