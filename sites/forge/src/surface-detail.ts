import * as T from "three";
import { SurfaceCoats } from "./surface-coats.js";
import { SurfacePreparation } from "./surface-prepare.js";
import type { Effects, Surface } from "./fx-data.js";
import type { UiAction } from "nswp-sdk/ui";
import { slots, textures, type Finishes, type FinishLayer } from "./environment.js";

type WallPaint = Finishes & { effects?: Effects };

// Array slices in surface-tiles.ts. Cladding takes precedence in the shader.
// There is no cloth slot yet. Use the overlapping scales pattern for weave.
export function fineKind(f?: FinishLayer, assigned?: Surface) {
  if (assigned === "Timber") return 0;
  if (assigned === "Metal") return 2;
  if (assigned === "Concrete" || assigned === "Plaster") return 1;
  const layer = f?.layers?.find(l => !l.off && l.opacity && l.blend === "Normal");
  const pattern = layer ? textures[layer.noise[0]] : f?.pattern;
  if (pattern === "planks" || pattern === "wood") return 0;
  if (pattern === "scales") return 3;
  if ((f?.shine ?? 0) >= 65 || (f?.reflect ?? 0) >= 50) return 2;
  return 1;
}

// Keep shader inputs attached even to the off program in the trial build.
// Three can reuse a program with the last set of uniforms after a switch.
export class FineWalls {
  readonly prepare = new SurfacePreparation();
  readonly coats = new SurfaceCoats();
  readonly base = fineBase;
  readonly pars = finePars;
  readonly vertex = fineVertex;
  readonly coordinates = fineCoordinates;
  readonly sample = fineSample;
  readonly normal = fineNormal;
  private users: T.Material[] = [];
  private pending?: Worker;
  private staging?: T.DataArrayTexture;
  private paint?: WallPaint;
  private pressure = () => 0;
  private notify: (error?: string) => void = () => {};
  private readonly kinds = new Float32Array(slots.length).fill(1);
  private readonly budget = new T.Vector2(3, 1);
  readonly uniforms = {
    fineSheet: { value: null as T.DataArrayTexture | null },
    fineRange: { value: this.budget },
    fineKind: { value: this.kinds },
    fineFinish: { value: new Float32Array(slots.length).fill(1) },
    fineStrength: { value: 1 },
  };
  private enabled = false;
  get on() { return this.enabled; }
  get preparing() { return !!this.pending || !!this.staging; }
  active(material:T.Material) { return this.on || this.prepare.warming(material); }

  register(material: T.Material,traced=false) {
    this.users.push(material);
    this.coats.register(material,traced);
    material.onBeforeRender = (renderer,scene,camera,_geometry,object) => {
      if(!this.uniforms.fineSheet.value)this.prepare.remember(material,renderer,scene,camera,object);
      this.coats.prepare.remember(material,renderer,scene,camera,object);
      if (!this.enabled && !this.coats.preview) return;
      const xr = renderer.xr.isPresenting;
      const pressure = xr ? this.pressure() : 0;
      this.coats.budget(xr,pressure);
      this.budget.set(xr ? 2.6 - pressure * 1.6 : 3, 1 - pressure);
    };
  }

  apply(p: WallPaint) {
    this.paint = p;
    if (!this.enabled) return;
    slots.forEach((slot,i) => {
      const assigned = slot === "gray" || slot === "orange" ? p.effects?.assign?.[slot] : undefined;
      this.kinds[i] = fineKind(p.finishes?.[slot], assigned);
      this.uniforms.fineFinish.value[i] = assigned==="Concrete" ? 1.16 :
        assigned==="Plaster" || slot==="sidewalk" ? .53 : slot==="rock" ? 1.08 : 1;
    });
  }

  private show(on: boolean) {
    this.enabled = on;
    if (on && this.paint) this.apply(this.paint);
    for (const m of this.users) m.needsUpdate = true;
  }

