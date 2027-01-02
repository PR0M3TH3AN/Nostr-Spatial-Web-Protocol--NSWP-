/**
 * How a bullet is seen (protocol/17-items.md, "A bullet"): too fast for its shape to be drawn, so what one sees is a
 * streak of light where it glows, and what it does where it strikes: a small mark, and dust, sparks or a splash. The
 * flight itself is play.ts's, as for anything sent. Nothing here is heard, and nothing decides who was reached.
 */
import { shotAt, type Shot } from "@nswp/core";
import * as THREE from "three";
import { createBulletHoles, HOLES, HOLE_KINDS, instanceSlot, sameShape, shapeAt, type BulletHoles, type HoleKind } from "./bullet-holes.js";
import { itemLightNow } from "./item-light.js";

/** Which bullets glow as they fly: every one, every fourth and the last three of a magazine, or none. A world's choice. */
export type Tracers = "every" | "fourth" | "none";

/**
 * Seconds of its flight a streak is long (some 18 m near the muzzle: what an eye keeps of it), how wide it is, and the
 * least it may be, in dots of the screen: never so thin that it flickers.
 */
export const BULLET_STREAK = { seconds: 1 / 50, width: 0.015, dots: 1.5 } as const;

/** What a thing may say it is made of: `object.userData.nswpMadeOf`, one of these or a function of the hit. */
export const MADE_OF = ["concrete", "metal", "wood", "ground", "water", "glass"] as const;
export type MadeOf = (typeof MADE_OF)[number];

/** The share of the light that comes through a scene's fog from so far off. */
export const throughFog = (fog: THREE.Scene["fog"], far: number): number => {
  if (!fog) return 1;
  if ((fog as THREE.FogExp2).isFogExp2) return Math.exp(-(((fog as THREE.FogExp2).density * far) ** 2));
  return 1 - THREE.MathUtils.smoothstep(far, (fog as THREE.Fog).near, (fog as THREE.Fog).far);
};
/** How wide one dot of the screen is, a metre off. */
export const dotAt = (camera: THREE.PerspectiveCamera, presenting: boolean): number => {
  // A headset's eye has some 1,800 dots over 90 degrees. Elsewhere, the page's own height.
  if (presenting || typeof innerHeight === "undefined" || !innerHeight) return 1 / 900;
  return (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / (camera.zoom * innerHeight * Math.min(2, devicePixelRatio || 1));
};

const STREAK_STEPS = 14;
/** Across it: nothing, its orange edge, the near-white middle, the edge, nothing. */
const STREAK_ACROSS = [-1, -0.45, 0, 0.45, 1] as const;
const STREAK_CORE = new THREE.Color(1, 0.93, 0.78);
const STREAK_EDGE = new THREE.Color(1, 0.24, 0.05);

export interface BulletStreak {
  readonly mesh: THREE.Mesh;
  /** Draw it from `head` back to `tail`, in seconds of the flight. `aside` moves each point of it to where it is seen. */
  draw(shot: Shot, head: number, tail: number, camera: THREE.PerspectiveCamera, presenting: boolean, fog: THREE.Scene["fog"], aside?: (at: THREE.Vector3) => void): void;
  /** Its middle, each point with how bright it is there: for a world drawn by another engine. */
  points(): [number, number, number, number][];
  width: number;
  dispose(): void;
}

/** `color`: its edge, where whoever sent it chose one for it. */
export function createBulletStreak(chosen?: string): BulletStreak {
  const edge = chosen ? new THREE.Color(chosen) : STREAK_EDGE;
  const across = STREAK_ACROSS.length;
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array((STREAK_STEPS + 1) * across * 3), 3);
  const color = new THREE.BufferAttribute(new Float32Array((STREAK_STEPS + 1) * across * 3), 3);
  geometry.setAttribute("position", position);
  geometry.setAttribute("color", color);
  const index: number[] = [];
  for (let i = 0; i < STREAK_STEPS; i++) for (let k = 0; k < across - 1; k++) {
    const a = i * across + k;
    index.push(a, a + 1, a + across, a + 1, a + across + 1, a + across);
  }
  geometry.setIndex(index);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }));
  mesh.frustumCulled = false;
  mesh.userData.nswpNoHit = true;
  mesh.raycast = () => {};
  const [eye, p, q, side] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const streak: BulletStreak = {
    mesh,
    width: BULLET_STREAK.width,
    draw(shot, head, tail, camera, presenting, fog, aside) {
      camera.getWorldPosition(eye);
      const dot = dotAt(camera, presenting) * BULLET_STREAK.dots;
      for (let i = 0; i <= STREAK_STEPS; i++) {
        const f = i / STREAK_STEPS;
        const t = head - (head - tail) * f;
        p.fromArray(shotAt(shot, t));
        q.fromArray(shotAt(shot, t + 1e-4)).sub(p);
        aside?.(p);
        const far = p.distanceTo(eye);
        side.copy(eye).sub(p).cross(q).normalize().multiplyScalar(Math.max(BULLET_STREAK.width, far * dot) / 2);
        // Brightest at its head, and gone at its tail.
        const bright = (1 - f) ** 1.4 * throughFog(fog, far);
        STREAK_ACROSS.forEach((x, k) => {
          const at = i * across + k;
          position.setXYZ(at, p.x + side.x * x, p.y + side.y * x, p.z + side.z * x);
          const c = x === 0 ? STREAK_CORE : edge;
          const b = Math.abs(x) === 1 ? 0 : bright * (x === 0 ? 1 : 0.8);
          color.setXYZ(at, c.r * b, c.g * b, c.b * b);
        });
      }
      position.needsUpdate = color.needsUpdate = true;
    },
    points() {
      return Array.from({ length: STREAK_STEPS + 1 }, (_, i) => {
        const at = i * across + 2;
        return [position.getX(at), position.getY(at), position.getZ(at), color.getX(at)];
      });
    },
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    },
  };
  return streak;
}

