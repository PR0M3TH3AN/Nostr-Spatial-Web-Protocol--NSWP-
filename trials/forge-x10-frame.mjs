// node trials/forge-x10-frame.mjs <dist> <out> headset [spot …]
// Count actual WebGL commands, including nested renders that reset Three's counters.
// No readback or synchronous driver queries in the measured interval.
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";

function instrument() {
  const states = new WeakMap(), proto = WebGL2RenderingContext.prototype;
  const watch = (name, count) => {
    const original = proto[name];
    if (!original) return;
    proto[name] = function (...a) {
      const result = original.apply(this, a);
      let state = states.get(this);
      if (!state) states.set(this, state = monitor(this));
      count(state, a, result);
      return result;
    };
  };
  function monitor(gl) {
    const textures = new Map(), buffers = new Map(), depth = new Map(), fbs = new Map(), programs = new Set();
    const bound = new Map(), tex = new Map(), indices = new Map();
    const s = { gl, textures, buffers, depth, fbs, programs, bound, tex, indices, unit: gl.TEXTURE0,
      viewport: [0,0,gl.drawingBufferWidth,gl.drawingBufferHeight], label: "", id: 0 };
    const formats = new Map();
    for (const [bytes, names] of [
      [1, "R8 R8UI R8I R8_SNORM RED RED_INTEGER ALPHA LUMINANCE STENCIL_INDEX8"],
      [2, "R16F R16UI R16I RG8 RG8UI RG8I RG8_SNORM RG RG_INTEGER DEPTH_COMPONENT16 RGB565 RGB5_A1 RGBA4 LUMINANCE_ALPHA"],
      [3, "RGB8 SRGB8 RGB RGB8UI RGB8I RGB8_SNORM"],
      [4, "RGBA8 SRGB8_ALPHA8 RGBA RGBA8_SNORM RGBA8UI RGBA8I RGBA_INTEGER RGB10_A2 RGB10_A2UI R11F_G11F_B10F RGB9_E5 RG16F RG16UI RG16I R32F R32I R32UI DEPTH_COMPONENT24 DEPTH_COMPONENT32F DEPTH24_STENCIL8 DEPTH_STENCIL"],
      [6, "RGB16F RGB16I RGB16UI"], [8, "RGBA16F RGBA16I RGBA16UI RG32F RG32I RG32UI DEPTH32F_STENCIL8"],
      [12, "RGB32F RGB32UI RGB32I"], [16, "RGBA32F RGBA32I RGBA32UI"],
    ]) for (const k of names.split(" ")) if (gl[k] !== undefined) formats.set(gl[k], bytes);
    const cube = t => t >= gl.TEXTURE_CUBE_MAP_POSITIVE_X && t <= gl.TEXTURE_CUBE_MAP_NEGATIVE_Z;
    s.texture = t => tex.get(s.unit + "/" + (cube(t) ? gl.TEXTURE_CUBE_MAP : t));
    s.buffer = t => t === gl.ELEMENT_ARRAY_BUFFER ? indices.get(s.vao) : bound.get(t);
    s.store = (target, level, format, w, h, d, levels, compressed) => {
      const key = s.texture(target);
      if (!key) return;
      const t = textures.get(key) ?? { images: new Map(), kind: target === gl.TEXTURE_3D ? "volume" :
        target === gl.TEXTURE_2D_ARRAY ? "array" : cube(target) || target === gl.TEXTURE_CUBE_MAP ? "cube" : "texture" };
      textures.set(key,t);
      if (levels > 1) t.images.clear();
      for (let i = 0; i < levels; i++) {
        const bytes = compressed ?? w*h*d*(formats.get(format) ?? 4)*(target === gl.TEXTURE_CUBE_MAP ? 6 : 1);
        t.images.set(target + "/" + (i+level), { w,h,d,format,bytes,unknown: compressed == null && !formats.has(format) });
        w = Math.max(1,w>>1); h = Math.max(1,h>>1);
        if (target === gl.TEXTURE_3D) d = Math.max(1,d>>1);
      }
      if (s.frame) s.frame.storage++;
    };
    s.rb = (samples,format,w,h) => {
      depth.set(s.renderbuffer, { w,h,samples,format,bytes:w*h*samples*(formats.get(format) ?? 4),unknown:!formats.has(format) });
      if (s.frame) s.frame.storage++;
    };
    s.upload = (kind,bytes,key) => {
      if (!s.frame) return;
      const u = s.frame[kind];
      u.count++; u.bytes += bytes;
      const label = key + "/" + bytes;
      u.bySize[label] = (u.bySize[label] ?? 0) + 1;
    };
    s.memory = () => {
      const bytes = { texture:0, cube:0, volume:0, array:0, target:0, renderbuffer:0, vertex:0, index:0, otherBuffer:0 };
      const inventory = {};
      function add(kind, {w,h,d=1,samples=1,bytes:n,format,unknown}) {
        bytes[kind] += n;
        const key = [kind,w,h,d,samples,format,unknown?"estimate":"known"].join("/");
        const item = inventory[key] ??= { count:0, bytes:0 };
        item.count++; item.bytes+=n;
      }
      for (const t of textures.values()) for (const image of t.images.values()) add(t.target?"target":t.kind,image);
      for (const r of depth.values()) add("renderbuffer",r);
      for (const {target,size} of buffers.values()) bytes[target===gl.ARRAY_BUFFER?"vertex":target===gl.ELEMENT_ARRAY_BUFFER?"index":"otherBuffer"]+=size;
      return { bytes, total:Object.values(bytes).reduce((a,b)=>a+b,0), inventory, programs:programs.size,
        textures:textures.size, buffers:buffers.size, framebuffers:fbs.size, renderbuffers:depth.size };
    };
    s.draw = (mode,count,instances) => {
      const f = s.frame;
      if (!f) return;
      const fb = fbs.get(s.fb);
      const pass = [s.pass ?? "other",fb?.id ?? (s.fb?"XR":"default"),s.viewport.join(","),s.eye ?? "-"].join("/");
      const p = f.passes[pass] ??= { draws:0,triangles:0,objects:{},samples:depth.get(fb?.rb)?.samples ?? (fb ? 1 : null) };
      const o = p.objects[s.label || "unlabelled"] ??= { draws:0,triangles:0 };
      const family=f.work[s.family??"other"]??={draws:0,uniforms:0};
      family.draws++;
      const triangles = (mode===gl.TRIANGLES ? Math.floor(count/3) : mode===gl.TRIANGLE_STRIP || mode===gl.TRIANGLE_FAN ? Math.max(0,count-2) : 0)*instances;
      for (const row of [f,p,o]) { row.draws++; row.triangles+=triangles; }
    };
    return s;
  }
  watch("activeTexture",(s,[v])=>s.unit=v);
  // Count driver calls after Three's value cache, including matrices and samplers.
  for(const name of Object.getOwnPropertyNames(proto)){
    if(!/^uniform(?:[1-4]|Matrix)/.test(name))continue;
    watch(name,s=>{
      if(!s.frame)return;
      const row=s.frame.work[s.family??"other"]??={draws:0,uniforms:0};
      row.uniforms++;
      s.frame.uniforms++;
    });
  }
  watch("bindTexture",(s,[t,v])=>s.tex.set(s.unit+"/"+t,v));
  watch("bindVertexArray",(s,[v])=>s.vao=v);
  watch("deleteVertexArray",(s,[v])=>s.indices.delete(v));
  watch("bindBuffer",(s,[t,v])=>t===s.gl.ELEMENT_ARRAY_BUFFER?s.indices.set(s.vao,v):s.bound.set(t,v));
  watch("bindRenderbuffer",(s,[,v])=>s.renderbuffer=v);
  watch("bindFramebuffer",(s,[t,v])=>{if(t!==s.gl.READ_FRAMEBUFFER)s.fb=v;});
  watch("viewport",(s,a)=>s.viewport=a);
  watch("createFramebuffer",(s,_,v)=>{s.fbs.set(v,{id:++s.id});if(s.frame)s.frame.targets++;});
  watch("createProgram",(s,_,v)=>{s.programs.add(v);if(s.frame)s.frame.programs++;});
  for (const [k,map] of Object.entries({Texture:"textures",Framebuffer:"fbs",Program:"programs",Buffer:"buffers",Renderbuffer:"depth"}))
    watch("delete"+k,(s,[v])=>s[map].delete(v));
  for (const name of ["createTexture","createRenderbuffer","createBuffer","createVertexArray","linkProgram","compileShader"])
    watch(name,s=>{if(s.frame)s.frame.builds[name]=(s.frame.builds[name]??0)+1;});
  watch("framebufferRenderbuffer",(s,[,,,v])=>{const fb=s.fbs.get(s.fb);if(fb&&v)fb.rb=v;});
  for (const [method,i] of [["framebufferTexture2D",3],["framebufferTextureLayer",2]])
    watch(method,(s,a)=>{const t=s.textures.get(a[i]);if(t)t.target=true;});
  watch("renderbufferStorage",(s,[,fmt,w,h])=>s.rb(1,fmt,w,h));
  watch("renderbufferStorageMultisample",(s,[,n,fmt,w,h])=>s.rb(Math.max(1,n),fmt,w,h));
  watch("texStorage2D",(s,[t,l,f,w,h])=>s.store(t,0,f,w,h,1,l));
  watch("texStorage3D",(s,[t,l,f,w,h,d])=>s.store(t,0,f,w,h,d,l));
  for (const dim of [2,3]) for (const sub of [false,true]) for (const compressed of [false,true]) {
    const method = (compressed?"compressedTex":"tex")+(sub?"Sub":"")+"Image"+dim+"D";
    watch(method,(s,a)=>{
      const [t,l] = a, base = sub ? 2+dim : 3, short = !compressed && dim===2 && a.length===(sub?7:6);
      const at = short ? a.length-1 : base+dim+(compressed ? 1 : sub ? 2 : 3);
      const src=a[at], w=short?src.width:a[base], h=short?src.height:a[base+1], d=dim===3?a[base+2]:1;
      const fmt=a[short?at-2:base+dim+Number(!sub)], type=a[at-1], gl=s.gl;
      const channels = [gl.RED,gl.RED_INTEGER,gl.ALPHA,gl.LUMINANCE,gl.DEPTH_COMPONENT].includes(fmt)?1:
        [gl.RG,gl.RG_INTEGER,gl.LUMINANCE_ALPHA].includes(fmt)?2:[gl.RGB,gl.RGB_INTEGER].includes(fmt)?3:4;
      const stride = [gl.BYTE,gl.UNSIGNED_BYTE].includes(type)?channels:[gl.SHORT,gl.UNSIGNED_SHORT,gl.HALF_FLOAT].includes(type)?2*channels:
        [gl.FLOAT,gl.INT,gl.UNSIGNED_INT].includes(type)?4*channels:[gl.UNSIGNED_SHORT_4_4_4_4,gl.UNSIGNED_SHORT_5_6_5,gl.UNSIGNED_SHORT_5_5_5_1].includes(type)?2:4;
      const bytes=compressed?(typeof src==="number"?src:a[at+2]||src.byteLength-(a[at+1]??0)):w*h*d*stride;
      if(!sub)s.store(t,l,a[2],w,h,d,1,compressed?bytes:undefined);
      if(src!=null)s.upload("textureUploads",bytes,method+"/"+[w,h,d].join("x"));
    });
  }
  for(const sub of [false,true])watch(sub?"bufferSubData":"bufferData",(s,a)=>{
    const at=sub?2:1, data=a[at], offset=3, unit=data.BYTES_PER_ELEMENT??1;
    const size=typeof data==="number"?data:a[offset+1]?a[offset+1]*unit:data.byteLength-(a[offset]??0)*unit;
    if(!sub){s.buffers.set(s.buffer(a[0]),{target:a[0],size});if(s.frame)s.frame.storage++;}
    if(typeof data!=="number")s.upload("bufferUploads",size,(sub?"sub":"full")+"/"+a[0]);
  });
  for(const name of ["drawArrays","drawElements","drawArraysInstanced","drawElementsInstanced"])
    watch(name,(s,a)=>s.draw(a[0],a[name.includes("Arrays")?2:1],name.endsWith("Instanced")?a.at(-1):1));
  for(const name of ["generateMipmap","blitFramebuffer","copyTexImage2D","copyTexSubImage2D","copyTexSubImage3D","readPixels","getBufferSubData","finish"])
    watch(name,s=>{if(s.frame)s.frame.operations[name]=(s.frame.operations[name]??0)+1;});
  window.frameMonitor = r => {
    const s=states.get(r.getContext()), direct=r.renderBufferDirect;
    if (!s) throw Error("Renderer GL context missing");
    r.renderBufferDirect=function(camera,scene,g,m,o,...args){
      if(!s.frame)return direct.call(this,camera,scene,g,m,o,...args);
      const target=r.getRenderTarget(), eyes=r.xr.getCamera().cameras;
      s.eye=eyes.indexOf(camera);
      s.pass=s.eye>=0?"eye":m.isMeshDepthMaterial||m.isMeshDistanceMaterial?"shadow":
        target?[target.texture.name||"offscreen",target.width+"x"+target.height,target.isWebGLCubeRenderTarget?r.getActiveCubeFace():"-"].join("/"):"scene";
      s.label=(o.name||o.parent?.name||o.type)+"/"+(m.name||m.type);
      s.family=s.pass!=="eye"?s.pass:o.name==="forge-terrain-batch"||o.name.startsWith("chunk ")?"terrain":
        o.userData.formKey!==undefined?"plants":o.name.startsWith("forge-object-")?"objects":"eyeOther";
      try{return direct.call(this,camera,scene,g,m,o,...args);}
      finally{s.label="";s.pass=s.eye=s.family=undefined;}
    };
    return s;
  };
}

