import * as T from "three";
import type { Detail } from "./detail.js";
import type { Growth } from "./growth.js";
import { mineralColors } from "./geology.js";
import { shadowReach } from "./shadow-edge.js";
import { leafThrough } from "./leaf-light.js";
import { shape, stream } from "./plant-recipe.js";
import type { Paint } from "./catalog.js";

// One review switch for the built-in kind, independent of tree quality and of saved data.
export const grassByDefault = false;
const maxSlope = .9;
// The blades have already folded away at each boundary. A fixed allowance
// covers a 20 cm eye sample without retaining another metre of hidden stems.
const range = (near:number,middle:number,end:number) => ({near,middle,end,nearExit:near+.35,middleExit:middle+.35});
const stereo = range(3.5,7,14), desk = range(4.5,10,20);
export const grassRange = (xr: boolean) => xr ? stereo : desk;
export function grassDetail(d2:number, previous:Detail, limits:ReturnType<typeof grassRange>):Detail {
  if (d2 < (previous===2 ? limits.nearExit : limits.near)**2) return 2;
  return d2 < (previous ? limits.middleExit : limits.middle)**2 ? 1 : 0;
}

/** Prefixes of the same bunch. A blade has already folded into its root when its tier leaves the batch.
 * The spare 35 cm covers the shared eye's 20 cm resampling step. Never move surviving roots to fill gaps. */
export function grassBlades(form: Growth | undefined, detail: Detail, xr: boolean) {
  const roll = stream(form?.seed ?? 359), { put, index, done } = shape();
  const { near, middle, end } = grassRange(xr);
  const density = form?.density ?? 4, thin = xr ? 3 : 4;
  const clumps = density * 3, mid = density * (xr ? 10 : 12);
  const count = detail === 0 ? thin : detail === 1 ? mid : clumps * (xr ? 8 : 10);
  const spread = (form?.spread ?? 100) / 100, high = (form?.height ?? 100) / 100;
  const lean = (form?.lean ?? 0) / 100;
  const hue = T.MathUtils.degToRad(form?.hue ?? 0), cosine = Math.cos(hue), sine = Math.sin(hue);
  const bunches = Array.from({length: clumps}, (_, j) => {
    // Interleave inner and outer tufts so even the lightest prefix spans the patch.
    const a = j * 2.4 + roll() * .55, r = .57 * Math.sqrt(((j % 3) + roll()) / 3);
    return { x: Math.cos(a) * r, z: Math.sin(a) * r, h: .26 + .16 * roll(), turn: roll() * 6.28 };
  });
  const foot: number[] = [], blade: number[] = [], p = new T.Vector3(), n = new T.Vector3();
  let radiusSq = 0;
  for (let i = 0; i < count; i++) {
    const group = bunches[i % clumps], age = Math.floor(i / clumps);
    const a = group.turn + age * 2.4 + roll() * .55, dx = Math.cos(a), dz = Math.sin(a);
    const outward = .018 + roll() * .093;
    const x = spread * (group.x + dx * outward), z = spread * (group.z + dz * outward);
    // Retain some old bent stems even in the shorter headset prefix.
    const old = i === 2*clumps || i === 3*clumps+1;
    const length = group.h * (.74 + .36 * roll()), curl = Math.max(old ? .99 : 0, roll() ** 2);
    const arc = length * (.18 + .74 * curl), twist = roll() * 1.2 - .6;
    const width = (.015 + roll() * .009) * (i < mid ? 1.1 : 1);
    const straw = roll() < .15 && i >= thin, tone = .82 + .33 * roll();
    const c = new T.Color(.89 + roll() * .22, 1, .90 + roll() * .20);
    const limit = (i < thin ? end : i < mid ? middle : near) - .35;
    // The last stems stay up a little longer, even within one tuft.
    const order = roll(), start = limit * (.56 + order * .27), stop = limit * (.86 + order * .14);
    const steps = xr || i < mid ? 2 : 4;
    const rise = maxSlope * Math.hypot(x,z);
    // The shared wind shader gives a slower sway to stems with |flutter| < .99.
    // Match the phase across a tall tuft, but let its shortest leaves bend less.
    const flutter = group.h > .34 ? -.5 : -1;
    const reach = (.11 + .08 * T.MathUtils.smoothstep(length,.26,.40)) * high * (1-.55*curl);
    for (let k = 0; k <= steps; k++) {
      const t = k / steps, bend = arc * t * (.18 + .82 * t);
      // Old blades arch down in their last quarter. Keep a fine, finite tip across both edges.
      const y = high * (length * (t - .73 * curl * t ** 4) - .065 * (1 - t));
      const w = spread * width * (1 - .92 * t ** 2.7), turn = a + t * twist;
      for (const side of [-1, 1]) {
        const u = -Math.sin(turn) * w * side, v = Math.cos(turn) * w * side;
        p.set(x + spread * dx * bend + u + lean * Math.max(0,y), y, z + spread * dz * bend + v);
        // Bound the hill offset and the widest ribbon. ViewInstances adds wind separately.
        const farX = p.x + 1.25*u, farZ = p.z + 1.25*v;
        radiusSq = Math.max(radiusSq, Math.max(farX*farX+farZ*farZ,p.x*p.x+p.z*p.z)+(Math.abs(y)+rise)**2);
        n.set(-dx * .24 - dz * side * .12, 1, -dz * .24 + dx * side * .12).normalize();
        const at = put(p, n, c, tone * (.35 + .51*t + .48*t*t + side*.045), u, v,
          y > 0 ? reach*t*t : 0, flutter);
        foot.push(x, z, start, stop);
        blade.push(t, straw ? 1 : 0, cosine, sine);
        if (k && side === 1) index.push(at-3, at-2, at, at-3, at, at-1);
      }
    }
  }
  const g = done();
  g.setAttribute("grassFoot", new T.Float32BufferAttribute(foot, 4));
  g.setAttribute("grassBlade", new T.Float32BufferAttribute(blade, 4));
  g.boundingSphere = new T.Sphere(new T.Vector3(), Math.sqrt(radiusSq));
  return g;
}

