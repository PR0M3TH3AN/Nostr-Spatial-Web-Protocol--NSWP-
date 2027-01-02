import {quality} from "./quality-trials.js";
import * as T from "three";
import type { FullLayer } from "./effect-style.js";

// A device setting. The emitter, simulation and saved world stay identical.
const key = "forge.particles.softContacts";
let enabled = true;
try { enabled = localStorage.getItem(key) !== "off"; } catch { /* no storage */ }
export function softParticlesEnabled() { return enabled; }
export function setSoftParticles(on: boolean, save=true) {
  enabled = on;
  if (!save) return;
  try { localStorage.setItem(key, on ? "on" : "off"); } catch { /* session only */ }
}

const point = new T.Vector4();
// Framebuffer coordinates, not CSS pixels. Clip the union to this eye. Projecting
// a box through the near plane can invert its bounds, so use the viewport then.
export function contactRect(box: T.Box3, mvp: T.Matrix4, view: T.Vector4, out: T.Vector4) {
  const { x, y, z: w, w: h } = view;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  let behind = 0;
  for (let i=0; i<8; i++) {
    point.set((i&1 ? box.min : box.max).x, (i&2 ? box.min : box.max).y,
      (i&4 ? box.min : box.max).z, 1).applyMatrix4(mvp);
    if (point.w <= 0) { behind++; continue; }
    const u=x+w*(.5+.5*point.x/point.w), v=y+h*(.5+.5*point.y/point.w);
    x0=Math.min(x0,u); x1=Math.max(x1,u); y0=Math.min(y0,v); y1=Math.max(y1,v);
  }
  if (behind === 8) return out.set(0,0,0,0);
  if (behind) return out.set(x,y,x+w,y+h);
  return out.set(Math.max(x,Math.floor(x0)-1), Math.max(y,Math.floor(y0)-1),
    Math.min(x+w,Math.ceil(x1)+1), Math.min(y+h,Math.ceil(y1)+1));
}

