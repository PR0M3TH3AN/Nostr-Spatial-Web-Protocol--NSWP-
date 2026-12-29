import * as T from "three";
import { figureDetail } from "./surface-figure.js";
import { plasterGLSL } from "./surface-plaster.js";
import { CloseUp } from "./surface-close.js";
import { pixelWork } from "./pixel-work.js";
import { sheetBytes } from "./close-tiles.js";
import { NoSheets, sheetsBy, sheetWays, type SheetFault } from "./wall-sheets.js";
import { SurfaceCoats } from "./surface-coats.js";
import { Refused, SurfacePreparation } from "./surface-prepare.js";
import type { Effects, Surface } from "./fx-data.js";
import { thingDetail } from "./surface-things.js";
import { buildingLayer } from "./studio-finishes.js";
import { figureSample, thinSample } from "./surface-samples.js";
import { FrameBudget } from "./frame-budget.js";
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

/** Whether the layer is in the picture: there, on its way, impossible here, or not asked for (or given up for a steady picture). */
export type FineState = "drawn" | "coming" | "failed" | "off";
/** What kept it away last, in fixed words. "refused": the graphics chip turned its program down. */
export type FineFault = SheetFault | "refused";
/** How often it is tried by itself, and how long it waits in between, ms. */
const TRIES = 3, PAUSES = [1500, 5000];

// Keep shader inputs attached even to the off program in the trial build.
// Three can reuse a program with the last set of uniforms after a switch.
export class FineWalls {
  readonly prepare = new SurfacePreparation();
  readonly coats = new SurfaceCoats();
  /** What shows only within a step or two of a wall (surface-close.ts). */
  readonly close = new CloseUp();
  readonly thinSample=thinSample;
  readonly figureSample=figureSample;
  figure(shader:T.WebGLProgramParametersWithUniforms) { figureDetail(shader,this.uniforms.fineRange); }
  // Bend the peak of bright reflected light while retaining the pigment
  // and lamp colour ratios. Keep the same response at every distance.
  lighting(shader:T.WebGLProgramParametersWithUniforms, fine:boolean) {
    Object.assign(shader.uniforms,this.uniforms,this.close.uniforms);
    shader.fragmentShader=`
      uniform bool protectPlaster;
      uniform float plasterSlot[${slots.length}];
    ` + shader.fragmentShader.replace("#include <opaque_fragment>",`
      if(protectPlaster && styleId<1.5 && plasterSlot[max(0,coatSlot)]>.5){
        vec3 lit=outgoingLight-totalEmissiveRadiance;
        float peak=max(lit.r,max(lit.g,lit.b));
        // Apply the shoulder before the fine pigment so thread contrast
        // survives direct light. Retain headroom for the lightest fibres.
        float pigment=${fine ? "finePigment" : "1."};
        float high=max(0.,peak/pigment-.52);
        if(high>0.){
          float shoulder=.52+.38*high/(.38+high);
          outgoingLight=totalEmissiveRadiance+lit*(min(.995,shoulder*pigment)/peak);
        }
      }
      #include <opaque_fragment>`);
  }
  readonly base = fineBase;
  get pars() { return this.close.on ? finePars + CloseUp.pars : finePars; }
  readonly vertex = fineVertex;
  get coordinates() { return (this.oneFrame ? fineCoordinates.replace(fineSlopes,"#define fineX (sheetX*scaleToMetres)\n  #define fineY (sheetY*scaleToMetres)") : fineCoordinates).replace("/*close*/",this.close.on ? CloseUp.relief : ""); }
  /** Close up, a wall works its frame out once (pixel-work.ts), and its new normal comes from that. */
  get oneFrame() { return this.close.on && pixelWork.oneFrame; }
  get sample() { return fineSample.replace("/*close*/",this.close.on ? CloseUp.sample : ""); }
  /** Another shader, so that a wall without it pays nothing at all. */
  closeUp(on:boolean) {
    if(on===this.close.on)return;
    this.close.on=on;
    if(this.enabled)this.show(true);
  }
  readonly normal = fineNormal;
  private users = new Set<T.Material>();
  /** One try on its way, and the pause before the next. */
  private pending?: AbortController;
  private pause?: ReturnType<typeof setTimeout>;
  private staging?: T.DataArrayTexture;
  private tries=0;
  private fault?:FineFault;
  /** Whose program with this layer hasn't been in a picture yet, and whether one has. */
  private unseen=new Set<T.Material>();
  private seen=false;
  private ready?:()=>boolean;
  private pressure:()=>number|undefined=()=>0;
  private manual=false;
  private failed=false;
  private readonly editor=new FrameBudget();
  private lastFrame=-1;
  private started=0;
  elapsedMs=0;
  startedInXR=false;
  firstDrawMs=0;
  readonly gaps:number[]=[];
  private lastTime=0;
  private restoring=false;
  private afterDraw=0;
  private readonly kinds = new Float32Array(slots.length).fill(1);
  private readonly budget = new T.Vector2(3, 1);
  readonly uniforms = {
    fineSheet: { value: null as T.DataArrayTexture | null },
    fineRange: { value: this.budget },
    fineKind: { value: this.kinds },
    fineFinish: { value: new Float32Array(slots.length).fill(1) },
    fineStrength: { value: 1 },
    protectPlaster: { value: true },
    plasterSlot: { value: new Float32Array(slots.length) },
  };
  private enabled = false;
  get on() { return this.enabled; }
  get preparing() { return !!this.pending || !!this.staging || this.pause!==undefined; }
  get state():FineState {
    if(this.failed)return "failed";
    if(this.enabled && this.seen && this.budget.y>0)return "drawn";
    return this.enabled || this.preparing || this.kept ? "coming" : "off";
  }
  /** For a test and for our own trials: fixed words and a count. */
  get told() { return {state:this.state,why:this.fault ?? "",tries:this.tries}; }
  active(material:T.Material) { return this.on || this.prepare.warming(material); }

