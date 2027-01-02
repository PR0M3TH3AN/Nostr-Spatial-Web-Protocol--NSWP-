import {WaterLamps,waterLampsGLSL} from "./water-lamps.js";
import {BedLight,bedLightBuild,bedLightPars,bedLightApply} from "./bed-light.js";
import {Ripples} from "./ripples.js";
import {rippleBuild,ripplePars} from "./ripple-shader.js";
import {rainRingsGLSL} from "./rain-film.js";
import { Crags } from "./crags.js";
import { Ribbons } from "./ribbons.js";
import { Spray } from "./spray.js";
import {Coast} from "./coast.js";
import * as T from "three";
import type { WorldKit } from "../../shared/world.js";
import type { WaterFX } from "./environment.js";
import type { Paint, WaterStyle } from "./catalog.js";
import { waterHeight, type Landscape } from "./landscape.js";
import { currentOf, drawnWater, isMixed, isRiver, oceanRing, openSea, partAt, partsOf, stillOf, waterGeometry, waterGeometrySteps } from "./water-geometry.js";
import { waterWays, type OwnBodies, type SeaLakes } from "./own-bodies.js";
import type { OwnWater } from "./own-waters.js";
import { isDry, stillThere, waterHit, whichWater, type ChosenWater } from "./water-choice.js";
import { Look } from "./water-look.js";
import { liftAt, swellGLSL } from "./swell.js";
import { FINEST, newSea, restAt, seaAt, seaGLSL, shoreAt, surfHeight, swellHeight } from "./sea.js";
import { besideSea, fadeGLSL, reachGLSL } from "./sea-reach.js";
import { SeaGrid } from "./sea-grid.js";
import { bedGLSL, seaFragment, seaVertex } from "./sea-shader.js";
export { waterGeometry };
import type { Wind } from "./wind.js";
import { mirrorStrength, shineGLSL, waterMirrorLight, waterMirrorPars } from "./mirror-light.js";
import { torchBeside, torchUniforms } from "./flashlight-shader.js";
import { weatherTile } from "./weathering.js";

// Check the actual replacement buffers, including worker results, once at lay.
// Leave large sheets on the general path to bound the cost of a brush stroke.
// The ocean ring sharing this material has zero current and impact by construction.
function stillSheetProgram(g:T.BufferGeometry){
  const n=g.getAttribute("position")?.count;
  if(!n || n>65536)return false;
  const zero=(a:T.BufferAttribute|T.InterleavedBufferAttribute,size:number)=>{
    if(!(a instanceof T.BufferAttribute)||a.itemSize!==size||a.count!==n)return false;
    const data=a.array;
    for(let i=0;i<data.length;i++)if(data[i]!==0)return false;
    return true;
  };
  return zero(g.getAttribute("current"),4)&&zero(g.getAttribute("impact"),1);
}

function stillProgram(m:T.ShaderMaterial,still:boolean){
  if(still===!!m.defines.FG_STILL)return;
  if(still)m.defines.FG_STILL=1;else delete m.defines.FG_STILL;
  m.needsUpdate=true;
}

// Each existing material gets one program. A shared vertex with current
// disqualifies both groups, even when they name different bodies of water.
// Bound the scan across all groups and fall back to the general shader.
function choosePrograms(g:T.BufferGeometry,materials:T.ShaderMaterial|T.ShaderMaterial[]){
  if(!Array.isArray(materials)){
    stillProgram(materials,stillSheetProgram(g));
    return;
  }
  const index=g.index,flow=g.getAttribute("current"),impact=g.getAttribute("impact");
  const n=g.getAttribute("position")?.count, moving=new Set<T.ShaderMaterial>();
  if(!index||!n||!(flow instanceof T.BufferAttribute)||flow.count!==n||flow.itemSize!==4||
     !(impact instanceof T.BufferAttribute)||impact.count!==n||impact.itemSize!==1){
    for(const m of materials)stillProgram(m,false);
    return;
  }
  // A large index buffer may still reference a small, wholly still sheet.
  // Preserve its existing fast path before budgeting a per-group scan.
  if(index.count>65536 && stillSheetProgram(g)){
    for(const m of materials)stillProgram(m,true);
    return;
  }
  let left=65536;
  for(const {start,count,materialIndex} of g.groups){
    const m=materials[materialIndex??0];
    if(!m||moving.has(m))continue;
    if(count>left||start<0||start+count>index.count){moving.add(m);continue;}
    const a=flow.array,b=impact.array;
    for(let i=start;i<start+count;i++){
      const v:number=index.array[i],k=v*4;
      left--;
      if(b[v]!==0||a[k]!==0||a[k+1]!==0||a[k+2]!==0||a[k+3]!==0){
        moving.add(m);break;
      }
    }
  }
  for(const m of materials)stillProgram(m,!moving.has(m));
}

export class Water {
  readonly lamps=new WaterLamps();
  readonly bedLight=bedLightBuild?new BedLight():undefined;
  readonly ripples=rippleBuild?new Ripples(this):undefined;
  readonly coast:Coast;
  readonly spray:Spray;
  readonly crags:Crags;
  readonly ribbons:Ribbons;
  /** The world's own settings. */
  private world = new Look();
  /** All of them by their number: the world's, then those of each water with settings of its own. */
  private looks = [this.world];
  private own?: OwnBodies;
  private paint: Pick<Paint, "finishes" | "waterFX" | "water"> = {};
  private waters?: OwnWater[];
  /** The open sea's settings. */
  private get seaLook() { return this.looks[this.own?.sea ?? 0] ?? this.world; }
  /** What the shore is worked out from. */
  get shoreFX(): WaterFX | undefined {
    const fx = this.paint.waterFX;
    return this.waters ? { ...fx, surf: this.comes ? this.seaLook.surf : undefined } : fx;
  }
  private surface = new T.Vector4();
  // Shared by the water materials. A test may borrow it without editing a finish.
  get reflectionAmount() { return this.surface.w; }
  set reflectionAmount(value: number) { this.surface.w = value; }
  readonly sky = new T.Color();
  readonly ambient = new T.Color(1,1,1);
  readonly sunlight = new T.Vector4(0, 1, 0, -1);
  private time = { value: 0 };
  private load = { value: 0 };
  get pressure(){return this.load.value;}
  set pressure(value:number){
    this.spray.pressure = this.load.value = T.MathUtils.clamp(value,0,1);
  }
  private haze = new T.FogExp2(0, 0);
  private prior?: T.Scene["fog"];
  private underwater = false;

