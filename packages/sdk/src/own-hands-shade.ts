/**
 * What the visitor's own hands lose of the place's even light to the thing they hold, and to their own hollows.
 *
 * A place's light for items (item-light.ts) comes from all around and is held back by nothing: a palm under a rifle was
 * as bright as the back of the hand, and the sheen of it lay over every hollow of dark leather as a grey film. Here the
 * item is told as a few rods, and each takes away what it hides of that light, by how near and how far round it is. It
 * goes with the item, so it is right through a reload too. No picture and no light: a few sums a dot, on these
 * materials only. A lamp's own light is left alone.
 */
import * as THREE from "three";

/** A rod of the item, in its own space: from one end to the other, and how thick (its radius; m). */
export interface Rod {
  from: readonly [number, number, number];
  to: readonly [number, number, number];
  thick: number;
}
/** Rods an item may have. */
export const RODS = 2;
export interface HandShade {
  /** Where the rods' ends are before the eye (m), and in `w` of the first end how thick; 0 hides nothing. */
  readonly ends: { value: THREE.Vector4[] };
}
export const handShade = (): HandShade => ({ ends: { value: Array.from({ length: RODS * 2 }, () => new THREE.Vector4()) } });

const PARS = `
uniform vec4 nswpRods[${RODS * 2}];
float nswpHides(vec3 at,vec3 n,vec4 a,vec3 b){
	vec3 way=b-a.xyz;
	vec3 to=a.xyz+way*saturate(dot(at-a.xyz,way)/max(dot(way,way),1e-6))-at;
	float far=max(length(to),1e-4);
	return min(a.w/far,1.)*saturate(dot(n,to)/far*.75+.25);
}
`;
const MAIN = `
{
	float nswpOpen=1.;
	for(int i=0;i<${RODS};i++)nswpOpen*=1.-.85*nswpHides(-vViewPosition,geometryNormal,nswpRods[i*2],nswpRods[i*2+1].xyz);
	reflectedLight.indirectDiffuse*=nswpOpen;
	#ifdef USE_AOMAP
		nswpOpen*=ambientOcclusion*ambientOcclusion;
	#endif
	reflectedLight.indirectSpecular*=nswpOpen*.6;
}
`;

/** Have a material of the hands shaded so. Before `takesItemLight` and `drawnOver`, which keep what is there. */
export function shadedByItem(material: THREE.Material, shade: HandShade): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.nswpRods = shade.ends;
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", `${PARS}void main() {`)
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>\n${MAIN}`);
  };
  material.customProgramCacheKey = () => "nswp-hand-shade";
}

/** Put the rods where the item is now: `item` is its place before the eye. */
export function placeShade(shade: HandShade, rods: readonly Rod[], item: THREE.Matrix4): void {
  const at = new THREE.Vector3();
  for (let i = 0; i < RODS; i++) {
    const rod = rods[i];
    for (const [k, end] of [rod?.from, rod?.to].entries()) {
      const v = shade.ends.value[i * 2 + k]!;
      if (end) {
        at.set(end[0], end[1], end[2]).applyMatrix4(item);
        v.set(at.x, at.y, at.z, rod!.thick);
      } else v.set(0, 0, 0, 0);
    }
  }
}
