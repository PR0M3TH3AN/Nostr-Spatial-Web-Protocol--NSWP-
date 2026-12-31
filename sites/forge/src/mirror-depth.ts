import type * as T from "three";
import {x10Try} from "./address.js";
import {renderDefaults} from "./render-defaults.js";

// Startup experiment. No framebuffer queries in the normal capture path.
export const mirrorPilot={
  discard:renderDefaults.discardMirrorDepth||x10Try&&typeof location!=="undefined"&&new URLSearchParams(location.search).get("mirrorDepth")==="discard",
  checked:0,discarded:0,errors:0,
};

type FaceBuffers={
  __webglFramebuffer?:WebGLFramebuffer[];
  __webglDepthbuffer?:WebGLRenderbuffer[];
};

// Only for a private, single-sample cube that is cleared before each
// capture. Its readers and its mip chain use color (including alpha).
// Three handles its own multisample resolves and discards. Don't rebind
// anything if a nested draw left a different framebuffer in place.
export function finishMirrorFace(renderer:T.WebGLRenderer,cube:T.WebGLCubeRenderTarget,face:number){
  if(!mirrorPilot.discard)return;
  mirrorPilot.checked++;
  try{
    if(renderer.xr.enabled||(cube as {isXRRenderTarget?:boolean}).isXRRenderTarget||
      !cube.isWebGLCubeRenderTarget||!cube.depthBuffer||cube.depthTexture||cube.stencilBuffer||cube.samples!==0||
      renderer.getRenderTarget()!==cube||renderer.getActiveCubeFace()!==face||renderer.getActiveMipmapLevel()!==0)return;
    const props=renderer.properties.get(cube) as FaceBuffers;
    const fbo=props.__webglFramebuffer?.[face],depth=props.__webglDepthbuffer?.[face];
    if(!fbo||!depth)return;
    const gl=renderer.getContext() as WebGL2RenderingContext;
    if(!gl.invalidateFramebuffer||gl.isContextLost()||gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING)!==fbo)return;
    const depthInfo=(key:number)=>gl.getFramebufferAttachmentParameter(gl.DRAW_FRAMEBUFFER,gl.DEPTH_ATTACHMENT,key);
    if(depthInfo(gl.FRAMEBUFFER_ATTACHMENT_OBJECT_TYPE)!==gl.RENDERBUFFER||
       depthInfo(gl.FRAMEBUFFER_ATTACHMENT_OBJECT_NAME)!==depth||
       !(depthInfo(gl.FRAMEBUFFER_ATTACHMENT_DEPTH_SIZE)>0)||depthInfo(gl.FRAMEBUFFER_ATTACHMENT_STENCIL_SIZE)!==0)return;
    gl.invalidateFramebuffer(gl.DRAW_FRAMEBUFFER,[gl.DEPTH_ATTACHMENT]);
    mirrorPilot.discarded++;
  }catch{
    // A missing renderer property or unsupported hint never retires a good cube.
    mirrorPilot.errors++;
  }
}
