import * as T from "three";
import { quality } from "./quality-trials.js";
import { type Pack, type Channel } from "./fx-data.js";

// Inline, immutable 32² microtiles. Three layers share a single sampler.
export function encodeMap(pixels: Uint8ClampedArray, key: Channel) {
  if (pixels.length !== 4096) throw Error("Expected 32 × 32.");
  let out = "";
  for (let i = 0; i < 4096; i += 4) {
    if (key === "Color" || key === "Normal") out += String.fromCharCode(pixels[i], pixels[i + 1], pixels[i + 2]);
    else out += String.fromCharCode(key === "Opacity" && pixels[i + 3] < 255 ? pixels[i + 3] : pixels[i]);
  }
  return btoa(out);
}
export class PackedMaps {
  private key = "";
  readonly uniforms = {
    fgMaps: { value: null as T.DataArrayTexture | null },
    fgPack: { value: new T.Vector4(-1, 1, 0, 0) },
  };
  /** An Opacity picture is on. `discard` costs the chip its quick depth pass even where it never runs, so only then the walls' programs have it (light-programs.ts). */
  cut = false;
  set(p?: Pack) {
    const key = JSON.stringify(p ?? null);
    if (key === this.key) return;
    const u = this.uniforms;
    u.fgMaps.value?.dispose();
    u.fgMaps.value = null;
    this.key = key;
    u.fgPack.value.x = -1;
    this.cut = !!p?.maps.Opacity;
    if (!p) return;
    const tex = new Uint8Array(12288),
      maps = p.maps;
    function map(c: Channel) {
      return maps[c] ? atob(maps[c]!) : "";
    }
    const color = map("Color"),
      normal = map("Normal"),
      alpha = map("Opacity"),
      rough = map("Roughness"),
      metal = map("Metalness"),
      ao = map("Occlusion"),
      glow = map("Emission");
    for (let i = 0; i < 1024; i++) {
      const j = i * 4;
      for (let k = 0; k < 3; k++) {
        tex[j + k] = color ? color.charCodeAt(i * 3 + k) : 255;
        tex[4096 + j + k] = normal ? normal.charCodeAt(i * 3 + k) : k === 2 ? 255 : 128;
      }
      tex[j + 3] = alpha ? alpha.charCodeAt(i) : 255;
      tex[4096 + j + 3] = rough ? rough.charCodeAt(i) : 0;
      tex[8192 + j] = metal ? metal.charCodeAt(i) : 0;
      tex[8193 + j] = ao ? ao.charCodeAt(i) : 255;
      tex[8194 + j] = glow ? glow.charCodeAt(i) : 0;
      tex[8195 + j] = color ? 255 : 0;
    }
    const t = new T.DataArrayTexture(tex, 32, 32, 3);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.magFilter = T.LinearFilter;
    t.minFilter = T.LinearMipMapLinearFilter;
    t.generateMipmaps = t.needsUpdate = true;
    u.fgMaps.value = t;
    u.fgPack.value.set(p.slot === "gray" ? 7 : 8, 1000 / p.repeat, p.mix / 100, rough ? 1 : 0);
    // Reuse the roughness flag: upper bits indicate occupied slices.
    if (quality.materials) u.fgPack.value.w += (color || alpha ? 2 : 0) +
      (normal || rough ? 4 : 0) + (metal || ao || glow ? 8 : 0) + (color ? 16 : 0);
  }
}
export const sampleMaps = `
 vec2 fgUV=coatUV*fgPack.y;
 vec2 fgDX=dFdx(fgUV),fgDY=dFdy(fgUV);
 vec3 fgTS=vec3(0.,0.,1.);
 if(float(coatSlot)==fgPack.x && fgPack.z>0.){
   ${quality.materials ? `int layers=int(fgPack.w);
   vec4 c=(layers&2)!=0?textureGrad(fgMaps,vec3(fgUV,0.),fgDX,fgDY):vec4(1.);
   vec4 nMap=(layers&4)!=0?textureGrad(fgMaps,vec3(fgUV,1.),fgDX,fgDY):vec4(128./255.,128./255.,1.,0.);
   vec4 mask=(layers&8)!=0?textureGrad(fgMaps,vec3(fgUV,2.),fgDX,fgDY):vec4(0.,1.,0.,float((layers>>4)&1));` : `vec4 c=textureGrad(fgMaps,vec3(fgUV,0.),fgDX,fgDY);
   vec4 nMap=textureGrad(fgMaps,vec3(fgUV,1.),fgDX,fgDY);
   vec4 mask=textureGrad(fgMaps,vec3(fgUV,2.),fgDX,fgDY);`}
   float paint=fgPack.z;
   #ifdef FG_OPACITY
   if(mix(1.,c.a,paint)<.5)discard;
   #endif
   diffuseColor.rgb=mix(diffuseColor.rgb,pow(c.rgb,vec3(2.2)),mask.a*paint)*mix(1.,mask.g,paint);
   totalEmissiveRadiance+=diffuseColor.rgb*mask.b*paint;
   finishLight.x=mix(finishLight.x,nMap.a,${quality.materials ? "float(layers&1)" : "fgPack.w"}*paint);
   finishLight.yz=max(finishLight.yz,vec2(mask.r*paint));
   finishLight.w=1.;
   fgTS=mix(fgTS,nMap.xyz*2.-1.,paint);
 }`;
// A program without pictures of its own has nothing to lay on (light-programs.ts).
export const applyNormal = `
 #ifndef FG_NO_MAPS
 if(float(coatSlot)==fgPack.x){
   vec3 du=rx*fgDX.x+ry*fgDY.x,dv=rx*fgDX.y+ry*fgDY.y;
   float factor=inversesqrt(max(1.e-14,max(dot(du,du),dot(dv,dv))));
   vec3 mapped=normal*fgTS.z+(du*fgTS.x+dv*fgTS.y)*factor;
   if(dot(mapped,mapped)>.000001)normal=normalize(mapped);
 }
 #endif
`;
