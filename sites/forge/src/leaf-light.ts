import { forgeLighting } from "./light-lod.js";
import { inWood } from "./wood-shade.js";

/**
 * Sunlight that comes through a leaf. A leaf between the eye and the sun is brighter and yellower than one the sun is
 * behind us for. Wood lets nothing through, and it is told by its colour: more red than green. The sun's shadow has already
 * dimmed `directLight`, so only leaves the sun reaches light up. That shadow ends 47 metres away, and in a headset it starts off, so
 * a leaf inside a wood gets nothing by `woodLeaf` too: with all of them alight one can't tell that any is.
 */
export const leafThrough = `
    {
      float leaf = smoothstep(.02, .2, (diffuseColor.g - diffuseColor.r) / max(diffuseColor.g, .001));
      float behind = saturate(.25 - .75 * dot(geometryNormal, directLight.direction));
      float toward = pow4(saturate(dot(-geometryViewDir, directLight.direction)));
      reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vec3(1.5, 1.4, .45) * (leaf * woodLeaf * (.12 * behind + (.35 + .65 * behind) * 2.1 * toward) * RECIPROCAL_PI);
    }`;
/** The light every plant is drawn with: the Forge's own, with the sun's part also through leaves. */
export const leafLighting = (() => {
  const light = inWood(forgeLighting), from = light.indexOf("getDirectionalLightInfo("), at = light.indexOf(";", light.indexOf("RE_Direct(", from)) + 1;
  return light.slice(0, at) + leafThrough + light.slice(at);
})();
