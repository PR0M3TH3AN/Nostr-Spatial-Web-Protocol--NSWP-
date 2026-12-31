// node trials/forge-x10-seen.mjs <dist> <out> headset <spot …>
// One page per spot. Never use these diagnostic frames to estimate Quest time.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync, statSync } from "node:fs";
import { join, resolve, relative } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";
import { counters } from "./forge-x10-count.mjs";
import { install } from "./forge-x10-probe.mjs";

// Exercise the very same GPU probe on a 64² target before trusting the large pictures.
async function calibration(){
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=64;
  const g=canvas.getContext("webgl2",{antialias:false}), probe=window.x10Probe(g);
  const p=g.createProgram();
  for(const [type,code] of [
    [g.VERTEX_SHADER,`uniform vec4 box; uniform float z;
      void main(){
        vec2 v=vec2((gl_VertexID==1||gl_VertexID==2||gl_VertexID==4)?1.:0.,
                    (gl_VertexID==2||gl_VertexID==4||gl_VertexID==5)?1.:0.);
        float row=float(gl_InstanceID);
        gl_Position=vec4((box.xy+v*box.zw)/32.-1.+vec2(box.y<32.?3.*row:0.,0.),box.y<32.?z:z*(1.-2.*row),1.);
      }`],
    [g.FRAGMENT_SHADER,`out vec4 color;uniform int cut;
      void main(){
        if(cut==1&&mod(floor(gl_FragCoord.x),4.)>=2.)discard;
        color=vec4(1.,1.,1.,cut==2?.4:1.);
      }`]
  ]){
    const s=g.createShader(type);
    g.shaderSource(s,"#version 300 es\nprecision highp float;\n"+code);
    g.compileShader(s);
    if(!g.getShaderParameter(s,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(s));
    g.attachShader(p,s);
  }
  g.linkProgram(p);
  if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error(g.getProgramInfoLog(p));
  g.useProgram(p);g.enable(g.DEPTH_TEST);g.clear(g.DEPTH_BUFFER_BIT);
  probe.arm();
  function box(name,x,y,w,z,cut=0,instances=1){
    g.uniform4f(g.getUniformLocation(p,"box"),x,y,w,16);
    g.uniform1f(g.getUniformLocation(p,"z"),z);
    g.uniform1i(g.getUniformLocation(p,"cut"),cut);
    if(cut===2)g.enable(g.BLEND);else g.disable(g.BLEND);
    probe.scope({name,object:name,part:name,width:64,height:64,pass:"eyes"},
      ()=>g.drawArraysInstanced(g.TRIANGLES,0,6,instances));
  }
  box("wall",0,0,24,0); box("hidden",0,0,16,.5); box("half",16,0,16,.5);
  box("leaf",32,0,16,0,1); box("behind",0,16,16,.5); box("glass",0,16,16,0,2);
  box("instances",16,16,16,0,0,3);
  // Two overlapping instances in a single draw. Same visible area,
  // twice as many depth successes when the far instance comes first.
  box("far-first",0,32,16,.5,0,2); box("near-first",16,32,16,-.5,0,2);
  const result=probe.finish(), queries=await probe.verify();
  const got=result.draws.map(d=>[d.triangles,d.inView,d.cover,d.seen]);
  const expected=[[2,2,384,384],[2,2,256,0],[2,2,256,128],[2,2,128,128],[2,2,256,256],[2,2,256,256],[6,2,256,256],[4,4,256,256],[4,4,256,256]];
  if(!queries||JSON.stringify(got)!==JSON.stringify(expected))throw Error("Calibration failed "+JSON.stringify(got));
  if(result.draws.some((d,i)=>d.passed!==(d.name==="far-first"?512:expected[i][3])))throw Error("Unexpected passing samples");
  return {queries,got};
}

async function capture(id){
  const f=window.__forge.theForge(), r=f.renderer, t=f.group.userData.x10Tour, host=t.host;
  const spot=t.spots.find(s=>s.id===id);
  if(!spot)throw Error("No spot "+id);
  const gl=r.getContext(), probe=window.x10Probe(gl), session=r.xr.getSession();
  const tick=()=>new Promise(done=>session.requestAnimationFrame(done));
  host.begin();
  if(window.outsideBaseline)f.roomView.fromOutside=false;
  if(window.wallsBaseline)f.roomView.wallsOnce=false;
  await host.move(spot);
  // Only the tour's pose lock. Release the test's budget override.
  f.frameBudget.release();
  let calm=0;
  for(let i=0;i<240&&calm<12;i++){
    await tick();
    const plants=f.blockout.planting;
    calm=!f.roomView.preparing&&f.ready&&!f.settling&&!plants.cards.taking&&!plants.generated.taking?calm+1:0;
  }
  if(calm<12)throw Error("World did not settle at "+id);
  const layer=r.xr.getBaseLayer(), eyes=r.xr.getCamera().cameras;
  const views=eyes.map(c=>c.viewport.toArray());
  const width=layer.framebufferWidth||layer.textureWidth||Math.max(...views.map(v=>v[0]+v[2]));
  const height=layer.framebufferHeight||layer.textureHeight||Math.max(...views.map(v=>v[1]+v[3]));
  const assets=new Map(f.recipe().studio.models.map(a=>[a.hash,a.model.parts[0]?.name]));
  const texture=t=>t&&r.properties.get(t).__webglTexture;
  const raw=r.renderBufferDirect, b=f.blockout;
  r.renderBufferDirect=function(c,scene,g,m,o,...args){
    const eye=eyes.indexOf(c), main=eye!==-1, target=main?null:r.getRenderTarget();
    const cube=!!target?.isWebGLCubeRenderTarget, face=cube?r.getActiveCubeFace():0;
    const mip=target?r.getActiveMipmapLevel():0;
    const w=target?Math.max(1,target.width>>mip):width,h=target?Math.max(1,target.height>>mip):height;
    const title=target?.texture?.name||"";
    const pass=main?"eyes":(title||"side")+" #"+(target?probe.identify(target):0)+"/"+face+"/"+mip;
    const names=[];
    for(let p=o;p&&p!==f.group&&p!==scene;p=p.parent)if(p.name)names.push(p.name);
    const hash=o.name?.match(/^forge-(?:object|shade)-(.+)$/)?.[1], asset=assets.get(hash);
    if(asset)names.unshift(asset);
    if(m.name)names.push(m.name);
    const name=names.join(" / ")||[o.type,g.type,m.type,"#"+o.id].join(" ");
    const root=o.wallSource??o;
    const source=root===b.boxes||root===b.near?.mesh||b.roofs?.meshes?.includes(root)?"Walls and floors":
      /^(Pipe|Valve)\b/.test(asset)?"Fittings and pipes":window.x10Counts.part(name,o.userData?.low);
    const part=main?source:/water mirror/i.test(title)?"Water mirror":
      m.isMeshDepthMaterial||m.isMeshDistanceMaterial||m.colorWrite===false||target===b.sun?.shadow?.map?"Shadows":
      w===256&&h===128?"Cloud picture":cube?"Cube picture":w===128&&h===128?"Ripple picture":title||"Side "+w+"×"+h;
    // The instance matrix at slot zero is a representative position for a batch.
    let center=(o.boundingSphere||g.boundingSphere)?.center?.clone();
    if(!center)center=o.position.clone().set(0,0,0);
    if(o.isInstancedMesh&&o.count){
      const a=o.matrixWorld.clone();
      o.getMatrixAt(0,a);
      center.setFromMatrixPosition(a);
    }
    const at=center.applyMatrix4(o.matrixWorld).applyMatrix4(f.group.matrixWorld.clone().invert()).toArray().map(n=>+n.toFixed(2));
    const depthTexture=texture(target?.depthTexture);
    const writes=[texture(target?.texture),depthTexture].filter(Boolean).map(probe.identify);
    const meta={width:w,height:h,eye,pass,part,source,name,object:o.id,at,geometry:g,transparent:m.transparent,
      fb:gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING),cube,face,depthTexture,writes,byteColor:target?.texture?.type===1009};
    return probe.scope(meta,()=>raw.call(this,c,scene,g,m,o,...args));
  };
  // Keep the last actual draw of each side target. Stationary water can skip every other frame.
  for(let i=0;i<2;i++){await tick();probe.finish();}
  const mirror=f.surroundings?.plane;
  if(mirror?.count&&!mirror.reused){await tick();probe.finish();}
  probe.arm();
  await tick();
  r.renderBufferDirect=raw;
  window.__off=true;
  const {image,...result}=probe.finish();
  result.queries=await probe.verify();
  result.spot=id;
  result.views=views;
  result.eye=f.localEye.toArray();
  result.room={...f.roomView.stats};
  result.mirror=mirror?.status;
  if(![0,1].every(i=>result.draws.some(d=>d.eye===i)))throw Error("Missing eye");
  if(Math.hypot(result.eye[0]-spot.x,result.eye[2]-spot.z)>.25)throw Error("Wrong spot");
  const canvas=document.createElement("canvas");
  canvas.width=image.width;canvas.height=image.height;
  canvas.getContext("2d").putImageData(new ImageData(image.pixels,image.width,image.height),0,0);
  return {result,png:canvas.toDataURL("image/png").split(",")[1]};
}