  // The preview is local to this page. Stop even while the worker is starting.
  // Keep one completed sheet for repeated A/B comparisons across all buildings.
  set(on: boolean) {
    if (typeof on !== "boolean") throw Error("Choose on or off.");
    const notify = this.notify;
    if (on === (this.on || this.preparing)) return;
    if (!on) {
      this.pending?.terminate();
      this.pending = undefined;
      this.staging = undefined;
      if (this.enabled) this.show(false);
      notify();
      return;
    }
    if (this.uniforms.fineSheet.value) {
      this.show(true);
      notify();
      return;
    }
    const fail = () => {
      this.pending?.terminate();
      this.pending = undefined;
      this.staging = undefined;
      notify("Couldn't prepare wall detail. Try again.");
    };
    try {
      const worker = this.pending = new Worker(new URL("./material-worker.js", document.baseURI), {type:"module"});
      worker.onerror = e => {
        e.preventDefault();
        if (worker === this.pending) fail();
      };
      worker.onmessageerror = () => { if (worker === this.pending) fail(); };
      worker.onmessage = ({ data }: MessageEvent<Uint8Array>) => {
        if (worker !== this.pending) return;
        if (!(data instanceof Uint8Array) || data.length !== 256*256*4*4) return fail();
        worker.terminate();
        this.pending = undefined;
        const sheet = new T.DataArrayTexture(data, 256, 256, 4);
        sheet.wrapS = sheet.wrapT = T.RepeatWrapping;
        sheet.magFilter = T.LinearFilter;
        sheet.minFilter = T.LinearMipmapLinearFilter;
        sheet.generateMipmaps = sheet.needsUpdate = true;
        const publish = () => {
          this.staging = undefined;
          this.uniforms.fineSheet.value = sheet;
          this.show(true);
          notify();
        };
        if(!this.prepare.available)return publish();
        this.staging=sheet;
        const valid=()=>this.staging===sheet;
        this.prepare.stage(sheet,valid,publish).catch(()=>{ if(valid())fail(); });
      };
      worker.postMessage("fine-walls");
      notify();
    } catch { fail(); }
  }

  action(pressure: () => number, notify: (error?: string) => void): UiAction {
    this.pressure = pressure;
    this.notify = notify;
    let thumbnail: HTMLCanvasElement | undefined;
    return {
      id: "fg-mat-fine", kind: "tile",
      picture: () => thumbnail ??= wallPicture(),
      label: () => this.preparing ? "Preparing wall detail · Stop" : "Wall detail · " + (this.on ? "On" : "Off"),
      on: () => this.on,
      act: () => this.set(!(this.on || this.preparing)),
    };
  }
}

// A split close-up on the wrist, drawn once if the control is visible.
function wallPicture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#af7750";
  c.fillRect(0,0,64,64);
  for (let i=0; i<32; i++) {
    c.strokeStyle = i%3 ? "#865333" : "#d79e6e";
    c.beginPath();
    c.moveTo(32,i*2);
    c.bezierCurveTo(45,i*2-4,51,i*2+3,64,i*2);
    c.stroke();
  }
  c.fillStyle = "#623c29";
  for (let y=15; y<64; y+=16) c.fillRect(0,y,64,2);
  c.fillStyle = "#fff";
  c.fillRect(31,0,2,64);
  return canvas;
}

// Skin rows map real metres to pattern metres. Remove their magnification
// once per vertex so even a tenfold change of brick size keeps tiny pores.
const fineVertex = `
  fineScale=1.;
  if(skin>.5){
    int fineRow=int(skin+.5);
    vec3 fineAxis=texelFetch(skinRows,ivec2((fineRow%64)*3,fineRow/64),0).xyz;
    fineScale=inversesqrt(max(.0001,dot(fineAxis,fineAxis)));
  }
`;
const finePars = `
  uniform highp sampler2DArray fineSheet;
  uniform vec2 fineRange;
  uniform float fineKind[${slots.length}], fineFinish[${slots.length}];
  uniform float fineStrength;
`;

