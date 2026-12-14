import {timing, rendererHint} from './stats.mjs';

const el = id => document.getElementById(id);
const canvas = document.createElement('canvas');
const report = {version:1, trials:[]};
let gl;
const show = () => { el('report').value = JSON.stringify(report, null, 2); };
const message = text => { el('status').textContent = text; };
// ?reportTo=<host>:<port> (the laptop's drop page) adds a button that opens
// http://<host>:<port>/meter#<report>, as the kit meter's "Send meter report"
// does: a top-level visit, allowed from https where a fetch to http is not.
// The report rides after "#", so it isn't sent in the request; the drop page
// reads it and keeps it on the laptop.
const reportTo = (() => {
  const to = new URLSearchParams(globalThis.location?.search ?? '').get('reportTo') || '';
  return /^[A-Za-z0-9.-]+:\d{1,5}$/.test(to) ? to : '';
})();
if (reportTo) {
  el('sendbox').hidden = false;
  el('send').onclick = () => {
    show();
    location.href = 'http://' + reportTo + '/meter#' +
      encodeURIComponent('BitBrowser GPU check\n' + navigator.userAgent + '\n' + el('report').value);
  };
}
const fault = e => e?.name || 'Failed';
function controls(busy) {
  for (const id of ['scale','mode','check','binding']) el(id).disabled = busy;
  el('start').disabled = busy || !report.xr || !gl || gl.isContextLost();
}

function graphics() {
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  return {
    renderer, hint:rendererHint(renderer), antialias:gl.getContextAttributes()?.antialias,
    extensions:Object.fromEntries(['OVR_multiview2','EXT_disjoint_timer_query_webgl2',
      'KHR_parallel_shader_compile','WEBGL_multi_draw','WEBGL_compressed_texture_astc']
      .map(name => [name, !!gl.getExtension(name)]))
  };
}

async function compute() {
  if (!navigator.gpu) return {state:'API unavailable'};
  const result = {state:'no adapter'};
  let device;
  try {
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) return result;
    const info = adapter.info || {};
    Object.assign(result, {vendor:info.vendor, architecture:info.architecture,
      fallback:info.isFallbackAdapter ?? adapter.isFallbackAdapter ?? null,
      timestamps:adapter.features.has('timestamp-query')});
    device = await adapter.requestDevice();
    device.pushErrorScope('validation');
    const module = device.createShaderModule({code:
      '@group(0) @binding(0) var<storage,read_write> value:u32; @compute @workgroup_size(1) fn main(){value=6u*7u;}'});
    const pipeline = await device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'main'}});
    const src = device.createBuffer({size:4,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC});
    const dst = device.createBuffer({size:4,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
    const group = device.createBindGroup({layout:pipeline.getBindGroupLayout(0),
      entries:[{binding:0,resource:{buffer:src}}]});
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, group);
    pass.dispatchWorkgroups(1);
    pass.end();
    encoder.copyBufferToBuffer(src,0,dst,0,4);
    device.queue.submit([encoder.finish()]);
    await dst.mapAsync(GPUMapMode.READ);
    const value = new Uint32Array(dst.getMappedRange())[0];
    dst.unmap();
    const error = await device.popErrorScope();
    result.state = value === 42 && !error ? 'compute verified' : 'invalid result';
  } catch (e) {
    result.state = fault(e);
  } finally {
    device?.destroy();
  }
  return result;
}