export class ParticleContacts {
  private box = new T.Box3();
  private centers = new T.Box3();
  private anchor=new T.Vector3();
  private near=new T.Box3();
  private far=new T.Box3();
  private first=new T.Vector4();
  private second=new T.Vector4();
  private radius = 0;
  private angularRadius = 0;
  private mvp = new T.Matrix4();
  private view = new T.Vector4();
  private extent = new T.Vector2();
  private area = new T.Vector4();
  private gl?: WebGL2RenderingContext;
  private target?: WebGLFramebuffer;
  private map = { value: null as T.DepthTexture | null };
  private depth = { value: new T.Vector2() };
  private origin = { value:new T.Vector2() };
  private single = false;
  private active = false;
  private idle = 0;
  private lastSource?: WebGLFramebuffer | null;
  private checked = false;
  readonly stats = { copies:0, pixels:0, bytes:0 };
  reset() {
    this.centers.makeEmpty();
    this.near.makeEmpty();this.far.makeEmpty();
    this.radius = this.angularRadius = 0;
    this.stats.copies=this.stats.pixels=0;
  }
  add(p:T.Vector3, width:number, f:FullLayer) {
    if (!enabled || width<=.12 || f.edge>=55 || f.trail || (f.look!=="Soft" && f.look!=="Cloud")) return;
    // The visible mask is an ellipse inscribed in the billboard, including
    // when spinning. It has no depth extent in view space.
    const half=Math.max(f.wide,f.tall) / 200;
    this.radius = Math.max(this.radius, width * half);
    this.angularRadius = Math.max(this.angularRadius,.24 * half);
    if(quality.smoke===2){
      if(this.centers.isEmpty())this.anchor.copy(p);
      (this.anchor.distanceToSquared(p)<4?this.near:this.far).expandByPoint(p);
    }
    this.centers.expandByPoint(p);
  }
  finish() {
    this.active = !this.centers.isEmpty();
    if (this.active) this.idle=0;
    else if (this.checked && ++this.idle>=90) this.dispose();
    return this.active;
  }
  uniforms() { return { fgDepth:this.map, fgProjection:this.depth, fgDepthOrigin:this.origin }; }
  attach(mesh:T.Mesh) {
    mesh.onBeforeRender=(r,_scene,camera,_geometry,material)=>{
      if (!this.active) return;
      (material as T.ShaderMaterial).uniformsNeedUpdate=true;
      this.depth.value.set(0,0);
      if (!enabled || !(camera instanceof T.PerspectiveCamera) ||
          r.capabilities.logarithmicDepthBuffer || r.capabilities.reversedDepthBuffer) return;
      // Never sample from shadow, reflection, preview or picking targets.
      const rt=r.getRenderTarget();
      const layer=rt && r.xr.isPresenting && r.xr.getBaseLayer();
      if (rt && (!layer || !(rt as { isXRRenderTarget?:boolean }).isXRRenderTarget)) return;
      // Three binds its own depth24 FBO on an XRProjectionLayer. Chrome's
      // canvas and XRWebGLLayer use packed depth24/stencil8 even without stencil.
      let source: WebGLFramebuffer|null=null, packed=true;
      if (layer && "framebuffer" in layer) source=layer.framebuffer;
      else if (layer && rt) {
        const props=r.properties.get(rt) as {__webglMultisampledFramebuffer?: WebGLFramebuffer; __webglFramebuffer?: WebGLFramebuffer};
        const bound=props.__webglMultisampledFramebuffer ?? props.__webglFramebuffer;
        if (!bound || !rt.depthBuffer) return;
        source=bound;
        packed=rt.stencilBuffer;
      }
      r.getCurrentViewport(this.view);
      this.mvp.multiplyMatrices(camera.matrixWorldInverse,mesh.matrixWorld);
      this.box.copy(this.centers).applyMatrix4(this.mvp);
      // Match the vertex shader's angular cap even for a puff several
      // metres across right next to the viewer.
      const e=this.mvp.elements, radius=Math.min(this.radius*Math.hypot(e[0],e[1],e[2]),
        Math.max(0,-this.box.min.z)*this.angularRadius);
      this.box.min.x-=radius; this.box.min.y-=radius;
      this.box.max.x+=radius; this.box.max.y+=radius;
      const {x,y,z,w}=contactRect(this.box,camera.projectionMatrix,this.view,this.area);
      if (z<=x || w<=y) return;
      // Only split widely separated plumes when a second blit more
      // than halves a large copy. Both regions share one texture offset.
      const total=(z-x)*(w-y),a=this.first,b=this.second;
      let split=false;
      if(total>128*1024&&!this.far.isEmpty()){
        const project=(group:T.Box3,to:T.Vector4)=>{
          this.box.copy(group).applyMatrix4(this.mvp);
          this.box.min.x-=radius;this.box.min.y-=radius;
          this.box.max.x+=radius;this.box.max.y+=radius;
          contactRect(this.box,camera.projectionMatrix,this.view,to);
          return to.z>to.x && to.w>to.y && to.x>=x && to.y>=y && to.z<=z && to.w<=w;
        };
        split=project(this.near,a)&&project(this.far,b)&&
          (a.z-a.x)*(a.w-a.y)+(b.z-b.x)*(b.w-b.y)<total*.5;
      }
      const gl=r.getContext() as WebGL2RenderingContext;
      if (rt) this.extent.set(rt.width,rt.height); else r.getDrawingBufferSize(this.extent);
      const full=this.extent;
      if (full.x*full.y>9*1024*1024 || x<0 || y<0 || z>full.x || w>full.y) return;
      const texture=this.map.value;
      const changed=!this.checked || this.gl!==gl || this.lastSource!==source;
      // A multisampled source requires identical coordinates. A scissor
      // would also clip a shifted blit. Keep both cases on the old path.
      const single=quality.smoke && (changed?gl.getParameter(gl.SAMPLES)===0:this.single);
      const shift=!!single && !(camera instanceof T.ArrayCamera) && !rt?.scissorTest && !r.getScissorTest();
      const width=shift?Math.min(full.x, Math.max(texture?.image.width??0,128*Math.ceil((z-x)/128))):full.x;
      const height=shift?Math.min(full.y, Math.max(texture?.image.height??0,128*Math.ceil((w-y)/128))):full.y;
      if (changed || (texture && (texture.image.width!==width || texture.image.height!==height))) {
        this.dispose();
        this.gl=gl;
        this.lastSource=source;
        this.single=!!single;
        this.checked=true;
        gl.canvas.addEventListener("webglcontextrestored",this.restored);
        if (gl.getParameter(gl.DEPTH_BITS)!==24 || gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING)!==source) return;
        const depth = new T.DepthTexture(width,height,packed ? T.UnsignedInt248Type : T.UnsignedIntType,undefined,undefined,undefined,
          T.NearestFilter,T.NearestFilter,1,packed ? T.DepthStencilFormat : T.DepthFormat);
        depth.needsUpdate=true;
        r.initTexture(depth);
        const handle=(r.properties.get(depth) as { __webglTexture?:WebGLTexture }).__webglTexture;
        const target=gl.createFramebuffer();
        if (!target || !handle) { gl.deleteFramebuffer(target); depth.dispose(); return; }
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,target);
        gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER,packed ? gl.DEPTH_STENCIL_ATTACHMENT : gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,handle,0);
        gl.drawBuffers([gl.NONE]);
        const ok=gl.checkFramebufferStatus(gl.DRAW_FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,source);
        if (!ok) { gl.deleteFramebuffer(target); depth.dispose(); return; }
        this.map.value=depth; this.target=target; this.stats.bytes=4*width*height;
      }
      if (!this.target) return;
      // WebGL2 MSAA resolves require identical source and destination bounds.
      // Leave Three's read binding, viewport, scissor and texture state intact.
      // Three may leave READ null after an MSAA resolve even while DRAW
      // targets the projection layer. Preserve its cached binding exactly.
      const read=rt ? gl.getParameter(gl.READ_FRAMEBUFFER_BINDING) : null;
      if (read!==source) gl.bindFramebuffer(gl.READ_FRAMEBUFFER,source);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,this.target);
      this.origin.value.set(shift?x:0,shift?y:0);
      try{
        const ox=this.origin.value.x,oy=this.origin.value.y;
        const blit=(q:T.Vector4)=>{
          gl.blitFramebuffer(q.x,q.y,q.z,q.w,q.x-ox,q.y-oy,q.z-ox,q.w-oy,gl.DEPTH_BUFFER_BIT,gl.NEAREST);
          this.stats.copies++;
          this.stats.pixels+=(q.z-q.x)*(q.w-q.y);
        };
        if(split){blit(a);blit(b);}else blit(this.area);
      }finally{
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,source);
        if (read!==source) gl.bindFramebuffer(gl.READ_FRAMEBUFFER,read);
      }
      const proj=camera.projectionMatrix.elements;
      this.depth.value.set(proj[10],proj[14]);

    };
  }
  private restored=()=>this.dispose();
  dispose() {
    if(this.target) this.gl?.deleteFramebuffer(this.target);
    this.gl?.canvas.removeEventListener("webglcontextrestored",this.restored);
    this.map.value?.dispose();
    this.map.value=null;
    this.target=undefined;
    this.lastSource=undefined;
    this.gl=undefined;
    this.checked=false;
    this.stats.bytes=0;
  }
}

// Both sprite programs use the same eligibility rules as add(). A zero
// fade width keeps hard particles on their original blend path in mixed batches.
export const contactVertex = `
      bool fog=diameter.y>=0. && diameter.y<.55 && diameter.x>.12;
      #ifdef EVERY_LOOK
        fog=fog && build.w==0. && (look.x<.5 || abs(look.x-2.)<.5);
      #endif
      fgSoft=vec2(-p.z, fog ? min(size*.32,.18*scale)*smoothstep(.12,.20,diameter.x) : 0.);
`;
export const contactFragment = `
      if(fgProjection.y!=0. && fgSoft.y>0.){
        float d=texelFetch(fgDepth,ivec2(gl_FragCoord.xy${quality.smoke?"-fgDepthOrigin":""}),0).r;
        float surface=fgProjection.y/(2.*d-1.+fgProjection.x);
        gl_FragColor.a*=smoothstep(0.,max(.0001,fgSoft.y),surface-fgSoft.x);
      }
`;