  private release?: () => void;
  private plan?: Landscape;
  get visible(){return this.mesh.visible||this.rolling;}
  /** The water at a point, in millimetres, for settings of its own. None on dry ground: the sea's level lies under the land too. */
  which(x:number,y:number,z:number,bed=false){
    const plan=this.plan, level=plan?.wet ? Math.abs(x)>plan.half||Math.abs(z)>plan.half ? plan.sea??-Infinity : this.waterLevel(x,z) : -Infinity;
    return plan && (bed ? y<level : y<=level+20) ? whichWater(plan,x,z,this.coast,this.waters,this.own) : undefined;
  }
  /** Whether a water that was chosen is still there. */
  there(w:ChosenWater){
    if(!this.plan?.wet)return false;
    if(w.kind!=="pool")return stillThere(this.plan,w,this.coast);
    // It is asked at every look at the page, and following all of a pool's water takes a while.
    const {pool}=this, at=this.coast.texture.version;
    if(pool?.w!==w||pool.plan!==this.plan||pool.at!==at)this.pool={w,plan:this.plan,at,there:stillThere(this.plan,w,this.coast)};
    return this.pool!.there;
  }
  private pool?:{w:ChosenWater;plan:Landscape;at:number;there:boolean};
  /** Whether an entry stands on dry ground, and so sets nothing. */
  readonly dry=(w:OwnWater)=>!this.plan?.wet || isDry(this.plan,w,this.coast);
  /** Where the open sea's own settings are kept. */
  get seaEntry(){return this.own?.sea ? this.waters?.[this.own.sea-1] : undefined;}
  /** Where a ray meets water, in metres, before it has gone so far. */
  hit(o:T.Vector3,d:T.Vector3,far:number){return this.plan?.wet ? waterHit(o,d,far,(x,z)=>this.waterLevel(x,z),this.plan.half,this.plan.sea) : undefined;}
  /** The level water, in millimetres. */
  waterLevel(x:number,z:number){return waterHeight(this.plan,x,z);}
  private sea?:number;
  /** Beside a rolling sea: where rivers and higher lakes keep their own surface. */
  private beside?:Uint8Array;
  /** The water as it is drawn now, waves and all, in millimetres. What floats stands on this. */
  surfaceLevel(x:number,z:number){
    const level=this.waterLevel(x,z), plan=this.plan;
    if(level!==-Infinity && plan && this.rolling){
      const span=plan.half/500, ocean=this.base.uniforms.ocean.value, u=x/1000, v=z/1000, reach=this.coast.reach;
      const {depth,away}=shoreAt(this.coast,u,v,span,ocean), {waves:open,share}=reach.at(u,v,span);
      // The same water the sheet has gathered under its crests here (sea-shader.ts).
      const from=restAt(u,v,this.rolls,(a,b)=>{
        const r=reach.at(a,b,span), rim=ocean?1:T.MathUtils.smoothstep(span/2-Math.max(Math.abs(a),Math.abs(b)),0,3);
        const land=shoreAt(this.coast,a,b,span,ocean);
        return {depth:land.depth,pull:r.waves*r.share**3*rim*T.MathUtils.smoothstep(land.away,0,12)};
      });
      const swell=swellHeight(from.x,from.z,from.x===u&&from.z===v?depth:shoreAt(this.coast,from.x,from.z,span,ocean).depth,this.rolls);
      const there=from.x===u&&from.z===v?{waves:open,share}:reach.at(from.x,from.z,span);
      const rise=1000*there.waves*there.share*(swell+surfHeight(u,v,depth,away,this.rolls));
      const own=share<1&&this.beside ? this.ownSurface(plan,x,z,level) : level;
      return own+((plan.sea??level)-own)*share+rise;
    }
    return level===-Infinity || !plan ? level : this.ownSurface(plan,x,z,level);
  }
  /** A river's or a lake's own surface, with its own waves. */
  private ownSurface(plan:Landscape,x:number,z:number,level:number){
    const part=this.own ? partAt(plan,this.own,x/1000,z/1000) : 0, calm=this.looks[stillOf(part)]??this.world, flow=this.looks[currentOf(part)]??this.world;
    if(!(calm.still.x>0 || flow.current.x>0))return level;
    const half=plan.half/1000, ocean=this.base.uniforms.ocean.value;
    const height=drawnWater(plan,this.sea,x/1000,z/1000,(a,b,river)=>
      ((river<1?(1-river)*liftAt(a,b,river>0,half>160,calm.still,calm.heading,calm.calmBeat):0)
        + (river>0?river*liftAt(a,b,true,half>160,flow.current,flow.heading,flow.streamBeat):0))
        * (ocean ? T.MathUtils.smoothstep(half-Math.max(Math.abs(a),Math.abs(b)),0,6) : 1),this.beside,this.own);
    return height===undefined ? level : height*1000;
  }
  private base = new T.ShaderMaterial({
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      forceSinglePass: true,
      uniforms: {
        basin: { value: this.world.still },
        stream: { value: this.world.current },
        heading: { value: this.world.heading },
        froth: { value: this.world.foam },
        surface: { value: this.surface },
        optics:{value:this.world.optics},shoreMap:{value:null},waterSpan:{value:64},ocean:{value:false},
        zenith:{value:new T.Color()},skyLight:{value:new T.Vector3()},coverage:{value:0},formation:{value:new T.Vector2(0,1)},drift:{value:new T.Vector2()},
        skyTint: { value: this.sky }, cloudTint: { value: new T.Color() },
        ambientTint: { value: this.ambient },
        sunlight: { value: this.sunlight },
        submerged: { value: false },
        clockS: this.time,
        calmBeat: { value: this.world.calmBeat },
        streamBeat: { value: this.world.streamBeat },
        pressure: this.load,
        waterColor: { value: this.world.tint },
        depthColor: { value: this.world.deep },
        grain: { value: weatherTile() },
        ...this.ripples?.uniforms,
        ...this.bedLight?.uniforms,
        ...torchUniforms,
        ...this.lamps.uniforms,
      },
      vertexShader: `
      attribute vec4 current;
      attribute vec2 design;
      attribute float channel,shore,lateral,impact;
      varying float bank;
      #ifndef FG_STILL
      varying float across,landing;
      varying vec2 pattern;
      varying vec4 flow;
      #endif
      uniform vec4 basin,stream;
      #ifdef SEA
      ${seaGLSL}
      ${reachGLSL}
      uniform vec2 viewer;
      uniform float still;
      // Where the sea's sheet stands here: how high its waves lift it, and how much of the water is the sea's.
      vec2 seaRise(vec2 at){
        vec2 r=reachAt(at),off=abs(at-viewer);
        return vec2(r.y>0.?r.x*r.y*seaHeight(at,shoreAt(at),max(${FINEST},max(off.x,off.y)/18.)):0.,r.y);
      }
      #else
      uniform float waterSpan;
      uniform bool ocean;
      #endif
      uniform vec2 heading;
      uniform sampler2D grain;
      uniform vec4 calmBeat,streamBeat;
      ${swellGLSL}
      #ifdef OWN
      // The river's waves can go another way than the lake's.
      uniform vec2 streamHeading;
      varying float eased;
      #define heading streamHeading
      ${swellGLSL.replace("swell(","flowSwell(")}
      #undef heading
      #else
      #define flowSwell swell
      #endif
      varying vec3 p,eye;
      varying float lift;
      void main(){
        #ifndef FG_STILL
        pattern=design;
        flow=current;across=lateral;landing=impact;
        #endif
        #ifdef OWN
        eased=max(0.,channel);
        #endif
        p=position;bank=shore;
        // Within two metres of a current the river's waves turn into the still water's (see currents in water-geometry.ts).
        if(basin.x>0. && channel>=0. && channel<1.){
          float calm=0.;
          // Fractional shore vertices sit on the very same edge as long lake strips.
          if(waterSpan>320. && channel==0. && mod(p.x,32.)==0. && mod(p.z,4.)!=0.){
            // Match the open page’s piecewise linear edge even where the
            // adjoining channel mesh has extra vertices along that edge.
            vec2 start=vec2(p.x,floor(p.z*.25)*4.);
            calm=mix(swell(start,basin,calmBeat),swell(start+vec2(0.,4.),basin,calmBeat),fract(p.z*.25));
          }else{
            vec2 start=vec2(floor(p.x),p.z);
            calm=channel>0.||fract(p.x)==0.?swell(p.xz,basin,calmBeat):mix(swell(start,basin,calmBeat),swell(start+vec2(1.,0.),basin,calmBeat),fract(p.x));
          }
          p.y+=(1.-channel)*calm;
        }
        if(stream.x>0. && channel>0.)p.y+=channel*flowSwell(p.xz,stream,streamBeat);
        p.y=mix(p.y,position.y,max(smoothstep(.52,.85,shore),current.w));
        // Match the flat ring at the shared edge, including detailed pages.
        if(ocean) p.y=mix(position.y,p.y,smoothstep(0.,6.,waterSpan*.5-max(abs(p.x),abs(p.z))));
        #ifdef SEA
        // Between two points a metre apart, still water runs straight: a finer neighbour keeps to the same line.
        vec2 from=vec2(floor(p.x),p.z);
        vec2 rise=channel>0.||fract(p.x)==0.?seaRise(p.xz):mix(seaRise(from),seaRise(from+vec2(1.,0.)),fract(p.x));
        p.y=mix(p.y,still,rise.y)+rise.x;
        #endif
        vec4 world=modelMatrix*vec4(p,1.);
        lift=p.y-position.y;
        eye=(cameraPosition-world.xyz)*mat3(modelMatrix);
        gl_Position=projectionMatrix*(viewMatrix*world);
      }`,
      fragmentShader: `${torchBeside}
      varying vec3 p,eye;
      uniform sampler2D grain;
      uniform bool submerged;
      uniform float clockS, pressure;
      varying float bank;
      #ifndef FG_STILL
      varying float across,landing;
      varying vec2 pattern;
      varying vec4 flow;
      #endif
      uniform vec2 forgeDrift,drift,formation;
      varying float lift;
      uniform sampler2D shoreMap;
      uniform float waterSpan;
      uniform bool ocean;
      uniform vec3 zenith,skyLight;
      uniform float coverage;
      uniform vec3 skyTint,cloudTint,ambientTint;
      uniform vec3 waterRoof;
      // The roof belongs to the point on the water, even through a door.
      // Read packed bits without bilinear filtering or edge clamping.
      float waterCover(vec2 at,float level){
        if(abs(level-waterRoof.x)>=.001||max(abs(at.x),abs(at.y))>=waterSpan*.5)return 0.;
        vec2 cell=(at/waterSpan+.5)*float(textureSize(shoreMap,0).x);
        vec2 mask=texelFetch(shoreMap,ivec2(cell),0).ba;
        float row=mod(floor(cell.y*4.),4.);
        float bits=floor((row<2.?mask.x:mask.y)*255.+.5);
        float bit=mod(floor(cell.x*4.),4.)+4.*mod(row,2.);
        return mod(floor(bits/exp2(bit)),2.);
      }
      // The viewer's lamps and reflection reach the inner wall, then fade
      // through the thickness of the jamb to the common indoor light.
      float roomShare(vec2 at,vec4 box,float wall){
        vec2 gap=min(at-box.xy,box.zw-at);
        return smoothstep(0.,max(.01,wall),min(gap.x,gap.y));
      }
      vec3 waterAmbient(vec3 outside,bool roof){
        if(roof)return vec3(.097,.088,.078);
        return outside;
      }
      #ifdef OWN
      // Still water turns into the river's over the same two metres as its waves.
      uniform vec3 calmColor,calmDepth,calmOptics,streamColor,streamDepth,streamOptics;
      varying float eased;
      #define waterColor mix(calmColor,streamColor,eased)
      #define depthColor mix(calmDepth,streamDepth,eased)
      #define optics mix(calmOptics,streamOptics,eased)
      #else
      uniform vec3 waterColor,depthColor,optics;
      #endif
      uniform vec4 basin,stream,surface,sunlight;
      uniform vec2 froth;${shineGLSL}${waterLampsGLSL}${waterMirrorPars}${rippleBuild?rainRingsGLSL+ripplePars:""}${bedLightPars}
      #ifdef SEA
      ${reachGLSL}
      #endif
      void main(){
        #ifdef SEA
        float seas=reachAt(p.xz).y;
        if(seas>.996)discard;
        #endif
        #ifdef FG_STILL
        const float cascade=0.,rush=0.,channelMix=0.;
        const vec2 pattern=vec2(0.);
        #else
        float cascade=smoothstep(.0,.98,flow.w);
        float rush=smoothstep(.01,.86,flow.z);
        float channelMix=smoothstep(.0,.99,length(flow.xy));
        #endif
        // Keep both clocks uniform, even if an author sets very different
        // wave speeds. Only the short transition at a river mouth needs both.
        float seconds=clockS*basin.z;
        float riverTime=clockS*stream.z;
        // Advection never exceeds one short cycle. Blend two staggered
        // phases so varying speed at a bend cannot stretch the UVs forever.
        vec2 base=p.xz*.8/basin.y-forgeDrift*basin.z;
        vec4 a=vec4(0.);
        if(channelMix<1.)a=texture2D(grain,base+vec2(.023,.011)*seconds);
        #ifndef FG_STILL
        if(channelMix>0.){
          vec2 origin=p.xz*.8/stream.y;
          vec2 velocity=flow.xy*mix(.075,.53,rush)*pattern.x;
          float phase=fract(riverTime*.5);
          vec2 uv=origin-velocity*(phase-.5)*2.;
          vec2 other=origin-velocity*(fract(phase+.5)-.5)*2.;
          vec4 current=mix(texture2D(grain,uv),texture2D(grain,other),abs(phase*2.-1.));
          a=mix(a,current,channelMix);
        }
        #endif
        // Fade the fine chop as its wave pattern falls below a few pixels.
        // Keep depth, banks, reflections and the large current at every scale.
        // Blend samples instead of scaling the coordinates with speed:
        // either side of the mouth can have a different wavelength.
        vec2 chop=p.zx*1.376;
        vec2 chopDx=dFdx(chop),chopDy=dFdy(chop);
        float wavelength=mix(basin.y,stream.y,channelMix);
        // Projected depth is in eye metres, including on the model table.
        // Leave the nearest eight metres and all authored waves intact.
        // Pressure smoothly shortens the fine ripple and cloud range.
        float detailWeight = 1.-smoothstep(8.,22.,pressure/gl_FragCoord.w);
        float fine=detailWeight*(1.-smoothstep(.045,.28,length(abs(chopDx)+abs(chopDy))/wavelength));
        vec4 b=vec4(.5);
        if(fine>0.){
          vec4 detail=vec4(.5);
          if(channelMix<1.)detail=textureGrad(grain,chop/basin.y-vec2(.014,.026)*seconds,chopDx/basin.y,chopDy/basin.y);
          #ifndef FG_STILL
          if(channelMix>0.){
            float phase=fract(riverTime*.5);
            vec2 velocity=flow.yx*mix(.129,.912,rush)*pattern.x;
            vec4 advected=mix(textureGrad(grain,chop/stream.y-velocity*(phase-.5)*2.,chopDx/stream.y,chopDy/stream.y),
              textureGrad(grain,chop/stream.y-velocity*(fract(phase+.5)-.5)*2.,chopDx/stream.y,chopDy/stream.y),abs(phase*2.-1.));
            detail=mix(detail,advected,channelMix);
          }
          #endif
          b=mix(b,detail,fine);
        }
        vec2 coast=texture2D(shoreMap,p.xz/waterSpan+.5).rg;
        float outside=max(abs(p.x),abs(p.z))-waterSpan*.5;
        if(ocean&&outside>0.)coast=vec2(mix(max(coast.x,.09),1.,smoothstep(0.,30.,outside)),min(1.,coast.y+outside/7.97));
        vec3 v=normalize(eye);
        ${rippleBuild?`vec4 rings=rippleNormal(p,length(fwidth(p.xz)))*(1.-cascade);
        vec3 facet=normalize(vec3((a.r-b.g)*surface.x+rings.x,1.,(b.r-a.g)*surface.x+rings.y));`:
        "vec3 facet=normalize(vec3((a.r-b.g)*surface.x,1.,(b.r-a.g)*surface.x));"}
        vec3 r=reflect(-v,facet);
        float depth=max(0.,coast.x*8.-.25+lift);
        float path=depth/max(.28,abs(v.y));
        float absorb=1.-exp(-path*mix(3.8,.105,sqrt(optics.x)));
        bool roof=waterCover(p.xz,p.y-lift)>.5;
        float localLight=roof?(waterRoof.y>waterRoof.x?roomShare(p.xz,waterRoom,waterRoof.z):0.):1.;
        vec3 sky=skyTint;
        float spec=0.;
        if(!roof&&sunlight.w>=0.){
          float h=max(0.,r.y);
          sky=mix(skyTint,zenith,sqrt(h));
          if(coverage>0.){
            // Clouds hardly follow the ripples, and are soft: else they lie on the water as torn grey patches.
            vec3 up=reflect(-v,normalize(vec3((a.r-b.g)*surface.x*.25,1.,(b.r-a.g)*surface.x*.25)));
            h=max(0.,up.y);
            vec2 q=up.xz/(h+.12)*skyLight.z;
            q.x=q.x*formation.y+formation.x;
            vec2 dx=dFdx(q)*2.+vec2(.04,0.),dy=dFdy(q)*2.+vec2(0.,.04);
            float weight=smoothstep(.01,.2,h)*detailWeight;
            if(weight>0. && !submerged && cascade<1. && surface.w>0.){
              float cloud=textureGrad(grain,q-drift,dx,dy).r;
              float edge=.79-.6*coverage;
              sky=mix(sky,cloudTint,smoothstep(edge-.1,edge+.19,cloud)*weight*.72);
            }
          }
          float sun=max(0.,dot(r,sunlight.xyz));
          spec=pow(sun,mix(220.,12.,surface.y))*surface.z*sunlight.w;
        }
        float mirror=submerged?0.:(1.-cascade)*surface.w*waterShine(abs(dot(v,facet)))*(1.-.46*surface.y*surface.y);
        vec3 lampLit,lampGlint;vec2 toward;
        if(localLight>0.){
          lampsOnWater(p,r,mix(420.,60.,surface.y),lampLit,lampGlint,toward);
          lampLit*=localLight;lampGlint*=localLight;toward*=localLight;
        }else{
          lampLit=lampGlint=vec3(0.);toward=vec2(0.);
        }
        vec3 light=ambientTint;
        light=waterAmbient(light,roof);
        light+=lampLit;
        #ifndef FG_MIRROR
        if(roof)sky=light*.5;
        #endif
        vec3 c=mix(waterColor,depthColor,absorb)*light*(.83+.22*a.r+.12*b.g);
        ${waterMirrorLight}c=mix(c,sky,mirror)+skyTint*spec;
        if(!submerged && cascade<1.){
          lampGlint*=surface.z*(1.-cascade);
          c+=lampGlint;
          spec=max(spec,max(lampGlint.r,max(lampGlint.g,lampGlint.b)));
        }${rippleBuild?`
        // Open sky has nothing to bend. A ring's far side catches the light
        // sky low down, and one looks into the water through its near side.
        // Looking down there is hardly a mirror: there a crest gathers the light
        // and a hollow scatters it. Under a roof it is the room's light, not the sky's.
        if(!submerged){
          float lit=ringShade(rings,v,(roof||sunlight.w<0.?vec2(0.):sunlight.xz)+toward,length(fwidth(p.xz)));
          c=ringLight(c,mirror<=0.&&waterRoom.x>-1e8?light*.5:sky,lit);
          mirror=max(mirror,max(ringShine(lit),-lit));
        }`:""}
        float foam=0.;
        #ifdef FG_STILL
        // No current or waterfall. Only authored froth and shore wash remain.
        if(froth.x>0. || optics.y>0.){
        #endif
        float crest=smoothstep(.72,.94,1.-abs(a.r+b.g-1.)*4.);
        float lace=.5*a.r+.3*b.g+.2*b.r;
        float streak=smoothstep(.31,.81,lace);
        foam=rush*(.16+.61*streak+.2*crest);
        foam*=1.+.4*pattern.y;
        foam=max(foam,mix(froth.x,froth.y,channelMix)*smoothstep(.56,.85,lace)*(.45+.55*crest));
        // Eight metres from land, or in a puddle, water that is merely shallow is no shore.
        float dist=mix(min(coast.y*7.97,depth*5.),coast.y*7.97,smoothstep(.93,1.,coast.y));
        float front=dist/optics.z+.37*(lace-.5);
        float surf=0.;
        if(front<1. && optics.y>0.){
          float breaker=.5+.5*sin(front*13.+seconds*2.3+lift*3.);
          surf=(1.-smoothstep(.0,1.,front))*(.36+.76*breaker);
        }
        float line=1.-smoothstep(.02,.18+optics.z*.045,dist);
        float wash=optics.y*(surf+line*.67)*smoothstep(.22,.69,lace);
        foam=max(foam,wash);
        c+=light*wash*(.09+channelMix*.19);
        #ifdef FG_STILL
        }
        #else
        if(cascade>0.){
          // Moving filaments across the slope. Blend the spray, never
          // interpolate unrelated UV coordinates or flip whole triangles.
          // Across is signed distance from the stroke, never a fixed
          // world axis. A constant phase travels toward decreasing height.
          // Vary wavelength instead of multiplying an unbounded clock
          // by interpolated speed at a junction.
          float braid=1.-smoothstep(.02,.41,abs(pattern.y-.5));
          float silk=max(0.,-pattern.y);
          float torrent=smoothstep(.5,1.,pattern.y);
          float split=sin(across*6.+p.y*.78+lace*1.8);
          float drift=braid*.1*sin(p.y*1.45+across);
          vec2 fall=vec2(across*(.67+silk*.39)+drift,p.y*.125/max(.1,pattern.x)+riverTime*.55);
          vec4 jet=texture2D(grain,fall);
          float ribbons=smoothstep(.21,.82,jet.r*.72+jet.g*.28);
          float threads=.16+.76*ribbons;
          threads=mix(threads,.24+.52*ribbons,silk);
          threads=mix(threads,.5+.5*streak,torrent);
          threads*=1.-braid*.75*smoothstep(.25,.93,split);
          foam=mix(foam,threads,cascade);
          absorb=mix(absorb,.42+.55*ribbons,cascade);
          c=mix(c,mix(waterColor,depthColor,.24)*light*(.74+.41*jet.b),cascade);
        }
        if(landing>0.){
          float bubbles=texture2D(grain,p.xz*.72+vec2(.12,.09)*riverTime).r;
          foam=max(foam,smoothstep(.12,.91,landing+.56*(bubbles-.5))*(.52+.48*streak));
        }
        #endif
        ${rippleBuild?"foam=max(foam,rings.z);":""}foam=clamp(foam,0.,1.);
        ${bedLightApply}c=mix(c,vec3(.91,.99,1.)*light,foam);
        if(submerged)c=mix(c,depthColor*light,1.-exp(-.11*length(eye)));
        // Blend over the actual opaque scene once, in each eye.
        float alpha=1.-(1.-absorb)*(1.-mirror)*(1.-foam)*(1.-min(.9,spec))*(.65+.3*optics.x);
        float fringe=bank+(a.r-.5)*.11*(1.-bank);
        float cover=1.-smoothstep(.78-.2*cascade,1.-.06*cascade,fringe);
        // A flashlight in somebody's hand: what floats in the water, its foam, and the glint on it.
        if(torchAt.w>0.){
          vec3 here=cameraPosition-eye,lamp=fgTorchOn(here,vec3(0.,1.,0.));
          if(lamp.g>0.){
            vec3 to=normalize(torchAt.xyz-here);
            float glint=pow(max(0.,dot(r,to)),mix(220.,24.,surface.y));
            c+=lamp*(mix(mix(waterColor,depthColor,absorb)*.35,vec3(.9),foam)*abs(to.y)*.32+glint*.5);
            alpha=max(alpha,min(1.,glint*lamp.g));
          }
        }
        gl_FragColor=vec4(c,clamp(alpha,.06,1.)*cover);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb=fgTorchAired(gl_FragColor.rgb,-eye);
        ${bedGLSL("p.xz",(at)=>`(texture2D(shoreMap,${at}/waterSpan+.5).r*8.-.25)`)}
        #ifdef SEA
        ${fadeGLSL("1.-seas")}
        #endif
      }`,
    });
  private mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial | T.ShaderMaterial[]> = new T.Mesh(new T.BufferGeometry(), this.base);
  private readonly rolls = newSea();
  private grid = new SeaGrid(FINEST, 1);
  private rollingMesh?: T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  /** The surfaces with settings of their own, by their part (water-geometry.ts). */
  private parts = new Map<number, T.ShaderMaterial>();
  /** The world's surface, or one that shares all with it but these settings. */
  private surfaceOf(part: number) {
    if (!part) return this.base;
    const calm = this.looks[stillOf(part)]!, flow = this.looks[currentOf(part)]!, { base } = this;
    let m = this.parts.get(part);
    if (!m) {
      const mixed = isMixed(part), look = isRiver(part) ? flow : calm;
      m = new T.ShaderMaterial({ side: T.DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true, vertexShader: base.vertexShader, fragmentShader: base.fragmentShader,
        defines: { ...base.defines, ...(mixed ? { OWN: 1 } : {}) } });
      m.uniforms = { ...base.uniforms, basin: { value: calm.still }, stream: { value: flow.current }, heading: { value: look.heading }, froth: { value: new T.Vector2() },
        calmBeat: { value: calm.calmBeat }, streamBeat: { value: flow.streamBeat },
        ...(mixed ? { streamHeading: { value: flow.heading }, calmColor: { value: calm.tint }, calmDepth: { value: calm.deep }, calmOptics: { value: calm.optics },
          streamColor: { value: flow.tint }, streamDepth: { value: flow.deep }, streamOptics: { value: flow.optics } }
          : { waterColor: { value: look.tint }, depthColor: { value: look.deep }, optics: { value: look.optics } }) };
      this.parts.set(part, m);
    }
    m.uniforms.froth.value.set(calm.foam.x, flow.foam.y);
    return m;
  }
  /** Whose settings a fall has: those of the first water on its way down, the world's where it meets none. */
  private readonly falls = (path: readonly T.Vector3[]) => {
    const { own, plan } = this;
    if (own && plan) for (const p of path) {
      // The sea's level lies under the land too, so the water has to be near.
      if (Math.abs(this.waterLevel(p.x * 1000, p.z * 1000) / 1000 - p.y) < 1) return this.looks[own.at(p.x * 1000, p.z * 1000)] ?? this.world;
    }
    return this.world;
  };
  /** Gives each part of the surface that was built its settings, and the falls those of their rivers. */
  private dress() {
    this.ribbons.dress(); this.spray.dress();
    const parts = partsOf(this.mesh.geometry), sea = this.own?.sea ?? 0, used = new Set([...parts ?? [], sea]);
    this.mesh.material = parts ? parts.map((part) => this.surfaceOf(part)) : this.base;
    this.horizon.material = this.surfaceOf(sea);
    if (this.plan?.wet) choosePrograms(this.mesh.geometry, this.mesh.material);
    for (const [part, m] of this.parts) if (!used.has(part)) { m.dispose(); this.parts.delete(part); }
    if (this.rollingMesh) {
      const { seaLook } = this, u = this.rollingMesh.material.uniforms;
      for (const [name, value] of Object.entries({ optics: seaLook.optics, waterColor: seaLook.tint, depthColor: seaLook.deep, froth: seaLook.foam })) if (u[name]!.value !== value) u[name] = { value };
    }
  }
  /** Whether waves come in from the open sea. */
  private comes = false;
  /** There is a sea, and its builder asked for waves that come in. */
  private get rolling() { return !!this.rollingMesh?.visible; }
  // A wave moves through the mirror. Its height never moves the camera.
  /** The height of a sea that lies still, in metres: a flooded cellar, a calm lake. A rolling one has its own sheet. */
  // The rolling ocean has its own moving grid and transitions.
  get stillSheet(){return !this.rolling && this.mesh.visible && !this.underwater ? this.mesh : undefined;}
  get stillLift(){return this.world.still.x;}
  get stillLevel(){return !this.rolling&&this.plan?.wet&&this.plan.sea!==undefined ? this.plan.sea/1000 : undefined;}
  // planeShare fades to zero 55 mm from the chosen level, before wave lift.
  get mirrorRise(){
    let lift=0;
    for(const look of this.looks)lift=Math.max(lift,look.still.x,look.current.x);
    return .056+lift;
  }
  get rollingLevel(){return this.rolling?this.base.uniforms.still.value as number:undefined;}
  private setRolling(half: number, endless: boolean) {
    const sea = !this.comes ? undefined : this.plan?.sea ?? this.sea, own = this.base;
    if (!!own.defines.SEA !== (sea !== undefined)) { if (sea === undefined) delete own.defines.SEA; else own.defines.SEA = 1; own.needsUpdate = true; for (const m of this.parts.values()) m.dispose(); this.parts.clear(); }
    if (sea === undefined) { if (this.rollingMesh) this.rollingMesh.visible = false; return; }
    const reach = half + (endless ? 6000 : 0);
    if (!this.rollingMesh || this.rollingMesh.userData.reach !== reach) {
      this.grid.dispose();
      this.rollingMesh?.material.dispose();
      this.grid = new SeaGrid(FINEST, reach);
      const u = this.base.uniforms;
      const material = new T.ShaderMaterial({ side: T.DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true, defines: own.defines.FG_MIRROR ? { FG_MIRROR: 1 } : {},
        uniforms: { ...u, levels: { value: this.grid.levels }, still: u.still, edge: { value: half } },
        vertexShader: seaVertex(this.grid.levels.length), fragmentShader: seaFragment });
      const mesh = this.rollingMesh ??= new T.Mesh(this.grid.geometry, material);
      mesh.geometry = this.grid.geometry; mesh.material = material; mesh.name = "forge-sea"; mesh.frustumCulled = false; mesh.userData.reach = reach;
      if (!mesh.parent) this.group.add(mesh);
    }
    own.uniforms.still.value = sea / 1000;
    this.rollingMesh.material.uniforms.edge.value = half;
    this.rollingMesh.visible = true;
  }
  private viewer = new T.Vector2();
  private horizon = new T.Mesh(new T.BufferGeometry(),this.base);
  get submerged() {
    return this.underwater;
  }
  /** Whether this water shows the trees and the shore around it, or the sky alone. Without them its programs are those of a water that never could. */
  mirrors(on:boolean){
    for(const m of [this.base,...this.parts.values(),...(this.rollingMesh?[this.rollingMesh.material]:[])]){
      if(!!m.defines.FG_MIRROR===on)continue;
      if(on)m.defines.FG_MIRROR=1;else delete m.defines.FG_MIRROR;
      m.needsUpdate=true;
    }
  }
  reflectSky(uniforms:Record<string,T.IUniform>){for(const m of [this.base,...this.parts.values()])Object.assign(m.uniforms,uniforms);if(this.rollingMesh)Object.assign(this.rollingMesh.material.uniforms,uniforms);}
  constructor(private group: T.Group, wind: Wind) {
    this.coast=new Coast(group);
    this.crags=new Crags(group);
    this.ribbons=new Ribbons(group,this.time,this.sunlight,this.world.current,this.world.tint,this.ambient,this.falls);
    this.spray=new Spray(group,this.time,this.sunlight,this.world.current,this.ambient,this.falls);
    const { texture, turn, parted } = this.coast.reach;
    Object.assign(this.base.uniforms, { shoreMap: { value: this.coast.texture }, shoreFar: { value: this.coast.texture }, seaReach: { value: texture }, reachTurn: turn, parted,
      swells: { value: this.rolls.swells }, surf: { value: this.rolls.surf }, crest: { value: this.rolls.crest }, pull: this.rolls.pull, viewer: { value: this.viewer }, still: { value: 0 } });
    this.configure({});
    this.base.uniforms.forgeDrift = wind.drift;
    this.mesh.name = "forge-water";
    this.mesh.visible = false;
    this.horizon.name = "forge-ocean";
    this.horizon.visible = false;
    group.add(this.mesh,this.horizon);
  }
  configure(p: Pick<Paint, "finishes" | "waterFX" | "water">, heading = 90, own?: OwnWater[]) {
    this.paint = p;
    this.waters = own;
    this.looks.length = 1 + (own?.length ?? 0);
    for (let i = 0; i < this.looks.length; i++) (this.looks[i] ??= new Look()).set(p, heading, own?.[i - 1]);
    for (const [part, m] of this.parts) {
      if (stillOf(part) < this.looks.length && currentOf(part) < this.looks.length) this.surfaceOf(part);
      else { m.dispose(); this.parts.delete(part); }
    }
    this.ribbons.dress(); this.spray.dress();
    const f = p.finishes?.water;
    this.surface.set((f?.bump ?? 25) / 100, (f?.rough ?? 46) / 100, (f?.shine ?? 50) / 50, mirrorStrength(f?.reflect ?? 36));
    this.sky.setRGB(0.51, 0.83, 0.91);
    this.sunlight.w = -1;
    this.haze.color.copy(this.world.deep);
  }
  // Reuse unchanged water geometry while switching the sampled level field.
  usePlan(plan:Landscape){ this.plan=plan; }
  /** Build only the replacement buffers here. The current water stays live until rebuild. */
  *strokeSurface(plan:Landscape){
    if(!plan.wet)return;
    const ways=waterWays({paint:this.paint,waters:this.waters},plan,this.coast.reach.lakes);
    return yield* waterGeometrySteps(plan,!!ways.swell,!!ways.rolls,this.mesh.geometry,ways.own);
  }
  rebuild(plan: Landscape | undefined, style: WaterStyle, prepared?:T.BufferGeometry, oceanMm?:number) {
    const ocean = !!plan?.wet && oceanMm !== undefined;
    this.base.uniforms.ocean.value = this.horizon.visible = ocean;
    if (ocean && this.horizon.userData.half !== plan!.half) {
      this.horizon.geometry.dispose();
      this.horizon.geometry = oceanRing(plan!.half / 1000);
      this.horizon.userData.half = plan!.half;
    }
    this.horizon.position.y = (oceanMm ?? 0) / 1000;
    this.plan = plan;
    this.ripples?.invalidate();
    this.base.uniforms.waterSpan.value=(plan?.half??32000)/500;
    this.mesh.visible = !!plan?.wet;
    // The lakes at the sea's level are where they were until the ground was looked at again (settle).
    const ways = plan?.wet ? waterWays({ paint: this.paint, waters: this.waters }, plan, this.coast.reach.lakes) : undefined;
    this.lakes = this.waters && this.coast.reach.lakes;
    this.leaving = undefined;
    this.own = this.coast.own = ways?.own;
    this.swell = !!ways?.swell;
    this.comes = !!ways?.rolls;
    this.sea = plan && (this.swell || this.comes) ? openSea(plan, true) : undefined;
    this.setRolling((plan?.half ?? 32000) / 1000, ocean);
    this.lay(prepared);
    for (const look of this.looks) look.dye(style);
    this.haze.color.copy(this.world.deep);
    this.dress();
  }
  private lay(prepared?: T.BufferGeometry) {
    const { plan, own } = this, wet = !!plan?.wet;
    this.mesh.geometry.dispose();
    this.mesh.geometry = wet ? prepared ?? waterGeometry(plan!, this.swell, this.comes, this.mesh.geometry, own) : new T.BufferGeometry();
    this.sea = plan && (this.swell || this.comes) && !own?.lakes ? openSea(plan, true) : undefined;
    this.mesh.visible = wet;
    this.beside = undefined;
    if (this.rolling) {
      this.horizon.visible = false;
      // Rivers and higher lakes keep their own surface. Where a map is one sea there is none of it.
      if (plan!.sea !== undefined) this.beside = besideSea(plan!, plan!.sea, own?.lakes);
      this.mesh.visible = !!this.beside;
    }
  }
  private swell = false;
  /** The lakes at the sea's level the surface was built with. One that is no longer there stays until the sea has faded in over it. */
  private lakes?: SeaLakes;
  private leaving?: SeaLakes;
  /** The ground was looked at again: draws the lakes that were found there now. */
  settle() { if (this.coast.reach.lakes !== this.lakes) this.reshape(this.coast.reach.lakes); }
  private reshape(lakes?: SeaLakes, also?: SeaLakes) {
    this.lakes = this.coast.reach.lakes;
    this.leaving = also;
    const both = lakes && also?.side === lakes.side ? { side: lakes.side, ids: lakes.ids.map((id, k) => id || also.ids[k]!) } : lakes ?? also;
    this.own = this.coast.own = waterWays({ paint: this.paint, waters: this.waters }, this.plan!, both).own;
    this.lay();
    this.dress();
  }
  private sound(kit: WorldKit, on: boolean) {
    const { context: ctx, effects } = kit.audio,
      t = ctx.currentTime;
    if (on) {
      const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 2), ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const source = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter(),
        gain = ctx.createGain();
      filter.type = "lowpass";
      filter.frequency.value = 135;
      filter.Q.value = 4;
      gain.gain.value = 0;
      gain.gain.setTargetAtTime(0.27, t, 0.16);
      source.loop = true;
      source.buffer = buffer;
      source.connect(filter).connect(gain).connect(effects);
      source.start();

      const lift = kit.holdMusicBack("forge-water");
      this.release = () => {
        gain.gain.setTargetAtTime(0, ctx.currentTime, 0.07);
        source.stop(ctx.currentTime + 0.35);
        lift();
      };
    } else {
      this.release?.();
      this.release = undefined;
    }
    // Air bubbles at the crossing, through the kit effects bus and limiter.
    for (let i = 0; i < 4; i++) {
      const a = t + i * 0.062,
        osc = ctx.createOscillator(),
        g = ctx.createGain();
      osc.frequency.setValueAtTime(155 + i * 50, a);
      osc.frequency.exponentialRampToValueAtTime(345 + i * 90, a + 0.09);
      g.gain.setValueAtTime(0, a);
      g.gain.linearRampToValueAtTime(0.028, a + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, a + 0.1);
      osc.connect(g).connect(effects);
      osc.start(a);
      osc.stop(a + 0.11);
    }
  }
  /** Moves the waves to where they are at this time, in seconds. */
  roll(seconds: number) {
    for (const look of this.looks) look.roll(seconds);
    const { seaLook } = this;
    if (this.rolling) seaAt(seconds, seaLook.waves, seaLook.surf ?? 0, seaLook.heading, this.rolls, seaLook.steep);
  }
  update(kit: WorldKit, dt: number, offset: number, overview: boolean, sky: number, busy = false) {
    if (!this.visible && !this.underwater) return;
    if ((this.rolling || this.own?.spots.length) && this.plan?.sea !== undefined) {
      const { reach } = this.coast;
      reach.step(dt, this.plan.sea, this.coast, busy);
      if (reach.lakes !== this.lakes) this.reshape(reach.lakes, this.rolling && reach.turn.value < 1 ? this.lakes : undefined);
      else if (this.leaving && reach.turn.value === 1) this.reshape(reach.lakes);
    }
    if (kit.controls.theme.motion) { this.time.value += dt; this.roll(Date.now() / 1000); }
    const head = kit.head;
    if (this.rolling) this.grid.center(...this.viewer.set(head.x, head.z).toArray());
    const depth = overview || !this.visible ? -100 : this.surfaceLevel(head.x * 1000, head.z * 1000) / 1000 - head.y - offset;
    const wet = depth > (this.underwater ? -0.035 : 0.015);
    if (wet !== this.underwater) {
      this.underwater = wet;
      this.base.uniforms.submerged.value = wet;
      if (wet) {
        this.prior = kit.scene.fog;
        kit.scene.fog = this.haze;
      } else {
        kit.scene.fog = this.prior ?? null;
        kit.scene.background = this.sunlight.w < 0 ? new T.Color(sky) : this.sky;
      }
      this.sound(kit, wet);
      kit.note("forge-submerged", wet);
    }
    if (wet) {
      const look = this.looks[this.own?.at(head.x * 1000, head.z * 1000) ?? 0] ?? this.world;
      this.haze.color.copy(look.deep).multiply(this.ambient);
      kit.scene.background = this.haze.color;
      this.haze.density = (look.style === "Marsh" ? 0.19 : 0.105) + Math.min(0.15, Math.max(0, depth) * 0.023);
    }
  }
}
