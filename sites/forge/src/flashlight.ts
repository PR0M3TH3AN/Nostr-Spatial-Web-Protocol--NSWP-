// The flashlight on a thing in somebody's hand: this visitor's own with the shadows of all that stands in its cone, the nearest two
// of other people's without. The kit says which lamps there are and where (nswp-sdk held-lamp.ts); what a pixel makes of them is in
// flashlight-shader.ts.
//
// Off, none of it is there: its lights aren't in the scene, so the programs are the ones there always were. On, the sun's depth
// picture has a tile beside it, which is the sun's second view for three's own shadow pass. The pass is cut to that tile, so the
// sun keeps the picture it has. Where the sun throws no shadow the tile is all there is.
import * as T from "three";
import { x10Try } from "./address.js";
import { TorchDepth, type LampRooms } from "./torch-depth.js";
import { quality } from "./quality-trials.js";
import { castingBodies, createLitReady, onSceneFrameEnd, type HeldLamp, type HeldLamps } from "nswp-sdk/three";
import { onComputer } from "./computer.js";
import { OTHERS, OWN, torch, torchUniforms } from "./flashlight-shader.js";
import { casterRules, lampStands } from "./flashlight-casters.js";
import { shadeLayer, sunRegion } from "./shadow-edge.js";
import type { Glow } from "./wet-floor.js";

/** Which lamps shine: this visitor's own, anybody's, or none. Each has its set of programs. */
type Kind = "own" | "all" | "off";
/** What three asks of a light's shadow, view by view. Its published types know less of it. */
type Shadow = Pick<T.DirectionalLightShadow, "mapSize" | "map" | "needsUpdate" | "autoUpdate"> & {
  getViewportCount(): number; getCamera(i: number): T.Camera; getFrustum(i?: number): T.Frustum; getViewport(i: number): T.Vector4; getFrameExtents(): T.Vector2; updateMatrices(light: T.Light, camera?: T.Camera): void;
};

const across = new T.Vector3(), over = new T.Vector3(), back = new T.Vector3(), upward = new T.Vector3(0, 1, 0), aside = new T.Vector3(1, 0, 0), turn = new T.Matrix4();
const still = () => {};

/** Turns a camera the way the shader reads the tile: by the lamp's direction alone, however the hand is rolled. */
export function aimTorch(camera: T.Camera, at: T.Vector3, way: T.Vector3) {
  across.crossVectors(way, Math.abs(way.y) > .92 ? aside : upward).normalize();
  over.crossVectors(across, way);
  camera.matrixWorld.makeBasis(across, over, back.copy(way).negate()).setPosition(at);
  camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
}

export class Flashlight {
  /** How bright, three's candela. Tuned by eye in the guard room at night. */
  power = 55;
  // A short local burst can borrow the same tile, never a second shadow map.
  // Prime its shader as the visitor approaches, with no light drawn at rest.
  primeFlash = false;
  testFlash = false;
  prepareFlash(root: T.Object3D, hidden = false) {
    const visit = (o: T.Object3D) => {
      const mesh = o as T.Mesh;
      if (!mesh.isMesh) return;
      this.programs.prime(mesh, "own");
      // The effect outlives the pulse. The held model already gets this
      // variant when drawn normally.
      if (hidden) this.programs.prime(mesh, "off");
    };
    if (hidden) root.traverse(visit); else root.traverseVisible(visit);
  }
  private burst?: {lamp:HeldLamp; at:number};
  flash(model:T.Object3D,at:T.Vector3,way:T.Vector3) {
    this.burst={at:performance.now(),lamp:{who:"",own:true,on:true,model,
      at:at.clone(),way:way.clone().normalize(),turned:new T.Quaternion()}};
  }
  clearFlash(){this.burst=undefined;}
  private readonly own = this.light(OWN);
  private readonly others = [this.light(OTHERS), this.light(OTHERS)];
  private readonly eye = new T.PerspectiveCamera(2 * T.MathUtils.RAD2DEG * Math.atan(Math.tan(torch.half) * torch.margin), 1, torch.near, torch.far);
  private readonly cone = new T.Frustum();
  private readonly fullTile = onComputer() ? torch.tile.computer : torch.tile.headset;
  private tile = this.fullTile;
  private readonly depth: TorchDepth;
  get depthStats(){return this.depth.stats;}
  private trial = 0;
  private shot?:object;
  private camera?:T.Camera;
  private readonly shadow: Shadow;
  /** The sun's own depth picture while the wide one is in its place, and the wide one while it isn't. */
  private plain: T.WebGLRenderTarget | null = null;
  private wideOne: T.WebGLRenderTarget | null = null;
  private widened = false;
  private tileOnly = false;
  /** Whether this picture's shadow pass draws the sun's part, and whether it draws the tile. */
  private sunViews = 0;
  private moved = false;
  private tileToo = false;
  private kept?: { cast: boolean; strength: number; enabled: boolean };
  private readonly bodies;
  private readonly programs;

