// Instrument the test page before Three makes programs. A zero mode leaves the
// normal color alone. Replay immediately at the command, before Three reuses
// any VAO, texture, uniform, instance slot, camera or animation clock.
export function install(count) {
  const proto=WebGL2RenderingContext.prototype, source=proto.shaderSource, link=proto.linkProgram;
  const patched=new WeakSet();
  proto.shaderSource=function(shader,text){
    const vertex=this.getShaderParameter(shader,this.SHADER_TYPE)===this.VERTEX_SHADER;
    const out=text.match(/\bout\s+(?:(?:lowp|mediump|highp)\s+)?vec4\s+(\w+)\s*;/)?.[1];
    if((vertex||out)&&/\bvoid\s+main\s*\(/.test(text)){
      patched.add(shader);
      text=text.replace(/\bvoid\s+main\s*\(/g,"void x10Original(");
      text+=vertex?`
out highp vec4 x10Clip;
void main(){ x10Original(); x10Clip=gl_Position; }
`:`
uniform highp vec4 x10Paint;
void main(){
  x10Original();
  if(x10Paint.a>0.){
    if(x10Paint.a==2. && ${out}.a<=0.)discard;
    if(x10Paint.a==3. && all(equal(${out}.rgb,vec3(0.))))discard;
    if(x10Paint.a==4. && all(equal(${out}.rgb,vec3(1.))))discard;
    if(x10Paint.a==5. && all(equal(${out},vec4(0.))))discard;
    ${out}=vec4(x10Paint.rgb,1.);
  }
}
`;
    }
    return source.call(this,shader,text);
  };
  proto.linkProgram=function(p){
    if(this.getAttachedShaders(p).every(v=>patched.has(v)))
      this.transformFeedbackVaryings(p,["x10Clip"],this.INTERLEAVED_ATTRIBS);
    return link.call(this,p);
  };

  window.x10Probe=function(gl){
    const programs=new Map(), keys=new WeakMap(), queries=[], previous=new Map(), draws=[], pictures=new Map();
    const get=k=>gl.getParameter(k), cap=(k,on)=>on?gl.enable(k):gl.disable(k);
    const identify=t=>{if(!keys.has(t))keys.set(t,++serial);return keys.get(t);};
    let serial=0, current, armed=false, fault, scratch=new Uint8Array(), tfBytes=0;
    const zeros=new Float32Array(4), buffer=gl.createBuffer();
    const sampled=new Map();
    const point=gl.drawArraysInstanced.bind(gl);
    const types=new Map([
      [gl.SAMPLER_2D,gl.TEXTURE_BINDING_2D],[gl.SAMPLER_2D_SHADOW,gl.TEXTURE_BINDING_2D],
      [gl.SAMPLER_CUBE,gl.TEXTURE_BINDING_CUBE_MAP],[gl.SAMPLER_CUBE_SHADOW,gl.TEXTURE_BINDING_CUBE_MAP],
      [gl.SAMPLER_3D,gl.TEXTURE_BINDING_3D],[gl.SAMPLER_2D_ARRAY,gl.TEXTURE_BINDING_2D_ARRAY],
    ]);
    function inputs(program){
      if(!programs.has(program)){
        const paint=gl.getUniformLocation(program,"x10Paint"), slots=[];
        if(!paint || !gl.getProgramParameter(program,gl.TRANSFORM_FEEDBACK_VARYINGS))throw Error("Missing diagnostic shader outputs");
        for(let i=0;i<gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS);i++){
          const u=gl.getActiveUniform(program,i), target=types.get(u.type);
          if(target)for(let j=0;j<u.size;j++){
            const loc=gl.getUniformLocation(program,u.name.replace("[0]","["+j+"]"));
            if(loc)slots.push({loc,target});
          }
        }
        programs.set(program,{paint,slots});
      }
      const {paint,slots}=programs.get(program), unit=get(gl.ACTIVE_TEXTURE), reads=[];
      for(const {loc,target} of slots){
        gl.activeTexture(gl.TEXTURE0+gl.getUniform(program,loc));
        const t=get(target);
        if(t)reads.push(identify(t));
      }
      gl.activeTexture(unit);
      return {paint,reads};
    }
    // Independent depth histories. Additive green counts each passing fragment
    // as triangles update depth. A separate replay writes final color owners.
    function make(meta){
      const {width:w,height:h}=meta, old=get(gl.RENDERBUFFER_BINDING);
      function attachment(format){
        const a=gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER,a);
        gl.renderbufferStorage(gl.RENDERBUFFER,format,w,h);
        return a;
      }
      function plane(){
        const depth=attachment(gl.DEPTH_COMPONENT24);
        const fb=gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,attachment(gl.RGBA8));
        if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error("Incomplete diagnostic target");
        gl.clearBufferfv(gl.COLOR,0,zeros);
        gl.clearBufferfv(gl.DEPTH,0,new Float32Array([get(gl.DEPTH_CLEAR_VALUE)]));
        return fb;
      }
      gl.disable(gl.SCISSOR_TEST);
      gl.depthMask(true);
      const ids=plane(), coverage=plane();
      gl.bindRenderbuffer(gl.RENDERBUFFER,old);
      return {ids,coverage,pixels:count.pixels(w,h,meta.pass==="eyes")};
    }
    // Indexed TF draws are illegal in WebGL. Emit one point per vertex of
    // the referenced span, preserving gl_VertexID and gl_InstanceID, then
    // apply exactly the submitted indices (including group offsets).
    function vertices(g,mode,indexed,a,instances,n,viewport) {
      if(mode<gl.TRIANGLES||mode>gl.TRIANGLE_FAN)return {inside:0,rect:viewport};
      let first=indexed?Infinity:a[1], last=indexed?-1:first+n-1, index;
      if(indexed){
        const T=a[2]===gl.UNSIGNED_INT?Uint32Array:a[2]===gl.UNSIGNED_SHORT?Uint16Array:Uint8Array;
        const start=a[3]/T.BYTES_PER_ELEMENT;
        index=g?.index?.array;
        if(index instanceof T && start+n<=index.length)index=index.subarray(start,start+n);
        else{index=new T(n);gl.getBufferSubData(gl.ELEMENT_ARRAY_BUFFER,a[3],index);}
        for(const i of index){first=Math.min(first,i);last=Math.max(last,i);}
      }
      const span=last-first+1, size=span*instances*16;
      if(!Number.isSafeInteger(size)||size>256*1024*1024)throw Error("Unexpected vertex span "+size);
      const xyzw=new Float32Array(size/4);
      gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER,buffer);
      if(size>tfBytes)gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER,tfBytes=size,gl.STREAM_READ);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,buffer);
      gl.enable(gl.RASTERIZER_DISCARD);
      gl.beginTransformFeedback(gl.POINTS);
      point(gl.POINTS,first,span,instances);
      gl.endTransformFeedback();
      gl.disable(gl.RASTERIZER_DISCARD);
      gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER,0,xyzw);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,null);
      return count.bounds(xyzw,index,first,n,instances,viewport,mode);
    }
    function read(rect) {
      const length=rect[2]*rect[3]*4;
      if(scratch.length<length)scratch=new Uint8Array(length);
      gl.readPixels(...rect,gl.RGBA,gl.UNSIGNED_BYTE,scratch);
      return scratch.subarray(0,length);
    }
    function replay(meta,submit,indexed,a,instances,n){
      const {geometry,writes,fb,depthTexture,...info}=meta, program=get(gl.CURRENT_PROGRAM);
      const viewport=Array.from(get(gl.VIEWPORT)), {paint,reads}=inputs(program);
      const triangles=a[0]===4?Math.floor(n/3)*instances:a[0]>=5?Math.max(0,n-2)*instances:0;
      const {inside,rect}=vertices(geometry,a[0],indexed,a,instances,n,viewport);
      const id=draws.length+1;
      if(id>65535)throw Error("ID buffer full");
      const d={...info,id,viewport,reads,instances,triangles,inView:inside,cover:0,seen:0,fragments:0,saturated:0};
      draws.push(d);
      const before=get(gl.DRAW_FRAMEBUFFER_BINDING), readFB=get(gl.READ_FRAMEBUFFER_BINDING);
      const blend=gl.isEnabled(gl.BLEND), depth=gl.isEnabled(gl.DEPTH_TEST), mask=get(gl.DEPTH_WRITEMASK);
      const scissor=gl.isEnabled(gl.SCISSOR_TEST), box=get(gl.SCISSOR_BOX), dither=gl.isEnabled(gl.DITHER);
      const color=get(gl.COLOR_WRITEMASK), eq=[get(gl.BLEND_EQUATION_RGB),get(gl.BLEND_EQUATION_ALPHA)];
      const factors=[gl.BLEND_SRC_RGB,gl.BLEND_DST_RGB,gl.BLEND_SRC_ALPHA,gl.BLEND_DST_ALPHA].map(get);
      d.transparent=!!(blend||meta.transparent);
      d.depthOnly=!color.some(Boolean);
      d.passed=0;
      d.depthState={test:depth,write:mask,func:get(gl.DEPTH_FUNC),blend,alphaToCoverage:gl.isEnabled(gl.SAMPLE_ALPHA_TO_COVERAGE)};
      // Dust, beams and light pools often have alpha=1 even where they add
      // black or multiply by white. Count those fragments but no contribution.
      const [src,dst]=factors;
      const visible=dst===gl.ONE&&src!==gl.SRC_ALPHA?3:
        dst===gl.ZERO&&src===gl.DST_COLOR?4:src===gl.ONE&&dst===gl.ONE_MINUS_SRC_ALPHA?5:2;
      const tests=sampled.get(d.eye)??0;
      const sample=rect&&tests<4&&!gl.getQuery(gl.ANY_SAMPLES_PASSED,gl.CURRENT_QUERY);
      if(sample)sampled.set(d.eye,tests+1);
      const measured=(key,action)=>{
        if(!sample)return action();
        const q=gl.createQuery();
        gl.beginQuery(gl.ANY_SAMPLES_PASSED,q);
        action();
        gl.endQuery(gl.ANY_SAMPLES_PASSED);
        queries.push({q,d,key});
      };
      try {
        gl.disable(gl.DITHER);
        gl.colorMask(true,true,true,true);
        const p=pictures.get(meta.pass);
        const target=p.target??=make(meta);
        if(!rect)return;
        gl.bindFramebuffer(gl.FRAMEBUFFER,target.coverage);
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(...rect);
        gl.clearBufferfv(gl.COLOR,0,zeros);
        cap(gl.SCISSOR_TEST,scissor);
        gl.scissor(...box);
        gl.depthMask(false);
        gl.disable(gl.DEPTH_TEST);
        gl.enable(gl.BLEND);
        gl.blendEquation(gl.FUNC_ADD);
        gl.blendFunc(gl.ONE,gl.ONE);
        gl.uniform4f(paint,1/255,0,0,1);
        measured("coverageQuery",submit);
        cap(gl.DEPTH_TEST,depth);
        gl.depthMask(mask);
        gl.uniform4f(paint,0,1/255,0,d.transparent?visible:1);
        measured("depthQuery",submit);
        target.pixels.add(d,read(rect),rect);
        if(!d.transparent || mask){
          gl.bindFramebuffer(gl.FRAMEBUFFER,target.ids);
          gl.disable(gl.BLEND);
          gl.depthMask(mask);
          // A camera depth prepass changes the depth test but owns no color.
          if(d.transparent || (meta.pass==="eyes"&&!color.some(Boolean)))gl.colorMask(false,false,false,false);
          gl.uniform4f(paint,(id&255)/255,(id>>8)/255,0,1);
          submit();
        }
      } finally {
        gl.uniform4f(paint,0,0,0,0);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,before);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER,readFB);
        gl.colorMask(...color);
        gl.depthMask(mask);
        gl.scissor(...box);cap(gl.SCISSOR_TEST,scissor);
        cap(gl.BLEND,blend);cap(gl.DITHER,dither);cap(gl.DEPTH_TEST,depth);
        gl.blendEquationSeparate(...eq);gl.blendFuncSeparate(...factors);
      }
    }
    for(const name of ["drawArrays","drawElements","drawArraysInstanced","drawElementsInstanced"]){
      const original=gl[name].bind(gl),indexed=name.includes("Elements");
      gl[name]=function(...a){
        const submit=()=>original(...a);
        submit();
        if(!current||fault)return;
        const n=a[indexed?1:2], instances=name.endsWith("Instanced")?a.at(-1):1;
        if(!n||!instances)return;
        if(!pictures.has(current.pass))pictures.set(current.pass,{meta:current});
        if(armed)try{replay(current,submit,indexed,a,instances,n);}
        catch(e){fault=e;}
      };
    }
    // WebGL can't readPixels a depth attachment. Sample the real shadow
    // texture with comparison disabled and pack the normalized depth to RGB.
    const readers=new Map();
    function shadow({width,height,depthTexture,cube,face}){
      if(!depthTexture||!gl.isTexture(depthTexture))return;
      const kind=cube?gl.TEXTURE_CUBE_MAP:gl.TEXTURE_2D;
      const prior=get(gl.ACTIVE_TEXTURE);
      gl.activeTexture(gl.TEXTURE0);
      const old=get(cube?gl.TEXTURE_BINDING_CUBE_MAP:gl.TEXTURE_BINDING_2D);
      const sampler=get(gl.SAMPLER_BINDING), program=get(gl.CURRENT_PROGRAM), viewport=get(gl.VIEWPORT);
      const mask=get(gl.COLOR_WRITEMASK), dst=get(gl.DRAW_FRAMEBUFFER_BINDING), rb=get(gl.RENDERBUFFER_BINDING);
      const flags=[gl.DEPTH_TEST,gl.BLEND,gl.SCISSOR_TEST,gl.CULL_FACE,gl.DITHER,gl.STENCIL_TEST].filter(k=>gl.isEnabled(k));
      const fbo=gl.createFramebuffer(), color=gl.createRenderbuffer();
      try {
        if(!readers.has(kind)){
          const p=gl.createProgram(), nearest=gl.createSampler();
          gl.samplerParameteri(nearest,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
          gl.samplerParameteri(nearest,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
          const attach=(type,body)=>{
            const shader=gl.createShader(type);
            source.call(gl,shader,"#version 300 es\nprecision highp float;\n"+body);
            gl.compileShader(shader);
            gl.attachShader(p,shader);
          };
          attach(gl.VERTEX_SHADER,"void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}");
          attach(gl.FRAGMENT_SHADER,`uniform highp ${cube?"samplerCube":"sampler2D"} picture;
            uniform int face; out vec4 result;
            void main(){
              vec2 uv=2.*gl_FragCoord.xy/vec2(textureSize(picture,0))-1.;
              float x=uv.x,y=uv.y;
              vec3 dir=face==0?vec3(1,-y,-x):face==1?vec3(-1,-y,x):face==2?vec3(x,1,y):
                       face==3?vec3(x,-1,-y):face==4?vec3(x,-y,1):vec3(-x,-y,-1);
              float d=${cube?"textureLod(picture,dir,0.).r":"texelFetch(picture,ivec2(gl_FragCoord.xy),0).r"};
              uint v=uint(round(d*16777215.));
              result=vec4(float(v&255u),float((v>>8u)&255u),float(v>>16u),255.)/255.;
            }`);
          link.call(gl,p);
          if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
          readers.set(kind,{p,nearest});
        }
        const {p,nearest}=readers.get(kind);
        gl.useProgram(p);
        if(cube)gl.uniform1i(gl.getUniformLocation(p,"face"),face);
        gl.bindTexture(kind,depthTexture);gl.bindSampler(0,nearest);
        gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.bindRenderbuffer(gl.RENDERBUFFER,color);
        gl.renderbufferStorage(gl.RENDERBUFFER,gl.RGBA8,width,height);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,color);
        for(const k of flags)gl.disable(k);
        gl.colorMask(true,true,true,true);gl.viewport(0,0,width,height);
        gl.drawArrays(gl.TRIANGLES,0,3);
        return read([0,0,width,height]).slice();
      }finally{
        for(const k of flags)gl.enable(k);
        gl.colorMask(...mask);gl.viewport(...viewport);
        gl.bindTexture(kind,old);gl.bindSampler(0,sampler);gl.activeTexture(prior);
        gl.useProgram(program);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,dst);
        gl.bindRenderbuffer(gl.RENDERBUFFER,rb);
        gl.deleteFramebuffer(fbo);gl.deleteRenderbuffer(color);
      }
    }
    function side(meta){
      const {width,height,pass,part,writes,fb}=meta;
      let bytes;
      if(part==="Shadows")bytes=shadow(meta);
      else if(fb&&gl.isFramebuffer(fb)&&meta.byteColor){
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER,fb);
        bytes=read([0,0,width,height]).slice();
      }
      const before=previous.get(pass);
      let same=null;
      if(before&&bytes){
        same=before.length===bytes.length;
        for(let i=0;same&&i<bytes.length;i++)if(bytes[i]!==before[i])same=false;
      }
      if(bytes)previous.set(pass,bytes);
      return {pass,part,width,height,writes,same,compared:!!before&&!!bytes,
        pixels:bytes?(part==="Shadows"?"depth24":"RGBA8"):"unavailable"};
    }
    function finish(){
      if(fault)throw fault;
      const old=get(gl.READ_FRAMEBUFFER_BINDING), sides=[];
      let image;
      for(const {meta,target} of pictures.values()){
        const {width,height,pass}=meta;
        if(pass!=="eyes")sides.push(side(meta));
        if(!target)continue;
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER,target.ids);
        const pixels=target.pixels.finish(read([0,0,width,height]),draws);
        if(pixels)image={pixels,width,height};
      }
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER,old);
      const err=gl.getError();
      if(err)throw Error("GL error "+err);
      pictures.clear();
      if(!armed)return;
      armed=false;
      if(!image)throw Error("No headset image");
      for(const d of draws)if(d.seen>d.cover)throw Error("ID exceeded coverage at "+d.name);
      return {...count.report(draws,sides),image};
    }
    async function verify(){
      for(let tries=0;tries<100;tries++){
        if(queries.every(({q})=>gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE)))break;
        await new Promise(done=>setTimeout(done,10));
      }
      for(const {q,d,key} of queries){
        if(!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE))throw Error("Occlusion query timed out");
        // A number by WebGL's own rules, 1 for yes.
        d[key]=!!gl.getQueryParameter(q,gl.QUERY_RESULT);
        gl.deleteQuery(q);
        // An opaque draw may pass now and be hidden by a later draw.
        if(key==="coverageQuery"?d[key]!==!!d.cover:d[key]!==!!d.passed)
          throw Error("Occlusion mismatch at "+d.name);
      }
      return queries.length;
    }
    function scope(meta,fn){
      current=meta;
      try{return fn();}finally{current=null;}
    }
    return {scope,identify,arm:()=>{armed=true;},finish,verify};
  };
}