// ---------------------------------------------------------------- where it strikes

const NAMES: [RegExp, MadeOf][] = [
  [/water|sea|river|pond/i, "water"],
  [/glass|window|pane/i, "glass"],
  [/concrete|plaster|brick|stone|rock|porcelain|tile/i, "concrete"],
  [/metal|steel|iron|brass|rust|enamel|pipe|locker|radiator/i, "metal"],
  [/wood|plank|timber|crate|tree|bark|\boak|walnut/i, "wood"],
  // What is soft takes one as the ground does.
  [/grass|soil|dirt|earth|ground|terrain|sand|mud|snow|cloth|linen/i, "ground"],
];
/**
 * What was struck: as the thing says (`userData.nswpMadeOf`, on it or on what it stands in), else by what its material
 * looks like and what it is called, else concrete.
 */
export function madeOf(hit: Pick<THREE.Intersection, "object" | "face"> & Partial<THREE.Intersection>): MadeOf {
  for (let o: THREE.Object3D | null = hit.object; o; o = o.parent) {
    const said = o.userData.nswpMadeOf as unknown;
    const kind = typeof said === "function" ? (said as (h: unknown) => unknown)(hit) : said;
    if ((MADE_OF as readonly unknown[]).includes(kind)) return kind as MadeOf;
  }
  const material = struckMaterial(hit);
  for (const words of [material?.name, hit.object.name]) if (words) for (const [word, kind] of NAMES) if (word.test(words)) return kind;
  // With a picture of it the number says nothing: it is 1 for the picture to take from.
  if (material && !material.metalnessMap && (material.metalness ?? 0) > 0.6) return "metal";
  if (material?.transparent && material.opacity < 0.7) return "glass";
  return "concrete";
}
const struckMaterial = (hit: Pick<THREE.Intersection, "object" | "face">): THREE.MeshStandardMaterial | null => {
  const m = (hit.object as THREE.Mesh).material as THREE.MeshStandardMaterial | THREE.MeshStandardMaterial[] | undefined;
  return (Array.isArray(m) ? m[hit.face?.materialIndex ?? 0] : m) ?? null;
};

