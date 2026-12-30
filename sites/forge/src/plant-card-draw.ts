import {mirrorOn} from "./mirror-light.js";
import * as T from "three";
import { heights, sides, type Card } from "./plant-card.js";
import { leafMarked } from "./leaf-mark.js";

export function cardTexture(card: Card) {
  const t = new T.DataTexture(card.data, card.width, card.height);
  t.colorSpace = T.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.needsUpdate = true;
  return t;
}

/** One card, then the solid far shape, which only the sun's shadow draws. The card's corners say left or right and down or up. The shader stands it up, the same for both eyes. */
export function cardGeometry(card: Card, solid?: T.BufferGeometry) {
  const g = new T.BufferGeometry(), p = solid?.getAttribute("position"), n = 4 + (p?.count??0), position = new Float32Array(n * 3), uv = new Float32Array(n * 2), normal = new Float32Array(n * 3).fill(1), flex = new Float32Array(n * 2);
  position.set([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]); if(p)position.set(p.array, 12);
  uv.set([0, 0, 1, 0, 1, 1, 0, 1]);
  // Only the top corners lean in the wind.
  flex[4] = flex[6] = 0.3;
  g.setAttribute("position", new T.BufferAttribute(position, 3)); g.setAttribute("normal", new T.BufferAttribute(normal, 3)); g.setAttribute("uv", new T.BufferAttribute(uv, 2)); g.setAttribute("forgeFlex", new T.BufferAttribute(flex, 2));
  g.setIndex([0, 1, 2, 0, 2, 3, ...Array.from(solid?.index?.array??[], (i) => i + 4)]);
  g.setDrawRange(0, 6);
  // A leaning picture reaches past the plant's own ball.
  g.boundingSphere = new T.Sphere(new T.Vector3(...card.centre), card.radius * Math.SQRT2);
  return g;
}

const turn = heights.slice(1).map((h, i) => Math.sin(((h + heights[i]) / 2) * Math.PI / 180).toFixed(5));
/** On a map zoomed far out, the crown's own picture serves from 60 degrees up: a tipped table is looked at from about 69. */
const early = Math.sin(Math.PI / 3).toFixed(5), near = turn[turn.length - 1];
/** Goes before the vertex shader's own code. `forgeEye` is where the head is, in the plants' own space. */
export const cardPars = `uniform vec4 forgeCard; uniform vec4 forgeBox[${heights.length}]; uniform vec4 forgeRow[${heights.length}]; uniform vec4 forgeFit[${heights.length * sides}]; varying float vCardReach; vec3 cardRight, cardUp, cardEye; vec2 cardUv, cardAt;
void standCard(vec3 eye) {
  mat3 m = mat3(instanceMatrix); float size2 = dot(m[0], m[0]);
  vec3 to = normalize(((eye - instanceMatrix[3].xyz) * m) / size2 - forgeCard.xyz);
  cardEye = to;
  // Straight above there is one picture, of the crown alone, and it lies still while the eye goes round.
  float crown = mix(${early}, ${near}, smoothstep(.04, .1, length(modelMatrix[0].xyz)));
  float row = ${turn.slice(0, -1).map((t) => `step(${t}, to.y)`).join(" + ")} + step(crown, to.y), side = row > ${(heights.length - 1.5).toFixed(1)} ? 0. : floor(atan(to.z, to.x) / ${((2 * Math.PI) / sides).toFixed(6)} + .5);
  int at = int(row + .5);
  float a = side * ${((2 * Math.PI) / sides).toFixed(6)}, e = ${heights.slice(0, -1).map((h, i) => `at == ${i} ? ${(h * Math.PI / 180).toFixed(5)} : `).join("")}${(heights[heights.length - 1] * Math.PI / 180).toFixed(5)};
  vec2 d = vec2(cos(a), sin(a));
  cardRight = vec3(d.y, 0., -d.x); cardUp = vec3(-sin(e) * d.x, cos(e), -sin(e) * d.y);
  vec4 box = forgeBox[at], part = forgeRow[at];
  side = mod(side, ${sides}.);
  vec4 fit = forgeFit[int(row * ${sides}. + side + .5)];
  cardAt = mix(fit.xy, fit.zw, position.xy * .5 + .5);
  vCardReach = forgeCard.w * length(mat3(modelMatrix) * m[0]);
  cardUv = part.xy + (vec2(side, 0.) + (cardAt - box.xy) / (box.zw - box.xy)) * part.zw;
}
`;
/** Round the crown toward the actual eye. The light at its centre
 * stays continuous as the eight discrete pictures turn underneath it. */
