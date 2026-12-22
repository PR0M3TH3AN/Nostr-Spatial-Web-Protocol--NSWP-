import * as T from "three";
import { heights, sides, type Card } from "./plant-card.js";

export function cardTexture(card: Card) {
  const t = new T.DataTexture(card.data, card.width, card.height);
  t.colorSpace = T.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.needsUpdate = true;
  return t;
}

/** One card, then the solid far shape, which only the sun's shadow draws. The card's corners say left or right and down or up. The shader stands it up, the same for both eyes. */
export function cardGeometry(card: Card, solid: T.BufferGeometry) {
  const g = new T.BufferGeometry(), p = solid.getAttribute("position"), n = 4 + p.count, position = new Float32Array(n * 3), uv = new Float32Array(n * 2), normal = new Float32Array(n * 3).fill(1), flex = new Float32Array(n * 2);
  position.set([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]); position.set(p.array, 12);
  uv.set([0, 0, 1, 0, 1, 1, 0, 1]);
  // Only the top corners lean in the wind.
  flex[4] = flex[6] = 0.3;
  g.setAttribute("position", new T.BufferAttribute(position, 3)); g.setAttribute("normal", new T.BufferAttribute(normal, 3)); g.setAttribute("uv", new T.BufferAttribute(uv, 2)); g.setAttribute("forgeFlex", new T.BufferAttribute(flex, 2));
  g.setIndex([0, 1, 2, 0, 2, 3, ...Array.from(solid.index!.array, (i) => i + 4)]);
  g.setDrawRange(0, 6);
  // A leaning picture reaches past the plant's own ball.
  g.boundingSphere = new T.Sphere(new T.Vector3(...card.centre), card.radius * Math.SQRT2);
  return g;
}

const turn = heights.slice(1).map((h, i) => Math.sin(((h + heights[i]) / 2) * Math.PI / 180).toFixed(5));
/** Goes before the vertex shader's own code. `forgeEye` is where the head is, in the plants' own space. */
export const cardPars = `uniform vec4 forgeCard; uniform vec4 forgeBox[${heights.length}]; vec3 cardRight, cardUp, cardOut; vec2 cardTile, cardAt;
void standCard(vec3 eye) {
  mat3 m = mat3(instanceMatrix); float size2 = dot(m[0], m[0]);
  vec3 to = normalize(((eye - instanceMatrix[3].xyz) * m) / size2 - forgeCard.xyz);
  float side = floor(atan(to.z, to.x) / ${((2 * Math.PI) / sides).toFixed(6)} + .5);
  float row = step(${turn[0]}, to.y) + step(${turn[1]}, to.y);
  float a = side * ${((2 * Math.PI) / sides).toFixed(6)}, e = row < .5 ? ${(heights[0] * Math.PI / 180).toFixed(5)} : row < 1.5 ? ${(heights[1] * Math.PI / 180).toFixed(5)} : ${(heights[2] * Math.PI / 180).toFixed(5)};
  vec2 d = vec2(cos(a), sin(a));
  cardOut = vec3(cos(e) * d.x, sin(e), cos(e) * d.y); cardRight = vec3(d.y, 0., -d.x); cardUp = vec3(-sin(e) * d.x, cos(e), -sin(e) * d.y);
  cardTile = vec2(mod(side, ${sides}.), row);
  vec4 box = row < .5 ? forgeBox[0] : row < 1.5 ? forgeBox[1] : forgeBox[2];
  cardAt = mix(box.xy, box.zw, position.xy * .5 + .5);
}
`;
/** The light falls on it as on a round crown. */
export const cardNormal = `standCard(forgeEye); vec3 objectNormal = normalize(cardRight * cardAt.x * .6 + cardUp * (.2 + cardAt.y * .36) + cardOut * .65);`;
export const cardVertex = `vec3 transformed = forgeCard.xyz + (cardRight * cardAt.x + cardUp * cardAt.y) * forgeCard.w;
vMapUv = (cardTile + cardAt * .5 + .5) / vec2(${sides}., ${heights.length}.);`;
/** Gives a plant material the card's picture and stance. `plants` is the plants' own shader change: wind, fading and light. */
export function cardMaterial(card: Card, base: T.MeshLambertMaterial) {
  const m = base.clone();
  m.flatShading = false; m.side = T.FrontSide; m.shadowSide = T.DoubleSide; m.vertexColors = false; m.map = cardTexture(card);
  const at = { value: new T.Vector4(...card.centre, card.radius) };
  const boxes = { value: card.boxes.map((b) => new T.Vector4(...b)) };
  m.onBeforeCompile = (shader, renderer) => {
    base.onBeforeCompile(shader, renderer);
    shader.uniforms.forgeCard = at; shader.uniforms.forgeBox = boxes;
    shader.vertexShader = shader.vertexShader.replace("void main() {", cardPars + "void main() {").replace("#include <beginnormal_vertex>", cardNormal).replace("#include <begin_vertex>", cardVertex);
    // Cut here, not with alphaTest: the shadow would ask the picture too, and it is drawn from the solid shape.
    shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\nif (diffuseColor.a < .4) discard;");
  };
  m.customProgramCacheKey = () => "forge-plant-card";
  return m;
}