function prepare(selection) {
  const f=window.__forge.theForge(), r=f.renderer, s=window.frameMonitor(r), tour=f.group.userData.x10Tour;
  const ids=tour.spots.map(spot=>spot.id);
  if(ids.length!==9 || selection.some(id=>!ids.includes(id)))throw Error("Expected spots from "+ids.join(", "));
  const watch=(obj,method,key)=>{
    const original=obj[method];
    if(typeof original!=="function")throw Error("Missing "+method);
    obj[method]=function(...args){
      if(s.frame)s.frame[key]++;
      return original.apply(this,args);
    };
  };
  watch(f,"swapRegion","regions");
  watch(f.jobs,"run","jobs");
  watch(f.visibility,"begin","visibilityPasses");
  watch(f.terrainBatches,"rebuild","regroups");
  const planting=f.blockout.planting;
  watch(planting,"viewer","plantViews");
  watch(planting,"scan","plantScans");
  watch(planting,"selectDetail","plantSelections");
  watch(planting,"draw","plantRewrites");
  const moved=f.terrainSample.moved;
  f.terrainSample.moved=function(...args){
    const result=moved.apply(this,args);
    if(result && s.frame)s.frame.terrainChecks+=f.meshes.size;
    return result;
  };
  const session=r.xr.getSession(), tick=()=>new Promise(resolve=>session.requestAnimationFrame(resolve));
  const cards=()=>!!(f.blockout.planting.cards.taking||f.blockout.planting.generated.taking);
  const host=tour.host;
  host.begin();
  const stand=f.standingTest;
  // Only use the tour to position the real rig. Let animations, terrain work
  // and frame budget run normally while measuring.
  f.frameBudget.release();
  window.finishFrames=()=>host.restore();
  window.measureSpot=async id=>{
    const spot=tour.spots.find(row=>row.id===id);
    f.standingTest=stand;
    await host.move(spot);
    f.standingTest=undefined;
    let calm=0,warm=0,time;
    for(;warm<60 && calm<12;warm++){
      time=await tick();
      calm=f.ready&&!f.settling&&!cards()?calm+1:0;
    }
    const views=r.xr.getCamera().cameras.map(c=>c.viewport.toArray());
    const result={id,warm,calm,views,position:[spot.x,spot.y+1.6,spot.z],start:s.memory(),frames:[]};
    for(let n=0;n<60;n++){
      const swaps=f.swaps, uploads=()=>({count:0,bytes:0,bySize:{}});
      const frame=s.frame={draws:0,triangles:0,passes:{},operations:{},builds:{},programs:0,storage:0,targets:0,
        uniforms:0,work:{},visibilityPasses:0,regroups:0,terrainChecks:0,plantViews:0,plantScans:0,plantSelections:0,plantRewrites:0,
        regions:0,jobs:0,textureUploads:uploads(),bufferUploads:uploads()};
      const now=await tick();
      s.frame=null;
      const plane=f.surroundings?.plane;
      Object.assign(frame,{intervalMs:now-time,swaps:f.swaps-swaps,settling:!!f.settling,cards:cards(),
        ready:!!f.ready,level:f.frameBudget.level,room:{...f.roomView.stats},eye:f.localEye.toArray(),
        visibility:{...f.visibility.stats},terrain:{...f.terrainBatches.stats,tiles:f.tiles?.size,meshes:f.meshes.size},
        plants:{instances:planting.instances.length,batches:planting.batches.size},
        mirror:plane&&{...plane.status,triangles:plane.triangles},programCount:r.info.programs.length});
      time=now;
      result.frames.push(frame);
    }
    result.end=s.memory();
    return result;
  };
  return selection.length?selection:ids;
}