  constructor(private readonly scene: T.Scene, private readonly sun: T.DirectionalLight, /** The Forge's world, whose space its plants stand in. */ private readonly world: T.Object3D, blockout?:LampRooms) {
    this.depth=new TorchDepth(scene,world,blockout);
    const s = this.shadow = sun.shadow as unknown as Shadow, was = { count: s.getViewportCount, camera: s.getCamera, cone: s.getFrustum, port: s.getViewport, wide: s.getFrameExtents, aim: s.updateMatrices };
    this.eye.userData.farSide = true;

    // As soon as a picture is drawn all is the world's again: what the world changes until the next one stays changed.
    onSceneFrameEnd(scene, renderer => this.undo(renderer));
    this.bodies = castingBodies(scene, { ...casterRules, shadow: sun.shadow });
    this.programs = createLitReady<Kind>(scene, (kind, run) => {
      const { renderer } = this, was = [sun.castShadow, renderer?.shadowMap.enabled, this.own.visible, this.others[0]!.visible] as const;
      for (const l of [this.own, ...this.others]) { if (l.parent !== scene) scene.add(l); l.visible = kind === "all" || kind === "own" && l === this.own; }
      if (kind !== "off") {
        sun.castShadow = true;
        if (renderer) renderer.shadowMap.enabled = true;
      }
      try { run(); } finally {
        sun.castShadow = was[0]; this.own.visible = was[2];
        for (const l of this.others) l.visible = was[3];
        if (renderer) renderer.shadowMap.enabled = !!was[1];
      }
    }, () => this.lamps.map(l => l.model), casterRules.depth, "off");
    const extents = new T.Vector2(1, 1), port = new T.Vector4();
    const isTile = (i: number) => this.tileToo && i === this.sunViews;
    const sunWidth = () => was.wide.call(s).x;
    const lampLayers = () => {
      const mask=this.sun.shadow.camera.layers.mask;
      return (mask&~1 ? mask : this.camera?.layers.mask??1)&~(1<<shadeLayer);
    };
    s.getFrameExtents = () => {
      if(this.trial===2 && !this.shot && this.tileOnly && this.fullTile===512){
        const began=performance.now();
        this.bodies.lend(this.lamps);
        try {
          const tile=this.depth.distant(this.eye,this.cone,this.tile===384 ? 6 : 8,lampLayers()) ? 384 : 512;
          if(tile!==this.tile){this.tile=tile;sunRegion[3]=tile;s.needsUpdate=true;}
        } finally {this.bodies.back();this.depth.cacheTime(performance.now()-began);}
      }
      return this.tileOnly
        ? extents.set(this.tile / s.mapSize.x, this.tile / s.mapSize.y)
        : extents.set(sunWidth() + (this.widened ? this.tile / s.mapSize.x : 0), 1);
    };
    s.getViewportCount = () => {
      this.sunOnly(true);
      const sun = !this.tileToo || ((s.needsUpdate || this.moved) && !!this.kept?.cast);
      this.sunViews = sun ? was.count.call(s) : 0;
      if(this.trial && this.tileToo && s.map && this.camera && this.renderer &&
        !this.renderer.localClippingEnabled && !this.renderer.clippingPlanes?.length &&
        this.renderer.shadowMap.type===T.PCFShadowMap){
        // Three has resized the target and restored the complete world.
        // Zero views skips the clear as well as the draw. A sun update
        // always forces a redraw of the tile which shares that clear.
        const layers=lampLayers();
        const began=performance.now();
        this.bodies.lend(this.lamps);
        try {
          if(this.depth.inspect(this.eye,this.cone,layers,s.map as T.WebGLRenderTarget,
            this.shot??this.own,!!this.kept?.cast,!!this.sunViews || s.needsUpdate || this.moved,
            this.trial===2))return 0;
        } finally {this.bodies.back();this.depth.cacheTime(performance.now()-began);}
      }else this.depth.reset();
      return this.sunViews + Number(this.tileToo);
    };
    s.getCamera = i => isTile(i) ? this.eye : was.camera.call(s, i);
    s.getViewport = i => isTile(i) ? port.set(this.tileOnly ? 0 : sunWidth(), 0, this.tile / s.mapSize.x, this.tile / s.mapSize.y) : was.port.call(s, i);
    s.getFrustum = (i = 0) => { if (isTile(i)) { this.sunOnly(false); this.bodies.lend(this.lamps); this.depth.activate(); return this.cone; } this.sunOnly(true); this.bodies.back(); return was.cone.call(s, i); };
    s.updateMatrices = (light, camera) => {
      const { map } = s;
      if (map && this.widened) {
        const x = this.sunViews ? 0 : map.width - this.tile;
        map.scissorTest = x > 0;
        map.scissor.set(x, 0, map.width - x, map.height);
        // A first press can allocate the atlas during this very pass.
        if (this.tileToo) torchUniforms.torchMap.value = map.depthTexture;
      }
      // A near-only update tightens the clear to near + tile.
      if (this.sunViews) was.aim.call(s, light, camera);
    };
  }