function fingerprint(dir){
  const digest=createHash("sha256");
  for(const name of readdirSync(dir,{recursive:true}).sort()){
    const file=join(dir,name);
    if(statSync(file).isFile())digest.update(name+"\0").update(readFileSync(file));
  }
  return digest.digest("hex");
}
function table(result){
  const lines=["Part | Draws | Triangles | In view | Covered | Fragments | Passed | Color passed | Seen | Excess / seen | Empty"];
  for(const r of result.table)lines.push([r.part,r.draws,r.triangles,r.inView,r.cover,r.fragments,r.passed,r.shaded,r.seen,
    r.overdraw?.toFixed(2)??"—",r.draws?(100*r.noPixelShare).toFixed(1)+"%":"—"].join(" | "));
  lines.push("","Most triangles with neither eye seeing a pixel");
  for(const o of result.worst)lines.push(o.triangles+"  "+o.name+" #"+o.object+" at "+o.at.join(", "));
  for(const s of result.sides){
    lines.push("",s.pass+"  "+s.part+"  "+(s.waste??"no waste proved")+"  same="+s.same+"  consumers="+s.consumers.length);
    for(const o of s.worst)lines.push(o.triangles+"  "+o.name+" #"+o.object+" at "+o.at.join(", "));
  }
  return lines.join("\n")+"\n";
}
const [folder,to,mode,...spots]=process.argv.slice(2);
if(!folder||!to||mode!=="headset"||!spots.length||spots.some(id=>!/^[a-z]+$/.test(id)))
  throw Error("Expected <dist> <out> headset <spot …>");
