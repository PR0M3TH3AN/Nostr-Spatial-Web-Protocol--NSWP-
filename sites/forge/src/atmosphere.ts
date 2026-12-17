import * as T from "three";
import type { Studio } from "./voxel/studio.js";
import { weatherTile } from "./weathering.js";

const clamp = (v: number) => Math.min(1, Math.max(0, v));
export function daylight(minutes: number, azimuth: number) {
  const t = ((minutes - 360) * Math.PI) / 720;
  const y = 0.94 * Math.sin(t),
    a = (azimuth * Math.PI) / 180;
  // Tilt the solar arc toward the chosen bearing. The sun rises opposite sunset.
  const sun = new T.Vector3(Math.cos(t), y, 0.341 * Math.sin(t)).normalize().applyAxisAngle(new T.Vector3(0, 1, 0), a);
  const lit = clamp((y + 0.18) * 3.7),
    warm = clamp(1 - Math.abs(y) * 2.6) * clamp((y + 0.22) * 7);
  const horizon = new T.Color(0x182345).lerp(new T.Color(0xd7edfa), lit).lerp(new T.Color(0xff9660), warm);
  const zenith = new T.Color(0x060b21).lerp(new T.Color(0x387cca), lit).lerp(new T.Color(0x585695), warm * 0.75);
  return { sun, horizon, zenith, lit, warm };
}

