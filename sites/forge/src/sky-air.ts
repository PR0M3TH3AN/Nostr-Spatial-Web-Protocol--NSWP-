import * as T from "three";
import type { WorldKit } from "../../shared/world.js";
import type { Blockout } from "./blockout.js";
import type { Climate } from "./environment.js";
import { CloudSheet, bodyPars, bodyShift, bodyLight } from "./sky-body.js";

export type SkyEffect = "billows" | "towers" | "valley" | "front";
const smooth = T.MathUtils.smoothstep;
export function passage(distance:number) {
  // The front travels five metres per second. Distances are behind the leading gust.
  const flash = smooth(distance,69,71)*(1-smooth(distance,71,76));
  return {
    gust:smooth(distance,0,18)*(1-smooth(distance,137,175)),
    dark:smooth(distance,14,42)*(1-smooth(distance,115,153)),
    rain:smooth(distance,36,56)*(1-smooth(distance,109,135)),
    flash,
    rumble:smooth(distance,79,82)*(1-smooth(distance,82,99)),
  };
}

export const airVertex = `
uniform mat4 skyFromWorld, valleyBed;
uniform vec4 valley, stormLine;
uniform vec2 valleyCentre;
uniform vec3 cloudHead;
varying vec2 vWeather;
float mistAt(vec3 p){
  vec2 q=clamp((p.xz-valleyCentre)*valley.y+.5,0.,1.)*3.;
  vec4 x=max(1.-abs(q.x-vec4(0.,1.,2.,3.)),0.);
  vec4 z=max(1.-abs(q.y-vec4(0.,1.,2.,3.)),0.);
  float ground=dot(z,valleyBed*x);
  float floorY=mix(valley.z,ground,.48);
  float wave=.26*sin(.15*p.x+.087*p.z+valley.w);
  return 1.-smoothstep(.15,3.8,p.y-floorY+wave);
}
`;
export const airAtPoint = `
  vWeather=vec2(0.);
  if(valley.x>0. || stormLine.w>0.){
    vec3 skyPoint=(skyFromWorld*cloudP).xyz;
    if(valley.x>0.){
      float mist=mistAt(skyPoint)+mistAt(mix(skyPoint,cloudHead,.5))*2.+mistAt(cloudHead);
      vWeather.x=1.-exp(-.013*mist*distance(skyPoint,cloudHead));
    }
    if(stormLine.w>0.){
      float along=stormLine.z-dot(skyPoint.xz,stormLine.xy);
      vWeather.y=smoothstep(14.,42.,along)*(1.-smoothstep(115.,153.,along));
    }
  }
`;
export const airFragment = `
varying vec2 vWeather;
uniform vec3 valleyColor;
`;
export const airBlend = `
  if(vWeather.x>0.) gl_FragColor.rgb=mix(gl_FragColor.rgb,linearToOutputTexel(vec4(valleyColor,1.)).rgb,vWeather.x*.92);
`;
const airDome = `
  if(valley.x>0.) c=mix(c,valleyColor,.62*valley.x*(1.-smoothstep(.0,.11,abs(d.y))));
  float along=stormLine.z-dot(cloudHead.xz,stormLine.xy);
  if(stormLine.w>0. && along> -54. && along<174.){
    // Look into the wind. A ray meets the base, rolled lip and top of
    // the shelf at different elevations. The near edge passes overhead.
    vec2 wind=stormLine.xy;
    float arrival=smoothstep(-54.,-5.,along)*(1.-smoothstep(113.,174.,along));
    float across=dot(d.xz,vec2(-wind.y,wind.x));
    float into=-dot(d.xz,wind);
    // Keep the side of the bank textured when looking along the front.
    // A bare projection on the crosswind axis flattens at ninety degrees.
    float sweep=across*1.57/(1.+.61*into);
    vec2 uv=vec2(sweep+.13*into,d.y+.19*into);
    vec2 broad=texture2D(skyNoise,uv*vec2(.53,.89)+vec2(.28,-.004*along)).rg-.5;
    vec2 curls=texture2D(skyNoise,uv*vec2(1.72,3.4)+.14*broad-.006*along).rg-.5;
    float grit=texture2D(skyNoise,uv*vec2(5.,9.)+.12*curls).r-.5;
    float dist=1.46*(34.-along)+7.*broad.x;
    float span=inversesqrt(dist*dist+121.);
    float face=into*11.*span-d.y*dist*span;
    float curl=.124*broad.x+.069*curls.x+.022*grit;
    float scud=.039*broad.y+.027*curls.y+.013*grit;
    float lip=face+curl;
    float side=smoothstep(-.25,.35,into+.012*min(0.,along)+.029*max(0.,along-23.)+.19*broad.x);
    float foot=d.y-.079-.017*into-.028*broad.x-.029*curls.x-.018*grit-.26*scud;
    float top=lip+(.105+.11*broad.x+.061*curls.y)*max(.0,into);
    float shelf=smoothstep(-.018,.038,top)*smoothstep(-.013,.009,foot)*side;
    float fringe=1.-smoothstep(.0,.083,abs(top-.032+scud));
    float rolled=1.-smoothstep(.0,.112,abs(lip+.025));
    float overhang=1.-smoothstep(.0,.062,abs(foot-.036+.4*curl));
    float underside=smoothstep(-.02,.064,lip);
    float detail=.25*broad.x+.18*curls.x+.07*grit;
    vec3 steel=mix(vec3(.26,.30,.34),vec3(.046,.060,.087),underside);
    steel*=max(.21,.91+2.5*detail);
    steel+=vec3(.21,.20,.17)*(rolled*.59+overhang*.44+fringe*.96)*(.84+detail);
    steel*=1.-.42*(1.-smoothstep(.0,.033,abs(foot-.095+.49*curl+scud)));
    steel+=vec3(.24,.29,.37)*stormFlash*(.66+detail);
    // Distant rain hangs below the flat base. Broad, wind-slanted
    // bands converge into the haze before local particles start.
    float streak=texture2D(skyNoise,vec2(sweep+.46*d.y+.031*broad.x,.23*d.y-.002*along)*.98).r;
    float rain=smoothstep(-8.,25.,along+22.*into)*smoothstep(.14,.94,streak+.12*into+.31*broad.x);
    rain=mix(rain,.83,smoothstep(29.,55.,along)*.66);
    vec3 gap=mix(vec3(.57,.51,.35),vec3(.145,.175,.205),rain);
    float glowBand=side*(1.-smoothstep(.04,.21,d.y))*smoothstep(-.12,-.01,d.y);
    float daylight=.085+.92*lit;
    c=mix(c,gap*daylight,arrival*glowBand*.93);
    c=mix(c,steel*daylight,arrival*shelf);
  }
`;

