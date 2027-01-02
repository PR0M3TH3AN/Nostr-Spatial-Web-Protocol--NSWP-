import { waterTurns } from "./landscape.js";
import * as T from "three";
import { dropGLSL } from "./rain-film.js";
import { torchPoint, torchUniforms } from "./flashlight-shader.js";
import type { WorldKit } from "../../shared/world.js";
import type { Blockout } from "./blockout.js";
import type { StormRain } from "./sky-rain.js";
import type { Climate } from "./environment.js";

const styles = {
  Rain: [0xb4cde0, 9, 0.016, 0.33, 0.033, 2800],
  Snow: [0xf3f8ff, 0.85, 0.045, 0.046, 0.042, 480],
  Fog: [0xb5c3cc, 0, 0, 0, 0.117, 180],
  Ash: [0x766f68, 0.34, 0.038, 0.026, 0.059, 1100],
  Dust: [0xcd9e68, 0.12, 0.075, 0.042, 0.087, 730],
} as const;
const cap = 420;
// One camera-local batch. Reuse the centre of the head for stereo so
// snowflakes have depth and don't follow the user when turning.
function precipitation(scene: T.Scene, storm?: StormRain) {
  const g = new T.InstancedBufferGeometry();
  const quad = new T.PlaneGeometry(1, 1);
  g.setIndex(quad.index);
  g.setAttribute("position", quad.attributes.position);
  let seed = 792;
  g.setAttribute(
    "origin",
    new T.InstancedBufferAttribute(
      Float32Array.from({ length: 3 * (storm?.capacity ?? cap) }, () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return (seed / 4294967296 - 0.5) * 14;
      }),
      3,
    ),
  );
  const u = {
    center: { value: new T.Vector3() },
    shift: { value: new T.Vector3() },
    dropCover: { value: null as T.Texture | null },
    dropPatch: { value: new T.Vector3() },
    size: { value: new T.Vector2() },
    color: { value: new T.Color() },
    opacity: { value: 0 },
    landscape: { value: null as T.DataTexture | null },
    waterTurns,
    groundOffset: { value: 0 },
    wet: { value: false },
    ...torchUniforms,
  };
  const mesh = new T.Mesh(
    g,
    new T.ShaderMaterial({
      uniforms: storm ? { ...u, ...storm.uniforms } : u,
      transparent: true,
      depthWrite: false,
      vertexShader: `
   attribute vec3 origin;
   uniform vec3 center,shift;uniform vec2 size;
   uniform sampler2D landscape;
   ${dropGLSL}
   ${torchPoint}
   uniform float groundOffset;
   uniform bool wet;
   uniform float waterTurns;
   varying vec2 uvLocal;varying float fade;varying vec3 torchLit;
   ${storm?.vertex??""}
   void main(){
     ${storm?.place??`vec3 relative=mod(origin+shift-center+7.,14.)-7.;
     float d=length(relative);fade=smoothstep(.7,1.6,d)*(1.-smoothstep(4.,7.,d));
     if(fade<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}`}
     vec3 p=relative+center;
     if(dropUnderCover(p,groundOffset,size.y)){
       gl_Position=vec4(2.,2.,2.,1.);
       return;
     }
     if(wet){
       // Quarter-metre cover cells share the terrain shader’s page layout.
       // Alpha 0 and 1 mark dry land and damp banks. Read the exact cell so
       // banks never interpolate an imaginary water surface into the stream.
       ivec2 atlas=textureSize(landscape,0);
       bool large=atlas.y%130==20;
       int n=atlas.x==256?256:(large?2560:1280);
       ivec2 cell=ivec2(floor(p.xz*4.))+n/2;
       if(all(greaterThanEqual(cell,ivec2(0))) && all(lessThan(cell,ivec2(n)))){
         if(n>256){
           ivec2 tile=cell/128;
           ivec2 slot=ivec2(texelFetch(landscape,large?tile:ivec2(tile.x+10*tile.y,0),0).rg*255.+.5);
           cell=slot*130+cell-tile*128+ivec2(1,large?21:2);
         }
         float code=texelFetch(landscape,cell,0).a*255.;
         float over=p.y+groundOffset-(code*.125-8.);
         over-=waterTurns*31.75*floor(over/31.75+.5);
         if(code>1.5)fade*=smoothstep(0.,max(.12,size.y),over);
         if(fade<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
       }
     }
     torchLit=fgTorchPoint(p);
     vec4 view=modelViewMatrix*vec4(p,1.);
     ${storm?.stretch??"view.xy+=position.xy*size*(1.+.055*origin.z);"}
     uvLocal=position.xy;gl_Position=projectionMatrix*view;
   }`,
      fragmentShader: `uniform vec3 color;uniform float opacity;varying vec2 uvLocal;varying float fade;varying vec3 torchLit;
    ${storm?"varying float ripple;":""}
    void main(){
      // In a flashlight a drop shines, and is seen from farther off.
      gl_FragColor=vec4(color+torchLit,min(1.,opacity*(1.+min(2.,torchLit.g)))*fade*(1.-smoothstep(.04,.25,dot(uvLocal,uvLocal))));
      ${storm?.alpha??""}
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    }),
  );
  mesh.frustumCulled = false;
  // Camera-local particles share one object centre. Distance sorting the
  // batch against a whole river can put all foreground flakes behind it.
  // Composite after water (0), ribbons (.5) and spray (1), depth-tested
  // against opaque geometry. No extra draw or scene depth copy.
  mesh.renderOrder = 2;
  mesh.name = "forge-weather";
  scene.add(mesh);
  return { mesh, u };
}
export class Weather {
  private batch?: ReturnType<typeof precipitation>;
  private regular?: ReturnType<typeof precipitation>;
  private squall?: ReturnType<typeof precipitation>;
  private previous?: StormRain;
  private audio?: { src: AudioBufferSourceNode; gain: GainNode; filter: BiquadFilterNode };
  private wait = 0;
  private target = 0;
  private sheltered = false;
  fog = 0;
  tint = 0;
  constructor(private scene: T.Scene) {}
  update(kit: WorldKit, dt: number, w: Climate | undefined, b: Blockout, hidden: boolean, offset: number, storm?: StormRain, busy=false) {
    w = b.state?.atmosphere?.space ? undefined : b.atmosphere?.weatherPreview ?? w;
    if (b.atmosphere?.weatherPreview) storm = undefined;
    // The observer's roof suppresses nearby particles, never the rain on
    // the ground outside. The surface layer tests each point separately.
    const rain=b.atmosphere?.rain;
    // A zero-duration particle warm-up for an inn must not wet a dry scene.
    if(dt > 0 && rain && (rain.enabled || w?.kind==="Rain")){
      rain.update(kit.drawnWith?.renderer,dt,kit.head,w?.kind==="Rain" ? w.amount/100 : 0,
        kit.controls.theme.motion,b.terrainRevision+"/"+b.structureRevision);
    }
    const { x, y, z } = kit.head;
    // The visitor can cross a doorway while the weather signal is off.
    // Skip idle probes and sample the new location on the first active frame.
    if (!w || hidden || (!w.amount && !w.fog)) this.wait = 0;
    else if ((this.wait -= dt) <= 0) {
      this.wait = 0.19;
      const roof = b.soil?.(x * 1000, z * 1000) ?? NaN;
      this.sheltered = roof > (y + offset + 0.35) * 1000 || !b.clear(x, y + offset, z, 20);
    }
    const thunder=!!storm;
    const amount = hidden || !w ? 0 : w.amount / 100;
    const [color, speed, width, length, haze, hz] = styles[w?.kind ?? "Fog"];
    // Suppress precipitation and audio over the table, but preview the air.
    const density=w?.fog===undefined ? haze*(w?.amount??0)/100 : .117*w.fog/100;
    this.fog = density * (!hidden && this.sheltered ? 0.23 : 1);
    this.tint = color;
    const outsideRain = !storm && w?.kind === "Rain" && rain?.enabled;
    if (amount && speed && (!this.sheltered || outsideRain) && kit.controls.theme.motion) {
      const next = storm
        ? (this.squall ??= precipitation(this.scene, storm))
        : (this.regular ??= precipitation(this.scene));
      if (this.batch && this.batch!==next) this.batch.mesh.visible=false;
      this.batch=next;
      const { mesh, u } = next;
      mesh.visible = true;
      mesh.geometry.instanceCount = storm
        ? storm.step(b,dt,x,y+offset,z,amount,!b.atmosphere.computer || !!kit.drawnWith?.renderer.xr.isPresenting,busy)
        : Math.ceil(amount * cap);
      u.center.value.set(x, y, z);
      u.groundOffset.value = offset;
      const patch = outsideRain ? rain.uniforms.rainPatch.value : undefined;
      u.dropCover.value = outsideRain ? rain.uniforms.rainMap.value : null;
      u.dropPatch.value.set(patch?.x ?? 0, patch?.y ?? 0, patch ? 1 : 0);
      u.landscape.value = b.landscapeMask ?? null;
      u.wet.value = !!b.landscapeMask && b.water.visible;
      u.size.value.set(width, storm ? .14 : length);
      u.color.value.setHex(color);
      if (b.atmosphere) u.color.value.multiply(b.atmosphere.light);
      const v = b.wind.vector.value;
      if(storm)u.shift.value.addScaledVector(storm.uniforms.velocity.value,dt);
      else {
        u.shift.value.x += v.x * v.z * dt * 3;
        u.shift.value.y -= speed * dt;
        u.shift.value.z += v.y * v.z * dt * 3;
      }
      u.opacity.value = storm ? .69 : w?.kind === "Rain" ? 0.4 : 0.86;
    } else {
      if (this.batch) this.batch.mesh.visible = false;
      storm=undefined;
    }
    if(this.previous && this.previous!==storm)this.previous.reset();
    this.previous=storm;
    const volume = amount * (w?.sound ?? 0) * 0.001 * (this.sheltered ? 0.18 : 1);
    if (!volume && !this.audio) return;
    const ctx = kit.audio.context;
    if (!ctx || ctx.state !== "running" || !b.wind.interacted) return;
    if (!volume && this.audio) {
      this.audio.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.045);
      this.audio.src.stop(ctx.currentTime + 0.32);
      this.audio = undefined;
      this.target = 0;
      return;
    }
    if (!this.audio) {
      const src = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter(),
        gain = ctx.createGain();
      const data = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
      const a = data.getChannelData(0);
      for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
      src.buffer = data;
      src.loop = true;
      filter.type = "bandpass";
      filter.Q.value = 0.65;
      gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(kit.audio.effects);
      src.start();
      this.audio = { src, filter, gain };
    }
    const tone = thunder ? 88 : hz;
    if (this.audio.filter.frequency.value !== tone) this.audio.filter.frequency.value = tone;
    if (this.target !== volume) {
      this.target = volume;
      this.audio.gain.gain.setTargetAtTime(volume, ctx.currentTime, 0.15);
    }
  }
}