function summarize(result) {
  const bad=[], passes={}, {frames,position}=result;
  for(const [i,f] of frames.entries()){
    // Let the game choose the exact floor height. A displaced or moving rig
    // must not pass as a stationary measurement at the requested stop.
    if(position && (Math.hypot(f.eye[0]-position[0],f.eye[2]-position[2])>.25 ||
       Math.hypot(...f.eye.map((x,j)=>x-frames[0].eye[j]))>.05))bad.push(i);
    else if(f.textureUploads.count||f.bufferUploads.count||f.targets||f.programs||f.storage||
      Object.keys(f.builds).length||f.regions||f.jobs||f.swaps||f.cards||f.settling||!f.ready||
      f.operations.copyTexImage2D||f.operations.copyTexSubImage2D||f.operations.copyTexSubImage3D||
      ![0,1].every(eye=>Object.keys(f.passes).some(k=>k.startsWith("eye/")&&k.endsWith("/"+eye))))bad.push(i);
    for(const [name,p] of Object.entries(f.passes)){
      const total=passes[name]??={frames:0,draws:0,triangles:0};
      total.frames++;total.draws+=p.draws;total.triangles+=p.triangles;
    }
  }
  const uploads=key=>frames.reduce((sum,f)=>({count:sum.count+f[key].count,bytes:sum.bytes+f[key].bytes}),{count:0,bytes:0});
  const sum=key=>frames.reduce((n,f)=>n+Number(f[key]),0);
  return {bad,passes,draws:sum("draws"),uniforms:sum("uniforms"),triangles:sum("triangles"),texture:uploads("textureUploads"),buffer:uploads("bufferUploads"),
    settling:sum("settling"),swaps:sum("swaps"),jobs:sum("jobs"),targets:sum("targets"),programs:sum("programs"),bytes:result.end.bytes};
}