const dist=resolve(folder), out=resolve(to);
if(!relative(dist,out).startsWith(".."))throw Error("Keep results outside dist");
mkdirSync(out,{recursive:true});
const before=fingerprint(dist);
const deadline=id=>setTimeout(()=>{console.error("78 s deadline",id);process.exit(1);},78000);
let timer=deadline(spots[0]), browser;
try {
  browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
  let checked;
  for(const id of spots){
    timer??=deadline(id);
    const ctx=await browser.newContext({serviceWorkers:"block",viewport:{width:1280,height:900},
      userAgent:"Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.0 Chrome/146.0.0.0 VR Safari/537.36"});
    try{
      await ctx.routeWebSocket(/^wss?:/,w=>w.close());
      await ctx.addInitScript({content:"window.outsideBaseline="+(process.env.OUTSIDE_BASELINE==="1")+";window.wallsBaseline="+(process.env.WALLS_BASELINE==="1")+";window.x10Counts=("+counters.toString()+")();("+install.toString()+")(window.x10Counts);"});
      await headset(ctx);
      await serveForge(ctx,dist);
      const page=await ctx.newPage(), errors=[];
      page.setDefaultTimeout(60000);
      page.on("pageerror",e=>errors.push(e.message));
      page.on("console",m=>{if(m.type()==="error"||/GL_INVALID|CONTEXT_LOST|shader error/i.test(m.text()))errors.push((m.text()+" "+m.location().url).slice(0,350));});
      if(!checked){
        await page.goto("about:blank");
        checked=await page.evaluate(calibration);
      }
      await page.goto(origin+(existsSync(join(dist,"x10/index.html"))?"/x10/?costs=short":"/?tour=guard&costs=short"));
      await page.waitForFunction(()=>window.__nswpTest?.state["forge-ready"]&&!!window.__forge.theForge().group.userData.x10Tour);
      await page.evaluate(()=>{window.__xr.position.set(0,1.6,0);window.__nswpTest.controls.run("vr");});
      await page.waitForFunction(()=>{
        const f=window.__forge.theForge();
        return window.__nswpTest.state.xr==="presenting"&&f.ready&&f.group.visible&&!f.transitioning&&
          !f.kit.crossingActive?.()&&f.blockout.coatings.shade.rooms.place.ready&&!f.group.userData.x10Tour.host.busy();
      });
      const {result,png}=await page.evaluate(capture,id);
      result.calibration=checked;
      result.errors=errors;
      result.build=before;
      result.notes=[
        "Counts for these two simulated eye views. No Quest timing inference. Single sample, no compositor, MSAA edge or real headset pose.",
        "In view means clip intersection after vertex work, before face culling, discard or subpixel loss. Coverage sums distinct pixels per draw. Fragments saturate at 255 per pixel per draw.",
        "Passed counts depth successes at submission, including within a draw. Color passed excludes depth-only draws. No claim of actual shader invocations.",
        "Seen means final opaque ID or transparent coverage passing opaque depth and blend-neutral checks. Transparency never occludes. Excess is fragments minus seen, not measured shader executions.",
        "Side seen is local to that target. Active sampler bindings are possible consumers. Same compares consecutive available base images, null if unavailable.",
        "Locations are model meters, first instance for batches. Red marks excess layers in the eye image."
      ];
      const base=join(out,"seen-"+id), text=table(result);
      writeFileSync(base+".png",Buffer.from(png,"base64"));
      writeFileSync(base+".txt",text);
      writeFileSync(base+".json",JSON.stringify(result,null,2));
      console.log(id,text);
      if(errors.length)throw Error(errors.join("\n"));
    }finally{await ctx.close();}
    clearTimeout(timer);timer=null;
  }
}finally{
  clearTimeout(timer);
  await browser?.close();
  if(fingerprint(dist)!==before)throw Error("Forge distribution changed during trial");
}