  /** Whether the pass finds what is there for the sun's map alone: a model's one shape. In the tile the model throws its shadow itself. Three goes by the sun's camera in every view. */
  private sunOnly(on: boolean) {
    const { layers } = this.sun.shadow.camera;
    if (on) { if (this.hid) layers.enable(shadeLayer); this.hid = false; }
    else if (layers.isEnabled(shadeLayer)) { layers.disable(shadeLayer); this.hid = true; }
  }
  private hid = false;
  private light(kind: number) {
    const l = new T.SpotLight(0xffffff, 0, torch.far, torch.half, 0, kind);
    l.name = "forge-flashlight"; l.visible = l.castShadow = false; l.matrixAutoUpdate = l.target.matrixAutoUpdate = false;
    l.updateMatrixWorld = l.target.updateMatrixWorld = still;
    return l;
  }
  private place(l: T.SpotLight, { at, way }: Pick<HeldLamp, "at" | "way">, power: number, reach: number, air: number) {
    if (l.parent !== this.scene) this.scene.add(l);
    l.matrixWorld.setPosition(at); l.position.copy(at);
    l.target.matrixWorld.setPosition(at.x + way.x, at.y + way.y, at.z + way.z);
    l.intensity = power; l.distance = reach;
    // A lamp of ours has a shape of its own, so this number is free to say how thick the air is.
    l.penumbra = 1 - Math.acos(T.MathUtils.clamp(air, 0, 1)) / l.angle;
  }

