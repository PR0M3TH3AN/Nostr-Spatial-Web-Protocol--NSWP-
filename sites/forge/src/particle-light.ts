import * as T from "three";
import type { RoomLight } from "./room-light.js";
import { sampleBaked } from "./particle-radiance.js";

const key = "forge.particles.lighting";
let enabled = false;
try { enabled = localStorage.getItem(key) === "on"; } catch { /* no storage */ }
export function particleLightingEnabled() { return enabled; }
export function setParticleLighting(on: boolean, save=true) {
  enabled = on;
  if (!save) return;
  try { localStorage.setItem(key, on ? "on" : "off"); } catch { /* session only */ }
}

// Diffuse scattering, sampled once per surviving puff in model coordinates.
// Reuse the existing RGB attribute. No light loops in the fragment shader.
export class ParticleLight {
  private readonly contribution = new T.Color();
  private readonly sky = new T.Color();
  private readonly baked = new T.Color();
  private readonly delta = new T.Vector3();
  private readonly axis = new T.Vector3();
  private readonly result = new T.Color();
  private scale = 1;
  private lamps: readonly T.PointLight[] = [];
  private rooms?: RoomLight;
  private spot?: T.SpotLight;
  private glow?: T.PointLight;
  set(fill:T.HemisphereLight, sun:T.DirectionalLight | undefined, lamps:readonly T.PointLight[],
      scale=1, rooms?:RoomLight, spot?:T.SpotLight, glow?:T.PointLight) {
    this.scale = Math.max(.0001,scale);
    this.rooms=rooms; this.lamps=lamps; this.spot=spot; this.glow=glow;
    this.sky.copy(fill.color).lerp(fill.groundColor,.5).multiplyScalar(fill.visible ? fill.intensity/Math.PI : 0);
    if (sun?.visible) this.sky.add(this.contribution.copy(sun.color).multiplyScalar(sun.intensity/(4*Math.PI)));
    return this;
  }
  private add(p:T.Vector3, l:T.PointLight|T.SpotLight) {
    if (!l.visible || l.intensity<=0) return;
    const d2=this.delta.subVectors(p,l.position).lengthSq()*this.scale*this.scale;
    if (l.distance && d2>=l.distance*l.distance) return;
    // Same smooth cutoff as the room lamps. Limit the peak inside a bulb.
    const falloff=l.distance ? 1-(d2/(l.distance*l.distance))**2 : 1;
    let gain=l.intensity*falloff*falloff / (4*Math.PI*Math.max(.04*this.scale*this.scale,d2));
    if (l instanceof T.SpotLight) {
      const cos=this.delta.normalize().dot(this.axis.subVectors(l.target.position,l.position).normalize());
      const edge=Math.cos(l.angle);
      gain*=l.penumbra ? T.MathUtils.smoothstep(cos,edge,Math.cos(l.angle*(1-l.penumbra))) : Number(cos>=edge);
    }
    this.result.add(this.contribution.copy(l.color).multiplyScalar(gain));
  }
  at(p:T.Vector3) {
    const rooms=this.rooms, u=rooms?.uniforms;
    const blend=rooms && u?.fgRoomOn.value && u.fgRoomFade.value>0 && sampleBaked(rooms.place,p,this.baked)
      ? u.fgRoomFade.value : 0;
    this.result.copy(this.sky);
    if (blend<1) for (const lamp of this.lamps) this.add(p,lamp);
    if (blend) this.result.lerp(this.baked,blend);
    if (this.spot) this.add(p,this.spot);
    if (this.glow) this.add(p,this.glow);
    return this.result;
  }
}
