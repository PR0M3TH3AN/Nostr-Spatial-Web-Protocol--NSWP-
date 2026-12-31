// Compile only. Never replace a running world's program, nor infer that a
// successful link proves stereo transforms, light space or transparent order.
import {LIMITS,watch} from "./program-limits.mjs";

export function stereoSource(source,vertex) {
  if(!/^#version 300 es\s*$/m.test(source))return null;
  const header="#version 300 es\n#extension GL_OVR_multiview2 : require\n"+
    (vertex?"layout(num_views=2) in;\n":"");
  // A macro named viewMatrix also replaces function parameters in
  // Three's light helpers. Use per-invocation globals instead. Respect
  // declarations behind feature switches such as normal mapping.
  const setup=[];
  const text=source.replace(/^#version 300 es[ \t]*$/m,header).replace(
    /^(\s*uniform\s+)(mat4|mat3|vec3)\s+(projectionMatrix|viewMatrix|modelViewMatrix|normalMatrix|cameraPosition)\s*;/gm,
    (_,prefix,type,name)=>{
      const id="fgStereo_"+name;
      setup.push("#ifdef HAS_"+id+"\n"+name+"="+id+"[int(gl_ViewID_OVR)];\n#endif");
      return prefix+type+" "+id+"[2];\n"+type+" "+name+";\n#define HAS_"+id+"\n";
    });
  if(!setup.length)return text;
  const main=/\bvoid\s+main\s*\(\s*(?:void\s*)?\)\s*\{/;
  return main.test(text)?text.replace(main,start=>start+"\n"+setup.join("\n")+"\n"):null;
}

export async function stereoPrograms(browser,page) {
  const pairs=await page.evaluate(()=>window.__limits.pairs());
  const variants=pairs.map(({v,f})=>({v:stereoSource(v,true),f:stereoSource(f,false)}));
  // Use a second context, so even linking failed variants cannot affect the
  // world's error state or the resource counts of the reference programs.
  const check=await browser.newPage();
  try {
    await check.evaluate(watch,{limits:LIMITS,refuse:false});
    return await check.evaluate(programs=>{
      const gl=document.createElement("canvas").getContext("webgl2");
      const ext=gl?.getExtension("OVR_multiview2");
      if(!ext||gl.getParameter(ext.MAX_VIEWS_OVR)<2)throw Error("No two-layer WebGL support");
      const logs=[];
      for(const {v,f} of programs){
        if(!v||!f)continue;
        const p=gl.createProgram();
        for(const [type,source] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){
          const s=gl.createShader(type);
          gl.shaderSource(s,source);
          gl.compileShader(s);
          gl.attachShader(p,s);
          if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))logs.push(gl.getShaderInfoLog(s).slice(0,240));
          gl.deleteShader(s);
        }
        gl.linkProgram(p);
      }
      if(gl.isContextLost()||gl.getError())throw Error("GL error testing stereo variants");
      return {tried:programs.length,list:window.__limits(),refused:window.__limits.unlinked(),logs};
    },variants);
  } finally {await check.close();}
}
