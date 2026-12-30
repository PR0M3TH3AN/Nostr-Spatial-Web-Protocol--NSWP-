import { SunNear } from "./sun-near.js";
import { onComputer } from "./computer.js";
import * as T from "three";
import type { Climate } from "./environment.js";
import type { Studio } from "./voxel/studio.js";
import { RainFilm } from "./rain-film.js";
import { OneAir } from "./sky-horizon.js";
import { torchBeside, torchUniforms } from "./flashlight-shader.js";
import { weatherTile } from "./weathering.js";

import { Celestial, celestialShader } from "./celestial.js";
import { castsShadows, resolveSky } from "./solar.js";
import type { SkyEffect } from "./sky-air.js";
import type { CloudShadows } from "./sky-shadows.js";
import type { WoodShade } from "./wood-shade.js";
import { onShadowPoints, shadeLayer, shadowReach, sunDepth } from "./shadow-edge.js";
export { daylight } from "./solar.js";

export class Atmosphere {
  private dry=0;
  readonly rain:RainFilm;
  private air?:OneAir;
  private holdAir=false;
  // A comparison never edits the recipe. Keep tracking the world's signal
  // under it so that exit uses the current weather, even if the signal changed.
  private previewClimate?: Climate;
  get weatherPreview() { return this.previewClimate; }
  private get climate() { return this.previewClimate ?? (this.weatherActive ? this.state?.climate : undefined); }
  previewWeather(w?: Climate) {
    if (this.previewClimate === w) return;
    this.rain.preview(w && w.kind);
    this.previewClimate = w;
    this.resolve(this.weatherActive);
    this.updateClouds();
  }
  get weatherAir(){
    const w=this.climate;
    return !!(w && (w.fog || ((w.kind==="Rain" || w.kind==="Fog") && w.amount)));
  }
  private halfWidth=32;
  private clearFill=new T.Color();
  private clearLight=new T.Color();
  private clearGround=new T.Color();
  private airColor=new T.Color();
  private haze = new T.FogExp2(0, 0);
  private prior: T.Scene["fog"];
  private offset = new T.Vector3();
  private shift = new T.Matrix4();
  readonly nearSun: SunNear;
  private shadowKey = "";
  private requested = false;
  /** From the middle of the sun's shadow to the sun, in metres; where that middle is, and where the visitor was then. */
  private readonly aim = new T.Vector3();
  private readonly centre = new T.Vector3();
  private readonly stood = new T.Vector3();
  private state?: Studio;
  private reflectionColor = new T.Color();
  private sunlight = new T.Vector4();
  private weatherActive = false;
  private underwater = false;
  private exposure = 1;
  private ownsEnable = false;
  private celestial = new Celestial();
  private uniforms = {
    ...this.celestial.uniforms,
    sunDir: { value: new T.Vector3() },
    horizon: { value: new T.Color() },
    zenith: { value: new T.Color() },
    skyLight: { value: new T.Vector3() },
    cloudTint: { value: new T.Color() },
    glare: { value: 1 },
    skyNoise: { value: weatherTile() },
    drift: { value: new T.Vector2() },
    coverage: { value: 0 },
    formation: { value: new T.Vector2(0, 1) },
    ...torchUniforms,
  };
  private reflectedDrift = { value: new T.Vector2() };
  private skyRevision=0;
  get roomRevision(){ return this.skyRevision; }
  get roomHorizon(){ return this.uniforms.horizon.value; }
  get reflection(){
    const {zenith,skyLight,coverage,formation,cloudTint}=this.uniforms;
    return {zenith,skyLight,drift:this.reflectedDrift,coverage,formation,cloudTint};
  }