/** At most this many marks, the oldest going first, and so many bits of dust and sparks in the air at once. */
export const STRIKES = { marks: HOLES.most, bits: 128 } as const;

/** For each kind: how wide its mark is (none on water) and how much lighter, or darker, its rim is than what it is on; and what flies off it. */
const STRUCK: Record<MadeOf, { mark: number; rim: readonly [number, number, number]; bits: { n: number; color: string; own?: boolean; glow?: number; size: number; speed: number; falls: number; life: number; wide: number }[] }> = {
  concrete: { mark: 0.07, rim: [0.5, 0.48, 0.45], bits: [{ n: 6, color: "#a8a198", own: true, size: 0.1, speed: 1.6, falls: 0.4, life: 0.75, wide: 0.5 }, { n: 5, color: "#8d867c", own: true, size: 0.007, speed: 4, falls: 9.8, life: 0.6, wide: 0.9 }] },
  metal: { mark: 0.045, rim: [0.95, 1, 1], bits: [{ n: 9, color: "#ffb35a", glow: 1, size: 0.004, speed: 7, falls: 9.8, life: 0.32, wide: 0.9 }, { n: 1, color: "#ffe2b0", glow: 1, size: 0.09, speed: 0, falls: 0, life: 0.06, wide: 0 }] },
  wood: { mark: 0.05, rim: [0.65, 0.5, 0.35], bits: [{ n: 4, color: "#8f6d47", own: true, size: 0.07, speed: 1.2, falls: 0.4, life: 0.6, wide: 0.5 }, { n: 6, color: "#a9794a", size: 0.008, speed: 3.4, falls: 9.8, life: 0.7, wide: 0.9 }] },
  ground: { mark: 0.085, rim: [-0.45, -0.45, -0.45], bits: [{ n: 7, color: "#7a6146", own: true, size: 0.14, speed: 2.2, falls: 2.5, life: 0.8, wide: 0.35 }, { n: 5, color: "#4d3b29", size: 0.012, speed: 4.2, falls: 9.8, life: 0.8, wide: 0.6 }] },
  water: { mark: 0, rim: [0, 0, 0], bits: [{ n: 5, color: "#dfe9ee", size: 0.1, speed: 2.6, falls: 7, life: 0.55, wide: 0.15 }, { n: 8, color: "#eef5f8", size: 0.012, speed: 3.6, falls: 9.8, life: 0.7, wide: 0.45 }] },
  glass: { mark: 0.07, rim: [0.9, 0.95, 1], bits: [{ n: 8, color: "#e6f3f5", size: 0.007, speed: 3.2, falls: 9.8, life: 0.7, wide: 0.9 }, { n: 2, color: "#d9e6e8", size: 0.06, speed: 0.8, falls: 0.5, life: 0.4, wide: 0.6 }] },
};

export interface Strikes {
  /** Optional preflight for a nearby item. No history, raycast, or particles. */
  prepare(): readonly THREE.Mesh[];
  /** Something struck this, going this way. Says what it was made of. */
  hit(hit: THREE.Intersection, way: THREE.Vector3, kind?: MadeOf, particles?: boolean): MadeOf;
  update(dt: number): void;
  readonly info: { marks: number; bits: number; last: MadeOf | null; holes: BulletHoles["info"] | null };
  dispose(): void;
}

