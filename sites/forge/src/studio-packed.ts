import * as T from "three";

// Studio tiles put height, roughness and metalness in R/G/B. Preserve the
// standard material's two offset height reads (including the implicit mip
// selection). The center value need only be sampled once, even on a glaze
// authored in the editor. A normal map or independently transformed texture
// must still take Three's ordinary path.
function shared(m: T.MeshStandardMaterial) {
  return !!m.roughnessMap && m.roughnessMap === m.metalnessMap &&
    m.roughnessMap === m.bumpMap && !m.normalMap;
}

const bump = T.ShaderChunk.bumpmap_pars_fragment;
const normal = T.ShaderChunk.normal_fragment_maps;
const metal = T.ShaderChunk.metalnessmap_fragment;
const center = "texture2D( bumpMap, vBumpMapUv ).x";
const blue = "texture2D( metalnessMap, vMetalnessMapUv )";
const supported = bump.includes(center) && bump.includes("dHdxy_fwd()") &&
  normal.includes("dHdxy_fwd()") && metal.includes(blue);

export function studioPacked(m: T.MeshStandardMaterial) {
  if (!supported || !shared(m)) return;
  const old = m.onBeforeCompile;
  const key = m.customProgramCacheKey;
  const base = key === T.Material.prototype.customProgramCacheKey ? key.call(m) : undefined;
  m.customProgramCacheKey = () => (base ?? key.call(m)) + (shared(m) ? "/studio-packed" : "");
  m.onBeforeCompile = (shader, renderer) => {
    old.call(m, shader, renderer);
    const fs = shader.fragmentShader;
    if (!shared(m) || !["bumpmap_pars_fragment", "roughnessmap_fragment",
        "metalnessmap_fragment", "normal_fragment_maps"].every(id => fs.includes("#include <" + id + ">"))) return;
    shader.fragmentShader = fs
      .replace("#include <metalnessmap_fragment>", metal.replace(blue, "texelRoughness"))
      .replace("#include <bumpmap_pars_fragment>", bump.replace("dHdxy_fwd()", "dHdxy_fwd(float studioCenter)").replace(center, "studioCenter"))
      .replace("#include <normal_fragment_maps>", normal.replace("dHdxy_fwd()", "dHdxy_fwd(texelRoughness.r)"));
  };
}