  private renderer?: T.WebGLRenderer;
  private shadowPass?: T.WebGLRenderer["shadowMap"];
  private lamps: readonly HeldLamp[] = [];
  /** Where this visitor's own stood in their last picture. */
  private readonly stood = { at: new T.Vector3(), way: new T.Vector3(), known: false };
  /** For a trial: what of making it ready took a millisecond or more. */
  get steps() { return this.programs.slow; }
  /** Whether the light on this visitor's own thing shines in this picture. */
  get shines() { return this.tileToo; }
  /** Whether a press would show at once. */
  get prepared() { return this.programs.has("own") || this.programs.has("all"); }

  /** Once a picture is drawn, and first of all in the next: the sun, and what throws a shadow, are as the last one found them. */
  undo(renderer?: T.WebGLRenderer) {
    this.depth.restore();
    this.bodies.back(); this.sunOnly(true);
    const { kept } = this;
    if (!kept) return;
    this.sun.castShadow = kept.cast; this.sun.shadow.intensity = kept.strength;
    if (renderer) renderer.shadowMap.enabled = kept.enabled;
    this.shadow.autoUpdate = false;
    this.kept = undefined;
  }

  /**
   * Once a picture, when the sun and its shadow are settled and before anything is drawn. `air`: how much the air throws back, 0 to 1.
   * `main`: the visitor's own picture. `reach`: how far another's light goes before it meets a wall. `stands`: where this visitor's own is.
   * Without them, everywhere, and at its lens. `photo`: a picture they take, lit as their own was a moment ago.
   */
  before(renderer: T.WebGLRenderer, camera: T.Camera, held: HeldLamps | undefined, air: number, allowed: boolean, main: boolean, reach?: (lamp: HeldLamp) => number, stands?: (lamp: HeldLamp, eye: T.Matrix4, byEye: boolean) => Pick<HeldLamp, "at" | "way">, photo = false) {
    // Where the hands are by now.
    held?.update();
    const sources = allowed && held ? held.lamps : [];
    const age=this.burst ? performance.now()-this.burst.at : Infinity;
    if(this.burst && age>=95)this.clearFlash();
    // World-owned first-person props share the visitor's shadow map. A dark
    // attachment must not request two additional remote spotlights.
    const local = sources.find(l => l.firstPerson && l.on) ?? sources.find(l => l.own) ?? sources.find(l => l.firstPerson);
    const pulse=allowed && main && this.burst && !local?.on ? this.burst.lamp : undefined;
    const lamps=pulse ? [pulse,...sources] : sources;
    const carried = local, theirs = lamps.filter(l => !l.own && !l.firstPerson);
    const power=pulse ? 58*(1-T.MathUtils.smoothstep(age,16,95)) : this.power;
    // Context restoration rebuilds the shadow pass even when the scene
    // and render target objects themselves survive.
    if(this.shadowPass!==renderer.shadowMap){this.depth.reset();this.shadowPass=renderer.shadowMap;}
    this.renderer = renderer; this.lamps = lamps;
    const { stood } = this, seen = main || photo;
    const mine = pulse ?? (carried && { on: carried.on, ...(main && carried.on && stands?.(carried, camera.matrixWorld, !renderer.xr.isPresenting) || (photo && stood.known ? stood : { at: carried.at, way: carried.way })) });
    if (main && (stood.known = !!mine?.on)) { stood.at.copy(mine!.at); stood.way.copy(mine!.way); }
    const shining = theirs.filter(l => l.on);
    // One lies near, for the taking: its light is made before it is in hand, and then nothing more until it is.
    if (main && allowed && this.primeFlash && !mine?.on && !shining.length)
      this.programs.primeStep(renderer, camera);
    if ((!lamps.length || (local?.firstPerson && !local.on && !theirs.length && !pulse && this.primeFlash)) && allowed && main && !this.prepared && (this.primeFlash || held?.nearby(across.setFromMatrixPosition(camera.matrixWorld)))) {
      // Many tiny preparations can otherwise outlast the walk to the prop.
      // Stop after a slow step and never wait for a pending GPU program.
      const end=performance.now()+.8;
      for(let i=0;i<6;i++) {
        this.programs.step(renderer,camera,"own");
        if(!this.primeFlash || this.prepared || performance.now()>=end)break;
      }
    }
    // Never rehearse a future depth pass in the actual burst frame.
    else if (lamps.length && main && !pulse) {
      // When several lamps arrive lit together, one set of programs covers them all.
      const kinds: Kind[] = shining.length ? ["all"] : [];
      if (mine) kinds.push("own");
      if (theirs.length && !shining.length) kinds.push("all");
      // From the last picture: while one shines, what comes into the world is made ready for when none does.
      if (this.own.visible) kinds.push("off");
      this.programs.step(renderer, camera, kinds);
    }
    else if (!lamps.length) { if(main || !this.primeFlash)this.programs.rest(); if (!this.widened && (!this.primeFlash || this.sun.castShadow)) this.free(); }
    if (held) held.ready = this.prepared;
    // If the others leave first, keep our beam in the group program until the solo one is ready.
    const group = this.programs.has("all");
    // A flash can expire before preparation finishes. Only for a real shot,
    // allow three to compile on demand if neither warmed variant is available.
    const kind: Kind | undefined = shining.length && group ? "all" : mine?.on && this.programs.has("own") ? "own" : mine?.on && group ? "all" : pulse ? "own" : undefined;
    // A picture for a mirror or a thumbnail keeps the programs, but it isn't lit: what it shows would outlast the light.
    const own = seen && !!kind && !!mine?.on;
    this.own.visible = !!kind;
    for (const l of this.others) l.visible = kind === "all";
    if (kind) {
      this.own.color.setHex(pulse ? 0xffda80 : 0xffffff);
      const angle=pulse ? torch.flashHalf : torch.half;
      if(this.own.angle!==angle){
        this.own.angle=angle;
        this.eye.fov=2*T.MathUtils.RAD2DEG*Math.atan(Math.tan(angle)*torch.margin);
        this.eye.updateProjectionMatrix();
      }
      this.place(this.own, mine ?? shining[0]!, own ? power : 0, torch.far, own ? air : 0);
    }
    if (kind === "all") {
      const from = across.setFromMatrixPosition(camera.matrixWorld).clone();
      shining.sort((a, b) => a.at.distanceToSquared(from) - b.at.distanceToSquared(from));
      const spare = shining[0] ?? mine!;
      this.others.forEach((l, i) => { const lamp = seen ? shining[i] : undefined; this.place(l, lamp ?? spare, lamp ? this.power : 0, lamp ? Math.min(torch.far, reach?.(lamp) ?? torch.far) : torch.far, lamp ? air : 0); });
    }
    // A burst with no sun shadows needs just the spot depth. The shader
    // already locates the last tile from the actual texture dimensions.
    this.shot=pulse;
    if(own && main)this.depth.frame(pulse);
    if(x10Try)this.eye.userData.forgeDepth=own && main ? this.depth.submitted : undefined;
    this.camera=camera;
    this.trial=own && main ? (pulse ? quality.flash : quality.torch) : 0;
    if(!this.trial)this.depth.reset();
    const tileOnly=own && !this.sun.castShadow && (!!pulse || !!this.trial);
    if(this.trial!==2 || pulse || !tileOnly)this.tile=this.fullTile;
    this.widen(!!kind,tileOnly);
    this.tileToo = own;
    this.moved = this.shadow.autoUpdate;
    this.shadow.autoUpdate = own || this.moved;
    sunRegion[3] = this.widened ? this.tile : 0;
    torchUniforms.torchAt.value.w = own ? power : 0;
    torchUniforms.torchMap.value = own ? (this.shadow.map as T.WebGLRenderTarget | null)?.depthTexture ?? null : null;
    if (own) { torchUniforms.torchAt.value.set(mine.at.x, mine.at.y, mine.at.z, power); torchUniforms.torchWay.value.set(mine.way.x, mine.way.y, mine.way.z, pulse ? -1 : air); }
    if (!kind) return;
    // The sampler is the sun's, so the sun has to have one, also at night. Without a shadow of its own it takes nothing from it.
    const { sun } = this;
    this.kept = { cast: sun.castShadow, strength: sun.shadow.intensity, enabled: renderer.shadowMap.enabled };
    if (!sun.castShadow) { sun.castShadow = true; sun.shadow.intensity = 0; }
    renderer.shadowMap.enabled = true;
    if (mine) {
      const { eye } = this;
      aimTorch(eye, mine.at, mine.way);
      lampStands(mine.at, this.world);
      this.cone.setFromProjectionMatrix(turn.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse));
    }
  }

  private widen(on: boolean, tileOnly=false) {
    const s = this.sun.shadow;
    const retain = this.tileOnly && !on && this.primeFlash && !this.sun.castShadow;
    if (this.tileOnly !== tileOnly) s.needsUpdate = true;
    this.tileOnly = tileOnly;
    if (on === this.widened) return;
    this.widened = on;
    // A primed burst may reuse its small target while the sun is off.
    // Never retain a second allocation when switching back to daylight.
    if (!retain) s.map?.dispose();
    if (on) { this.plain = s.map as T.WebGLRenderTarget | null; s.map = this.wideOne; } else { this.wideOne = s.map as T.WebGLRenderTarget | null; s.map = this.plain; this.plain = null; }
    s.needsUpdate = true;
  }
  private free() {
    this.wideOne?.depthTexture?.dispose(); this.wideOne?.dispose(); this.wideOne = null;
  }

  dispose() {
    this.undo();
    if (this.widened) this.widen(false);
    this.free(); this.depth.dispose(); this.programs.dispose();
    for (const l of [this.own, ...this.others]) l.removeFromParent();
  }
}

