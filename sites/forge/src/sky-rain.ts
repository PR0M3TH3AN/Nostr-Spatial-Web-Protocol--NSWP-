import * as T from "three";
import type { Blockout } from "./blockout.js";

// First instances of the same rain draw. Sample at most one impact site
// per frame, in recipe metres, and let the vertices expand a short ripple.
const rings = 24;
export const rainLimit = { headset: 1536, desk: 2688, rings };

export class StormRain {
  readonly capacity = rainLimit.desk + rings;
  readonly uniforms = {
    hits: { value: Array.from({ length: rings }, () => new T.Vector4(0,0,0,-1)) },
    velocity: { value: new T.Vector3() },
  };
  private index = 0;
  private angle = 0;
  private impacts = 0;
  private wetTime = 0;
  reset() {
    this.impacts = this.wetTime = 0;
    for (const hit of this.uniforms.hits.value) hit.w = -1;
  }
  step(b:Blockout, dt:number, x:number, y:number, z:number, amount:number, small:boolean, busy:boolean) {
    const v=b.wind.vector.value;
    this.uniforms.velocity.value.set(v.x*v.z*4.6,-10.5,v.y*v.z*4.6);
    const count=rings+Math.ceil(amount*(small?rainLimit.headset:rainLimit.desk));
    this.wetTime+=dt*amount;
    for(const hit of this.uniforms.hits.value){
      if(hit.w>=0) {
        hit.w+=dt;
        if(hit.w>=.46)hit.w=-1;
      }
    }
    // Accumulate rain, not a fixed wait set by the first faint drizzle.
    if(busy || !b.soil)return count;
    this.impacts+=dt*amount*(small?36:54);
    if(this.impacts<1)return count;
    this.impacts%=1;
    this.angle=(this.angle+2.399963)% (2*Math.PI);
    const r=1.1+2.8*((this.index*13%rings)/rings);
    const hit=this.uniforms.hits.value[this.index];
    this.index=(this.index+1)%rings;
    const u=Math.round((x+r*Math.sin(this.angle))*1000), w=Math.round((z+r*Math.cos(this.angle))*1000);
    const ground=b.soil(u,w)??-Infinity;
    const water=b.water.visible?b.water.surfaceLevel(u,w):-Infinity;
    if(water>ground && b.water.ripples?.covers(u/1000,w/1000))return count;
    if(water<=ground && this.wetTime<1.25)return count;
    const level=Math.max(water,ground)/1000;
    if(level<y-4 || level>y-.25 || !Number.isFinite(level))return count;
    hit.set(u/1000,level+.012,w/1000,0);
    return count;
  }

  readonly vertex = `
    uniform vec4 hits[${rings}];
    uniform vec3 velocity;
    varying float ripple;
  `;
  readonly place = `
    ripple=0.;
    if(gl_InstanceID<${rings}){
      vec4 hit=hits[gl_InstanceID];
      if(hit.w<0.){ gl_Position=vec4(2.,2.,2.,1.);return; }
      float age=hit.w/.46;
      vec3 p=hit.xyz-vec3(0.,groundOffset,0.);
      // Rotate the front of the XY quad up, towards the eye.
      // Walking through a footprint or leaving it behind must not blow
      // a transparent quad up to fill the eye.
      float range=length(center-p);
      if(range<.75 || range>=5.){gl_Position=vec4(2.,2.,2.,1.);return;}
      p.xz+=vec2(position.x,-position.y)*(.055+.28*age);
      fade=(1.-age)*smoothstep(.75,1.,range)*(1.-smoothstep(3.,5.,range));
      ripple=1.;
      uvLocal=position.xy;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      return;
    }
    vec3 relative=mod(origin*.75+shift-center+5.25,10.5)-5.25;
    float d=length(relative);
    fade=smoothstep(.6,1.05,d)*(1.-smoothstep(4.26,5.25,d));
    if(fade<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
  `;
  readonly stretch = `
    // Both eyes project one falling segment. The same metres per second
    // sweep more of the view close up. Keep distant drops a pixel wide.
    vec3 fall=mat3(modelViewMatrix)*velocity;
    // Perspective derivative of xy / -z. Rotate it clockwise so even
    // when looking downwind the triangle faces this eye.
    vec2 slope=fall.z*view.xy-view.z*fall.xy;
    vec2 side=vec2(slope.y,-slope.x)/max(.001,length(slope));
    view.xyz+=fall*position.y*.012*(1.+.045*origin.z);
    view.xy+=side*position.x*max(.0032,.00154*d);
  `;
  readonly alpha = `
    if(ripple>.5){
      float radius=abs(length(uvLocal)-.38);
      gl_FragColor.a=opacity*fade*(1.-smoothstep(.012,.077,radius));
    }
  `;
}