el('check').onclick = async () => {
  controls(true);
  message('Checking this browser…');
  try {
    report.secure = isSecureContext;
    gl = canvas.getContext('webgl2',{antialias:false,alpha:false,depth:false});
    report.webgl = gl && !gl.isContextLost() ? graphics() : null;
    report.bindingExposed = typeof XRGPUBinding === 'function';
    report.xr = await navigator.xr?.isSessionSupported('immersive-vr').catch(() => false) ?? false;
    report.webgpu = await compute();
    el('binding').hidden = !(report.bindingExposed && report.xr && navigator.gpu);
    el('caps').textContent = [
      'WebGL 2   ' + (report.webgl?.renderer || 'unavailable'),
      'WebGPU    ' + report.webgpu.state + (report.webgpu.fallback === true ? ' (fallback)' : ''),
      'VR        ' + (report.xr ? 'available' : 'unavailable'),
      'XRGPUBinding   ' + (report.bindingExposed ? 'exposed, session untested' : 'unavailable'),
    ].join('\n');
    message(!isSecureContext ? 'Use HTTPS or localhost.' :
      report.xr && report.webgl ? 'Ready for an immersive trial.' : 'VR trial requires WebGL 2 and immersive VR.');
  } catch (e) { message('Graphics check failed · ' + fault(e)); }
  finally { show(); controls(false); }
};