  register(material: T.Material,traced=false) {
    this.users.add(material);
    this.coats.register(material,traced);
    material.onBeforeRender = (renderer,scene,camera,_geometry,object) => {
      if(!this.uniforms.fineSheet.value)this.prepare.remember(material,renderer,scene,camera,object);
      this.look(material,renderer);
      this.coats.prepare.remember(material,renderer,scene,camera,object);
      this.update(renderer);
    };
  }

  /** Whether painted and metal things show theirs too (things-choice.ts), and whether somebody chose that by a switch: then a headset under
   *  strain gives up other things. */
  things=false;
  thingsHeld=false;
  /** The short kind, for a headset's chip. Of the device, so before the first thing arrives. */
  thingsLean=false;
  private readonly thingRange=new T.Vector2(3,1);
  private readonly dressed=new WeakSet<T.Material>();
  /** Whether their programs are wanted now. Not before the sheets are there. */
  get thingsAsked() { return this.things && !!this.uniforms.fineSheet.value && (this.enabled || !this.manual); }

  /** Attaches once to a thing's final, shared material, whose hooks and coordinates stay as they are. Answers which part its program is to
   *  carry then (light-programs.ts), if it has any of this. Disposing the thing never disposes the sheets. */
  studio(material:T.MeshStandardMaterial):"paint"|"metal"|"wood"|"cloth"|undefined {
    // A thing's nearer and farther shapes share one.
    if(this.dressed.has(material))return;
    const part=thingDetail(this.uniforms,this.thingRange,material,()=>buildingLayer("Painted steel"),this);
    if(!part)return;
    this.dressed.add(material);
    const render=material.onBeforeRender,owner=this;
    material.onBeforeRender=function(renderer,...rest){
      render.call(this,renderer,...rest);
      // Where no wall is in view, the sheets come for a thing by itself.
      if(owner.things)owner.update(renderer);
    };
    return part;
  }