const [dist,out,mode,...selection]=process.argv.slice(2);
if(!dist||!out||mode!=="headset")throw Error("Expected <dist> <out> headset [spot …]");
mkdirSync(out,{recursive:true});
const errors=[], report={errors,spots:[],notes:[
  "Bytes are nominal main-context GL storage, including allocated mip levels. Excludes XR swapchain, driver overhead and compiled program storage.",
  "Pass keys end in framebuffer ID, viewport and eye (-1 for other cameras). Samples null means opaque framebuffer.",
  "Inventory keys are kind/width/height/depth/samples/GL format/precision. Summaries are totals for 60 frames.",
  "Work splits GL draws and uniform calls by eye content or side pass. Plant lifecycle counts cover the main planting. Visibility and terrain show the last pass.",
  "Strict failures include animated uploads. Intervals include instrumentation and software rendering."
]};
const save=()=>writeFileSync(resolve(out,"x10-frame.json"),JSON.stringify(report,null,2));
const timeout=setTimeout(()=>{ errors.push("78 s deadline. Run fewer spots.");save();process.exit(1); },78000);
let browser;
try {
  browser=await chromium.launch({channel:"chrome",headless:true,args:[...SEALED(),...GRAPHICS,"--mute-audio"]});
  const ctx=await browser.newContext({serviceWorkers:"block",viewport:{width:1280,height:900},
    userAgent:"Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.0 Chrome/146.0.0.0 VR Safari/537.36"});
  await ctx.routeWebSocket(/^wss?:/,w=>w.close());
  await ctx.addInitScript(instrument);
  await headset(ctx);
  await serveForge(ctx,resolve(dist));
  const page=await ctx.newPage();
  page.setDefaultTimeout(60000);
  page.on("pageerror",e=>errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error"||/GL_INVALID|CONTEXT_LOST|shader error/i.test(m.text()))errors.push((m.text()+" "+m.location().url).slice(0,300));});
  await page.goto(origin+"/?tour=guard&costs=short");
  await page.waitForFunction(()=>window.__nswpTest?.state["forge-ready"]&&window.__forge.theForge().group.userData.x10Tour);
  await page.evaluate(()=>{window.__xr.position.set(0,1.6,0);window.__nswpTest.controls.run("vr");});
  await page.waitForFunction(()=>{
    const f=window.__forge.theForge();
    return window.__nswpTest.state.xr==="presenting"&&f.ready&&f.group.visible&&!f.transitioning&&
      !f.kit.crossingActive?.()&&f.blockout.coatings.shade.rooms.place.ready&&!f.group.userData.x10Tour.host.busy();
  });
  report.context=await page.evaluate(()=>{
    const r=window.__forge.theForge().renderer, gl=r.getContext(), layer=r.xr.getBaseLayer();
    return {attributes:gl.getContextAttributes(),xrWidth:layer.framebufferWidth??layer.textureWidth,
      xrHeight:layer.framebufferHeight??layer.textureHeight,xrAntialias:layer.antialias,rate:r.xr.getSession().frameRate};
  });
  report.selected=await page.evaluate(prepare,selection);
  for(const id of report.selected){
    report.measuring=id; save();
    const result=await page.evaluate(id=>window.measureSpot(id),id);
    result.summary=summarize(result);
    report.spots.push(result);
    if(result.frames.length!==60||result.summary.bad.length)process.exitCode=1;
    save();
    console.log(id,JSON.stringify(result.summary));
    await page.screenshot({path:resolve(out,"x10-"+id+".png")});
  }
  delete report.measuring;
  await page.evaluate(()=>window.finishFrames());
} catch(e) {
  errors.push(e.message);
} finally {
  await browser?.close();
  clearTimeout(timeout);
  save();
  if(errors.length){console.error(errors);process.exitCode=1;}
}