type Root = { kind: string; matrix: T.Matrix4; form?: Growth };
/** The field is tied to planted ground, never to the eye. R is cover, GB height premultiplied
 * by R (so a filtered edge has the right height even at a cave mouth), A the shade at the foot. */
export class GrassField {
  readonly data: Uint8Array;
  readonly side: number;
  constructor(readonly width: number) {
    this.side = Math.min(1024, Math.ceil(width * 3));
    this.data = new Uint8Array(this.side ** 2 * 4);
  }
  stamp(root: Root) {
    const {data, side, width} = this, m = root.matrix.elements;
    const scale = side / width, u = m[12] * scale + side / 2 - .5, v = m[14] * scale + side / 2 - .5;
    // Give the filter a shoulder even on a half-size lawn. Accumulate contact
    // from all roots, but retain the height of the strongest contributor.
    const r = Math.max(2.25, .9 * m[5] * (root.form?.spread ?? 100) / 100 * scale);
    const height = Math.max(0, m[13] + 128) * 127 / 255;
    for (let j = Math.max(0, Math.ceil(v-r)); j <= Math.min(side-1, v+r); j++) {
      for (let i = Math.max(0, Math.ceil(u-r)); i <= Math.min(side-1, u+r); i++) {
        const d = ((u-i)**2 + (v-j)**2) / (r*r), at = 4 * (i + side*j);
        const gain = Math.round((1-d) * 255);
        if (gain <= 0) continue;
        data[at+3] = Math.min(255, data[at+3] + Math.round(gain * (1-d)));
        if (gain <= data[at]) continue;
        const y = Math.round(height * gain);
        data[at] = gain;
        data[at+1] = y >> 8;
        data[at+2] = y & 255;
      }
    }
    return (2*r+1)**2;
  }
  // Approximate the lie of a meadow from neighbouring root heights. No extra soil probes during a stroke.
  private rise(i: number, j: number, y: number) {
    if (i < 0 || j < 0 || i >= this.side || j >= this.side) return 0;
    const k = 4 * (i + this.side*j), d = this.data;
    if (d[k] < 32) return 0;
    const h = (256 * d[k+1] + d[k+2]) * 255 / (127 * d[k]) - 128 - y;
    return Math.abs(h) > 1.4 ? 0 : h;
  }
  slope(m: number[], out: T.Color) {
    const scale = this.side / this.width, step = Math.max(1, Math.round(.85 * scale));
    const i = Math.floor(m[12] * scale + this.side / 2), j = Math.floor(m[14] * scale + this.side / 2);
    out.r = (this.rise(i+step,j,m[13]) - this.rise(i-step,j,m[13])) * scale / (2*step);
    out.g = (this.rise(i,j+step,m[13]) - this.rise(i,j-step,m[13])) * scale / (2*step);
    const d2 = out.r*out.r+out.g*out.g;
    if (d2>maxSlope*maxSlope) {
      const gain = maxSlope/Math.sqrt(d2);
      out.r *= gain;
      out.g *= gain;
    }
  }
}