// Reconstruct the profile of finishes.ts at the original texel centres.
// A groove is a few millimetres across, antialiased to at least a pixel.
// Use the pattern's coordinates for joints, real metres for the sheet.
const fineBase = `
  float fineDistance = length(vViewPosition);
  float fineWeight = (1.-smoothstep(.65,fineRange.x,fineDistance))*fineRange.y;
  float fineClose = (1.-smoothstep(.85,min(2.,fineRange.x),fineDistance))*fineRange.y;
  bool timberDoor = surfaceKind>14.5 && styleId>6.5;
  bool boards = timberDoor || (styleId>2.5 && styleId<3.5);
  bool blocks = styleId>3.5 && styleId<4.5;
  bool panels = styleId>4.5 && styleId<5.5;
  vec2 fineUV = timberDoor ? plane.yx : plane;
  vec2 finePixel = fwidth(fineUV);
  vec2 fineOffset=vec2(0.), fineEdge=vec2(0.);
  float fineBody=1.;
  if(fineWeight>0. && (boards || blocks || panels)){
    // Eight rows per 2 m sheet, or per 1/.65 m on a timber leaf.
    vec2 p=fineUV*(timberDoor ? 1.3 : 1.)-.0078125;
    vec2 pitch=panels ? vec2(1.) : vec2(.5,.25);
    if(blocks)p.x+=floor(p.y*4.)*.25;
    vec2 cell=floor(p/pitch);
    if(boards)cell.x=0.;
    vec2 seed=fract(vec2(dot(cell,vec2(.717,.409)),dot(cell,vec2(.263,.683))));
    fineOffset=fract(seed*vec2(7.13,4.93)+seed.yx);
    vec2 gap=mod(p+.5*pitch,pitch)-.5*pitch;
    if(boards)gap.x=1.;
    bool vertical=abs(gap.x)<abs(gap.y);
    float d=vertical ? gap.x : gap.y;
    float aa=max(.00055,(vertical ? finePixel.x : finePixel.y)*.7);
    float width=boards ? .0024 : (blocks ? .005 : .003);
    float cut=1.-smoothstep(width-aa,width+aa,abs(d));
    float lip=1.-smoothstep(0.,.003+aa,abs(abs(d)-width));
    fineBody=.97+(seed.x-.5)*(boards ? .16 : .20)
      -(blocks ? .32 : .52)*cut+.14*lip*sign(d);
    fineEdge=(vertical ? vec2(1.,0.) : vec2(0.,1.))*sign(d)*lip*fineClose*.42;
  }
`;

// Derivatives precede both the opacity cut and the per-piece random offset.
// Otherwise a different tile phase on the next brick forces the coarsest mip.
const fineCoordinates = `
  #ifdef FG_FINE_SKIN
  fineUV *= fineScale;
  #endif
  vec2 fineX = dFdx(fineUV), fineY = dFdy(fineUV);
`;
const fineSample = `
  vec2 fineSlope = vec2(0.);
  if(fineWeight>0. && !(styleId>1.5 && styleId<2.5)){
    int fineSlot=max(0,coatSlot);
    float kind=fineKind[fineSlot];
    float amount=fineFinish[fineSlot];
    if(styleId>6.5) kind=timberDoor ? 0. : 2.;
    else if(styleId>5.5) kind=0.;
    else if(panels){
      if(coatSlot==${slots.indexOf("gravel")})kind=2.;
      if(coatSlot==${slots.indexOf("sidewalk")})kind=1.;
    }else if(blocks) kind=1.;
    else if(boards) kind=0.;
    if(boards || blocks || styleId>6.5)amount=timberDoor ? .75 : 1.;
    float gain=fineStrength*amount*(kind==2. ? .90 : (kind==3. ? .76 : 1.));
    vec4 micro=textureGrad(fineSheet,vec3(fineUV*2.+fineOffset,kind),fineX*2.,fineY*2.);
    micro=(micro-128./255.)*(255./127.)*fineWeight*gain;
    diffuseColor.rgb*=max(.22,1.+micro.b*.62);
    fineSlope = micro.rg*.65+fineEdge*gain;
    if(finishLight.w<.5)finishLight=vec4(.68,0.,0.,1.);
    finishLight.x=clamp(finishLight.x-micro.a*.31,0.,1.);
    finishLight.y=clamp(finishLight.y*(1.+micro.a*.85)+max(0.,micro.a)*.22,0.,1.);
  }
`;

// Reuse the coat's view-space basis. Preserve the authored and imported
// normals. No screen-space pass, extra geometry or world position texture.
const fineNormal = `
  grad += sign(det)*(dot(fineSlope,fineX)*rx + dot(fineSlope,fineY)*ry);
  if(coatOn || fgPack.x>=0. || dot(fineSlope,fineSlope)>0.)
`;
