/**
 * A Docent drawn in one call at each level of detail (the far one, level 2, first; the near two since 2026-12-11): its body, eye and chest, three skinned meshes on one
 * skeleton, put into one mesh whose one material paints each part as its own material does. The body in its paint
 * (the shell, trim and glow its picture's quarters say, its finish's metalness and roughness, its clearcoat and sheen);
 * the eye and the chest as their LED panels, reading the same uniforms as theirs, so a new face or chest picture shows
 * here too. A part is told by a number on each of its points (`part`: 0 body, 1 eye, 2 chest). The orchestrator,
 * 2026-12-10, from Worlds' count of the Cathedral: a Docent was three draws at every distance.
 */
import * as THREE from "three";

type Uniforms = Record<string, { value: unknown }>;

/** The parts, by their materials' names in the Docent's file, and the number each is told by. */
const PARTS = { body: 0, eye: 1, screen: 2 } as const;

const LED = (p: string) => `uniform sampler2D ${p}Atlas; uniform vec2 ${p}Grid; uniform float ${p}Cols, ${p}Tile, ${p}FaceU, ${p}RimOn, ${p}Rough, ${p}Metal; uniform vec3 ${p}Rim;`;
const LED_CALL = (p: string) => `ledAt(vMapUv, ${p}Atlas, ${p}Grid, ${p}Cols, ${p}Tile, ${p}FaceU, ${p}RimOn, ${p}Rim, ledDiffuse, ledEmit)`;

/**
 * The far Docent's one material: `body` (its painted body, `paintedBody`) as it is, with the eye's and the chest's LED
 * panels (`ledPanel`'s, from their materials' `userData.led`) for the points told so. Null where a part is missing.
 */
export function farDocentMaterial(body: THREE.MeshPhysicalMaterial, eye: THREE.MeshStandardMaterial, screen: THREE.MeshStandardMaterial): THREE.MeshPhysicalMaterial | null {
  const paint = body.userData.paint as Uniforms | undefined;
  const eyeLed = eye.userData.led as Uniforms | undefined;
  const screenLed = screen.userData.led as Uniforms | undefined;
  if (!paint || !eyeLed || !screenLed) return null;
  const m = body.clone();
  m.userData = {};
  m.name = "one";
  const own = (p: string, led: Uniforms, of: THREE.MeshStandardMaterial): Uniforms => ({
    [`${p}Atlas`]: led.ledAtlas!,
    [`${p}Grid`]: led.ledGrid!,
    [`${p}Cols`]: led.ledCols!,
    [`${p}Tile`]: led.ledTile!,
    [`${p}FaceU`]: led.ledFaceU!,
    [`${p}Rim`]: led.ledRim!,
    [`${p}RimOn`]: led.ledRimOn!,
    [`${p}Rough`]: { value: of.roughness },
    [`${p}Metal`]: { value: of.metalness },
  });
  const uniforms: Uniforms = { ...paint, ...own("e", eyeLed, eye), ...own("c", screenLed, screen) };
  m.userData.uniforms = uniforms;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float part;\nvarying float vPart;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPart = part;");
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying float vPart;
uniform vec3 pShell, pTrim, pGlow; uniform float pMetal, pRough;
${LED("e")}
${LED("c")}
void ledAt(vec2 muv, sampler2D atlas, vec2 grid, float cols, float tile, float faceU, float rimOn, vec3 rim, out vec3 diffuse, out vec3 emit) {
  vec2 fuv = vec2(muv.x / faceU, muv.y);
  if (fuv.x <= 1.0) {
    vec2 p = fuv * grid;
    vec2 cell = floor(p);
    vec2 t = vec2(mod(tile, cols), floor(tile / cols));
    vec4 c = texture2D(atlas, (t + (cell + 0.5) / grid) / vec2(cols));
    float dot_ = 1.0 - smoothstep(0.36, 0.48, length(fract(p) - 0.5));
    vec3 led = c.rgb * c.a * (0.25 + 0.75 * dot_);
    diffuse = led * 0.35;
    emit = led * dot_ * 1.6;
  } else {
    diffuse = mix(vec3(0.05), rim, rimOn);
    emit = rim * rimOn * 1.2;
  }
}`,
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
int region = int(step(0.5, vMapUv.x)) + 2 * int(step(0.5, vMapUv.y)); // 0 shell, 1 trim, 2 and 3 glow
if (region == 0) diffuseColor.rgb = pShell;
else if (region == 1) diffuseColor.rgb = pTrim;
else diffuseColor.rgb = pGlow * 0.3;`,
      )
      .replace(
        "#include <metalnessmap_fragment>",
        "#include <metalnessmap_fragment>\nif (vPart > 1.5) metalnessFactor = cMetal; else if (vPart > 0.5) metalnessFactor = eMetal; else if (region == 0) metalnessFactor = pMetal; else if (region >= 2) metalnessFactor = 0.0;",
      )
      .replace(
        "#include <roughnessmap_fragment>",
        "#include <roughnessmap_fragment>\nif (vPart > 1.5) roughnessFactor = cRough; else if (vPart > 0.5) roughnessFactor = eRough; else if (region == 0) roughnessFactor = pRough; else if (region >= 2) roughnessFactor = 0.25;",
      )
      // The body's normal and occlusion pictures are the body's: the eye and the chest have none.
      .replace("#include <normal_fragment_maps>", "if (vPart < 0.5) {\n#include <normal_fragment_maps>\n}")
      .replace("#include <aomap_fragment>", "if (vPart < 0.5) {\n#include <aomap_fragment>\n}")
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
vec3 ledDiffuse = diffuseColor.rgb;
vec3 ledEmit = vec3(0.0);
if (vPart > 1.5) { ${LED_CALL("c")}; diffuseColor.rgb = ledDiffuse; totalEmissiveRadiance = ledEmit; }
else if (vPart > 0.5) { ${LED_CALL("e")}; diffuseColor.rgb = ledDiffuse; totalEmissiveRadiance = ledEmit; }
else totalEmissiveRadiance = region >= 2 ? pGlow * 0.7 : vec3(0.0);`,
      )
      // The eye and the chest are plain panels: no clearcoat, no sheen (theirs are standard materials).
      .replace(
        "#include <lights_physical_fragment>",
        `#include <lights_physical_fragment>