/** What of the Forge's world this reads. */
interface Around { weather: { fog: number }; water: { submerged: boolean }; obstructed(a: T.Vector3, b: T.Vector3): boolean }
/** Of clear air a beam is next to nothing. A computer shows that bit, a headset saves the work. */
const clear = onComputer() ? .0012 : 0;
/** How much of the light the air throws back, by the weather. */
export const torchAir = (b: Pick<Around, "weather" | "water">) => b.water.submerged ? .012 : Math.min(.024, clear + b.weather.fog * .18);

/** How far another's light goes: it has no shadows, so it may not shine through the wall it points at. Looked up five times a second. */
export function wallAhead(b: Pick<Around, "obstructed">, model: T.Object3D) {
  const known = new WeakMap<HeldLamp, { at: number; reach: number }>(), from = new T.Vector3(), to = new T.Vector3(), end = new T.Vector3();
  return (lamp: HeldLamp) => {
    const now = performance.now(), was = known.get(lamp);
    if (was && now - was.at < 200) return was.reach;
    model.worldToLocal(from.copy(lamp.at));
    model.worldToLocal(to.copy(lamp.at).addScaledVector(lamp.way, torch.far));
    let free = 0, wall = 1;
    if (b.obstructed(from, to)) for (let i = 0; i < 7; i++) { const half = (free + wall) / 2; if (b.obstructed(from, end.lerpVectors(from, to, half))) wall = half; else free = half; }
    const reach = wall < 1 ? Math.min(torch.far, wall * torch.far * 1.25 + .3) : torch.far;
    known.set(lamp, { at: now, reach });
    return reach;
  };
}

