import {expect,it,vi} from "vitest";
import * as T from "three";
import {stereoProof} from "../src/stereo-proof.js";

it("leaves unsupported XR paths alone",()=>{
  const r={xr:{isPresenting:false},getContext:vi.fn(()=>({getExtension:()=>null}))};
  expect(stereoProof(r as never,new T.Scene())).toContain("needs XR");
  expect(r.getContext).not.toHaveBeenCalled();
  r.xr.isPresenting=true;
  expect(stereoProof(r as never,new T.Scene())).toContain("unavailable");
});

it.each(["match","mismatch","empty","failure"])("compares both depth layers and restores bindings on %s",mode=>{
  const scene=new T.Scene(),g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute([-1,-1,-2,1,-1,-2,0,1,-2],3));
  g.computeBoundingSphere();
  scene.add(new T.Mesh(g,new T.MeshBasicMaterial()));
  const views=new T.ArrayCamera([-.03,.03].map(x=>{
    const eye=new T.PerspectiveCamera(70,1,.05,100);
    eye.position.x=x;eye.updateMatrixWorld();return eye;
  }));
  const ext={MAX_VIEWS_OVR:"views",framebufferTextureMultiviewOVR:vi.fn()};
  const state:Record<string,unknown>={views:2,VIEWPORT:[1,2,3,4],COLOR_WRITEMASK:[false,true,true,true],
    DRAW_FRAMEBUFFER_BINDING:"xr",READ_FRAMEBUFFER_BINDING:"read",CURRENT_PROGRAM:"prev",
    VERTEX_ARRAY_BINDING:"vao",DEPTH_FUNC:"GEQUAL",DEPTH_WRITEMASK:false};
  let layer=0,reads=0;
  const gl:Record<string,any>={
    getExtension:()=>ext,getParameter:(key:string)=>state[key]??null,isEnabled:(flag:string)=>flag==="BLEND",
    getShaderParameter:()=>mode!=="failure",getProgramParameter:()=>true,checkFramebufferStatus:()=>"FRAMEBUFFER_COMPLETE",
    framebufferTextureLayer:(_t:string,_a:string,_x:unknown,_l:number,i:number)=>{layer=i;},
    readPixels:(_x:number,_y:number,_w:number,_h:number,_f:string,_t:string,data:Uint8Array)=>{
      if(mode==="empty")return;
      data[0]=layer+(mode==="mismatch"&&reads===3?1:0);data[3]=255;reads++;
    }
  };
  // Mock resources and trace every binding, including the cleanup path.
  const context=new Proxy(gl,{get(target,key:string){
    if(key.toUpperCase()===key)return key;
    return target[key]??=vi.fn(()=>key.startsWith("create")?{}:undefined);
  }});
  const r={xr:{isPresenting:true,getCamera:()=>views},getContext:()=>context} as unknown as T.WebGLRenderer;
  const result=stereoProof(r,scene);
  if(mode==="failure")expect(result).toContain("failed");
  else{
    expect(result).toContain("OVR_multiview2 "+(mode==="empty"?"inconclusive":mode));
    expect(result).toContain("draws 1 vs 2");
    expect(gl.drawArrays).toHaveBeenCalledTimes(3);
    expect(gl.drawArrays).toHaveBeenCalledWith("TRIANGLES",0,3);
    expect(ext.framebufferTextureMultiviewOVR).toHaveBeenCalledTimes(2);
    expect(gl.shaderSource.mock.calls[0][1]).toContain("gl_ViewID_OVR");
  }
  expect(gl.bindFramebuffer).toHaveBeenCalledWith("DRAW_FRAMEBUFFER","xr");
  expect(gl.bindFramebuffer).toHaveBeenLastCalledWith("READ_FRAMEBUFFER","read");
  expect(gl.bindVertexArray).toHaveBeenLastCalledWith("vao");
  expect(gl.useProgram).toHaveBeenLastCalledWith("prev");
  expect(gl.viewport).toHaveBeenLastCalledWith(1,2,3,4);
  expect(gl.depthMask).toHaveBeenLastCalledWith(false);
  expect(gl.enable).toHaveBeenCalledWith("BLEND");
  expect(gl.deleteFramebuffer).toHaveBeenCalledTimes(2);
  expect(gl.deleteTexture).toHaveBeenCalledTimes(mode==="failure"?2:4);
});
