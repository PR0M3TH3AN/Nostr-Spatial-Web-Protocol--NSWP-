import * as T from "three";
import type {WorldKit} from "../../shared/world.js";
import {quality,type Level} from "./quality-trials.js";

type Item={object:T.Object3D;material:T.Material;geometry:T.BufferGeometry;renderOrder:number};
type OpaquePass=(scene:T.Scene,camera:T.Camera,viewport:T.Vector4|undefined,items:Item[],
  draw:(items:Item[])=>void,resolve:()=>void,restore:()=>void)=>boolean;
export const pixels={width:0,height:0,samples:0,reason:"Native",passes:0};
export function pixelPlan(w:number,h:number,level:Level,sampling:Level,original:number){
  const scale=[1,.875,.75][level];
  return {width:Math.max(1,Math.round(w*scale)),height:Math.max(1,Math.round(h*scale)),
    samples:sampling===2?1:sampling===1?2:Math.max(1,original)};
}

const center=new T.Vector3(),eye=new T.Vector3();
// Never move translucent work, scopes, hands or controller UI into the
// reduced pass. Small nearby props get native coverage too.
export function nativeItem(item:Item,roots:readonly T.Object3D[],at:T.Vector3){
  const {object,material,geometry}=item;
  if(item.renderOrder>0||material.alphaTest>0||material.alphaToCoverage||!material.depthTest||
    !material.depthWrite||!material.colorWrite)return true;
  for(let p:T.Object3D|null=object;p;p=p.parent)if(roots.includes(p))return true;
  if((object as T.InstancedMesh).isInstancedMesh)return false;
  const sphere=geometry.boundingSphere;
  return !sphere || (sphere.radius*object.matrixWorld.getMaxScaleOnAxis()<=2 &&
    center.copy(sphere.center).applyMatrix4(object.matrixWorld).distanceToSquared(at)<4);
}

export function installWorldPixels(kit:WorldKit,policy:Pick<typeof quality,"world"|"samples">=quality){
  if(!kit.drawnWith||(!policy.world&&!policy.samples))return;
  const {renderer:r,camera:main,foreground}=kit.drawnWith;
  const gl=r.getContext() as WebGL2RenderingContext;
  const size=new T.Vector2(),world:Item[]=[],front:Item[]=[],back:Item[]=[];
  const quad=new T.Mesh(new T.BufferGeometry(),new T.ShaderMaterial({
    uniforms:{picture:{value:null},distanceMap:{value:null}},
    vertexShader:`varying vec2 at;
    void main(){at=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`,
    // The target contains display-encoded bytes. Copy them once, including
    // eye-local depth for later native geometry and soft particles.
    fragmentShader:`varying vec2 at;
    uniform sampler2D picture,distanceMap;
    void main(){
      float z=texture2D(distanceMap,at).r;
      if(z>=1.)discard;
      gl_FragDepth=z;
      gl_FragColor=texture2D(picture,at);
    }`,
    depthTest:true,depthWrite:true,depthFunc:T.AlwaysDepth,blending:T.NoBlending,toneMapped:false
  }));
  quad.geometry.setAttribute("position",new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  let target:T.WebGLRenderTarget|undefined,failed=false,sourceSamples=-1;
  const reset=()=>{
    target?.dispose();target=undefined;failed=false;sourceSamples=-1;
    Object.assign(pixels,{width:0,height:0,samples:0,reason:"Native"});
  };
  r.xr.addEventListener("sessionend",reset);
  r.xr.addEventListener("sessionstart",reset);
  r.domElement.addEventListener("webglcontextrestored",reset);
  const pass:OpaquePass=(scene,camera,viewport,items,draw,resolve,restore)=>{
    const saved=r.getRenderTarget();
    if(failed||scene!==kit.scene||scene.overrideMaterial||r.getScissorTest()||
      (r.xr.isPresenting ? !r.xr.enabled||!viewport||!saved||!r.xr.getCamera().cameras.some(c=>c===camera)
        : saved!==null||camera!==main))return false;
    if(viewport)size.set(viewport.z,viewport.w);else r.getDrawingBufferSize(size);
    if(size.x<2||size.y<2)return false;
    // Query the bound framebuffer, never infer sample count from a request.
    if(sourceSamples<0)sourceSamples=gl.getParameter(gl.SAMPLES) as number;
    const {width,height,samples}=pixelPlan(size.x,size.y,policy.world,policy.samples,sourceSamples);
    const space=saved?.texture.colorSpace??r.outputColorSpace;
    if(!target||target.width!==width||target.height!==height||target.texture.colorSpace!==space){
      target?.dispose();
      target=new T.WebGLRenderTarget(width,height,{depthTexture:new T.DepthTexture(width,height,T.UnsignedIntType),
        samples:samples===1?0:samples,colorSpace:space as T.ColorSpace,generateMipmaps:false});
      // Match native material program keys and tone mapping without applying
      // an additional hardware sRGB conversion.
      Object.assign(target,{isXRRenderTarget:true});
      quad.material.uniforms.picture.value=target.texture;
      quad.material.uniforms.distanceMap.value=target.depthTexture;
      try{
        r.setRenderTarget(target);
        const count=Math.max(1,gl.getParameter(gl.SAMPLES) as number);
        if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE||count!==samples){
          failed=true;pixels.reason="Native · requested smoothing unavailable";
        }else Object.assign(pixels,{width,height,samples:count,reason:width+" × "+height+" · "+count+"× MSAA"});
      }finally{r.setRenderTarget(saved);restore();}
      if(failed){target.dispose();target=undefined;return false;}
    }
    world.length=front.length=back.length=0;
    const roots=foreground?.()??[];
    eye.setFromMatrixPosition(camera.matrixWorld);
    for(const item of items){
      // Three inserts the background before all depth-writing items.
      if(!item.material.depthWrite&&!item.material.depthTest&&item.renderOrder<=0&&!world.length)back.push(item);
      else (nativeItem(item,roots,eye)?front:world).push(item);
    }
    if(!world.length)return false;
    if(back.length)draw(back);
    try{
      r.setRenderTarget(target);
      r.state.buffers.depth.setMask(true);r.state.buffers.color.setMask(true);
      r.clear(true,true,false);
      draw(world);
      resolve();
    }finally{r.setRenderTarget(saved);restore();}
    r.renderBufferDirect(camera,scene,quad.geometry,quad.material,quad,{start:0,count:3,materialIndex:0});
    if(front.length)draw(front);
    pixels.passes++;
    return true;
  };
  Object.assign(r,{forgeOpaque:pass});
}