/**
 * Where this visitor's own light stands: at its lens, and with the front of the thing pushed into a wall, before that wall, on the line from
 * the eye to the lens. Otherwise it would shine on the wall's other side and the room would go dark.
 */
export function beforeWall(b: Pick<Around, "obstructed">, model: T.Object3D) {
  const room = .36, hand = new T.Vector3(), from = new T.Vector3(), to = new T.Vector3(), mid = new T.Vector3(), at = new T.Vector3();
  return ({ at: lens, way }: Pick<HeldLamp, "at" | "way">, eye: T.Vector3) => {
    model.worldToLocal(from.copy(eye)); model.worldToLocal(to.copy(lens));
    // From about where the hand is, along the thing: a post between the eye and the lens is none of its business. And from the eye.
    model.worldToLocal(hand.copy(lens).addScaledVector(way, -1)); model.worldToLocal(mid.copy(lens).addScaledVector(way, .06));
    if (!b.obstructed(hand, mid) || !b.obstructed(from, to)) return lens;
    let free = 0, wall = 1;
    for (let i = 0; i < 7; i++) { const half = (free + wall) / 2; if (b.obstructed(from, mid.lerpVectors(from, to, half))) wall = half; else free = half; }
    return at.copy(lens).sub(eye).multiplyScalar(Math.max(0, free - room / Math.max(room, lens.distanceTo(eye)))).add(eye);
  };
}