export class Atmosphere {
  private dry=0;
  private airColor=new T.Color();
  private haze = new T.FogExp2(0, 0);
  private prior: T.Scene["fog"];
  private offset = new T.Vector3();
  private shift = new T.Matrix4();
  private shadowKey = "";
  private requested = false;
  private configured = false;
  private ownsEnable = false;
  private uniforms = {
    sunDir: { value: new T.Vector3() },
    horizon: { value: new T.Color() },
    zenith: { value: new T.Color() },
    skyLight: { value: new T.Vector3() },
    skyNoise: { value: weatherTile() },
    drift: { value: new T.Vector2() },
    coverage: { value: 0 },
    formation: { value: new T.Vector2(0, 1) },
  };
  get reflection(){
    const {zenith,skyLight,drift,coverage,formation}=this.uniforms;
    return {zenith,skyLight,drift,coverage,formation};
  }
  private velocity = new T.Vector2();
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
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position.z=gl_Position.w;
      }`,
      fragmentShader: `
      varying vec3 ray;
      uniform vec3 sunDir,horizon,zenith,skyLight;
      uniform sampler2D skyNoise;
      uniform vec2 drift, formation;
      uniform float coverage;
      void main(){
        vec3 d=normalize(ray);
        float h=max(0.,d.y);
        float a=clamp(dot(d,sunDir),0.,1.);
        vec3 c=mix(horizon,zenith,pow(h,.48));
        float lit=skyLight.x,warm=skyLight.y;
        vec3 glow=mix(vec3(1.,.91,.67),vec3(1.,.38,.094),warm);
        c+=glow*(pow(a,9.)*.22+pow(a,140.)*.4+smoothstep(.99979,.99994,a)*2.4)*smoothstep(-.06,.03,sunDir.y);
        if(lit<.6){
          vec2 pole=d.xz/(.2+h);
          float star=texture2D(skyNoise,pole*1.8).g;
          c+=smoothstep(.943,.995,star)*smoothstep(.02,.35,h)*(.6-lit);
        }
        if(coverage>0.){
          vec2 q=d.xz/(h+.12)*skyLight.z;
          q.x=q.x*formation.y+formation.x;
          vec4 m=texture2D(skyNoise,q-drift);
          vec4 n=texture2D(skyNoise,q*2.52-drift*1.43+.16*m.r);
          float cloud=.65*m.r+.26*n.r+.09*n.g;
          float edge=.79-.6*coverage;
          float alpha=smoothstep(edge-.06,edge+.105,cloud)*smoothstep(.008,.17,h);
          vec3 light=mix(vec3(.026,.035,.069),vec3(.98,.99,1.),lit);
          vec3 shade=light*mix(1.,.54,smoothstep(edge+.03,edge+.31,cloud));
          shade=mix(shade,glow*(.49+.55*a),warm*.76);
          c=mix(c,shade+.29*pow(a,12.)*glow*lit,alpha*.95);
        }
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  );
  constructor(
    private scene: T.Scene,
    private model: T.Group,
    private sun: T.DirectionalLight,
    private fill: T.HemisphereLight,
  ) {
    this.prior = scene.fog;
    this.dome.name = "forge-daylight";
    this.dome.frustumCulled = false;
    this.dome.visible = false;
    this.dome.raycast = () => {};
    this.dome.renderOrder = 999;
    scene.add(this.dome);
    const s = sun.shadow;
    Object.assign(s.camera, { left: -47, right: 47, top: 47, bottom: -47, near: 0.2, far: 195 });
    s.camera.updateProjectionMatrix();
    s.mapSize.set(1024, 1024);
    s.bias = -0.00032;
    s.normalBias = 0.065;
    s.intensity = 0.74;
    s.autoUpdate = false;
  }
  apply(s: Studio, reflection: T.Color, sunlight: T.Vector4) {
    const d = s.atmosphere;
    this.configured = !!d;
    this.dry=0;this.airColor.setHex(s.sky);
    this.requested = false;
    this.fill.color.setHex(0xf3f7ff);
    this.fill.groundColor.setHex(0x636979);
    this.sun.color.setHex(0xfff2db);
    this.sun.intensity = s.sun / 100;
    this.fill.intensity = s.fill / 100;
    this.sun.position.setFromSphericalCoords(90, ((90 - s.elevation) * Math.PI) / 180, (s.azimuth * Math.PI) / 180);
    if (!d) return;
    const { sun, horizon, zenith, lit, warm } = daylight(d.minutes, s.azimuth);
    this.sun.position.copy(sun).multiplyScalar(90);
    this.sun.intensity *= Math.sqrt(clamp(sun.y * 2.1)) * (1 - d.clouds * 0.002);
    this.sun.color.lerp(new T.Color(0xff9152), warm);
    this.fill.color.copy(horizon).lerp(zenith, 0.35);
    this.fill.groundColor.lerp(zenith, 0.45);
    this.fill.intensity *= 0.38 + 0.72 * lit;
    reflection.copy(horizon);
    sunlight.set(sun.x, sun.y, sun.z, Math.min(1, this.sun.intensity * 1.25));
    this.airColor.copy(horizon);
    this.dry = d.haze * 0.00036;
    const u = this.uniforms;
    u.sunDir.value.copy(sun);
    u.horizon.value.copy(horizon);
    u.zenith.value.copy(zenith);
    u.formation.value.set((d.pattern ?? 0) * .01, 1 + (d.stretch ?? 0) * .04);
    u.coverage.value = d.clouds / 100;
    u.skyLight.value.set(lit, warm, 13 / (d.scale + 12));
    const a = ((s.wind?.heading ?? 90) * Math.PI) / 180;
    this.velocity.set(Math.sin(a), -Math.cos(a)).multiplyScalar(0.000064 * d.speed);
    this.requested = d.shadows && this.sun.intensity > 0;
    const key = [s.azimuth, d.minutes].join("/");
    if (key !== this.shadowKey) this.invalidate();
    this.shadowKey = key;
  }
  invalidate() {
    this.sun.shadow.needsUpdate = true;
  }
  update(dt: number, motion: boolean, overview: boolean, submerged: boolean, fog=0,tint=0x8797af) {
    this.dome.visible = this.configured && !submerged;
    if (!submerged) {
      // The tabletop sits within arm’s reach. Limit preview opacity so a
      // dense bank of fog does not obscure the terrain and editor tools.
      const density=this.dry+fog;
      this.haze.density=overview?Math.min(.38,density/Math.max(.17,this.model.scale.x)):density;
      this.haze.color.setHex(tint).lerp(this.airColor,1-Math.min(.8,fog*12));
      if (this.haze.density > 0) {
        if (this.scene.fog !== this.haze) this.prior = this.scene.fog;
        this.scene.fog = this.haze;
      } else if (this.scene.fog === this.haze) this.scene.fog = this.prior;
    }
    if (this.dome.visible && motion) this.uniforms.drift.value.addScaledVector(this.velocity, dt);
  }
  // Only skip fully hazed terrain between cached shadow passes.
  terrainDepth() {
    return this.scene.fog===this.haze && this.haze.density>0 && !this.localShadow &&
      (!this.sun.castShadow || (this.sun.shadow.map && !this.sun.shadow.needsUpdate))
      ? 2.64/this.haze.density : Infinity;
  }
  localShadow=false;
  before(renderer: T.WebGLRenderer, overview: boolean) {
    const enabled = this.requested && !overview && this.model.visible;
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
