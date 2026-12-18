import * as T from "three";
import type { Day } from "./environment.js";

export function packGlobe(pixels: Uint8ClampedArray) {
  if (pixels.length !== 64 * 64 * 4) throw Error("Invalid planet map.");
  let raw = "";
  for (let i = 0; i < pixels.length; i += 4) {
    const rgb = (pixels[i]! >> 3) << 11 | (pixels[i + 1]! >> 2) << 5 | pixels[i + 2]! >> 3;
    raw += String.fromCharCode(rgb >> 8, rgb & 255);
  }
  return btoa(raw);
}

function globeTexture(encoded: string) {
  const raw = atob(encoded);
  const pixels = new Uint8Array(64 * 64 * 4);
  for (let i = 0; i < raw.length; i += 2) {
    const c = raw.charCodeAt(i) << 8 | raw.charCodeAt(i+1);
    pixels[i*2] = (c >> 11) * 255 / 31;
    pixels[i*2+1] = ((c >> 5) & 63) * 255 / 63;
    pixels[i*2+2] = (c & 31) * 255 / 31;
    pixels[i*2+3] = 255;
  }
  const map = new T.DataTexture(pixels, 64, 64);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = T.RepeatWrapping;
  return filtered(map);
}

function filtered(map: T.DataTexture) {
  map.generateMipmaps = true;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  return map;
}

// One shared, mip-filtered sky atlas. Scatter stars uniformly in direction,
// then project them onto the octahedron used by the dome shader.
let atlas: T.DataTexture | undefined;
function starField() {
  if (atlas) return atlas;
  const n = 1024, data = new Uint8Array(n*n);
  let seed = 321357;
  const rand = () => ((seed = (Math.imul(1664525,seed) + 1013904223) >>> 0) / 4294967296);
  for (let k = 0; k < 7200; k++) {
    const a = rand() * Math.PI * 2, y = rand()*2 - 1, r = Math.sqrt(1-y*y);
    const x = Math.sin(a)*r, z = Math.cos(a)*r;
    const norm = Math.abs(x) + Math.abs(z) + Math.abs(y);
    const u = y < 0 ? Math.sign(x)*(1-Math.abs(z)/norm) : x/norm;
    const v = y < 0 ? Math.sign(z)*(1-Math.abs(x)/norm) : z/norm;
    const i = Math.floor((u+1)*n*.5) + Math.floor((v+1)*n*.5)*n;
    data[i] = 12 + 243*rand()**4;
  }
  return atlas = filtered(new T.DataTexture(data, n, n, T.RedFormat));
}

export const celestialShader = `
uniform sampler2D starAtlas,globeMap;
uniform float starPower,bodyRadius;
uniform bool airless,giant,ringed,customMap;
uniform vec3 poleAxis,eastAxis,northAxis,phaseLight;

vec3 astronomy(vec3 c, vec3 d, float lit) {
  float visibility = airless ? 1. : (1.-lit)*smoothstep(.0,.16,d.y);
  if(visibility<=0.) return c;
  if(starPower>0.){
    vec2 uv=d.xz/dot(abs(d),vec3(1.));
    if(d.y<0.) uv=(1.-abs(uv.yx))*sign(uv);
    // Tighter cores keep the octahedral projection from turning the
    // bright stars into broad diamonds near the horizon.
    float star=texture2D(starAtlas,.5+.5*uv).r;
    star*=.38+1.2*smoothstep(.03,.54,star);
    c+=vec3(.79,.88,1.)*star*starPower*visibility;
  }
  if(bodyRadius<=0. || dot(d,poleAxis)<=0.) return c;
  vec2 p=vec2(dot(d,eastAxis),dot(d,northAxis))/bodyRadius;
  float radius=length(p);
  if(radius>2.46) return c;
  float edge=1.-smoothstep(.994,1.006,radius);
  if(edge>0.) {
    vec3 n=vec3(p,sqrt(max(0.,1.-radius*radius)));
    float light=smoothstep(-.028,.05,dot(n,phaseLight))*sqrt(max(0.,dot(n,phaseLight)));
    vec3 surface;
    if(customMap){
      vec2 uv=vec2(.5+atan(n.x,max(.0001,n.z))*.159155,.5-asin(clamp(n.y,-1.,1.))*.31831);
      surface=texture2D(globeMap,uv).rgb;
    }else{
      vec2 grain=texture2D(skyNoise,p*.53).rg;
      if(giant) {
        float bands=texture2D(skyNoise,vec2(p.x*.055,p.y*.85+grain.r*.065)).r;
        surface=mix(vec3(.22,.078,.045),vec3(1.,.82,.51),smoothstep(.17,.85,bands));
      }else{
        surface=vec3(.83,.91,1.)*(.49+.45*grain.r+.22*grain.g);
      }
    }
    c=mix(c,surface*glare*(.012+light*1.38),edge*visibility);
  }
  if(ringed){
    vec2 plane=mat2(.96,-.28,.28,.96)*p;
    float dist=length(vec2(plane.x,plane.y*3.3));
    float band=smoothstep(1.18,1.24,dist)*(1.-smoothstep(2.26,2.44,dist));
    band*=smoothstep(.015,.05,abs(dist-1.82));
    band*=plane.y<0.?1.:1.-edge;
    vec3 dust=mix(vec3(.36,.18,.085),vec3(.96,.82,.59),.5+.5*cos(dist*66.));
    c=mix(c,dust*glare,band*visibility*.78);
  }
  return c;
}`;