type Height = (x: number, z: number) => number;
/**
 * Meters. `off`: how far beside the line of sight the light stands at least, which it comes to over the last `gently`. `near`, `far`: between those it
 * looks for what is looked at. `room`: how much it keeps to what it would stand in, and `ahead` to what it lights. `slant`: how far off straight
 * ahead it may have to turn for its middle to meet that, as a tangent.
 */
const SEEN = { off: .13, gently: .03, near: .8, far: torch.far, room: .12, ahead: .36, slant: .42 };
/** The larger of two, without a corner where they meet: exactly that where they are `soft` apart or more. */
const larger = (a: number, b: number, soft: number) => Math.max(a, b) + Math.max(0, soft - Math.abs(a - b)) ** 2 / (4 * soft);
/**
 * Where this visitor's own light stands and points. In a headset that is the lamp in the hand, and the hand moves it about. At a desk and on
 * a phone it stands at the lens as well, where it is drawn, swaying and turned with the thing, but for three things a hand would see to:
 *  - with the sights up the lens is all but on the line of sight, where a light hides every shadow behind what throws it: there it stands a little
 *    beside, to the lamp's own side;
 *  - near a wall or a table, or drawn into one, it steps back along the line from the eye, so that it is still seen where it was;
 *  - its middle meets what is looked at.
 * `things`: how far along a ray the nearest piece of furniture is, in the model's own space.
 */