  // Only the fittings build installs this. Forge's budget covers play.
  // In the editor, use the same governor once per stereo picture.
  automatic(ready:()=>boolean,pressure:()=>number|undefined) {
    this.ready=ready;
    this.pressure=pressure;
    this.manual=this.failed=false;
  }

  /** Somebody has asked for the walls' close-up detail by a switch of its own. A headset under strain gives up other things then: gone a
   *  few seconds after it came, with the switch still on, it would look broken. */
  kept=false;
  private begun?:()=>void;
  /** For a room that opens with them: made while it is still being built, so that no wall changes in view and none has its shader made twice.
   *  Fulfilled once the walls have them, or can't. */
  begin() {
    if(this.on || this.failed)return Promise.resolve();
    return new Promise<void>(done=>{
      this.begun=done;
      if(!this.preparing)this.change(true);
    });
  }

  /** Somebody asks for it once more, after it failed. */
  again() {
    if(!this.failed)return;
    this.failed=false;
    this.change(true);
  }

  /** From the second picture with it: whether its program is really there. One that was turned down would leave a hole where the wall is. */
  private look(material:T.Material,renderer:T.WebGLRenderer) {
    if(!this.enabled || !this.unseen.has(material))return;
    const {currentProgram:made,__version:version}=(renderer.properties?.get(material) ?? {}) as {currentProgram?:{program?:WebGLProgram};__version?:number};
    if(!made?.program || version!==material.version)return;
    this.unseen.delete(material);
    const gl=renderer.getContext();
    if(gl.getProgramParameter(made.program,gl.LINK_STATUS) || gl.isContextLost())this.seen=true;
    else this.fail("refused");
  }

  // A comparison panel can be the only visible consumer of the array.
  // Share the main picture's clock without registering a wall for warmup.
  observe(renderer:T.WebGLRenderer) {
    if(this.ready && !this.manual)this.update(renderer);
  }

  private update(renderer:T.WebGLRenderer) {
    const target=renderer.getRenderTarget() as {isXRRenderTarget?:boolean}|null;
    if(target && !target.isXRRenderTarget)return;
    const xr=renderer.xr.isPresenting;
    const frame=renderer.info.render.frame;
    if(this.lastFrame===frame)return;
    this.lastFrame=frame;
    const now=performance.now();
    if((this.preparing || this.afterDraw>0) && this.gaps.length<120)this.gaps.push(now-this.lastTime);
    if(this.afterDraw>0){
      this.afterDraw--;
      if(!this.firstDrawMs && this.on)this.firstDrawMs=now-this.started;
    }
    const gap=now-this.lastTime;
    this.lastTime=now;
    const play=xr ? this.pressure() : 0;
    if(play===undefined && !this.manual)this.editor.frame(now,renderer.xr.getSession()?.frameRate);
    else if(this.editor.pressure || this.editor.level)this.editor.reset();
    // Somebody who switches it on for things gets the sheets also while the headset is busy.
    const load=this.manual ? 0 : play ?? this.editor.pressure,pressure=this.kept || this.thingsHeld && !this.uniforms.fineSheet.value ? 0 : load;
    this.coats.budget(xr,load);
    let gain=1-pressure;
    // Start the governor's fade from zero when the sheet is visible again.
    if(!xr || this.manual || this.failed)this.restoring=false;
    else if(pressure>=1 && (this.on || this.preparing))this.restoring=true;
    if(this.restoring){
      const limit=this.on ? this.budget.y+Math.max(0,Math.min(gap,40))/800 : 0;
      if(this.on && limit>=gain && pressure<1)this.restoring=false;
      gain=Math.min(gain,limit);
    }
    this.budget.set(xr ? 2.6 - pressure * 1.6 : 3,gain);
    if(this.thingsHeld)this.thingRange.set(xr ? 2.6 : 3,1);
    else this.thingRange.copy(this.budget);
    if(this.manual || this.failed)return;
    if(pressure>=1){
      if(this.on || this.preparing)this.change(false);
    }else if(pressure<.65 && !this.on && !this.preparing && !this.coats.preparing && this.ready?.()){
      if(!this.uniforms.fineSheet.value)this.startedInXR=xr;
      this.change(true);
    }
  }