if (vPart > 0.5) {
#ifdef USE_CLEARCOAT
  material.clearcoat = 0.0;
#endif
#ifdef USE_SHEEN
  material.sheenColor = vec3(0.0);
#endif
}`,
      );
  };
  m.customProgramCacheKey = () => "nswp-docent-one";
  return m;
}

/**
 * A level's body, eye and chest (skinned meshes on one skeleton, in `level`) put into one skinned mesh in `material`,
 * each point told its part: the body's points first, so the eye and the chest, which lie on it, are drawn after it (as
 * one mesh fades, its triangles draw in their own order). The three are taken out; the new one is bound as the first
 * was. Returns the new mesh, or null where the level isn't three such meshes (it is then left as it was). Every level
 * of detail is joined so, the far one first (its name).
 */
export function oneFarMesh(level: THREE.Object3D, material: THREE.Material): THREE.SkinnedMesh | null {
  const partOf = (o: THREE.SkinnedMesh) => PARTS[(o.material as THREE.Material).name as keyof typeof PARTS];
  const parts = level.children
    .filter((o): o is THREE.SkinnedMesh => {
      const m = (o as THREE.SkinnedMesh).material;
      return !!(o as THREE.SkinnedMesh).isSkinnedMesh && !Array.isArray(m) && m.name in PARTS;
    })
    .sort((a, b) => partOf(a) - partOf(b));
  if (parts.length !== 3) return null;
  const first = parts[0]!;
  // One skeleton, one bind, one place: else the points can't simply be put together.
  if (!parts.every((p) => p.skeleton === first.skeleton && p.bindMatrix.equals(first.bindMatrix) && p.matrix.equals(first.matrix) && p.geometry.index)) return null;
  const names = ["position", "normal", "uv", "skinIndex", "skinWeight"];
  if (!parts.every((p) => names.every((n) => p.geometry.attributes[n]))) return null;
  const geometry = farGeometry(parts, names);
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.name = `${level.name}-one`;
  mesh.position.copy(first.position);
  mesh.quaternion.copy(first.quaternion);
  mesh.scale.copy(first.scale);
  mesh.frustumCulled = first.frustumCulled;
  mesh.userData = { ...first.userData };
  mesh.bind(first.skeleton, first.bindMatrix);
  for (const p of parts) p.removeFromParent();
  level.add(mesh);
  return mesh;
}

/** A level's one shape, made once for the file's three (every Docent's copy shares them) and shared in turn. */
const farShapes = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();

function farGeometry(parts: THREE.SkinnedMesh[], names: string[]): THREE.BufferGeometry {
  const first = parts[0]!;
  const made = farShapes.get(first.geometry);
  if (made) return made;
  let vertices = 0;
  let indices = 0;
  for (const p of parts) {
    vertices += p.geometry.attributes.position!.count;
    indices += p.geometry.index!.count;
  }
  const geometry = new THREE.BufferGeometry();
  for (const n of names) {
    const a0 = first.geometry.attributes[n] as THREE.BufferAttribute;
    const Out = (a0.array as ArrayLike<number>).constructor as new (n: number) => THREE.TypedArray;
    const out = new Out(vertices * a0.itemSize);
    let at = 0;
    for (const p of parts) {
      const a = p.geometry.attributes[n] as THREE.BufferAttribute;
      for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) out[(at + i) * a.itemSize + c] = a.getComponent(i, c);
      at += a.count;
    }
    geometry.setAttribute(n, new THREE.BufferAttribute(out, a0.itemSize, a0.normalized));
  }
  const part = new Float32Array(vertices);
  const index = vertices > 65535 ? new Uint32Array(indices) : new Uint16Array(indices);
  let at = 0;
  let ai = 0;
  for (const p of parts) {
    const n = p.geometry.attributes.position!.count;
    part.fill(PARTS[(p.material as THREE.Material).name as keyof typeof PARTS], at, at + n);
    const idx = p.geometry.index!;
    for (let i = 0; i < idx.count; i++) index[ai + i] = idx.getX(i) + at;
    at += n;
    ai += idx.count;
  }
  geometry.setAttribute("part", new THREE.BufferAttribute(part, 1));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  farShapes.set(first.geometry, geometry);
  return geometry;
}
