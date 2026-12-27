import * as T from "three";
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
  readonly pars = finePars;
  readonly vertex = fineVertex;
  readonly coordinates = fineCoordinates;
  readonly sample = fineSample;
  readonly normal = fineNormal;
  private users: T.Material[] = [];
  private pending?: Worker;
  private paint?: WallPaint;
  private pressure = () => 0;
  private notify: (error?: string) => void = () => {};
  private readonly kinds = new Float32Array(slots.length).fill(1);
  private readonly budget = new T.Vector2(3, 1);
  readonly uniforms = {
    fineSheet: { value: null as T.DataArrayTexture | null },
    fineRange: { value: this.budget },
    fineKind: { value: this.kinds },
  };
  private enabled = false;
  get on() { return this.enabled; }
  get preparing() { return !!this.pending; }

  register(material: T.Material) {
    this.users.push(material);
    material.onBeforeRender = renderer => {
      if (!this.enabled) return;
      const xr = renderer.xr.isPresenting;
      const pressure = xr ? this.pressure() : 0;
      this.budget.set(xr ? 2.6 - pressure * 1.6 : 3, 1 - pressure);
    };
  }

  apply(p: WallPaint) {
    this.paint = p;
    if (!this.enabled) return;
    slots.forEach((slot,i) => {
      const assigned = slot === "gray" || slot === "orange" ? p.effects?.assign?.[slot] : undefined;
      this.kinds[i] = fineKind(p.finishes?.[slot], assigned);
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
        this.uniforms.fineSheet.value = sheet;
        this.show(true);
        notify();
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
  uniform float fineKind[${slots.length}];
`;

// Draw only on dressed surfaces (never the lamp glow). Use the same face
// coordinates as the main finish so the grain follows rotated boards. The
// derivatives must be available before the divergent branch and opacity cut.
const fineCoordinates = `
  vec2 fineUV = surfaceKind>14.5 && styleId>6.5 ? plane.yx : plane;
  #ifdef FG_FINE_SKIN
  fineUV *= fineScale;
  #endif
  vec2 fineX = dFdx(fineUV), fineY = dFdy(fineUV);
`;
const fineSample = `
  vec2 fineSlope = vec2(0.);
  float fineDistance = length(vViewPosition);
  float fineWeight = (1.-smoothstep(.65,fineRange.x,fineDistance))*fineRange.y;
  if(fineWeight>0. && !(styleId>1.5 && styleId<2.5)){
    // Panels include both cast concrete and steel. The Metal shortcut
    // uses gravel on a single face. Doors no longer have a coat slot.
    float kind = fineKind[max(0,coatSlot)];
    if(styleId>6.5) kind=surfaceKind>14.5 ? 0. : 2.;
    else if(styleId>5.5) kind=0.;
    else if(styleId>4.5){
      if(coatSlot==${slots.indexOf("gravel")}) kind=2.;
      if(coatSlot==${slots.indexOf("sidewalk")}) kind=1.;
    }else if(styleId>3.5) kind=1.;
    else if(styleId>2.5) kind=0.;
    vec4 micro = textureGrad(fineSheet,vec3(fineUV*2.,kind),fineX*2.,fineY*2.);
    micro = (micro-128./255.)*(255./127.)*fineWeight;
    diffuseColor.rgb *= 1.+micro.b*.105;
    fineSlope = micro.rg*.36;
    if(finishLight.w<.5) finishLight=vec4(.68,0.,0.,1.);
    finishLight.x = clamp(finishLight.x-micro.a*.23,0.,1.);
    finishLight.y = clamp(finishLight.y*(1.+micro.a*.65)+max(0.,micro.a)*.14,0.,1.);
  }
`;

// Reuse the coat's view-space basis. Preserve the authored and imported
// normals. No screen-space pass, extra geometry or world position texture.
const fineNormal = `
  grad += sign(det)*(dot(fineSlope,fineX)*rx + dot(fineSlope,fineY)*ry);
  if(coatOn || fgPack.x>=0. || dot(fineSlope,fineSlope)>0.)
`;
