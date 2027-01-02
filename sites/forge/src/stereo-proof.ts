// One opt-in probe, outside the timed walk. The real XR layer stays bound
// only for display. Both paths here own their own color/depth attachments.
// Read encoded window depth because WebGL disallows reading DEPTH_COMPONENT.
import * as T from "three";

type Multiview = {
  MAX_VIEWS_OVR:number;
  framebufferTextureMultiviewOVR(target:number,attachment:number,texture:WebGLTexture,
    level:number,baseViewIndex:number,numViews:number):void;
};
const side=96;

function sample(scene:T.Scene,views:T.PerspectiveCamera[]){
  const frusta=views.map(c=>new T.Frustum().setFromProjectionMatrix(
    new T.Matrix4().multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse)));
  const vertices:number[]=[],v=new T.Vector3(),matrix=new T.Matrix4(),sphere=new T.Sphere();
  const stack:T.Object3D[]=[scene];
  let visited=0,instances=0;
  while(stack.length&&visited++<4096&&instances<512&&vertices.length<4096*9){
    const mesh=stack.pop()!;
    if(!mesh.visible)continue;
    for(let i=0;i<mesh.children.length&&stack.length<4096;i++)stack.push(mesh.children[i]);
    if(!(mesh instanceof T.Mesh)||/sky|horizon|daylight/i.test(mesh.name)||mesh instanceof T.SkinnedMesh||Array.isArray(mesh.material)||
      !mesh.material.visible||mesh.material.transparent||mesh.material.alphaTest||!mesh.material.depthWrite||
      !views.every(c=>mesh.layers.test(c.layers)))continue;
    const g=mesh.geometry,p=g.attributes.position;
    if(!p||p.itemSize!==3||g.attributes.instanceMatrix||g.morphAttributes.position?.length||
      !g.boundingSphere)continue; // Do not compute or mutate any live bounds.
    const start=g.drawRange.start,count=Math.min(g.drawRange.count,(g.index?.count??p.count)-start,3*1024);
    const n=mesh instanceof T.InstancedMesh?mesh.count:1;
    for(let j=0;j<n&&instances++<512&&vertices.length<4096*9;j++){
      if(mesh instanceof T.InstancedMesh){mesh.getMatrixAt(j,matrix);matrix.premultiply(mesh.matrixWorld);}
      else matrix.copy(mesh.matrixWorld);
      sphere.copy(g.boundingSphere).applyMatrix4(matrix);
      if(!frusta.some(f=>f.intersectsSphere(sphere)))continue;
      for(let i=0;i<Math.floor(count/3)*3&&vertices.length<4096*9;i++){
        v.fromBufferAttribute(p,g.index?g.index.getX(start+i):start+i).applyMatrix4(matrix);
        vertices.push(v.x,v.y,v.z);
      }
    }
  }
  return new Float32Array(vertices);
}