export const cardNormal = `standCard(forgeEye); vec3 objectNormal = normalize(cardRight * cardAt.x * .56 + cardUp * cardAt.y * .4 + vec3(0.,.22,0.) + cardEye * .65);`;
export const cardVertex = `vec3 transformed = forgeCard.xyz + (cardRight * cardAt.x + cardUp * cardAt.y) * forgeCard.w;
vMapUv = cardUv;`;
/**
 * The sun sees the solid plant, and the card stands in the middle of it. So the card asks for shadows from in front of
 * its own plant: a house or another tree still shades it, its own leaves don't paint dark blades on the picture.
 */
export const cardShade = `#include <shadowmap_vertex>
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
  vDirectionalShadowCoord[0].z -= forgeCard.w * length(mat3(modelMatrix) * instanceMatrix[0].xyz) * length(vec3(directionalShadowMatrix[0][0].z, directionalShadowMatrix[0][1].z, directionalShadowMatrix[0][2].z));
#endif`;
/** `red`: its leaves are red or brown. One picture has bark and leaves, so by its colours nobody can tell, and all of it counts as leaf.
 * Gives a plant material the card's picture and stance. `plants` is the plants' own shader change: wind, fading and light. */
export function cardMaterial(card: Card, base: T.MeshLambertMaterial, red = false): T.MeshLambertMaterial & { show(card: Card): void; stance: Record<string, T.IUniform> } {
  const m = base.clone();
  m.flatShading = false; m.side = T.FrontSide; m.shadowSide = T.DoubleSide; m.vertexColors = false;
  const at = { value: new T.Vector4() }, boxes = { value: heights.map(() => new T.Vector4()) }, rows = { value: heights.map(() => new T.Vector4()) }, fits = { value: Array.from({ length: heights.length * sides }, () => new T.Vector4()) };
  // A sharper picture of the same plant takes the place of the first one, in the batches that are there.
  const show = (card: Card) => {
    m.map?.dispose(); m.map = cardTexture(card);
    at.value.set(...card.centre, card.radius); card.boxes.forEach((b, i) => boxes.value[i].set(...b)); card.rows.forEach((r, i) => rows.value[i].set(...r)); card.fits.forEach((f, i) => fits.value[i].set(...f));
  };
  show(card);
  const stance = { forgeCard: at, forgeBox: boxes, forgeRow: rows, forgeFit: fits };
  m.onBeforeCompile = (shader, renderer) => {
    base.onBeforeCompile(shader, renderer);
    Object.assign(shader.uniforms, stance);
    shader.vertexShader = shader.vertexShader.replace("void main() {", cardPars + "void main() {").replace("#include <beginnormal_vertex>", cardNormal).replace("#include <begin_vertex>", cardVertex).replace("#include <shadowmap_vertex>", cardShade);
    // For a lamp, too: how far its plant reaches, in metres (flashlight-shader.ts).
    shader.fragmentShader = "varying float vCardReach;\n#define FG_TORCH_AHEAD vCardReach\n" + shader.fragmentShader;
    // Cut here, not with alphaTest: the shadow would ask the picture too, and it is drawn from the solid shape.
    shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\nif (diffuseColor.a < .4) discard;");
    if (red) shader.fragmentShader = leafMarked(shader.fragmentShader, "1.");
  };
  m.customProgramCacheKey = () => "forge-plant-card-rows" + (red ? "-red" : "");
  // Let the water camera face the same atlas toward the bank, without
  // changing the viewer's eye or making a second texture.
  if(mirrorOn)Object.assign(m,{bankCard:{forgeCard:at,forgeBox:boxes,forgeRow:rows,forgeFit:fits}});
  return Object.assign(m, { show, stance });
}
