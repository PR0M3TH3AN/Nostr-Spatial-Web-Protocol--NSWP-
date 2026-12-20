import { Crags } from "./crags.js";
import { Ribbons } from "./ribbons.js";
import { Spray } from "./spray.js";
import {Coast} from "./coast.js";
import * as T from "three";
import type { WorldKit } from "../../shared/world.js";
import { waves, type Waves } from "./environment.js";
import { waters, type Paint, type WaterStyle } from "./catalog.js";
import type { Landscape } from "./landscape.js";
import { waterGeometry } from "./water-geometry.js";
export { waterGeometry };
import type { Wind } from "./wind.js";
import { weatherTile } from "./weathering.js";

export class Water {
  readonly coast:Coast;
  readonly spray:Spray;
  readonly crags:Crags;
  readonly ribbons:Ribbons;
  private optics=new T.Vector3();
  private still = new T.Vector4();
  private current = new T.Vector4();
  private heading = new T.Vector2();
  private foam = new T.Vector2();
  private surface = new T.Vector4();
  readonly sky = new T.Color();
  readonly ambient = new T.Color(1,1,1);
  readonly sunlight = new T.Vector4(0, 1, 0, -1);
  private time = { value: 0 };
  private load = { value: 0 };
  set pressure(value:number){
    this.spray.pressure = this.load.value = T.MathUtils.clamp(value,0,1);
  }
  private tint = new T.Color();
  private deep = new T.Color();
  private haze = new T.FogExp2(0, 0);
  private prior?: T.Scene["fog"];
  private underwater = false;