  apply(p: WallPaint) {
    slots.forEach((slot,i) => {
      const assigned = slot === "gray" || slot === "orange" ? p.effects?.assign?.[slot] : undefined;
      this.kinds[i] = fineKind(p.finishes?.[slot], assigned);
      this.uniforms.plasterSlot.value[i] = +(assigned==="Plaster" || slot==="sidewalk");
      this.uniforms.fineFinish.value[i] = assigned==="Concrete" ? .638 :
        assigned==="Plaster" || slot==="sidewalk" ? .53 : slot==="rock" ? .594 : 1;
    });
  }

  private show(on: boolean) {
    this.enabled = on;
    this.unseen = new Set(on ? this.users : []);
    this.seen = false;
    for (const m of this.users) m.needsUpdate = true;
  }

  // A/B override for the sealed trial. No user control or world setting.
  set(on:boolean) {
    if(typeof on!=="boolean")throw Error("Choose on or off.");
    this.manual=true;
    this.change(on);
  }

  private drop() {
    this.pending?.abort();
    this.pending=undefined;
    clearTimeout(this.pause);
    this.pause=undefined;
    this.staging?.dispose();
    this.staging=undefined;
  }
  private fail(why:FineFault) {
    this.fault=why;
    this.failed=true;
    this.drop();
    if(this.enabled)this.show(false);
    this.begun?.();
  }

  private change(on:boolean) {
    if(on===(this.on || this.preparing))return;
    if(!on){
      this.drop();
      if(this.enabled)this.show(false);
      return;
    }
    if(this.uniforms.fineSheet.value)return this.show(true);
    this.started=this.lastTime=performance.now();
    this.gaps.length=0;
    this.tries=0;
    this.fault=undefined;
    this.attempt();
  }

  /** One try. The next one takes the other way to the sheets, and the last goes without preparing the programs beside the picture. */
  private attempt() {
    this.pause=undefined;
    const job=this.pending=new AbortController(),valid=()=>this.pending===job;
    const ways=sheetWays(),way=ways[this.tries++%ways.length]!;
    // After a program was turned down it isn't tried on the walls themselves.
    let stage=this.prepare.available && (this.tries<TRIES || this.fault==="refused");
    const publish=()=>{
      this.pending=undefined;
      this.uniforms.fineSheet.value=this.staging!;
      this.staging=undefined;
      // Not before: the damage reads them from the same picture, and would be black until then.
      this.close.uniforms.closeSheets.value=true;
      this.elapsedMs=performance.now()-this.started;
      this.afterDraw=4;
      this.show(true);
      this.begun?.();
    };
    const miss=(why:FineFault)=>{
      if(!valid())return;
      this.drop();
      this.fault=why;
      if(this.tries>=TRIES)return this.fail(why);
      this.pause=setTimeout(()=>this.attempt(),PAUSES[this.tries-1]);
    };
    sheetsBy(way,job.signal).then(data=>{
      if(!valid())return;
      this.staging=sheetsOf(data);
      if(!stage)publish();
    },(e:unknown)=>miss(e instanceof NoSheets ? e.fault : "not-made"));
    if(stage)this.prepare.stage(()=>this.staging,valid,publish).catch((e:unknown)=>{
      if(!valid())return;
      if(e instanceof Refused)return miss("refused");
      // The plain way: the next picture makes the programs, and is late once.
      stage=false;
      if(this.staging)publish();
    });
  }
}