// Two swathes of fine strokes from the terrain's existing mipmapped noise.
// Stretch in different directions, bend with the broader patches, and let
// the mip filter bring both back to their mean in the distance.
const stubble = `
  vec2 sod = vGrassLand.xz;
  vec2 sodX = dFdx(sod), sodY = dFdy(sod);
  float grassGrain = 0.;
  float grainFade = 1.-smoothstep(.015,.36,max(dot(sodX,sodX),dot(sodY,sodY)));
  if (grassMix > .0 && grainFade > .0) {
    vec2 swirl = textureGrad(coatNoise,sod*.21,sodX*.21,sodY*.21).rg - .5;
    mat2 bladesA = mat2(.13,.41,-.06,.83), bladesB = mat2(.71,-.08,.42,.15);
    grassGrain = textureGrad(coatNoise,bladesA*sod+.065*swirl,bladesA*sodX,bladesA*sodY).g
               + textureGrad(coatNoise,bladesB*sod-.085*swirl,bladesB*sodX,bladesB*sodY).g - 1.;
    grassGrain *= grainFade;
  }
`;

const land = (grain:boolean) => `
  vec4 tuft = texture2D(grassMap, vGrassLand.xz / grassWidth + .5);
  float grassY = dot(tuft.gb,vec2(256.,1.)) * (255./127.) / max(.001,tuft.r) - 128.;
  grassMix = smoothstep(.01,.55,tuft.r) * smoothstep(.33,.75,vGrassLand.w)
    * (1.-smoothstep(.4,1.1,abs(grassY-vGrassLand.y)));
  ${grain ? stubble : "float grassGrain = 0.;"}
  // Keep the soil and rock showing through. In dense grass the gaps have
  // the colour of a bed of small leaves, with a little shade at the roots.
  float living = smoothstep(-.04,.045,diffuseColor.g-diffuseColor.r);
  vec3 bedding = mix(diffuseColor.rgb,grassSoil, .30+.60*living);
  diffuseColor.rgb = mix(diffuseColor.rgb,bedding * (.98-.13*tuft.a+.64*grassGrain),grassMix);
`;

// A low sun projects the shadow map's 9 cm texels across much of a
// tussock. Average light arriving at successive heights through the canopy.
// The sun camera's vertical axis is world up projected onto its image plane.
// Use only the existing shadow sampler, and leave the shared shadow code alone.
function meadowLight(source:string, coverage:string) {
  const attenuate="directLight.color *= sunHere;";
  const tap=(metres:number)=>`getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize,
      directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias,
      directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] + vec4(0.,${metres/(2*shadowReach)},0.,0.) )`;
  return source.replace(attenuate, `
    {
      float low = 1.-smoothstep(.24,.52,dot(viewMatrix[1].xyz,directLight.direction));
      if (low * ${coverage} > .0 && sunHere < 1. && receiveShadow) {
        float canopy = .14*sunHere + .23*${tap(.09)} + .25*${tap(.19)}
                     + .22*${tap(.31)} + .16*${tap(.46)};
        sunHere = mix(sunHere, canopy, low * ${coverage});
      }
    }
    ${attenuate}`);
}