/** A mark's two shares, dot by dot: how much of its chipped rim is there, and of the hole in its middle. */
const markPicture = (): THREE.DataTexture => {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  const ease = THREE.MathUtils.smoothstep;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const [dx, dy] = [(x + 0.5) / 32 - 1, (y + 0.5) / 32 - 1];
    const [far, a] = [Math.hypot(dx, dy), Math.atan2(dy, dx)];
    // An uneven edge, with a few longer chips.
    const edge = 0.66 + 0.11 * Math.sin(a * 3 + 1) + 0.09 * Math.sin(a * 5 + 4) + 0.08 * Math.sin(a * 11);
    const grain = 0.75 + 0.25 * Math.sin(a * 17 + far * 21) * Math.sin(a * 7 - far * 33);
    data.set([255 * (1 - ease(far, edge - 0.3, edge)) * grain, 255 * (1 - ease(far, 0.2, 0.36 + 0.04 * Math.sin(a * 4))), 0, 255], (y * size + x) * 4);
  }
  const map = new THREE.DataTexture(data, size, size);
  [map.magFilter, map.minFilter, map.generateMipmaps, map.needsUpdate] = [THREE.LinearFilter, THREE.LinearMipmapLinearFilter, true, true];
  return map;
};
/**
 * A mark brightens or darkens what is already drawn there, by a share of it, and has no colour or light of its own: so
 * it is right by day, by night and under any world's own lighting.
 */
