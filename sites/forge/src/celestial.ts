import * as T from "three";
import { prepareStars, starField } from "./star-field.js";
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

export const celestialShader = `
uniform samplerCube starAtlas;
uniform sampler2D globeMap;
uniform float starPower,bodyRadius;
uniform bool airless,giant,ringed,customMap;
uniform vec3 poleAxis,eastAxis,northAxis,phaseLight;

vec3 astronomy(vec3 c, vec3 d, float lit) {
  // begin stars
  vec3 behind=c;
  float visibility = airless ? 1. : (1.-lit)*smoothstep(.0,.16,d.y);
  if(starPower>0.){
    // Measure angles in reference pixels before differentiating. In a
    // 1760-high, 90 degree eye, half a focal length off axis gives
    // 880 * (1 + .5*.5)^.75 = 1040 pixels/radian by solid angle.
    highp vec3 ray=d*1040.;
    highp vec3 dx=dFdx(ray), dy=dFdy(ray);
    if(visibility>0.){
      highp vec4 s=textureLod(starAtlas,d,0.);
      if(s.a>0.){
        highp vec3 turn=cross(ray,s.xyz);
        highp float tone=dot(d,s.xyz);
        // Solid angle per pixel relative to the reference. Invert the
        // full pixel basis so the core stays round at the edge of an eye.
        highp float area=abs(dot(cross(dx,dy),d));
        highp float inv=1./max(area*tone,.0001);
        highp vec2 offset=vec2(dot(turn,dy),dot(turn,dx))*inv;
        // Limit gain to 6 and peak light to 4 before exposure. Spread
        // any excess over a wider core to keep the star's total light.
        highp float gain=1./max(area,max(1./6.,s.a*.25));
        highp float r2=dot(offset,offset)*(area*gain);
        float light=s.a*exp2(-2.32*r2);
        vec3 tint=vec3(.74,.86,1.)+(tone-.5)*vec3(.26,.06,-.27);
        c+=tint*(gain*light*starPower*visibility);
      }
    }
  }
  if(visibility<=0.) return c;
  // end stars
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
    // Twilight fades the body into the sky, never into the stars behind it.
    c=c*(1.-edge)+edge*mix(behind,surface*glare*(.012+light*1.38),visibility);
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
  static prepareStars = prepareStars;
  readonly uniforms = {
    starAtlas: { value: null as T.CubeTexture<T.DataTexture> | null }, globeMap: { value: null as T.DataTexture | null },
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
    u.starPower.value = day && (day.space || lit < 1) ? (day.stars ?? 70)*.021*glare : 0;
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