  private release?: () => void;
  private plan?: Landscape;
  get visible(){return this.mesh.visible;}
  waterLevel(x:number,z:number){return this.plan?.level(x,z)??-Infinity;}
  private style?: WaterStyle;
  private mesh = new T.Mesh(
    new T.BufferGeometry(),
    new T.ShaderMaterial({
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      forceSinglePass: true,
      uniforms: {
        basin: { value: this.still },
        stream: { value: this.current },
        heading: { value: this.heading },
        froth: { value: this.foam },
        surface: { value: this.surface },
        optics:{value:this.optics},shoreMap:{value:null},waterSpan:{value:64},oceanScale:{value:1},
        zenith:{value:new T.Color()},skyLight:{value:new T.Vector3()},coverage:{value:0},formation:{value:new T.Vector2(0,1)},drift:{value:new T.Vector2()},
        skyTint: { value: this.sky }, cloudTint: { value: new T.Color() },
        ambientTint: { value: this.ambient },
        sunlight: { value: this.sunlight },
        submerged: { value: false },
        clockS: this.time,
        pressure: this.load,
        waterColor: { value: this.tint },
        depthColor: { value: this.deep },
        grain: { value: weatherTile() },
      },
      vertexShader: `
      attribute vec4 current;
      attribute vec2 design,oceanEdge;
      uniform float oceanScale;
      attribute float channel,shore,lateral,impact;
      varying float bank,across,landing;
      varying vec2 pattern;
      uniform vec4 basin,stream;
      uniform float clockS,waterSpan;
      uniform vec2 heading;
      uniform sampler2D grain;
      float swell(vec2 pos,vec4 wave){
        vec2 q=pos/wave.y;
        float t=clockS*wave.z;
        float ripple=texture2D(grain,q*.24-heading*t*.042).r;
        return wave.x*mix(.69*sin(dot(q,heading)*6.283-t)+.31*sin(dot(q,heading.yx*vec2(-1.,1.))*9.-t*1.32),ripple*2.-1.,wave.w*.78);
      }
      varying vec3 p,eye; varying vec4 flow;
      varying float lift;
      void main(){
        pattern=design;
        p=position;flow=current;bank=shore;across=lateral;landing=impact;
        // The ocean past the map: on the editing table it ends a short way out.
        if(oceanScale<1. && dot(oceanEdge,oceanEdge)>0.) p.xz=oceanEdge+(p.xz-oceanEdge)*oceanScale;
        vec4 wave=channel>.5?stream:basin;
        // Fractional shore vertices sit on the very same edge as long lake strips.
        if(wave.x>0. && channel>=0.){
          if(waterSpan>320. && channel<.5 && mod(p.x,32.)==0. && mod(p.z,4.)!=0.){
            // Match the open page’s piecewise linear edge even where the
            // adjoining channel mesh has extra vertices along that edge.
            vec2 start=vec2(p.x,floor(p.z*.25)*4.);
            p.y+=mix(swell(start,wave),swell(start+vec2(0.,4.),wave),fract(p.z*.25));
          }else{
            vec2 start=vec2(floor(p.x),p.z);
            p.y+=channel>.5||fract(p.x)==0.?swell(p.xz,wave):mix(swell(start,wave),swell(start+vec2(1.,0.),wave),fract(p.x));
          }
        }
        p.y=mix(p.y,position.y,max(smoothstep(.52,.85,shore),current.w));
        vec4 world=modelMatrix*vec4(p,1.);
        lift=p.y-position.y;
        eye=(cameraPosition-world.xyz)*mat3(modelMatrix);
        gl_Position=projectionMatrix*viewMatrix*world;
        // Water past the far plane stays drawn, just in front of the sky dome.
        gl_Position.z=min(gl_Position.z,gl_Position.w*.99999);
      }`,
      fragmentShader: `
      varying vec3 p,eye; varying vec4 flow;
      uniform sampler2D grain;
      uniform bool submerged;
      uniform float clockS, pressure;
      varying float bank,across,landing;
      varying vec2 pattern;
      uniform vec2 forgeDrift,drift,formation;
      varying float lift;
      uniform sampler2D shoreMap;
      uniform float waterSpan;
      uniform vec3 optics,zenith,skyLight;
      uniform float coverage;
      uniform vec3 waterColor, depthColor,skyTint,cloudTint,ambientTint;
      uniform vec4 basin,stream,surface,sunlight;
      uniform vec2 froth;
      void main(){
        float cascade=smoothstep(.0,.98,flow.w);
        float rush=smoothstep(.01,.86,flow.z);
        float channelMix=smoothstep(.0,.99,length(flow.xy));
        // Keep both clocks uniform, even if an author sets very different
        // wave speeds. Only the short transition at a river mouth needs both.
        float seconds=clockS*basin.z;
        float riverTime=clockS*stream.z;
        // Advection never exceeds one short cycle. Blend two staggered
        // phases so varying speed at a bend cannot stretch the UVs forever.
        vec2 base=p.xz*.8/basin.y-forgeDrift*basin.z;
        vec4 a=vec4(0.);
        if(channelMix<1.)a=texture2D(grain,base+vec2(.023,.011)*seconds);
        if(channelMix>0.){
          vec2 origin=p.xz*.8/stream.y;
          vec2 velocity=flow.xy*mix(.075,.53,rush)*pattern.x;
          float phase=fract(riverTime*.5);
          vec2 uv=origin-velocity*(phase-.5)*2.;
          vec2 other=origin-velocity*(fract(phase+.5)-.5)*2.;
          vec4 current=mix(texture2D(grain,uv),texture2D(grain,other),abs(phase*2.-1.));
          a=mix(a,current,channelMix);
        }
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
          if(channelMix>0.){
            float phase=fract(riverTime*.5);
            vec2 velocity=flow.yx*mix(.129,.912,rush)*pattern.x;
            vec4 advected=mix(textureGrad(grain,chop/stream.y-velocity*(phase-.5)*2.,chopDx/stream.y,chopDy/stream.y),
              textureGrad(grain,chop/stream.y-velocity*(fract(phase+.5)-.5)*2.,chopDx/stream.y,chopDy/stream.y),abs(phase*2.-1.));
            detail=mix(detail,advected,channelMix);
          }
          b=mix(b,detail,fine);
        }
        vec2 coast=texture2D(shoreMap,p.xz/waterSpan+.5).rg;
        // Past the map edge the sea is open and deep.
        float beyond=max(abs(p.x),abs(p.z))-waterSpan*.5;
        if(beyond>0.) coast=mix(coast,vec2(1.),smoothstep(0.,48.,beyond));
        vec3 v=normalize(eye);
        vec3 facet=normalize(vec3((a.r-b.g)*surface.x,1.,(b.r-a.g)*surface.x));
        vec3 r=reflect(-v,facet);
        float rim=1.-clamp(abs(dot(v,facet)),0.,1.);
        rim*=rim;
        rim*=rim;
        float depth=max(0.,coast.x*8.-.25+lift);
        float path=depth/max(.28,abs(v.y));
        float absorb=1.-exp(-path*mix(3.8,.105,sqrt(optics.x)));
        vec3 sky=skyTint;
        float spec=0.;
        if(sunlight.w>=0.){
          float h=max(0.,r.y);
          sky=mix(skyTint,zenith,sqrt(h));
          if(coverage>0.){
            vec2 q=r.xz/(h+.12)*skyLight.z;
            q.x=q.x*formation.y+formation.x;
            vec2 dx=dFdx(q),dy=dFdy(q);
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
        float mirror=submerged?0.:(1.-cascade)*min(1.,surface.w*(.27+1.86*rim)*(1.-.42*surface.y));
        vec3 light=ambientTint;
        vec3 c=mix(waterColor,depthColor,absorb)*light*(.83+.22*a.r+.12*b.g);
        c=mix(c,sky,mirror)+skyTint*spec;
        float crest=smoothstep(.72,.94,1.-abs(a.r+b.g-1.)*4.);
        float lace=.5*a.r+.3*b.g+.2*b.r;
        float streak=smoothstep(.31,.81,lace);
        float foam=rush*(.16+.61*streak+.2*crest);
        foam*=1.+.4*pattern.y;
        foam=max(foam,mix(froth.x,froth.y,channelMix)*smoothstep(.56,.85,lace)*(.45+.55*crest));
        float dist=min(coast.y*7.97,depth*5.);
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
        foam=clamp(foam,0.,1.);
        c=mix(c,vec3(.91,.99,1.)*light,foam);
        if(submerged)c=mix(c,depthColor*light,1.-exp(-.11*length(eye)));
        // Blend over the actual opaque scene once, in each eye.
        float alpha=1.-(1.-absorb)*(1.-mirror)*(1.-foam)*(1.-min(.9,spec))*(.65+.3*optics.x);
        float fringe=bank+(a.r-.5)*.11*(1.-bank);
        float cover=1.-smoothstep(.78-.2*cascade,1.-.06*cascade,fringe);
        gl_FragColor=vec4(c,clamp(alpha,.06,.99)*cover);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  );
  get submerged() {
    return this.underwater;
  }
  reflectSky(uniforms:Record<string,T.IUniform>){Object.assign(this.mesh.material.uniforms,uniforms);}
  constructor(group: T.Group, wind: Wind) {
    this.coast=new Coast(group);
    this.crags=new Crags(group);
    this.ribbons=new Ribbons(group,this.time,this.sunlight,this.current,this.tint,this.ambient);
    this.spray=new Spray(group,this.time,this.sunlight,this.current,this.ambient);
    this.mesh.material.uniforms.shoreMap.value=this.coast.texture;
    this.configure({});
    this.mesh.material.uniforms.forgeDrift = wind.drift;
    this.mesh.name = "forge-water";
    this.mesh.visible = false;
    group.add(this.mesh);
    this.ocean.name = "forge-ocean";
    this.ocean.visible = false;
    this.ocean.frustumCulled = false;
    this.ocean.raycast = () => {};
    group.add(this.ocean);
  }
  // The same water past the map's edge, out to the horizon (Studio `ocean`).
  private readonly ocean = new T.Mesh(new T.BufferGeometry(), this.mesh.material);
  private oceanKey = "";
  /** Show the ocean at `level` (mm) around a map `half` mm wide each way, or hide it. */
  setOcean(level: number | undefined, half: number) {
    const key = level === undefined ? "" : level + "/" + half + "/" + (this.still.x > 0);
    if (key === this.oceanKey) return;
    this.oceanKey = key;
    this.ocean.geometry.dispose();
    this.ocean.geometry = level === undefined ? new T.BufferGeometry() : oceanGeometry(half / 1000, level / 1000);
    this.ocean.visible = level !== undefined;
  }
  /** On the editing table the ocean reaches only a fifth of the map's width past its edge. */
  oceanView(table: boolean, half: number) {
    this.mesh.material.uniforms.oceanScale.value = table ? Math.min(1, half * .0004 / OCEAN_REACH) : 1;
  }
  private colors?: Paint["finishes"];
  configure(p: Pick<Paint, "finishes" | "waterFX" | "water">, heading = 90) {
    this.colors = p.finishes;
    this.optics.set((p.waterFX?.clarity??65)/100,(p.waterFX?.edge??55)/100,.26+(p.waterFX?.reach??40)*.038);
    const a = p.waterFX?.still ?? waves.Lake,
      b = p.waterFX?.current ?? { ...waves.River, height: 0, size: 5, speed: 100, foam: 0 };
    const set = (v: T.Vector4, w: Waves) => v.set(w.height / 1000, w.size, w.speed / 100, w.noise / 100);
    set(this.still, a);
    set(this.current, b);
    this.foam.set(a.foam / 100, b.foam / 100);
    this.heading.set(Math.sin((heading * Math.PI) / 180), -Math.cos((heading * Math.PI) / 180));
    const f = p.finishes?.water;
    this.surface.set((f?.bump ?? 25) / 100, (f?.rough ?? 46) / 100, (f?.shine ?? 50) / 50, (f?.reflect ?? 36) / 100);
    this.sky.setRGB(0.51, 0.83, 0.91);
    this.sunlight.w = -1;
    this.tintWater(p.water ?? "Lagoon");
  }
  private tintWater(style: WaterStyle) {
    const [shallow, deep] = waters[style];
    this.tint.setHex(this.colors?.water?.color ?? shallow);
    this.deep.setHex(this.colors?.deep?.color ?? deep);
    this.haze.color.copy(this.deep);
  }
  // Reuse unchanged water geometry while switching the sampled level field.
  usePlan(plan:Landscape){ this.plan=plan; }
  rebuild(plan: Landscape | undefined, style: WaterStyle, prepared?:T.BufferGeometry) {
    this.plan = plan;
    this.mesh.material.uniforms.waterSpan.value=(plan?.half??32000)/500;
    this.mesh.visible = !!plan?.wet;
    this.mesh.geometry.dispose();
    this.mesh.geometry = this.mesh.visible ? prepared ?? waterGeometry(plan!, this.still.x > 0) : new T.BufferGeometry();
    this.style = style;
    this.tintWater(style);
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
  update(kit: WorldKit, dt: number, offset: number, overview: boolean, sky: number) {
    if (!this.mesh.visible && !this.underwater) return;
    if (kit.controls.theme.motion) this.time.value += dt;
    const head = kit.head;
    const depth = overview || !this.mesh.visible ? -100 : this.plan!.level(head.x * 1000, head.z * 1000) / 1000 - head.y - offset;
    const wet = depth > (this.underwater ? -0.035 : 0.015);
    if (wet !== this.underwater) {
      this.underwater = wet;
      this.mesh.material.uniforms.submerged.value = wet;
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
      this.haze.color.copy(this.deep).multiply(this.ambient);
      kit.scene.background = this.haze.color;
      this.haze.density = (this.style === "Marsh" ? 0.19 : 0.105) + Math.min(0.15, Math.max(0, depth) * 0.023);
    }
  }
}

/** How far past the map's edge the ocean is drawn, in metres. Past the far plane it is still drawn. */
export const OCEAN_REACH = 12000;
/**
 * A square ring from the map's edge out to OCEAN_REACH. The first ring of
 * vertices sits on the edge at the same spacing as the open sea's lattice, so
 * it rises and falls with the waves beside it; the rest lie flat, getting
 * wider apart with distance. Each vertex also records the edge point it
 * stands out from, so the editing table can draw the ring narrower.
 */
export function oceanGeometry(half: number, y: number) {
  const spacing = half >= 160 ? 4 : 1;
  const across = Math.max(8, Math.round(half * 2 / spacing));
  const rings = [0];
  for (let d = spacing; rings.at(-1)! < OCEAN_REACH; d *= 1.45) rings.push(Math.min(OCEAN_REACH, d));
  const per = across + 1, count = 4 * per * rings.length;
  const position = new Float32Array(count * 3), edge = new Float32Array(count * 2), channel = new Float32Array(count);
  const design = new Float32Array(count * 2);
  const indices: number[] = [];
  let v = 0;
  for (let side = 0; side < 4; side++) {
    for (let k = 0; k < rings.length; k++) {
      const e = half + rings[k]!;
      for (let i = 0; i <= across; i++) {
        const u = -1 + 2 * i / across;
        // North, east, south, west, each running clockwise seen from above.
        const [ax, az] = side === 0 ? [u, -1] : side === 1 ? [1, u] : side === 2 ? [-u, 1] : [-1, -u];
        position.set([ax * e, y, az * e], v * 3);
        edge.set([ax * half, az * half], v * 2);
        channel[v] = k ? -1 : 0;
        design[v * 2] = 1;
        if (k && i) {
          const a = v - per - 1, b = v - per, c = v, d = v - 1;
          indices.push(a, d, c, a, c, b);
        }
        v++;
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.BufferAttribute(position, 3));
  g.setAttribute("oceanEdge", new T.BufferAttribute(edge, 2));
  g.setAttribute("channel", new T.BufferAttribute(channel, 1));
  g.setAttribute("design", new T.BufferAttribute(design, 2));
  g.setAttribute("current", new T.BufferAttribute(new Float32Array(count * 4), 4));
  g.setAttribute("shore", new T.BufferAttribute(new Float32Array(count), 1));
  g.setAttribute("lateral", new T.BufferAttribute(new Float32Array(count), 1));
  g.setAttribute("impact", new T.BufferAttribute(new Float32Array(count), 1));
  g.setIndex(count > 65535 ? new T.Uint32BufferAttribute(indices, 1) : new T.Uint16BufferAttribute(indices, 1));
  g.computeBoundingSphere();
  return g;
}