export class Celestial {
  readonly uniforms = {
    starAtlas: { value: null as T.DataTexture | null }, globeMap: { value: null as T.DataTexture | null },
    starPower: { value: 0 }, bodyRadius: { value: 0 },
    airless: { value: false }, giant: { value: false },
    ringed: { value: false }, customMap: { value: false },
    poleAxis: { value: new T.Vector3() }, eastAxis: { value: new T.Vector3() },
    northAxis: { value: new T.Vector3() }, phaseLight: { value: new T.Vector3() },
  };
  private encoded?: string;
  private cycle = 0;
  private initial = 0;
  phase = 0;

  apply(day: Day | undefined, glare: number, lit: number) {
    const u = this.uniforms;
    const encoded = day?.body === "Planet" ? day.globe : undefined;
    if (encoded !== this.encoded) {
      u.globeMap.value?.dispose();
      u.globeMap.value = encoded ? globeTexture(encoded) : null;
      this.encoded = encoded;
    }
    u.customMap.value = !!encoded;
    u.airless.value = !!day?.space;
    u.starPower.value = day && lit < 1 ? (day.stars ?? 70)*.021*glare : 0;
    if (u.starPower.value) u.starAtlas.value = starField();
    u.giant.value = day?.body === "Planet";
    u.ringed.value = u.giant.value && !!day?.rings;
    u.bodyRadius.value = !day || day.body === "None" ? 0 :
      Math.sin(T.MathUtils.degToRad((day.diameter ?? (u.giant.value ? 20 : 6))*.5));
    const az = T.MathUtils.degToRad(day?.bearing ?? 0), alt = T.MathUtils.degToRad(day?.altitude ?? 22);
    u.poleAxis.value.set(Math.sin(az)*Math.cos(alt),Math.sin(alt),-Math.cos(az)*Math.cos(alt));
    u.eastAxis.value.set(Math.cos(az),0,Math.sin(az));
    u.northAxis.value.crossVectors(u.eastAxis.value,u.poleAxis.value);
    const cycle = u.bodyRadius.value ? (day?.cycle ?? 0) * 60 : 0;
    const initial = (day?.phase ?? 50) * .01;
    if (!cycle || this.initial !== initial || this.cycle !== cycle) {
      this.initial = this.phase = initial;
      this.cycle = cycle;
      this.illuminate();
    }
  }
  advance(seconds: number) {
    if (!this.cycle) return;
    this.phase = (this.phase + seconds/this.cycle) % 1;
    this.illuminate();
  }
  private illuminate() {
    const a = this.phase * 2 * Math.PI;
    this.uniforms.phaseLight.value.set(Math.sin(a),0,-Math.cos(a));
  }
}
