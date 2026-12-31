import {afterEach,expect,it,vi} from "vitest";
import * as T from "three";
import {finishMirrorFace,mirrorPilot} from "../src/mirror-depth.js";
import {LocalReflection} from "../src/local-reflection.js";
import {site} from "../src/fx-data.js";

afterEach(()=>{Object.assign(mirrorPilot,{discard:false,checked:0,discarded:0,errors:0});});

function device(){
  const cube=new T.WebGLCubeRenderTarget(128);
  const props={__webglFramebuffer:Array.from({length:6},()=>({})),__webglDepthbuffer:Array.from({length:6},()=>({}))};
  let active:T.WebGLRenderTarget|null=cube,face=2,mip=0;
  const order:string[]=[];
  const gl={
    DRAW_FRAMEBUFFER:1,DRAW_FRAMEBUFFER_BINDING:2,DEPTH_ATTACHMENT:3,RENDERBUFFER:4,
    FRAMEBUFFER_ATTACHMENT_OBJECT_TYPE:5,FRAMEBUFFER_ATTACHMENT_OBJECT_NAME:6,
    FRAMEBUFFER_ATTACHMENT_DEPTH_SIZE:7,FRAMEBUFFER_ATTACHMENT_STENCIL_SIZE:8,
    isContextLost:()=>false,
    getParameter:vi.fn((_p:number)=>props.__webglFramebuffer[face]),
    getFramebufferAttachmentParameter:vi.fn((_target:number,_attachment:number,key:number):unknown=>
      key===5?4:key===6?props.__webglDepthbuffer[face]:key===7?24:0),
    invalidateFramebuffer:vi.fn((_target:number,_attachments:number[])=>{order.push("discard "+face);}),
  };
  const renderer={
    xr:{enabled:false},shadowMap:{enabled:true},properties:{get:()=>props},
    getContext:vi.fn(()=>gl),getRenderTarget:()=>active,getActiveCubeFace:()=>face,getActiveMipmapLevel:()=>mip,
    setRenderTarget:(t:T.WebGLRenderTarget|null,f=0,l=0)=>{
      active=t;face=f;mip=l;order.push("target "+face);
    },
    clear:()=>{},render:vi.fn(()=>{order.push("draw "+face+" "+active?.texture.generateMipmaps);}),
  };
  return {cube,gl,order,renderer,r:renderer as unknown as T.WebGLRenderer};
}

it("never queries GL by default and rejects nested, multisampled, sampled and XR buffers",()=>{
  const {cube,gl,r,renderer}=device();
  const finish=()=>finishMirrorFace(r,cube,2);
  finish();
  expect(renderer.getContext).not.toHaveBeenCalled();
  mirrorPilot.discard=true;
  r.xr.enabled=true;finish();r.xr.enabled=false;
  cube.depthBuffer=false;finish();cube.depthBuffer=true;
  cube.stencilBuffer=true;finish();cube.stencilBuffer=false;
  cube.samples=4;finish();cube.samples=0;
  cube.depthTexture=new T.DepthTexture(128,128);finish();cube.depthTexture=null;
  r.setRenderTarget(null);finish();r.setRenderTarget(cube,1);finish();
  r.setRenderTarget(cube,2,1);finish();r.setRenderTarget(cube,2);
  expect(renderer.getContext).not.toHaveBeenCalled();
  gl.getParameter.mockReturnValueOnce({});finish();
  gl.getFramebufferAttachmentParameter.mockReturnValueOnce(4).mockReturnValueOnce({});finish();
  gl.getFramebufferAttachmentParameter.mockReturnValueOnce(0);finish();
  expect(gl.invalidateFramebuffer).not.toHaveBeenCalled();
  finish();
  expect(gl.invalidateFramebuffer).toHaveBeenCalledExactlyOnceWith(gl.DRAW_FRAMEBUFFER,[gl.DEPTH_ATTACHMENT]);
});

it("finishes all six private faces after their draws, keeps final mips and restores the outer XR pass",()=>{
  const {r,renderer,order,cube,gl}=device(),job=new LocalReflection(),model=new T.Group();
  mirrorPilot.discard=true;
  r.setRenderTarget(cube,4,1);r.xr.enabled=true;
  job.schedule(site("Probe"));
  for(let i=0;i<6;i++){
    order.length=0;
    job.step(r,model,1,()=>[],0);
    expect(order).toEqual(["target "+i,"draw "+i+" "+(i===5),"discard "+i,"target 4"]);
    expect(r.getRenderTarget()).toBe(cube);
    expect(r.getActiveMipmapLevel()).toBe(1);
    expect(r.xr.enabled&&r.shadowMap.enabled).toBe(true);
  }
  expect(mirrorPilot.discarded).toBe(6);
  const live=job.uniforms.roomCube.value;
  expect(live).toBeTruthy();
  job.schedule(site("Probe"));
  gl.invalidateFramebuffer.mockImplementationOnce(()=>{throw Error("unsupported");});
  job.step(r,model,1,()=>[],0);
  expect(mirrorPilot.errors).toBe(1);
  expect(job.error).toBe(false);
  renderer.render.mockImplementationOnce(()=>{throw Error("aborted face");});
  job.step(r,model,1,()=>[],0);
  expect(gl.invalidateFramebuffer).toHaveBeenCalledTimes(7);
  expect(job.uniforms.roomCube.value).toBe(live);
  expect(r.xr.enabled&&r.shadowMap.enabled).toBe(true);
  expect(r.getRenderTarget()).toBe(cube);
  expect(r.getActiveCubeFace()).toBe(4);
  expect(r.getActiveMipmapLevel()).toBe(1);
});