function program() {
  const p = gl.createProgram();
  try {
    for (const [type, source] of [
      [gl.VERTEX_SHADER,`#version 300 es
      out vec2 uv;
      void main(){
        uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
        gl_Position = vec4(uv * 2. - 1., 0., 1.);
      }`],
      [gl.FRAGMENT_SHADER,`#version 300 es
      precision highp float;
      in vec2 uv;
      out vec4 color;
      uniform mat4 projection, pose;
      uniform int loops;
      void main(){
        vec2 slope = (uv*2.-1.+projection[2].xy) / vec2(projection[0][0],projection[1][1]);
        vec3 dir = normalize(mat3(pose) * vec3(slope,-1.));
        float a = abs(dir.y);
        float v = dir.z;
        for(int i=0;i<loops;i++) v=sin(v*1.02+dir.x);
        vec3 rgb=mix(vec3(.022,.055,.12),vec3(.11,.24,.33),1.-a)+v*.005;
        if(dir.y < -.03){
          vec2 floorPos = pose[3].xz + dir.xz * ((1.6 + pose[3].y) / a);
          vec2 grid = abs(fract(floorPos+.5)-.5)/max(fwidth(floorPos),vec2(.00001));
          rgb+=vec3(.08,.3,.45)*(1.-smoothstep(.2,1.4,min(grid.x,grid.y)))*smoothstep(.03,.28,a);
        }
        vec2 edge = min(uv,1.-uv);
        if(min(edge.x,edge.y)<.045) rgb=uv.y>.955?vec3(.96,.68,.2):vec3(.15,.62,.88);
        color=vec4(rgb,1.);
      }`]
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      gl.attachShader(p,shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p,gl.LINK_STATUS)) throw Error('Shader link');
    gl.useProgram(p);
    return p;
  } catch (e) { gl.deleteProgram(p); throw e; }
}

// Never wait for a query in the frame callback. Discard all pending
// results on disjoint, and keep only a small number of queries in flight.
function timer(samples) {
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const pending = [];
  const clear = () => { for (const q of pending) gl.deleteQuery(q); pending.length=0; };
  return {
    clear,
    begin() {
      if (!ext) return false;
      if (gl.getParameter(ext.GPU_DISJOINT_EXT)) { clear(); return false; }
      while (pending.length && gl.getQueryParameter(pending[0],gl.QUERY_RESULT_AVAILABLE)) {
        const q = pending.shift();
        const ns = gl.getQueryParameter(q,gl.QUERY_RESULT);
        gl.deleteQuery(q);
        if (Number.isFinite(ns) && ns > 0) samples.push(ns/1e6);
      }
      if (pending.length >= 4) return false;
      const q = gl.createQuery();
      if (!q) return false;
      pending.push(q);
      gl.beginQuery(ext.TIME_ELAPSED_EXT,q);
      return true;
    },
    end() { gl.endQuery(ext.TIME_ELAPSED_EXT); }
  };
}

el('start').onclick = async () => {
  const mode = el('mode').value, scale = Number(el('scale').value);
  const trial = {mode,scale,completed:false};
  const intervals = [], submits = [], gpu = [];
  let session, handle, clock, p, stopped = false, previous, start;
  controls(true);
  message('Waiting for the headset…');
  function finish() {
    if (stopped) return;
    stopped = true;
    clearTimeout(handle);
    clock?.clear();
    if (p) gl.useProgram(null);
    if (p) gl.deleteProgram(p);
    trial.cadence = timing(intervals,trial.hz ?? null);
    trial.cpuSubmit = timing(submits);
    trial.gpuDraw = timing(gpu);
    report.trials.push(trial);
    show();
    el('summary').textContent = report.trials.map(t =>
      t.mode+' · '+Math.round(100*t.scale)+'% · '+(t.completed ? 'complete' : t.error || 'interrupted')+
      (t.cadence ? '\n'+t.cadence.callbacksPerSecond+' callbacks/s · p95 '+t.cadence.p95Ms+
        ' ms · GPU draw median '+(t.gpuDraw ? t.gpuDraw.medianMs+' ms' : 'unavailable') : '')
    ).join('\n\n');
    message(trial.error || (trial.completed ? 'Trial finished. Compare with the same settings.' : 'Trial stopped.'));
    controls(false);
  }
  function stop(error) {
    if (stopped) return;
    if (error) trial.error = error;
    if (session) session.end().then(finish,finish);
    else finish();
  }
  try {
    session = await navigator.xr.requestSession('immersive-vr');
    session.addEventListener('end',finish,{once:true});
    handle = setTimeout(() => stop('Session timed out'),30000);
    await gl.makeXRCompatible();
    if (stopped) return;
    trial.graphics = graphics();
    const layer = new XRWebGLLayer(session,gl,{antialias:false,depth:false,framebufferScaleFactor:scale});
    trial.buffer = [layer.framebufferWidth,layer.framebufferHeight];
    trial.antialias = layer.antialias;
    trial.layerFoveation = layer.fixedFoveation ?? null;
    trial.hz = session.frameRate || null;
    trial.rates = Array.from(session.supportedFrameRates || []);
    session.updateRenderState({baseLayer:layer});
    const space = await session.requestReferenceSpace('local');
    if (stopped) return;
    p = program();
    const projection = gl.getUniformLocation(p,'projection');
    const pose = gl.getUniformLocation(p,'pose');
    gl.uniform1i(gl.getUniformLocation(p,'loops'),mode==='pixels'?24:0);
    clock = timer(gpu);
    function render(now,frame) {
      if (stopped) return;
      if (gl.isContextLost()) return stop('Lost WebGL context');
      if (session.visibilityState && session.visibilityState!=='visible') return stop('Visibility changed');
      if ((session.frameRate || null)!==trial.hz) return stop('Refresh rate changed');
      const viewer = frame.getViewerPose(space);
      if (!viewer) {
        if (start!==undefined) return stop('Lost tracking');
        session.requestAnimationFrame(draw);
        return;
      }
      start ??= now;
      const elapsed = now-start;
      const crop = mode==='crop' && elapsed>=4000 && elapsed<8000;
      const phase = elapsed<4000?'first':crop?'scaled':elapsed>=8000?'last':'middle';
      const record = !trial[phase];
      if (record) trial[phase]=[];
      const measure = elapsed>=2000;
      if (measure && previous!==undefined && now>previous) intervals.push(now-previous);
      previous=now;
      const timed = measure && submits.length%8===0 && clock.begin();
      const before = performance.now();
      try {
        gl.bindFramebuffer(gl.FRAMEBUFFER,layer.framebuffer);
        gl.clearColor(mode==='crop' ? .65 : 0,0,mode==='crop' ? .35 : 0,1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        for (const view of viewer.views) {
          if (mode==='crop') view.requestViewportScale?.(crop ? .75 : 1);
          const v = layer.getViewport(view);
          if (record) trial[phase].push({eye:view.eye, viewport:[v.x,v.y,v.width,v.height],
            scaleAPI:typeof view.requestViewportScale==='function',recommended:view.recommendedViewportScale ?? null});
          gl.viewport(v.x,v.y,v.width,v.height);
          gl.uniformMatrix4fv(projection,false,view.projectionMatrix);
          gl.uniformMatrix4fv(pose,false,view.transform.matrix);
          if (mode==='draws') {
            // Same shader and number of covered pixels, with 256 submissions per eye.
            gl.enable(gl.SCISSOR_TEST);
            for (let i=0;i<256;i++) {
              const x = Math.floor(v.width*i/256);
              gl.scissor(v.x+x,v.y,Math.floor(v.width*(i+1)/256)-x,v.height);
              gl.drawArrays(gl.TRIANGLES,0,3);
            }
            gl.disable(gl.SCISSOR_TEST);
          } else gl.drawArrays(gl.TRIANGLES,0,3);
        }
      } finally {
        if (timed) clock.end();
      }
      if (measure) submits.push(performance.now()-before);
      if (elapsed>=12000) {
        const error = gl.getError();
        if (error) return stop('WebGL error '+error);
        if (!intervals.length) return stop('No timing samples');
        trial.completed=true;
        stop();
      } else session.requestAnimationFrame(draw);
    }
    function draw(now,frame) {
      try { render(now,frame); }
      catch (e) { stop(fault(e)); }
    }
    session.requestAnimationFrame(draw);
  } catch (e) { stop(fault(e)); }
};

// Separate user gesture. Never request a WebGPU session for the WebGL tests.
// A successful submission still needs a human check of both eyes.
el('binding').onclick = async () => {
  const trial = {stage:'request',submitted:0};
  report.immersiveWebGPU = trial;
  let session, device, stop, closed=false;
  controls(true);
  message('Requesting a separate WebGPU session…');
  function finish() {
    if (closed) return;
    closed=true;
    clearTimeout(stop);
    device?.destroy();
    show();
    message('WebGPU VR · '+trial.stage+(trial.error?' · '+trial.error:''));
    controls(false);
  }
  function end(error) {
    if (closed) return;
    if (error) trial.error=fault(error);
    if (session) session.end().then(finish,finish);
    else finish();
  }
  try {
    session=await navigator.xr.requestSession('immersive-vr',{requiredFeatures:['webgpu']});
    session.addEventListener('end',finish,{once:true});
    stop=setTimeout(()=>end(new DOMException('Timeout','TimeoutError')),15000);
    trial.stage='adapter';
    const adapter=await navigator.gpu.requestAdapter({xrCompatible:true});
    if (closed) return;
    if (!adapter) throw new DOMException('No adapter','NotSupportedError');
    device=await adapter.requestDevice();
    if (closed) { device.destroy(); return; }
    trial.stage='binding';
    const binding=new XRGPUBinding(session,device);
    const format=binding.getPreferredColorFormat();
    const layer=binding.createProjectionLayer({colorFormat:format});
    session.updateRenderState({layers:[layer]});
    const space=await session.requestReferenceSpace('local');
    if (closed) return;
    trial.stage='stereo submission';
    device.pushErrorScope('validation');
    function frame(_,xr) {
      if (closed) return;
      try {
        const viewer=xr.getViewerPose(space);
        if (!viewer) { session.requestAnimationFrame(frame); return; }
        if (viewer.views.length!==2) throw new DOMException('Expected stereo','NotSupportedError');
        const encoder=device.createCommandEncoder();
        for (const view of viewer.views) {
          const sub=binding.getViewSubImage(layer,view);
          const target=sub.colorTexture.createView(sub.getViewDescriptor());
          const pass=encoder.beginRenderPass({colorAttachments:[{
            view:target,loadOp:'clear',storeOp:'store',clearValue:[.025,.12,.22,1]
          }]});
          pass.end();
        }
        device.queue.submit([encoder.finish()]);
        if (++trial.submitted<60) session.requestAnimationFrame(frame);
        else Promise.all([device.popErrorScope(),device.queue.onSubmittedWorkDone()]).then(([error])=>{
          if (closed) return;
          if (error) end(new DOMException('Validation','GPUValidationError'));
          else { trial.stage='60 stereo clears submitted'; end(); }
        }).catch(end);
      } catch (e) { end(e); }
    }
    session.requestAnimationFrame(frame);
  } catch (e) { end(e); }
};
