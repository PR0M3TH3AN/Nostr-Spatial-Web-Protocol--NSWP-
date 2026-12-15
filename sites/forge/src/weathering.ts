import * as T from "three";
import { cliffAngle, type Paint } from "./catalog.js";

// One shared, mipmapped data tile for turf, grit and bedding. Built on first
// use. Filtering wraps even at negative coordinates and across chunk edges.
let tile: T.DataTexture | undefined;
export function weatherTile() {
  if (tile) return tile;
  const n = 128;
  const bytes = new Uint8Array(n * n * 4);
  let state = 7329;
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  const values = Float32Array.from({ length: n * n }, random);
  const fade = (x: number) => x * x * (3 - 2 * x);
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  function noise(x: number, y: number, period: number) {
    const i = Math.floor(x),
      j = Math.floor(y);
    const a = fade(x - i),
      b = fade(y - j),
      mask = period - 1;
    const v = (u: number, w: number) => values[(u & mask) + n * (w & mask)]!;
    return mix(mix(v(i, j), v(i + 1, j), a), mix(v(i, j + 1), v(i + 1, j + 1), a), b);
  }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = i / n,
        y = j / n,
        p = (j * n + i) * 4;
      const patch = noise(4 * x, 4 * y, 4),
        mottling = noise(16 * x, 16 * y, 16);
      const grain = noise(64 * x, 64 * y, 64);
      const bed = 6 * y + 0.85 * patch + 0.23 * mottling + 0.09 * grain;
      const split = bed - Math.floor(bed);
      bytes[p] = Math.round(255 * (0.52 * patch + 0.32 * mottling + 0.16 * grain));
      bytes[p + 1] = Math.round(255 * (0.46 * grain + 0.32 * random() + 0.22 * mottling));
      bytes[p + 2] = Math.round(255 * (0.34 * patch + 0.36 * grain + 0.3 * split));
      bytes[p + 3] = split < 0.08 ? 57 : split < 0.16 ? 233 : Math.round(108 + 82 * mottling);
    }
  tile = new T.DataTexture(bytes, n, n);
  tile.wrapS = tile.wrapT = T.RepeatWrapping;
  tile.generateMipmaps = true;
  tile.minFilter = T.LinearMipmapLinearFilter;
  tile.magFilter = T.LinearFilter;
  tile.needsUpdate = true;
  return tile;
}

// Use the same layer math in Natural and on exposed patches of a blockout.
// All coordinates are in recipe metres, even while the tabletop moves.
// Three lookups, no extra geometry or per-frame CPU work.
export function weathered<TMaterial extends T.Material>(mat: TMaterial, grid = false) {
  const grass = new T.Color(),
    rock = new T.Color(),
    soil = new T.Color();
  const limits = new T.Vector2(), bedding = { value: 0.65 };
  const prepare = mat.onBeforeCompile.bind(mat);
  mat.customProgramCacheKey = () => (grid ? "weather-grid-v1" : "weather-natural-v1");
  mat.onBeforeCompile = (shader, renderer) => {
    prepare(shader, renderer);
    Object.assign(shader.uniforms, {
      forgeGrass: { value: grass },
      forgeRock: { value: rock },
      forgeSoil: { value: soil },
      forgeSlopes: { value: limits },
      forgeBedding: bedding,
      forgeWeather: { value: weatherTile() },
    });
    const varyings = `varying vec4 vLand;
      varying float vUp;
    `;
    shader.vertexShader =
      "attribute float exposureMask;\n" +
      varyings +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vLand = vec4(position, exposureMask);
        vUp = normal.y;`,
      );
    // Append after the existing grid lines. The measured ground remains
    // untouched wherever the artist has not painted.
    shader.fragmentShader =
      varyings +
      `
      uniform vec3 forgeGrass, forgeRock, forgeSoil;
      uniform vec2 forgeSlopes;
      uniform float forgeBedding;
      uniform sampler2D forgeWeather;
    ` +
      shader.fragmentShader.replace(
        "#include <alphamap_fragment>",
        `
      vec3 p=vLand.xyz;
      vec4 turf=texture2D(forgeWeather,p.xz*0.217);
      // Cross the two vertical projections so no cliff faces down a streak.
      vec2 side=vec2(dot(p.xz,vec2(.218,.147)),dot(p.xz,vec2(-.167,.265)));
      float level=p.y*.318+dot(p.xz,vec2(.021,-.018));
      vec4 seam=texture2D(forgeWeather,vec2(side.y,level*.72));
      vec4 bed=texture2D(forgeWeather,vec2(side.x,level+.12*seam.r));
      float fleck=(turf.r-.5)*.40+(bed.r-.5)*.27+(turf.g-.5)*.15+(seam.r-.5)*.23;
      float exposure=clamp(vLand.w*(1.+fleck),0.,1.);
      float slope=1.-smoothstep(forgeSlopes.x,forgeSlopes.y,vUp+fleck);
      float worn=max(smoothstep(.04,.50,exposure),smoothstep(.0,.75,slope));
      float stone=max(slope,smoothstep(.48,.95,exposure+.13*slope));
      vec3 cover=forgeGrass*(.57+.48*turf.r+.4*turf.g);
      vec3 earth=forgeSoil*(.44+.65*turf.g+.38*bed.r);
      float cracks=mix(seam.a,bed.a,smoothstep(.13,.78,seam.r));
      float layered=.06+.51*bed.b+.45*seam.r+.52*cracks+.32*seam.g+.1*turf.g;
      float fractured=.36+.70*bed.g+.56*seam.g-.37*abs(bed.r-seam.r)+.13*turf.r;
      vec3 strata=forgeRock*mix(fractured,layered,forgeBedding);
      vec3 groundColor=mix(mix(cover,earth,worn),strata,stone)*(1.-.19*exposure);
      diffuseColor.rgb=${grid ? "mix(diffuseColor.rgb,groundColor,smoothstep(0.,.26,vLand.w))" : "groundColor"};
      #include <alphamap_fragment>`,
      );
  };
  return Object.assign(mat, {
    paint(p: Paint) {
      const tint = (c: T.Color, rgb: number[]) => c.setRGB(rgb[0]! / 1000, rgb[1]! / 1000, rgb[2]! / 1000);
      tint(grass, p.grass);
      tint(rock, p.rock);
      if (p.soil) tint(soil, p.soil);
      else soil.setRGB(rock.r * 0.64, rock.g * 0.44, rock.b * 0.3);
      bedding.value = (p.bedding ?? 65) / 100;
      const a = cliffAngle(p);
      limits.set(Math.cos(((a + 12) * Math.PI) / 180), Math.cos(((a - 12) * Math.PI) / 180));
    },
  });
}

export function groundMaterial() {
  return weathered(new T.MeshLambertMaterial());
}