function probe(gl:WebGL2RenderingContext,ext:Multiview,vertices:Float32Array,views:T.PerspectiveCamera[]){
  const clean:(()=>void)[]=[];
  function own<A>(value:A|null,dispose:(a:A)=>void){
    if(!value)throw Error("resource allocation");
    clean.push(()=>dispose(value));
    return value;
  }
  const p=(name:number)=>gl.getParameter(name);
  const draw=p(gl.DRAW_FRAMEBUFFER_BINDING),read=p(gl.READ_FRAMEBUFFER_BINDING),vao=p(gl.VERTEX_ARRAY_BINDING),
    array=p(gl.ARRAY_BUFFER_BINDING),pack=p(gl.PIXEL_PACK_BUFFER_BINDING),program=p(gl.CURRENT_PROGRAM),
    tex=p(gl.TEXTURE_BINDING_2D_ARRAY),viewport=p(gl.VIEWPORT),color=p(gl.COLOR_WRITEMASK),
    write=p(gl.DEPTH_WRITEMASK),func=p(gl.DEPTH_FUNC);
  const switches=[gl.DEPTH_TEST,gl.SCISSOR_TEST,gl.BLEND,gl.CULL_FACE,gl.DITHER,gl.POLYGON_OFFSET_FILL,
    gl.STENCIL_TEST,gl.RASTERIZER_DISCARD,gl.SAMPLE_COVERAGE,gl.SAMPLE_ALPHA_TO_COVERAGE];
  const flags=switches.map(cap=>gl.isEnabled(cap));
  const layout=[gl.PACK_ROW_LENGTH,gl.PACK_SKIP_PIXELS,gl.PACK_SKIP_ROWS],prior=layout.map(p);
  const binding=gl.FRAMEBUFFER;
  const texture=(format:number)=>{
    const t=own(gl.createTexture(),a=>gl.deleteTexture(a));
    gl.bindTexture(gl.TEXTURE_2D_ARRAY,t);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY,1,format,side,side,2);
    return t;
  };
  const shader=(type:number,body:string)=>{
    const s=own(gl.createShader(type),a=>gl.deleteShader(a));
    gl.shaderSource(s,body);
    gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error("shader compilation");
    return s;
  };
  function use(multi:boolean){
    const header="#version 300 es\n"+(multi?"#extension GL_OVR_multiview2 : require\n":"");
    const program=own(gl.createProgram(),a=>gl.deleteProgram(a));
    gl.attachShader(program,shader(gl.VERTEX_SHADER,header+`
      ${multi?"layout(num_views=2) in;":""}
      layout(location=0) in vec3 position;
      uniform mat4 vp[2];
      ${multi?"":"uniform int eye;"}
      void main(){ gl_Position=vp[${multi?"int(gl_ViewID_OVR)":"eye"}]*vec4(position,1.); }`));
    gl.attachShader(program,shader(gl.FRAGMENT_SHADER,header+`
      precision highp float;
      out vec4 depth;
      void main(){
        float z=floor(gl_FragCoord.z*65535.+.5);
        depth=vec4(floor(z/256.),mod(z,256.),0.,255.)/255.;
      }`));
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error("shader link");
    gl.useProgram(program);
    gl.uniformMatrix4fv(gl.getUniformLocation(program,"vp[0]"),false,new Float32Array(views.flatMap(c=>
      new T.Matrix4().multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse).elements)));
    return program;
  }
  try{
    for(const cap of switches)gl.disable(cap);
    for(const name of layout)gl.pixelStorei(name,0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
    gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.depthFunc(gl.LESS);
    gl.colorMask(true,true,true,true);gl.viewport(0,0,side,side);
    gl.bindVertexArray(own(gl.createVertexArray(),a=>gl.deleteVertexArray(a)));
    gl.bindBuffer(gl.ARRAY_BUFFER,own(gl.createBuffer(),a=>gl.deleteBuffer(a)));
    gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
    const pair=own(gl.createFramebuffer(),a=>gl.deleteFramebuffer(a));
    const single=own(gl.createFramebuffer(),a=>gl.deleteFramebuffer(a));
    let rgba=texture(gl.RGBA8),depth=texture(gl.DEPTH_COMPONENT24);
    const check=()=>{
      if(gl.checkFramebufferStatus(binding)!==gl.FRAMEBUFFER_COMPLETE)throw Error("framebuffer incomplete");
    };
    const layer=(index:number)=>{
      gl.bindFramebuffer(binding,single);
      gl.framebufferTextureLayer(binding,gl.COLOR_ATTACHMENT0,rgba,0,index);
      gl.framebufferTextureLayer(binding,gl.DEPTH_ATTACHMENT,depth,0,index);
      check();
    };
    let draws=0;
    const render=()=>{
      gl.clearBufferfv(gl.COLOR,0,[0,0,0,0]);
      gl.clearBufferfv(gl.DEPTH,0,[1]);
      gl.drawArrays(gl.TRIANGLES,0,vertices.length/3);draws++;
    };
    const pixels=()=>{
      const out=new Uint8Array(side*side*4);
      gl.readPixels(0,0,side,side,gl.RGBA,gl.UNSIGNED_BYTE,out);
      return out;
    };
    gl.bindFramebuffer(binding,pair);
    ext.framebufferTextureMultiviewOVR(binding,gl.COLOR_ATTACHMENT0,rgba,0,0,2);
    ext.framebufferTextureMultiviewOVR(binding,gl.DEPTH_ATTACHMENT,depth,0,0,2);
    check();
    use(true);render();
    const paired=draws;
    const both=[0,1].map(i=>{layer(i);return pixels();});
    // Independent storage: even a failed control draw cannot read back
    // the other pass's picture and accidentally certify a match.
    rgba=texture(gl.RGBA8);depth=texture(gl.DEPTH_COMPONENT24);
    const ordinary=use(false);
    const eye=gl.getUniformLocation(ordinary,"eye");
    const covered=[0,0];
    let errors=0,distinct=0;
    for(let i=0;i<2;i++){
      layer(i);gl.uniform1i(eye,i);render();
      const reference=pixels();
      for(let j=0;j<reference.length;j+=4){
        if(reference[j+3])covered[i]++;
        if(reference[j]!==both[i][j]||reference[j+1]!==both[i][j+1]||reference[j+3]!==both[i][j+3])errors++;
        if(i===1&&(both[0][j]!==both[1][j]||both[0][j+1]!==both[1][j+1]||both[0][j+3]!==both[1][j+3]))distinct++;
      }
    }
    const result=errors?"mismatch":!distinct||!covered[0]||!covered[1]?"inconclusive":"match";
    return `OVR_multiview2 ${result}, depth16 ${side}x${side}, ${vertices.length/9} triangles, draws ${paired} vs ${draws-paired}, coverage ${covered.join("/")}, differing eyes ${distinct}, mismatches ${errors}`;
  }finally{
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,draw);gl.bindFramebuffer(gl.READ_FRAMEBUFFER,read);
    gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,array);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,pack);
    gl.useProgram(program);gl.bindTexture(gl.TEXTURE_2D_ARRAY,tex);
    gl.viewport(viewport[0],viewport[1],viewport[2],viewport[3]);
    gl.colorMask(color[0],color[1],color[2],color[3]);
    gl.depthFunc(func);gl.depthMask(write);
    switches.forEach((cap,i)=>flags[i]?gl.enable(cap):gl.disable(cap));
    layout.forEach((name,i)=>gl.pixelStorei(name,prior[i]));
    for(const free of clean.reverse())free();
  }
}

export function stereoProof(renderer:T.WebGLRenderer,scene:T.Scene):string{
  try{
    if(!renderer.xr.isPresenting)return "OVR_multiview2 needs XR";
    const gl=renderer.getContext() as WebGL2RenderingContext;
    const ext=gl.getExtension("OVR_multiview2") as Multiview|null;
    if(!ext||gl.getParameter(ext.MAX_VIEWS_OVR)<2)return "OVR_multiview2 unavailable";
    const views=renderer.xr.getCamera().cameras;
    if(views.length!==2)return "OVR_multiview2 needs two views";
    const vertices=sample(scene,views);
    if(!vertices.length)return "OVR_multiview2 no visible opaque sample";
    return probe(gl,ext,vertices,views);
  }catch(e){return "OVR_multiview2 failed, "+(e instanceof Error?e.message:"unknown");}
}