const markInk = (): THREE.MeshBasicMaterial => {
  const ink = new THREE.MeshBasicMaterial({
    map: markPicture(), transparent: true, depthWrite: false, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    // Twice this times what is there: a half leaves it as it is.
    blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  ink.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <color_fragment>", "vec3 markRim=1.+diffuseColor.r*vColor.rgb; float markHole=1.-.94*diffuseColor.g;")
      .replace("#include <opaque_fragment>", "gl_FragColor=vec4(.5*markRim*markHole,1.);")
      .replace("#include <colorspace_fragment>", "");
  };
  ink.customProgramCacheKey = () => "nswp-mark";
  return ink;
};

/** `first`: the first thing on the way from one place to another, as a bullet meets it. */
export function createStrikes(scene: THREE.Scene, first?: (from: THREE.Vector3, to: THREE.Vector3) => THREE.Intersection | null | undefined): Strikes {
  let holes: BulletHoles | null = null;
  const marks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), markInk(), STRIKES.marks);
  // Where each is on what it struck, so that a door that opens takes its marks along.
  const put: ({ on: THREE.Mesh; at: THREE.Matrix4; shape: ReturnType<typeof shapeAt>; instance?: { index: number } } | null)[] = Array.from({ length: STRIKES.marks }, () => null);
  const nowhere = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < STRIKES.marks; i++) marks.setMatrixAt(i, nowhere);
  marks.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(STRIKES.marks * 3), 3);
  let nextMark = 0;
  const basis = new THREE.Matrix4();
  const mounted = (on:THREE.Mesh, instance?:{index:number}) => {
    if (!instance) return on.matrixWorld;
    (on as THREE.InstancedMesh).getMatrixAt(instance.index,basis);
    return basis.premultiply(on.matrixWorld);
  };

  const quad = new THREE.PlaneGeometry(1, 1);
  const bits = new THREE.InstancedBufferGeometry();
  bits.index = quad.index;
  bits.setAttribute("position", quad.getAttribute("position"));
  const spread = (size: number) => new THREE.InstancedBufferAttribute(new Float32Array(STRIKES.bits * size), size);
  const [from, go, color, how] = [spread(3), spread(3), spread(4), spread(4)];
  bits.setAttribute("bitFrom", from);
  bits.setAttribute("bitGo", go);
  bits.setAttribute("bitColor", color);
  bits.setAttribute("bitHow", how);
  bits.instanceCount = STRIKES.bits;
  for (let i = 0; i < STRIKES.bits; i++) how.setXYZW(i, -100, 1, 0, 0);
  const now = { value: 0 };
  // One draw for all of it, moved by the graphics chip: each bit knows where it began, which way it goes and since when.
  const air = new THREE.Mesh(bits, new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
    vertexShader: `
attribute vec3 bitFrom,bitGo;attribute vec4 bitColor,bitHow;
uniform float bitNow;varying vec4 vBit;varying vec2 vAt;
#include <fog_pars_vertex>
void main(){
	float t=bitNow-bitHow.x,k=t/bitHow.y;
	float puff=step(.02,bitHow.z);
	float drag=mix(1.2,5.,puff);
	vec3 go=bitGo*exp(-drag*t)-vec3(0.,bitHow.w*t,0.);
	vec3 at=bitFrom+bitGo*(1.-exp(-drag*t))/drag-vec3(0.,.5*bitHow.w*t*t,0.);
	vec4 mvPosition=viewMatrix*vec4(at,1.);
	float size=k<0.||k>1.?0.:bitHow.z*mix(1.,.35+1.4*sqrt(max(k,0.)),puff);
	vec2 along=(viewMatrix*vec4(go,0.)).xy;
	float speed=length(along);
	along=speed>.01?along/speed:vec2(1.,0.);
	float stretch=size*(1.+(1.-puff)*min(10.,speed*1.6)*bitColor.a);
	mvPosition.xy+=along*position.x*stretch+vec2(-along.y,along.x)*position.y*size;
	vBit=vec4(bitColor.rgb,mix(1.,.42,puff)*(1.-smoothstep(mix(.6,.0,puff),1.,k)));
	vAt=position.xy*2.;
	gl_Position=projectionMatrix*mvPosition;
	#include <fog_vertex>
}`,
    fragmentShader: `
varying vec4 vBit;varying vec2 vAt;
#include <common>
#include <fog_pars_fragment>
void main(){
	float a=vBit.a*(1.-smoothstep(.1,1.,dot(vAt,vAt)));
	if(a<.004)discard;
	gl_FragColor=vec4(vBit.rgb,1.);
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#ifdef USE_FOG
		#ifdef FOG_EXP2
			a*=exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);
		#else
			a*=1.-smoothstep(fogNear,fogFar,vFogDepth);
		#endif
	#endif
	gl_FragColor.a=a;
}`,
    transparent: true, depthWrite: false, fog: true,
  }));
  (air.material as THREE.ShaderMaterial).uniforms.bitNow = now;
  let nextBit = 0;
  let quietAt = 0;
  for (const mesh of [marks, air]) {
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.userData.nswpNoHit = true;
    mesh.raycast = () => {};
    scene.add(mesh);
  }
  /** The flat ones, and with the holes all there are now. */
  let flat = 0;
  const info = { get marks() { return flat + (holes ? holes.info.holes + holes.info.waiting : 0); }, bits: 0, last: null as MadeOf | null, holes: null as BulletHoles["info"] | null };
  const [normal, side, up, m, c, v] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Matrix4(), new THREE.Color(), new THREE.Vector3()];

  /** About how bright the place is, for dust that no lamp of three's reaches: the light the place says, else as it is. */
  const lit = (): number => Math.min(1.1, itemLightNow() ?? 0.9);

  function cuts() {
    if (!holes) {
      holes = createBulletHoles(scene, first);
      info.holes = holes.info;
    }
    return holes;
  }
  return {
    info,
    prepare: () => [cuts().mesh, air, marks],
    hit(hit, way, kind = madeOf(hit), particles = true) {
      info.last = kind;
      const what = STRUCK[kind];
      hit.object.updateWorldMatrix(true, false);
      normal.copy(hit.face?.normal ?? v.copy(way).negate());
      const many = hit.object as THREE.InstancedMesh;
      if (hit.face && many.isInstancedMesh && hit.instanceId !== undefined) {
        many.getMatrixAt(hit.instanceId, m);
        normal.transformDirection(m);
      }
      if (hit.face) normal.transformDirection(hit.object.matrixWorld);
      if (normal.dot(way) > 0) normal.negate();
      side.set(0, 1, 0).cross(normal);
      if (side.lengthSq() < 1e-4) side.set(1, 0, 0).cross(normal);
      side.normalize();
      // One history for every material. A splash spends no place.
      const slot = what.mark ? nextMark++ % STRIKES.marks : -1;
      if (slot >= 0 && put[slot]) {
        put[slot] = null;
        flat--;
        marks.setMatrixAt(slot, nowhere);
        marks.instanceMatrix.needsUpdate = true;
        marks.visible = flat > 0;
      }
      if (kind in HOLE_KINDS && kind !== "ground") {
        cuts().add(hit, way, kind as HoleKind, undefined, slot);
      } else if (what.mark) {
        const turn = Math.random() * Math.PI * 2;
        const size = what.mark * (0.85 + Math.random() * 0.3);
        side.applyAxisAngle(normal, turn);
        up.crossVectors(normal, side);
        m.makeBasis(side, up, normal).scale(v.setScalar(size)).setPosition(v.copy(hit.point).addScaledVector(normal, 0.002));
        const i = slot, instance = instanceSlot(hit);
        holes?.forget(i);
        put[i] = { on: many, instance, shape:shapeAt(many.geometry), at: new THREE.Matrix4().copy(mounted(many,instance)).invert().multiply(m) };
        marks.setMatrixAt(i, m);
        marks.instanceColor!.setXYZ(i, ...what.rim);
        marks.instanceMatrix.needsUpdate = true;
        marks.instanceColor!.needsUpdate = true;
        marks.visible = true;
        flat++;
      }
      const own = struckMaterial(hit);
      const light = lit();
      if (particles) for (const b of what.bits) for (let n = 0; n < b.n; n++) {
        const i = nextBit++ % STRIKES.bits;
        c.set(b.color);
        if (b.own && own?.color && !own.map && own.color.getHex() !== 0xffffff) c.lerp(own.color, 0.6);
        c.multiplyScalar(b.glow ? 2 : light * (0.85 + Math.random() * 0.3));
        // Mostly straight off the wall, some of it aside.
        v.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(b.wide).add(normal).normalize().multiplyScalar(b.speed * (0.4 + Math.random() * 0.8));
        from.setXYZ(i, hit.point.x + normal.x * 0.01, hit.point.y + normal.y * 0.01, hit.point.z + normal.z * 0.01);
        go.setXYZ(i, v.x, v.y, v.z);
        color.setXYZW(i, c.r, c.g, c.b, b.glow ?? 0);
        const life = b.life * (0.7 + Math.random() * 0.5);
        how.setXYZW(i, now.value, life, b.size * (0.75 + Math.random() * 0.5), b.falls);
        quietAt = Math.max(quietAt, now.value + life);
        info.bits++;
      }
      for (const a of [from, go, color, how]) a.needsUpdate = true;
      if (particles) air.visible = true;
      return kind;
    },
    update(dt) {
      now.value += dt;
      holes?.update();
      if (air.visible && now.value > quietAt) {
        air.visible = false;
        // Begun again from nothing, so that the time stays a small number.
        now.value = quietAt = 0;
        for (let i = 0; i < STRIKES.bits; i++) how.setX(i, -100);
        how.needsUpdate = true;
      }
      if (!marks.visible) return;
      let moved = false;
      put.forEach((p, i) => {
        if (!p) return;
        let top:THREE.Object3D = p.on;
        let seen = top.visible;
        while (top.parent) seen = (top = top.parent).visible && seen;
        // What it was on is gone, or out of sight: so is the mark.
        // Keep the local anchor for Undo. A missing chunk or changed draw range
        // must never leave a flat mark suspended over an excavation.
        if (top !== scene || !seen || (p.instance && p.instance.index >= (p.on as THREE.InstancedMesh).count) ||
            !sameShape(p.shape,p.on.geometry)) m.copy(nowhere);
        else m.multiplyMatrices(mounted(p.on,p.instance), p.at);
        const was = marks.instanceMatrix.array;
        for (let k = 0; k < 16; k++) if (Math.abs(was[i * 16 + k]! - m.elements[k]!) > 1e-5) {
          marks.setMatrixAt(i, m);
          moved = true;
          break;
        }
      });
      if (moved) marks.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      holes?.dispose();
      for (const mesh of [marks, air]) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
      }
      (marks.material as THREE.MeshBasicMaterial).map?.dispose();
      marks.dispose();
    },
  };
}
