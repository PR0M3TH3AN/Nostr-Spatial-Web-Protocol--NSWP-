/**
 * The light of the place on what people hold (`itemLight()`). A world whose rooms are lit by its own programs, from
 * light worked out ahead of time, has no lamp a held thing's plain material could see: colours came out dim there, and
 * steel, which shows little but what it reflects, nearly black.
 *
 * So the world says what light there is where the visitor stands: six colours, one for each way it comes from, and its
 * strongest lamp. Everything drawn of an item takes them: held, held by others, lying to be picked up. One set for all of
 * them, a few numbers a frame, no picture and no light of three's. A world that never asks for it is drawn as before, with
 * the same programs.
 */
import * as THREE from "three";

export interface ItemLight {
  /**
   * The six colours, as light arriving on a white face turned that way over π: +x, −x, +y, −y, +z, −z of the place's own
   * axes. Three numbers each.
   */
  readonly from: Float32Array;
  /** The place's own axes in the world, where it is turned. */
  readonly turn: THREE.Matrix3;
  /** The way to its strongest lamp, in the world, and what of the light above comes from it: the glint on metal. */
  readonly way: THREE.Vector3;
  readonly glint: THREE.Color;
  /** How much of it is taken, 0 to 1: 0 where the place has none of its own, and three's lights are all there is. */
  on: number;
}

interface HeldLitUniforms {
  nswpAir: { value: Float32Array };
  nswpAirTurn: { value: THREE.Matrix3 };
  nswpAirWay: { value: THREE.Vector3 };
  nswpAirGlint: { value: THREE.Color };
  nswpAirOn: { value: number };
}
const heldLitUniforms: HeldLitUniforms = {
  nswpAir: { value: new Float32Array(18) },
  nswpAirTurn: { value: new THREE.Matrix3() },
  nswpAirWay: { value: new THREE.Vector3(0, 1, 0) },
  nswpAirGlint: { value: new THREE.Color(0) },
  nswpAirOn: { value: 0 },
};
let heldLitAsked = false;

const HELD_LIT_PARS = `
uniform vec3 nswpAir[6];
uniform mat3 nswpAirTurn;
uniform vec3 nswpAirWay,nswpAirGlint;
uniform float nswpAirOn;
vec3 nswpAirAt(vec3 n){
	vec3 a=n*n;
	return a.x*nswpAir[n.x>0.?0:1]+a.y*nswpAir[n.y>0.?2:3]+a.z*nswpAir[n.z>0.?4:5];
}
`;
/**
 * After three's own lights. The place's light takes the place of three's light of the sky, and what a surface reflects is
 * the same six colours looked up the other way, by the usual fit for how much of it comes back (Karis' for a rough surface).
 */
const HELD_LIT_MAIN = `
if(nswpAirOn>0.){
	mat3 nswpWorld=transpose(nswpAirTurn)*transpose(mat3(viewMatrix));
	float nswpFacing=saturate(dot(geometryNormal,geometryViewDir));
	vec3 nswpF0=mix(vec3(.04),diffuseColor.rgb,metalnessFactor);
	vec4 nswpR=roughnessFactor*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04);
	float nswpA=min(nswpR.x*nswpR.x,exp2(-9.28*nswpFacing))*nswpR.x+nswpR.y;
	vec2 nswpAB=vec2(-1.04,1.04)*nswpA+nswpR.zw;
	vec3 nswpSeen=nswpAirAt(normalize(nswpWorld*reflect(-geometryViewDir,geometryNormal)));
	reflectedLight.indirectDiffuse=mix(reflectedLight.indirectDiffuse,nswpAirAt(normalize(nswpWorld*geometryNormal))*diffuseColor.rgb*(1.-metalnessFactor),nswpAirOn);
	reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,nswpSeen*(nswpF0*nswpAB.x+nswpAB.y),nswpAirOn);
	vec3 nswpTo=normalize((viewMatrix*vec4(nswpAirWay,0.)).xyz);
	float nswpUp=saturate(dot(geometryNormal,nswpTo));
	if(nswpUp>0.)reflectedLight.directSpecular+=nswpUp*nswpAirOn*PI*nswpAirGlint*BRDF_GGX(nswpTo,geometryViewDir,geometryNormal,material);
}
`;

const heldLitDone = new WeakSet<THREE.Material>();
/** Let what is drawn of an item take the place's light. Once for each material; asked again, it does nothing. */
export function takesItemLight(root: THREE.Object3D): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (heldLitDone.has(m) || !(m as THREE.MeshStandardMaterial).isMeshStandardMaterial) continue;
      heldLitDone.add(m);
      const before = m.onBeforeCompile;
      // Three names a program by the words of `onBeforeCompile`: those of the one it had, or an item would no longer share
      // the program of a plain material like it.
      const own = m.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey && m.customProgramCacheKey;
      const key = () => (own ? own.call(m) : before.toString());
      m.onBeforeCompile = (shader, renderer) => {
        before.call(m, shader, renderer);
        // Nobody asked for it on this page: the program is three's own, to the letter.
        if (!heldLitAsked) return;
        Object.assign(shader.uniforms, heldLitUniforms);
        shader.fragmentShader = shader.fragmentShader
          .replace("void main() {", `${HELD_LIT_PARS}void main() {`)
          .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>\n${HELD_LIT_MAIN}`);
      };
      m.customProgramCacheKey = () => (heldLitAsked ? `${key()}|nswp-item-light` : key());
    }
  });
}

/** How bright the light a world said is, all round: for dust and the like. Null where no world says any. */
export function itemLightNow(): number | null {
  if (!heldLitAsked || heldLitUniforms.nswpAirOn.value <= 0) return null;
  return heldLitUniforms.nswpAir.value.reduce((sum, x) => sum + x, 0) / 18;
}

/** The page's one light for items: a world asks for it as it starts, before any item is drawn, and keeps it up to date. */
export function itemLight(): ItemLight {
  heldLitAsked = true;
  const u = heldLitUniforms;
  return {
    from: u.nswpAir.value,
    turn: u.nswpAirTurn.value,
    way: u.nswpAirWay.value,
    glint: u.nswpAirGlint.value,
    get on() {
      return u.nswpAirOn.value;
    },
    set on(value) {
      u.nswpAirOn.value = value;
    },
  };
}