// Light scattered by the sky still reaches the leaves under the lip of
// a hill. Let it supply part of the missing forward light at grazing angles.
// Limit it by both available skylight and the occluded sun. Keep wood shade.
const grassThrough = (amount:string) => `
    {
      // Diffuse transmission follows the bearing of the sun even when
      // looking down into a tuft. Looking straight down still gets none.
      vec3 upGrass = viewMatrix[1].xyz;
      vec3 bearing = upGrass * dot(geometryViewDir,upGrass) - geometryViewDir;
      float forwardSun = dot(bearing,directLight.direction) * inversesqrt(max(.32,dot(bearing,bearing)));
      float toward = smoothstep(.16,.82,mix(dot(-geometryViewDir,directLight.direction),forwardSun,.56));
      float through = (${amount}) * toward*toward;
      vec3 grassLight = directLight.color;
      #if ( NUM_HEMI_LIGHTS > 0 ) && defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
        float grazing = 1.-smoothstep(.24,.52,dot(upGrass,directLight.direction));
        if (sunHere < 1. && grazing > 0. && through > 0.) {
          vec3 sky = getHemisphereLightIrradiance(hemisphereLights[0],geometryNormal);
          // Use the incident colour, even in a fully occluded texel. Only
          // the transmitted lobe borrows sky light. Diffuse stays in shade.
          vec3 missing = directionalLight.color * (1.-sunHere);
          grassLight += .9*grazing*min(missing,sky*2.2);
        }
      #endif
      reflectedLight.directDiffuse += grassLight * diffuseColor.rgb * vec3(2.95,2.34,1.24)
        * (woodLeaf * through * RECIPROCAL_PI);
    }`;

function lightField(source:string) {
  const sun = source.indexOf("getDirectionalLightInfo(");
  if (sun < 0) return source; // Plain construction grid.
  const end = source.indexOf(";",source.indexOf("RE_Direct(",sun)) + 1;
  return meadowLight(source.slice(0,end) + "\n    if (grassMix > 0.)" + grassThrough(".58 * grassMix") + source.slice(end),"grassMix");
}

function toneAt(a: number, b: number) {
  const h = Math.imul(a,73856093) ^ Math.imul(b,19349663);
  return (Math.imul(h ^ (h>>>16), 0x45d9f3b) >>> 0) / 4294967296;
}

// A few metres of coherent variation, sampled once per instance on upload.
function meadowTone(x: number, z: number) {
  const i = Math.floor(x), j = Math.floor(z);
  const u = T.MathUtils.smoothstep(x-i,0,1), v = T.MathUtils.smoothstep(z-j,0,1);
  return T.MathUtils.lerp(T.MathUtils.lerp(toneAt(i,j),toneAt(i+1,j),u),
    T.MathUtils.lerp(toneAt(i,j+1),toneAt(i+1,j+1),u),v);
}

export class Grass {
  private readonly grounds: T.Material[] = [];
  private readonly uniforms = {
    grassMap: {value: null as T.DataTexture | null}, grassWidth: {value: 1},
    grassTint: {value: new T.Color()}, grassSoil: {value: new T.Color()},
    grassDry: {value: 0},
  };
  private field?: GrassField;
  private work?: Generator<void, GrassField>;
  get pending() { return !!this.work; }
  private readonly packed = new T.Color();
  private blades?: T.MeshLambertMaterial;
  constructor(private readonly prepare: (shader: T.WebGLProgramParametersWithUniforms) => void) {}
  private readonly distances = {value: new T.Vector2()};
  xr = false;
  on = grassByDefault;