export class SkyAir {
  readonly uniforms = {
    cloudFrame:{value:new T.Vector4()},
    cloudStyle:{value:0}, cloudView:{value:new T.Vector4()}, cloudHead:{value:new T.Vector3()},
    skyFromWorld:{value:new T.Matrix4()}, cloudSheet:{value:null as T.Texture|null},
    valley:{value:new T.Vector4(0,0,0,0)}, valleyColor:{value:new T.Color()},
    valleyCentre:{value:new T.Vector2()},
    valleyBed:{value:new T.Matrix4()}, stormLine:{value:new T.Vector4(0,0,0,0)}, stormFlash:{value:0},
  };
  form: "billows" | "towers" | undefined;
  valley = false;
  front = false;
  private frame=new T.Vector4();
  private sheet?: CloudSheet;
  private clock = 0;
  private phase = 0;
  private start?:number;
  private wind?: Blockout["wind"];
  private revision = -1;
  private row = 0;
  private low = Infinity;
  private centre=new T.Vector2();
  private samples = new T.Matrix4();
  private rain:Climate = { kind:"Rain", amount:0, channel:0, sound:0 };
  private stopped = false;
  constructor(private dome:T.ShaderMaterial) {
    Object.assign(dome.uniforms,this.uniforms);
    dome.fragmentShader=bodyPars+`
uniform vec4 valley,stormLine;
uniform vec3 valleyColor;
uniform float stormFlash;
`+dome.fragmentShader.replace("// cloud levels",bodyShift)
      .replace("// cloud lighting",bodyLight).replace("// weather at horizon",airDome);
  }
  get active(){return !!this.form || this.valley || this.front;}
  has(key:SkyEffect){return key==="front" || key==="valley" ? this[key] : this.form===key;}
  set(key:SkyEffect,on:boolean){
    if(this.has(key)===on)return;
    if(key==="front"){
      this.front=on;
      this.phase=0;
      this.start=undefined;
      this.clearFront();
    }else if(key==="valley"){
      this.valley=on;
      this.uniforms.valley.value.set(0,0,0,0);
      this.revision=-1;
      this.row=0;
    }else{
      this.form=on?key:undefined;
      this.uniforms.cloudStyle.value=this.form==="towers"?2:0;
      if(this.form!=="billows"){
        this.uniforms.cloudSheet.value=null;
        this.sheet?.dispose();
        this.sheet=undefined;
      }
    }
  }
  reset(){
    if(this.form)this.set(this.form,false);
    this.set("valley",false);
    this.set("front",false);
  }
  suspend(off:boolean){
    this.stopped=off;
    if(off){
      this.clearFront();
      this.uniforms.valley.value.x=0;
      this.uniforms.cloudStyle.value=0;
    }
  }
  private clearFront(){
    if(this.wind)this.wind.front=0;
    this.uniforms.stormLine.value.w=0;
    this.uniforms.stormFlash.value=0;
  }
  darkness(p:T.Vector3){
    const v=this.uniforms.stormLine.value;
    if(!v.w)return 0;
    const d=v.z-p.x*v.x-p.z*v.y;
    return smooth(d,14,42)*(1-smooth(d,115,153));
  }
  // Four height queries per frame, only on changes. Publish the complete
  // lowland surface together so no horizontal stripe tracks the brush.
  private bed(b:Blockout,busy:boolean){
    const v=this.uniforms.valley.value;
    const p=this.uniforms.cloudHead.value;
    const half=Math.min(b.halfExtent*.94,48000);
    const x0=b.halfExtent>52000?Math.round(p.x/24)*24:0;
    const z0=b.halfExtent>52000?Math.round(p.z/24)*24:0;
    if(this.revision!==b.terrainRevision || x0!==this.centre.x || z0!==this.centre.y){
      this.centre.set(x0,z0);
      this.revision=b.terrainRevision;
      this.row=0;
    }
    if(!busy && b.soil && this.row<4){
      const z=this.row;
      if(!z)this.low=Infinity;
      for(let x=0;x<4;x++){
        const ground=b.soil(x0*1000+Math.round(half*(2*x/3-1)),z0*1000+Math.round(half*(2*z/3-1)));
        const y=Number.isFinite(ground)?ground!/1000:NaN;
        if(Number.isFinite(y)) this.low=Math.min(this.low,y);
        this.samples.elements[x*4+z]=y;
      }
      if(++this.row===4 && Number.isFinite(this.low)){
        const data=this.uniforms.valleyBed.value.elements;
        this.samples.elements.forEach((h,i)=>data[i]=Number.isFinite(h)?h:this.low);
        this.uniforms.valleyCentre.value.copy(this.centre);
        v.y=500/half;
        v.z=this.low;
      }
    }
    v.w=this.clock*.12;
    v.x=+!!v.y;
    this.uniforms.valleyColor.value.copy(this.dome.uniforms.horizon.value).lerp(this.dome.uniforms.cloudTint.value,.31);
  }
  // Once in the page update, before wind and weather. Never in an eye or
  // reflection render. The scene's own wind, precipitation and audio resume
  // without any edit of the builder's settings or the Director's override.
  step(kit:WorldKit,b:Blockout,dt:number,busy:boolean,overview:boolean):Climate|undefined {
    if(!this.active || this.stopped || b.water.submerged){
      if(b.water.submerged)this.suspend(true);
      return;
    }
    const u=this.uniforms, sky=this.dome.uniforms, motion=kit.controls.theme.motion;
    if(motion)this.clock+=dt;
    if(this.valley)this.bed(b,busy);
    const small=!b.atmosphere.computer || !!kit.drawnWith?.renderer.xr.isPresenting;
    if(this.form==="billows" && kit.drawnWith && sky.coverage.value>0 && !busy){
      this.sheet??=new CloudSheet(sky.skyNoise.value);
      const f=sky.formation.value, off=sky.cloudEye.value, drift=sky.drift.value, scale=sky.skyLight.value.z;
      this.frame.set(f.x+off.x-drift.x,off.y-drift.y,scale*f.y,scale);
      u.cloudSheet.value=this.sheet.step(kit.drawnWith.renderer,sky.sunDir.value,.79-.6*sky.coverage.value,this.frame,small);
      u.cloudFrame.value.copy(this.sheet.frame);
    }
    u.cloudStyle.value=this.form==="towers"?(small?3:2):this.form && u.cloudSheet.value?1:0;
    if(!this.front)return;
    this.wind=b.wind;
    if(motion)this.phase+=dt;
    const a=b.wind.target.heading*Math.PI/180, x=Math.sin(a), z=-Math.cos(a);
    const length=b.halfExtent*.0015+90, travel=2*length+180;
    const p=u.cloudHead.value;
    this.start??=x*p.x+z*p.z-6;
    const head=(this.phase*5+length+this.start)%travel-length;
    u.stormLine.value.set(x,z,head,1);
    const here=passage(head-x*p.x-z*p.z);
    b.wind.front=here.gust;
    u.stormFlash.value=motion?here.flash:0;
    if(overview || !here.rain)return;
    this.rain.amount=here.rain*90;
    // Delayed low thunder shares the existing local rain source and effects bus.
    this.rain.sound=motion ? here.rumble*(b.state.climate?.sound??50) : 0;
    return this.rain;
  }
}