function sheetsOf(data:Uint8Array) {
  const sheet=new T.DataArrayTexture(data as Uint8Array<ArrayBuffer>,256,256,data.length/sheetBytes);
  sheet.wrapS=sheet.wrapT=T.RepeatWrapping;
  sheet.magFilter=T.LinearFilter;
  sheet.minFilter=T.LinearMipmapLinearFilter;
  sheet.generateMipmaps=sheet.needsUpdate=true;
  return sheet;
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
  ${plasterGLSL}
  float jointHash(vec2 p){
    vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
    q+=dot(q,q.yzx+19.19);
    return fract((q.x+q.y)*q.z);
  }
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
  #ifdef FG_OVERLAY
    if(targetWall){fineWeight=0.;fineClose=0.;}
  #endif
  bool timberDoor = surfaceKind>14.5 && styleId>6.5;
  bool boards = timberDoor || (styleId>2.5 && styleId<3.5);
  bool blocks = styleId>3.5 && styleId<4.5;
  bool panels = styleId>4.5 && styleId<5.5;
  vec2 fineUV = timberDoor ? plane.yx : plane;
  vec2 finePixel = fwidth(fineUV);
  vec2 fineOffset=vec2(0.), fineEdge=vec2(0.);
  float fineBody=1., knotTone=0.;
  vec2 knotSlope=vec2(0.);
  if(fineWeight>0. && (boards || blocks || panels)){
    // Eight rows per 2 m sheet, or per 1/.65 m on a timber leaf.
    vec2 p=fineUV*(timberDoor ? 1.3 : 1.)-.0078125;
    vec2 pitch=panels ? vec2(1.) : vec2(.5,.25);
    if(blocks)p.x+=floor(p.y*4.)*.25;
    vec2 cell=floor(p/pitch);
    if(boards)cell.x=0.;
    vec2 seed=fract(vec2(dot(cell,vec2(.717,.409)),dot(cell,vec2(.263,.683))));
    fineOffset=fract(seed*vec2(7.13,4.93)+seed.yx);
    // Five of sixteen rows in a four-metre run have a single knot.
    // Permute rows, then vary the position, lean, split and ring size.
    if(boards && mod(cell.y*5.+3.,16.)<5.){
      float run=floor((p.x+2.)*.25);
      float centre=run*4.+3.5*(fract(.5+seed.x+run*.41)-.5);
      float shape=fract(.135*cell.y+.07);
      vec2 q=vec2(p.x-centre,p.y-.25*cell.y-.075-.10*shape);
      if(abs(q.x)<.14 && abs(q.y)<.075){
        float flip=shape<.5 ? -1. : 1.;
        float tilt=(seed.x-.5)*.55;
        mat2 turn=mat2(flip,tilt,-flip*tilt,1.)*inversesqrt(1.+tilt*tilt);
        float size=.022+.017*shape;
        vec2 radial=(turn*q)*vec2(.59,1.)/size;
        float r=length(radial);
        float visible=1.-smoothstep(.002,.006,max(finePixel.x,finePixel.y));
        float fall=(1.-smoothstep(.32,1.45,r))*visible;
        float phase=r*(15.+4.*seed.x);
        float split=(1.-smoothstep(.015,.07,abs(radial.y+.075*radial.x)))
          *smoothstep(.05,.4,radial.x);
        knotTone=fall*(.21*cos(phase)-.59*(1.-smoothstep(.05,.52,r))-.35*split);
        knotSlope=(radial*vec2(.59,1.))*turn*(-.24*sin(phase)*fall/max(.001,r));
        fineOffset.y-=q.y*fall;
      }
    }
    vec2 gap=mod(p+.5*pitch,pitch)-.5*pitch;
    if(boards)gap.x=1.;
    bool vertical=abs(gap.x)<abs(gap.y);
    float d=vertical ? gap.x : gap.y;
    float aa=max(.00055,(vertical ? finePixel.x : finePixel.y)*.7);
    float width=boards ? .0024 : (blocks ? .006 : .003);
    float joint=abs(d);
    vec2 edgeAxis=vertical ? vec2(sign(d),0.) : vec2(0.,sign(d));
    float softness=.003;
    bool masonry=blocks || (panels && surfaceKind<6.);
    if(masonry && joint<.04+aa){
      // Round the two edges together and vary the radius per corner.
      vec2 id=cell*2.+step(vec2(0.),-gap);
      float radius=.006+.022*jointHash(id);
      vec2 bevel=max(vec2(0.),radius-abs(gap));
      float span=length(bevel);
      if(span>.0001){
        edgeAxis=sign(gap)*bevel/span;
        joint=radius-span;
      }
      // Blend the two edge widths across the corner as well.
      vec2 along=p.yx*16.;
      vec2 key=cell+vec2(floor(along.x)*3.7,2.3);
      vec2 other=cell+vec2(floor(along.y)*3.7,8.9);
      vec2 wear=mix(vec2(jointHash(key),jointHash(other)),
        vec2(jointHash(key+vec2(3.7,0.)),jointHash(other+vec2(3.7,0.))),
        smoothstep(vec2(0.),vec2(1.),fract(along)));
      width+=.006*dot(wear*wear,edgeAxis*edgeAxis);
      aa=max(aa,.005);
      softness=.007;
    }
    float cut=1.-smoothstep(width-aa,width+aa,joint);
    float lip=1.-smoothstep(0.,softness+aa,abs(joint-width));
    if(masonry)lip*=smoothstep(0.,width,joint);
    fineBody=.97+(seed.x-.5)*(boards ? .16 : .20)
      -(blocks ? .32 : .52)*cut+lip*(blocks ? .045 : .14*sign(d));
    fineEdge=edgeAxis*lip*fineClose*(blocks ? .18 : .42);
  }
`;

// Derivatives precede both the opacity cut and the per-piece random offset.
// Otherwise a different tile phase on the next brick forces the coarsest mip.
const fineSlopes = "vec2 fineX=sheetX*scaleToMetres,fineY=sheetY*scaleToMetres;";
const fineCoordinates = `
  #ifdef FG_FINE_SKIN
  fineUV *= fineScale;
  #endif
  int fineSlot=max(0,coatSlot);
  bool plaster=fineWeight>0. && styleId<1.5 && plasterSlot[fineSlot]>.5 && fineKind[fineSlot]==1.;
  vec2 sheetUV=plaster ? plasterUV(fineUV) : fineUV*2.;
  vec2 sheetX=dFdx(sheetUV),sheetY=dFdy(sheetUV);
  float scaleToMetres=plaster ? 1./plasterScale : .5;
  ${fineSlopes}
  /*close*/
`;
const fineSample = `
  float finePigment=1.;
  vec2 fineSlope = vec2(0.);
  if(fineWeight>0. && !(styleId>1.5 && styleId<2.5)){
    float kind=fineKind[fineSlot];
    float amount=fineFinish[fineSlot];
    if(styleId>6.5) kind=timberDoor ? 0. : 2.;
    else if(styleId>5.5) kind=0.;
    else if(panels){
      if(coatSlot==${slots.indexOf("gravel")})kind=2.;
      if(coatSlot==${slots.indexOf("sidewalk")})kind=1.;
    }else if(blocks) kind=1.;
    else if(boards) kind=0.;
    if(blocks)amount=.55;
    else if(boards || styleId>6.5)amount=timberDoor ? .75 : 1.;
    float gain=fineStrength*amount*(kind==2. ? .90 : (kind==3. ? .76 : 1.));
    vec4 micro=textureGrad(fineSheet,vec3(sheetUV+fineOffset,kind),sheetX,sheetY);
    micro=(micro-128./255.)*(255./127.)*fineWeight*gain;
    micro.b+=knotTone*fineWeight*gain;
    finePigment=max(.22,1.+micro.b*.62);
    diffuseColor.rgb*=finePigment;
    fineSlope = micro.rg*.65+(fineEdge+knotSlope*fineWeight)*gain;
    /*close*/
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

// Panels borrow the live texture, but have no wall varyings or lamp hooks.
export const panelDetail={base:fineBase,pars:finePars,coordinates:fineCoordinates,sample:fineSample};