export function atLens(b: Pick<Around, "obstructed"> & { soil?: Height; terrain?: Height; amongBlocks?(at: T.Vector3): boolean }, model: T.Object3D, things?: (ray: T.Ray, far: number) => number | undefined) {
  const before = beforeWall(b, model), eye = new T.Vector3(), ahead = new T.Vector3(), right = new T.Vector3(), up = new T.Vector3(), line = new T.Vector3(), out = { at: new T.Vector3(), way: new T.Vector3() };
  const from = new T.Vector3(), to = new T.Vector3(), mid = new T.Vector3(), end = new T.Vector3(), ray = new T.Ray();
  let seen = 0, was = 0, inside = false;
  const buried = (p: T.Vector3) => p.y < ((b.soil ?? b.terrain)?.(p.x * 1000, p.z * 1000) ?? -Infinity) / 1000;
  // The ground is in the way of who stands out on it. A room may be dug into a hill, and the ground's height knows nothing of that.
  const blocked = (a: T.Vector3, c: T.Vector3) => { model.worldToLocal(from.copy(a)); model.worldToLocal(to.copy(c)); return b.obstructed(from, to) || (!inside && buried(to)); };
  /** How much of the way from one place to another is free. */
  const free = (a: T.Vector3, c: T.Vector3, looks: number) => {
    let clear = 0, wall = 1;
    if (!blocked(a, c)) clear = 1;
    else for (let i = 0; i < looks; i++) { const half = (clear + wall) / 2; if (blocked(a, mid.lerpVectors(a, c, half))) wall = half; else clear = half; }
    model.worldToLocal(ray.origin.copy(a)); model.worldToLocal(to.copy(c));
    const far = ray.origin.distanceTo(to) * clear;
    if (!things || far < .001) return clear;
    ray.direction.copy(to).sub(ray.origin).normalize();
    return clear * Math.min(1, (things(ray, far) ?? far) / far);
  };
  return (lamp: Pick<HeldLamp, "at" | "way">, view: T.Matrix4, byEye: boolean): Pick<HeldLamp, "at" | "way"> => {
    eye.setFromMatrixPosition(view);
    if (!byEye) { seen = 0; return { at: before(lamp, eye), way: lamp.way }; }
    model.worldToLocal(from.copy(eye));
    inside = !!b.amongBlocks?.(from) || buried(from);
    view.extractBasis(right, up, ahead); right.normalize(); up.normalize(); ahead.normalize().negate();
    // What is looked at. The light gets there a little after the eye, not in one jump.
    const now = performance.now(), whole = Math.max(SEEN.near, SEEN.far * free(eye, end.copy(eye).addScaledVector(ahead, SEEN.far), 12));
    seen = seen && now - was < 500 ? seen * Math.exp(Math.log(whole / seen) * (1 - Math.exp((was - now) / 90))) : whole;
    was = now;
    const { at, way } = out;
    line.copy(lamp.at).sub(eye);
    const x = line.dot(right), y = line.dot(up), deep = Math.max(.001, line.dot(ahead)), off = Math.hypot(x, y), beside = larger(off, SEEN.off, SEEN.gently);
    // Off the line of sight. Right on it, there is no side to go to but the hand's.
    if (off > .001) line.addScaledVector(right, x * (beside / off - 1)).addScaledVector(up, y * (beside / off - 1)); else line.addScaledVector(right, .8 * beside).addScaledVector(up, -.6 * beside);
    const long = line.length(), back = long * Math.min(1, (seen - SEEN.ahead) / deep, SEEN.slant * seen / (beside + SEEN.slant * deep));
    line.divideScalar(long);
    at.copy(eye).addScaledVector(line, Math.max(0, (back + SEEN.room) * free(eye, end.copy(eye).addScaledVector(line, back + SEEN.room), 7) - SEEN.room));
    way.copy(eye).addScaledVector(ahead, seen).sub(at).normalize();
    // Turned aside, as while it is reloaded, the light goes along with the thing for a part of the way.
    way.lerp(lamp.way, .5 * (1 - T.MathUtils.smoothstep(ahead.dot(lamp.way), .82, .96))).normalize();
    return out;
  };
}

/** Where this visitor's own light meets a wall, as a thing that glows there: for water that shows the room (wet-floor.ts). Asked by who draws it. */
export const torchSpot: { find?: () => Glow | undefined } = {};
export function spotAhead(b: Pick<Around, "obstructed">, model: T.Object3D) {
  const from = new T.Vector3(), way = new T.Vector3(), to = new T.Vector3(), glow = { from: to, to, thick: 0, color: new T.Color(.93, .95, 1), strength: 0 };
  return () => {
    const { torchAt: { value: at }, torchWay: { value: w } } = torchUniforms;
    if (at.w <= 0) return undefined;
    model.worldToLocal(from.set(at.x, at.y, at.z)); model.worldToLocal(way.set(at.x + w.x, at.y + w.y, at.z + w.z)).sub(from);
    let free = 0, wall = torch.far;
    if (!b.obstructed(from, to.copy(from).addScaledVector(way, wall))) return undefined;
    for (let i = 0; i < 9; i++) { const half = (free + wall) / 2; if (b.obstructed(from, to.copy(from).addScaledVector(way, half))) wall = half; else free = half; }
    to.copy(from).addScaledVector(way, wall);
    if(w.w<0)glow.color.setHex(0xffda80);else glow.color.setRGB(.93,.95,1);
    glow.thick = Math.max(.02, wall * (w.w<0 ? .75 : Math.tan(torch.half) * .34)); glow.strength = at.w * .14 / (wall * wall + 1.2);
    return glow;
  };
}