  private dome = new T.Mesh(
    new T.SphereGeometry(1, 24, 12),
    new T.ShaderMaterial({
      uniforms: this.uniforms,
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.);
        gl_Position.z=gl_Position.w;
      }`,
      fragmentShader: `
      varying vec3 ray;
      uniform vec3 sunDir,horizon,zenith,skyLight,cloudTint;
      uniform sampler2D skyNoise;
      uniform vec2 drift, formation;
      uniform float coverage,glare;
      ${celestialShader}
      ${torchBeside}
      void main(){
        vec3 d=normalize(ray);
        float h=max(0.,d.y);
        float a=clamp(dot(d,sunDir),0.,1.);
        vec3 c=mix(horizon,zenith,pow(h,.48));
        c*=1.-.62*smoothstep(.0,.95,-d.y);
        float lit=skyLight.x,warm=skyLight.y;
        vec3 glow=glare*mix(vec3(1.,.91,.67),vec3(1.,.38,.094),warm);
        if(airless) c+=vec3(glare*2.4*smoothstep(.99979,.99994,a));
        else c+=glow*(pow(a,9.)*.22+pow(a,140.)*.4+smoothstep(.99979,.99994,a)*2.4)*smoothstep(-.06,.03,sunDir.y);
        c=astronomy(c,d,lit);
        if(coverage>0.){
          vec2 q=d.xz/(h+.12)*skyLight.z;
          q.x=q.x*formation.y+formation.x;
          #ifdef FORGE_CLOUD_SHADE
            q+=cloudEye;
            // cloud levels
          #endif
          vec4 m=texture2D(skyNoise,q-drift);
          vec4 n=texture2D(skyNoise,q*2.52-drift*1.43+.16*m.r);
          float cloud=.65*m.r+.26*n.r+.09*n.g;
          float edge=.79-.6*coverage;
          float alpha=smoothstep(edge-.06,edge+.105,cloud)*smoothstep(.008,.17,h);
          vec3 shade=cloudTint*mix(1.,.54,smoothstep(edge+.03,edge+.31,cloud));
          shade=mix(shade,glow*(.49+.55*a),warm*.76);
          // cloud lighting
          #ifdef FORGE_CLOUD_SHADE
            // Dim the direct solar disc by the same gain as the sun on the
            // ground. Never replace the fine silhouette, even over the sun.
            if(cloudMask.y>0.) c-=glow*2.4*smoothstep(.99979,.99994,a)*
              smoothstep(-.06,.03,sunDir.y)*(1.-1./cloudMask.z);
          #endif
          c=mix(c,shade+.29*pow(a,12.)*glow*lit,alpha*.95);
        }
        // weather at horizon
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb=fgTorchAired(gl_FragColor.rgb,d*100.);
      }`,
    }),
  );
  constructor(
    private scene: T.Scene,
    private model: T.Group,
    private sun: T.DirectionalLight,
    private fill: T.HemisphereLight,
    readonly light = new T.Color(1,1,1),
  ) {
    this.rain=new RainFilm(model);
    this.prior = scene.fog;
    this.dome.name = "forge-daylight";
    this.dome.frustumCulled = false;
    this.dome.visible = false;
    this.dome.raycast = () => {};
    this.dome.renderOrder = 999;
    scene.add(this.dome);
    const s = sun.shadow;
    Object.assign(s.camera, { left: -shadowReach, right: shadowReach, top: shadowReach, bottom: -shadowReach, near: sunDepth[0], far: sunDepth[1] });
    s.camera.updateProjectionMatrix();
    s.camera.layers.enable(shadeLayer);
    // A flat beam on a wall is as thin as one point of the small map: its shadow comes out ragged there, and whole in the large one.
    const points = this.computer ? 2048 : 1024; s.mapSize.set(points, points);
    s.bias = -0.00032;
    s.normalBias = 0.065;
    s.intensity = 0.74;
    s.autoUpdate = false;
    this.nearSun = new SunNear(sun);
  }
  apply(s: Studio, reflection: T.Color, sunlight: T.Vector4) {
    if(this.previewClimate)this.rain.preview(undefined);
    this.previewClimate = undefined;
    if(s.atmosphere?.space)this.rain.reset();
    this.state = s;
    this.reflectionColor = reflection;
    this.sunlight = sunlight;
    this.resolve(!s.climate?.channel);
    this.updateClouds();
  }
  private resolve(active: boolean) {
    this.skyRevision++;
    this.weatherActive = active;
    const s = this.state!, d = s.atmosphere;
    const u = this.uniforms;
    this.requested = false;
    this.dry = 0;
    this.fill.groundColor.setHex(0x636979);
    this.sun.color.setHex(0xfff2db);
    if (!d) {
      this.celestial.apply(undefined, 0, 1);
      this.exposure = 1;
      this.light.setRGB(1,1,1);
      this.airColor.setHex(s.sky);
      this.reflectionColor.copy(this.airColor);
      this.sunlight.w = -1;
      this.fill.color.setHex(0xf3f7ff);
      this.sun.intensity = this.fullSun = s.sun / 100;
      this.fill.intensity = this.fullFill = s.fill / 100;
      this.aim.setFromSphericalCoords(90, ((90 - s.elevation) * Math.PI) / 180, (s.azimuth * Math.PI) / 180);
      this.place();
      this.sun.shadow.intensity = .74; this.sun.shadow.radius = 1;
      this.requested = castsShadows(s) && this.sun.intensity > 0 && this.aim.y > 0;
      this.invalidate();
      u.sunDir.value.copy(this.aim).normalize();
      u.horizon.value.copy(this.airColor);
      u.zenith.value.copy(this.airColor);
      u.coverage.value = 0;
      return;
    }
    const sky = resolveSky(s, this.climate);
    const { sun, horizon, zenith } = sky;
    this.celestial.apply(d, sky.glare, sky.lit);
    this.exposure = sky.exposure;
    this.light.copy(sky.light);
    this.aim.copy(sun).multiplyScalar(90);
    this.place();
    this.sun.intensity = this.fullSun = sky.sunPower;
    this.sun.color.lerp(new T.Color(0xff9152), sky.glow);
    this.fill.color.copy(sky.fill);
    // What comes up from the ground: sunlit earth, warm, in the deep light; a cool gray in the soft one.
    if (sky.deep) { this.fill.groundColor.setHex(0xbcb193).multiply(sky.fill); this.sun.color.setHex(0xffe8c2).lerp(new T.Color(0xff9152), sky.glow); }
    else this.fill.groundColor.lerp(sky.fill, .45);
    this.clearFill.copy(this.fill.color);
    this.clearGround.copy(this.fill.groundColor);
    this.clearLight.copy(this.light);
    this.sun.shadow.intensity = sky.shade; this.sun.shadow.radius = sky.shadeSky;
    this.wood?.under(sky.wood);
    this.fill.intensity = this.fullFill = sky.fillPower;
    this.reflectionColor.copy(horizon);
    this.sunlight.set(sun.x, sun.y, sun.z, Math.min(1, sky.sunPower * .65));
    this.airColor.copy(horizon);
    this.dry = d.space ? 0 : d.haze * .00036;
    u.sunDir.value.copy(sun);
    u.horizon.value.copy(horizon);
    u.zenith.value.copy(zenith);
    u.formation.value.set((d.pattern ?? 0) * .01, 1 + (d.stretch ?? 0) * .04);
    u.coverage.value = sky.coverage;
    u.skyLight.value.set(sky.lit, sky.glow, 13 / (d.scale + 12));
    u.cloudTint.value.copy(sky.cloudTint);
    u.glare.value = sky.glare;
    // Under a sky so overcast that hardly any would show, none are drawn.
    this.requested = castsShadows(s) && (!sky.deep || sky.shade > .2) && this.sun.intensity > 0;
    const key = [s.azimuth, d.minutes].join("/");
    if (key !== this.shadowKey) this.invalidate();
    this.shadowKey = key;
  }
  // A visit-only preview. Never write to the recipe, history or device settings.
  private fullSun = 0;
  private fullFill = 0;
  /** Incident light for other receivers, e.g. a window in recipe metres.
   * The probe cache can use the unchanged source power between bakes. */
  get sunBeforeClouds() { return this.fullSun; }
  sunPowerAt(point: T.Vector3) { return this.fullSun * (this.clouds?.sunAt(point) ?? 1); }
  private eye = new T.Vector3();
  private clouds?: CloudShadows;
  private previewClouds = false;
  private holdClouds = false;
  get cloudShadows() { return this.previewClouds; }
  get skyPreview(){return this.clouds?.air;}
  // Keep the most recent press while the optional module loads. A new
  // world cancels the whole request, an undo cancels only its own switch.
  private generation = 0;
  private pendingSky?: Set<SkyEffect>;
  skyEffectOn(key: SkyEffect) {
    return this.skyPreview?.has(key) ?? this.pendingSky?.has(key) ?? false;
  }
  private async prepareSky() {
    const epoch = this.generation;
    try {
      const { CloudShadows } = await import("./sky-shadows.js");
      if (epoch !== this.generation || this.clouds || !(this.previewClouds || this.pendingSky?.size)) return;
      this.clouds = new CloudShadows(this.model, this.dome.material, this.uniforms.skyNoise.value);
      this.pendingSky?.forEach(key => this.clouds!.air.set(key, true));
      this.pendingSky = undefined;
      this.updateClouds();
    } catch (err) {
      if (epoch === this.generation) {
        this.pendingSky = undefined;
        this.previewClouds = false;
      }
      throw err;
    }
  }
  resetSkyPreview() {
    this.generation++;
    this.rain.reset();
    this.previewWeather();
    this.pendingSky = undefined;
    this.previewClouds = false;
    this.skyPreview?.reset();
    this.updateClouds();
  }
  async setSkyEffect(key: SkyEffect, on: boolean) {
    if (!this.clouds) {
      if (!on) { this.pendingSky?.delete(key); return; }
      const pending = this.pendingSky ??= new Set<SkyEffect>();
      if (key === "billows") pending.delete("towers");
      if (key === "towers") pending.delete("billows");
      pending.add(key);
      return this.prepareSky();
    }
    this.clouds.air.set(key, on);
    this.updateClouds();
  }
  async setCloudShadows(on: boolean) {
    this.previewClouds = on;
    if (on && !this.clouds) return this.prepareSky();
    this.updateClouds();
  }
  /** Compare the visitor's selection against the unmodified sky. Leave
   * ordinary sun shadows alone. A world change cancels pending loads. */
  holdSkyTest() {
    this.previewWeather();
    const epoch=this.generation, objects=this.shadowsHere;
    const weather=this.weatherAir;
    const demo=!(weather || this.previewClouds || this.skyPreview?.active || this.pendingSky?.size);
    const ready=demo
      ? Promise.all([this.setCloudShadows(true),this.setSkyEffect("billows",true)])
      : this.pendingSky?.size ? this.prepareSky() : Promise.resolve();
    const shade=this.previewClouds, banks=this.skyEffectOn("billows"), towers=this.skyEffectOn("towers");
    const mist=this.skyEffectOn("valley"), storm=this.skyEffectOn("front");
    const show=(on:boolean)=>{
      if(this.skyPreview)this.skyPreview.testRain=storm && on;
      this.holdAir=!on;
      this.holdClouds=!on;
      this.updateClouds();
    };
    return {
      ready, shade, banks, towers, mist, storm, weather, show,
      same:()=>weather===this.weatherAir && epoch===this.generation && objects===this.shadowsHere && shade===this.previewClouds &&
        banks===this.skyEffectOn("billows") && towers===this.skyEffectOn("towers") &&
        mist===this.skyEffectOn("valley") && storm===this.skyEffectOn("front"),
      release:()=>{
        if(demo && epoch===this.generation){
          void this.setCloudShadows(false);
          void this.setSkyEffect("billows",false);
        }
        this.holdAir=false;
        this.holdClouds=false;
        if(this.skyPreview)this.skyPreview.testRain=false;
        this.updateClouds();
      },
    };
  }
  /** Ground can switch from plain to painted in place, without adding a mesh. */
  cloudGround(m: T.Material) { this.clouds?.receive(m); }

  private updateClouds() {
    const u = this.uniforms;
    this.reflectedDrift.value.copy(u.drift.value);
    if (!this.clouds) return;
    const air = this.clouds.air;
    air.suspend(this.holdClouds || !this.state?.atmosphere || !!this.state.atmosphere.space || this.underwater);
    const cover = (this.previewClouds || air.form) && !this.holdClouds && this.fullSun > 0 ? u.coverage.value : 0;
    const gain = this.clouds.update(this.eye, u.sunDir.value, u.skyLight.value.z, u.formation.value, u.drift.value, cover, this.previewClouds);
    this.clouds.reflect(this.reflectedDrift.value);
    this.sun.intensity = this.fullSun * gain;
    // Near sunrise the sun grazes horizontal surfaces. Let the hemisphere
    // light the land in proportion to the bright sky, even under cloud.
    const y = u.sunDir.value.y;
    const daylight = (this.previewClouds || air.active) && !this.holdClouds && !this.underwater &&
      this.state?.atmosphere && !this.state.atmosphere.space;
    const low = daylight ? T.MathUtils.smoothstep(y, -.055, .13) * (1 - T.MathUtils.smoothstep(y, .24, .62)) : 0;
    const dark = air.darkness(this.eye);
    this.fill.intensity = this.fullFill * (1 + 1.38 * low * (1 - dark) - .35 * dark) + air.uniforms.stormFlash.value * .85;
    this.sunlight.w = this.state?.atmosphere ? Math.min(1, this.fullSun * .65) * gain : -1;
  }
  private place() {
    onShadowPoints(this.centre.copy(this.stood), this.aim, this.sun.shadow.mapSize.x);
    this.sun.target.position.copy(this.centre);
    this.sun.position.copy(this.centre).add(this.aim);
  }
  /**
   * The sun's shadow covers 94 metres. In a wider world it goes along with the visitor, in steps, so that it is drawn again
   * only after a walk of 12 metres and not in every frame. `eye` and `half`, half the world's width, are in the world's metres.
   */
  follow(eye: T.Vector3, half: number) {
    // Even in a small world the sun at the eye changes with every step.
    this.eye.copy(eye);
    this.halfWidth=half;
    const whole = half <= shadowReach;
    if (whole ? !this.stood.lengthSq() : this.stood.distanceToSquared(eye) < 144) return;
    if (whole) this.stood.set(0, 0, 0); else this.stood.copy(eye);
    this.place();
    this.invalidate();
  }
  invalidate() {
    this.sun.shadow.needsUpdate = true;
  }
  /** The middle of what the sun's shadow covers. */
  get shadeAt(): Readonly<T.Vector3> { return this.stood; }
  private stirred = -Infinity;
  /** Something solid has moved, which may be so in every picture. A computer draws the shadow along with it, anything else ten times a second. */
  stirs(now = performance.now()) {
    if (!this.computer && now - this.stirred < 100) return false;
    this.stirred = now;
    this.invalidate();
    return true;
  }
  update(dt: number, motion: boolean, overview: boolean, submerged: boolean, fog=0,tint=0x8797af,
    active=this.weatherActive, wind?:T.Vector4) {
    const d = this.state?.atmosphere;
    if (d && this.weatherActive !== active) this.resolve(active);
    if(this.air?.enabled && d){
      this.fill.color.copy(this.clearFill);
      this.fill.groundColor.copy(this.clearGround);
      this.light.copy(this.clearLight);
    }
    if (overview) this.eye.set(0, 0, 0);
    this.underwater=submerged;
    this.dome.visible = !!d && !submerged;
    // The editor turns the world beneath a fixed camera. Apply only that
    // rotation to the eye-centred dome, never its pan or tabletop scale.
    if (this.dome.visible) this.dome.quaternion.copy(this.model.quaternion);
    if (d?.space) fog = 0;
    if (motion && d) this.celestial.advance(dt);
    if (!submerged) {
      // The tabletop sits within arm’s reach. Limit preview opacity so a
      // dense bank of fog does not obscure the terrain and editor tools.
      const density=this.dry+fog;
      this.haze.density=overview?Math.min(.38,density/Math.max(.17,this.model.scale.x)):density;
      this.haze.color.setHex(tint).multiply(this.light).lerp(this.airColor,1-Math.min(.8,fog*12));
      if (this.haze.density > 0) {
        if (this.scene.fog !== this.haze) this.prior = this.scene.fog;
        this.scene.fog = this.haze;
      } else if (this.scene.fog === this.haze) this.scene.fog = this.prior;
    }
    if (d && !d.space && this.dome.visible && motion && wind) {
      const amount = dt * .000064 * d.speed * (.78 + 1.15 * wind.z);
      this.uniforms.drift.value.x += wind.x * amount;
      this.uniforms.drift.value.y += wind.y * amount;
    }
    this.updateClouds();
    const layer=this.skyPreview?.uniforms;
    const climate=this.climate;
    const rainy=climate?.kind==="Rain" && !!climate.amount;
    // How much of a laser's beam shows in what falls or blows here (packages/sdk/src/laser.ts).
    this.scene.userData.nswpBeams=climate && climate.kind!=="Fog" ? Math.min(1,climate.amount/100) : 0;
    const wetFog=climate && !rainy && climate.kind!=="Fog" && !climate.fog && !layer?.stormLine.value.w ? 0 : fog;
    const u=this.uniforms;
    const airOn=!this.holdAir && !!d && !d.space && !submerged && !!(wetFog || rainy || layer?.valley.value.x || layer?.stormLine.value.w);
    if(this.rain.enabled){
      this.rain.uniforms.rainSky.value.copy(u.horizon.value);
      this.rain.uniforms.rainSun.value.copy(u.sunDir.value);
    }
    if(!this.air && (airOn || this.rain.enabled)){
      this.air=new OneAir(this.model,this.dome.material,this.rain);
      this.air.precipitation(this.scene);
    }
    if(!airOn || !this.air){
      this.air?.clear();
      return;
    }
    const air=this.air;
    air.update({horizon:u.horizon.value,sun:u.sunDir.value,light:u.skyLight.value,clouds:u.coverage.value,
      glare:u.glare.value},this.eye,overview?0:this.halfWidth,Math.max(wetFog,rainy ? .003 : 0),layer);
    if(air.enabled){
      const weight=air.uniforms.airLayer.value.x;
      this.haze.color.lerp(air.mean,weight);
      this.fill.color.lerp(air.mean,.46*weight);
      this.fill.groundColor.lerp(air.mean,.32*weight);
      this.light.lerp(air.mean,.49*weight);
    }
  }
  /** The one air of a rainy, foggy or misty world as it stands now, for the picture that the water shows. */
  get airNow() { return this.air?.enabled ? this.air.uniforms : undefined; }
  /** The haze of any other. */
  get hazeNow() { return this.scene.fog === this.haze ? this.haze : undefined; }
  reading() {
    const u = this.uniforms;
    return {
      visible: this.dome.visible, exposure:this.exposure,
      phase: this.celestial.phase, space: u.airless.value, rings: u.ringed.value, stars: u.starPower.value,
      sun: u.sunDir.value.clone().applyQuaternion(this.dome.quaternion).toArray(),
      light: this.aim.clone().normalize().applyQuaternion(this.model.quaternion).toArray(),
      sunPower: this.sun.intensity, fillPower: this.fill.intensity, clouds: u.coverage.value,
      horizon: u.horizon.value.toArray(), zenith: u.zenith.value.toArray(),
      reflection: this.reflectionColor.toArray(), fog: this.haze.color.toArray(),
    };
  }
  // Only skip fully hazed terrain between cached shadow passes.
  terrainShadowsCached() {
    return !this.localShadow && (!this.sun.castShadow || (!!this.sun.shadow.map && !this.sun.shadow.needsUpdate && !this.nearSun.pending));
  }
  terrainDepth() {
    if(this.air?.enabled){
      const density=this.air.uniforms.airLayer.value.y;
      return density>0 && this.terrainShadowsCached() ? 2.64/density : Infinity;
    }
    return this.scene.fog===this.haze && this.haze.density>0 && this.terrainShadowsCached()
      ? 2.64/this.haze.density : Infinity;
  }
  localShadow=false;
  /** The shade inside woods, which follows the sky. */
  wood?:WoodShade;
  /** This visitor's own choice about the sun's shadows, kept on the device. Lamps have none of this. */
  shadowsHere?:boolean;
  /** Decided once, when the page opens. Asked again on the way into a headset, every lit material would be built anew there. */
  computer = onComputer();
  /** Whether this visitor sees them: on every device, unless they chose otherwise. */
  shadowsShown() { return this.shadowsHere ?? true; }
  /**
   * For a speed test: every run draws the shadows this kind of device starts with, whatever its person chose, so that two
   * runs compare. `same` is false once somebody presses the switch meanwhile. Released, their choice stands again.
   * `show` is for the test of the shadows themselves.
   */
  holdStart() {
    if (this.previewClimate) this.previewWeather();
    const kept = this.shadowsHere, preview = this.previewClouds;
    this.holdClouds = true;
    if (this.clouds) this.updateClouds();
    let held = (this.shadowsHere = undefined) as boolean | undefined;
    const same = () => this.shadowsHere === held && preview === this.previewClouds;
    return { same, show: (on: boolean) => { held = this.shadowsHere = on; }, release: () => {
      if (this.shadowsHere === held) this.shadowsHere = kept;
      this.holdClouds = false;
      if (this.clouds) this.updateClouds();
    } };
  }
  /** Whether the sun's shadows were in the last picture. */
  shadowsDrawn() { return this.sun.castShadow; }
  before(renderer: T.WebGLRenderer, overview: boolean) {
    this.nearSun.before(renderer, this.eye);
    this.clouds?.before();
    this.air?.before();
    const enabled = this.requested && this.shadowsShown() && !overview && this.model.visible;
    if (enabled && !this.sun.castShadow) this.invalidate();
    this.sun.castShadow = enabled;
    if (!enabled && !this.localShadow) {
      if (this.ownsEnable) {
        renderer.shadowMap.enabled = false;
        this.ownsEnable = false;
      }
      return;
    }
    if (!renderer.shadowMap.enabled) {
      renderer.shadowMap.enabled = true;
      this.ownsEnable = true;
    }
    const s = this.sun.shadow;
    // Ground following translates the entire world. Reuse its existing light
    // projection in the shifted frame, even with both eyes active.
    const y = this.model.position.y;
    if (!s.needsUpdate && s.map && this.offset.y !== y) s.matrix.multiply(this.shift.makeTranslation(0, this.offset.y - y, 0));
    this.offset.y = y;
  }
}
