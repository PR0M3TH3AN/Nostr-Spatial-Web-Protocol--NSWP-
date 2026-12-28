// Two small fittings for lights that show nothing where they shine from: a bare bulb on its cord, whose glass and glow
// follow the lamp, and a spotlight's can under the ceiling.
import * as T from "three";
import { LIGHT_LAYER } from "./beam.js";

export type BareBulb = { group: T.Group; /** 1 is the lamp as built. */ set(level: number): void; dispose(): void };

/** `at`: the point the lamp shines from. `ceiling`: how high its cord goes up, metres. On the beams' layer, or the bulb would stand in its own light in every shadow map. */
export function bareBulb(at: T.Vector3, ceiling: number, color: number): BareBulb {
  const group = new T.Group(), tint = new T.Color(color), dark = new T.MeshBasicMaterial({ color: 0x15130f });
  const glass = new T.MeshBasicMaterial({ color });
  const glow = new T.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, fog: false, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneMinusDstColorFactor, blendDst: T.OneFactor,
    uniforms: { tint: { value: tint.clone().convertLinearToSRGB() }, level: { value: 1 } },
    vertexShader: `varying vec2 at;
void main(){
  at=position.xy;
  vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);
  // A little towards the eye, so that the glass doesn't cut it.
  p.xyz-=normalize(p.xyz)*.06;
  p.xy+=position.xy*.34*length(modelMatrix[0].xyz);
  gl_Position=projectionMatrix*p;
}`,
    fragmentShader: `varying vec2 at;uniform vec3 tint;uniform float level;
void main(){
  float r=length(at),f=max(0.,1.-r);
  gl_FragColor=vec4(tint*level*(.42*f*f*f+.5*exp(-r*r*90.)),1.);
}`,
  });
  const parts: T.Mesh[] = [
    new T.Mesh(new T.CylinderGeometry(.004, .004, Math.max(.05, ceiling - at.y - .07), 5), dark),
    new T.Mesh(new T.CylinderGeometry(.016, .02, .055, 10), dark),
    new T.Mesh(new T.SphereGeometry(.034, 16, 12), glass),
    new T.Mesh(new T.PlaneGeometry(2, 2), glow),
  ];
  parts[0]!.position.set(at.x, (ceiling + at.y + .07) / 2, at.z);
  parts[1]!.position.set(at.x, at.y + .055, at.z);
  parts[2]!.position.copy(at); parts[2]!.scale.y = 1.2;
  parts[3]!.position.copy(at); parts[3]!.renderOrder = 7;
  for (const m of parts) { m.layers.set(LIGHT_LAYER); m.raycast = () => {}; m.userData.nswpNoHit = true; group.add(m); }
  group.name = "forge-bulb";
  return {
    group,
    set(level) {
      const seen = Math.min(1, Math.max(0, level));
      // Glass that is out is grey, not black.
      glass.color.copy(tint).lerp(white, .5 * seen).multiplyScalar(.05 + .95 * seen);
      glow.uniforms.level!.value = Math.min(1.4, level);
    },
    dispose() { group.removeFromParent(); for (const m of parts) { m.geometry.dispose(); (m.material as T.Material).dispose(); } },
  };
}
const white = new T.Color(1, 1, 1);

/** A spotlight's can: its lens at `from`, looking along `along`, held by a stem from the ceiling. */
export function spotCan(from: T.Vector3, along: T.Vector3, ceiling: number, color: number) {
  const group = new T.Group(), body = new T.MeshBasicMaterial({ color: 0x1b1a17 }), lens = new T.MeshBasicMaterial({ color });
  const way = along.clone().normalize(), turn = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, -1, 0), way);
  const can = new T.Mesh(new T.CylinderGeometry(.05, .062, .15, 14), body), glass = new T.Mesh(new T.CircleGeometry(.05, 14).rotateX(Math.PI / 2), lens);
  can.position.copy(from).addScaledVector(way, -.078); can.quaternion.copy(turn);
  glass.position.copy(from); glass.quaternion.copy(turn);
  const stem = new T.Mesh(new T.CylinderGeometry(.01, .01, Math.max(.03, ceiling - can.position.y), 6), body);
  stem.position.set(can.position.x, (ceiling + can.position.y) / 2, can.position.z);
  for (const m of [can, glass, stem]) { m.layers.set(LIGHT_LAYER); m.raycast = () => {}; m.userData.nswpNoHit = true; group.add(m); }
  group.name = "forge-spot-can";
  return { group, dispose() { group.removeFromParent(); for (const m of [can, glass, stem]) m.geometry.dispose(); body.dispose(); lens.dispose(); } };
}