  paint(p: Paint) {
    const cover = this.uniforms.grassTint.value, [r,g,b] = p.grass;
    if (p.finishes?.grass?.color !== undefined) cover.setHex(p.finishes.grass.color);
    else {
      cover.setRGB(r/1000,g/1000,b/1000);
      if (p.geology) cover.lerp(new T.Color(mineralColors[p.geology.cover]),.34);
      if (cover.g > Math.max(cover.r,cover.b)) {
        cover.r *= .78;
        cover.b *= 1.08;
      }
    }
    const day = p.season ?? 0;
    const autumn = Math.max(0, 1 - Math.abs(day-288)/52);
    this.uniforms.grassDry.value = autumn;
    cover.r *= 1 + .38*autumn;
    cover.g *= 1 - .12*autumn;
    cover.b *= 1 - .19*autumn;
    for (const k of ["r","g","b"] as const) cover[k] = T.MathUtils.clamp(cover[k], .025, 1);
    const soil = this.uniforms.grassSoil.value.copy(cover);
    // The ground and the plant need the same hue rotation, including
    // colours near the edge of the gamut.
    const hue = p.garden?.grass?.hue;
    if (hue) {
      const tint = new T.Vector3(cover.r,cover.g,cover.b)
        .applyAxisAngle(new T.Vector3(1,1,1).normalize(),T.MathUtils.degToRad(hue)).clampScalar(.01,1);
      soil.setRGB(tint.x,tint.y,tint.z);
    }
  }
  /** Attach only to the three terrain materials. While off, preserve their original programs. */
  ground(...materials: T.Material[]) {
    for (const m of materials) {
      this.grounds.push(m);
      const prepare = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey();
      m.customProgramCacheKey = () => key + (this.field || this.work ? "-grass" : "");
      m.onBeforeCompile = (shader, renderer) => {
        prepare(shader, renderer);
        if (!this.field && !this.work) return;
        const {grassMap,grassWidth,grassSoil} = this.uniforms;
        Object.assign(shader.uniforms, {grassMap,grassWidth,grassSoil});
        const varying = "varying vec4 vGrassLand;\n";
        shader.vertexShader = varying + shader.vertexShader.replace("#include <begin_vertex>",
          "#include <begin_vertex>\nvGrassLand=vec4(position,normal.y);");
        const roots=!!shader.uniforms.groundSheet;
        const under=land(!!shader.uniforms.coatNoise);
        const surface=lightField(shader.fragmentShader);
        shader.fragmentShader = varying + "uniform sampler2D grassMap; uniform float grassWidth; uniform vec3 grassSoil; float grassMix=0.;\n" +
          (roots ? surface.replace("/*groundRoots*/",under+`
            if(groundNear && grassMix>0. && highBed.rule.y>0.){
              coverBeds(grassMix);
              addBed(3.,grassMix,1.,bedding);
            }`) : surface.replace("#include <alphamap_fragment>",under+"\n#include <alphamap_fragment>"));
      };
    }
  }
  private *build(roots: readonly Root[], width: number) {
    const field = new GrassField(width);
    // A hand-scaled patch can cover thousands of texels. Bound the work
    // between clock checks by both the root count and its footprint.
    let texels = 0;
    for (let i=0; i<roots.length; i++) {
      if (roots[i].kind==="grass") texels += field.stamp(roots[i]);
      if (texels >= 4096 || i%64===63) { texels = 0; yield; }
    }
    return field;
  }
  refresh(roots: readonly Root[], width: number) {
    const active = !!(this.field || this.work);
    this.work = this.on && roots.length && this.grounds.length ? this.build(roots,width) : undefined;
    // Compile the ground once, even while filling the first map. A null sampler reads zero cover.
    if (active !== !!this.work) for (const m of this.grounds) m.needsUpdate = true;
    if (!this.work || width !== this.field?.width) this.install();
  }
  advance() {
    if (!this.work) return false;
    const start = performance.now();
    do {
      const step = this.work.next();
      if (step.done) {
        this.install(step.value);
        this.work = undefined;
        return true;
      }
    } while (performance.now()-start < .75);
    return false;
  }
  private install(field?: GrassField) {
    this.field = field;
    const map = this.uniforms.grassMap;
    if (field && map.value?.image.width === field.side) {
      map.value.image.data = field.data;
      map.value.needsUpdate = true;
      return;
    }
    map.value?.dispose();
    map.value = null;
    if (!field) return;
    const t = new T.DataTexture(field.data, field.side, field.side);
    t.minFilter = t.magFilter = T.LinearFilter;
    t.needsUpdate = true;
    map.value = t;
    this.uniforms.grassWidth.value = field.width;
  }
  /** Visibility swaps instance colour along with the transform. Use its two spare channels for slope. */
  parameters(root: Root, tone: number) {
    const m = root.matrix.elements;
    const patch = meadowTone(m[12]*.39,m[14]*.39);
    this.packed.setRGB(0,0,.96 + .34*(patch-.5) + .5*(tone-.96));
    this.field?.slope(m, this.packed);
    return this.packed;
  }
  material(base: T.MeshLambertMaterial) {
    const {near,middle} = grassRange(this.xr);
    this.distances.value.set(near,middle);
    if (this.blades) return this.blades;
    const mat = this.blades = base.clone();
    mat.flatShading = false;
    mat.customProgramCacheKey = () => "forge-grass-blades";
    mat.onBeforeCompile = shader => {
      this.prepare(shader);
      shader.uniforms.grassTint = this.uniforms.grassTint;
      shader.uniforms.grassRange = this.distances;
      shader.uniforms.grassDry = this.uniforms.grassDry;
      const height = "varying float vGrassLight;\n";
      shader.vertexShader = height + "attribute vec4 grassFoot; attribute vec4 grassBlade; uniform float grassDry; uniform vec3 grassTint; uniform vec2 grassRange;\n" +
        shader.vertexShader.replace("#include <color_vertex>", `
          float rangeM = distance(instanceMatrix[3].xyz,forgeEye);
          float detail = 1.-.84*smoothstep(1.4,grassRange.y,rangeM);
          vGrassLight = mix(.58,.12+.88*smoothstep(.03,.91,grassBlade.x),detail);
          float straw = grassDry * grassBlade.y * smoothstep(1.02,1.11,instanceColor.b);
          // Rotate the actual plant colour about the grey axis.
          vec3 grey = vec3(dot(grassTint,vec3(1./3.)));
          vec3 leafTint = grey + grassBlade.z*(grassTint-grey)
            + grassBlade.w*.57735*(grassTint.brg-grassTint.gbr);
          vec3 tint = mix(clamp(leafTint,.01,1.),vec3(.54,.46,.275),straw);
          vColor = vec4(mix(vec3(.85),color * instanceColor.b,detail) * tint,1.);
          mat2 yaw = mat2(instanceMatrix[0].xz,instanceMatrix[2].xz) / instanceMatrix[1].y;
          vec2 slope = instanceColor.rg * yaw;
        `).replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
          objectNormal.xz -= slope * .84;
        `).replace("#include <project_vertex>", `
          float keep = 1.-smoothstep(grassFoot.z,grassFoot.w,rangeM);
          vec2 broaden = smoothstep(.55*grassRange,grassRange,vec2(rangeM));
          float rise = keep*(2.-keep);
          transformed.xz = mix(grassFoot.xy,transformed.xz-uv,rise) + uv*keep*(1.+dot(broaden,vec2(.45,.8)));
          transformed.y = mix(-.045,transformed.y,rise) + dot(grassFoot.xy,slope);
          #include <project_vertex>`);
      // Both sides share the hill's diffuse normal.
      shader.fragmentShader = height + meadowLight(shader.fragmentShader.replace(leafThrough,grassThrough("vGrassLight")),"1.")
        .replace("irradiance *= min(skyHere, woodSky);","irradiance *= max(.34,min(skyHere,woodSky));")
        .replace("#include <normal_fragment_begin>",
        "#include <normal_fragment_begin>\nnormal *= faceDirection;");
    };
    return mat;
  }
}
