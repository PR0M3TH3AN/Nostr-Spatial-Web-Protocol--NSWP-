import { forgeLighting } from "./light-lod.js";
import { inWood } from "./wood-shade.js";

/** How much of a leaf this is, by its colour: wood is more red than green. */
export const leafOf = (colour: string) => `smoothstep(.02, .2, (${colour}.g - ${colour}.r) / max(${colour}.g, .001))`;
const leafShare = leafOf("diffuseColor");
/** How far a leaf looks to the sky, turned halfway up from where it does by its own direction. */
export const turnedUp = (facing: string) => `sqrt( clamp( .5 + .5 * ${facing}, 0., 1. ) )`;
/**
 * Sunlight that comes through a leaf. A leaf between the eye and the sun is brighter and yellower than one the sun is
 * behind us for. Wood lets nothing through, and it is told by its colour: more red than green. The sun's shadow has already
 * dimmed `directLight`, so only leaves the sun reaches light up. That shadow ends 47 metres away, and in a headset it starts off, so
 * a leaf inside a wood gets nothing by `woodLeaf` too: with all of them alight one can't tell that any is.
 */
export const leafThrough = `
    {
      float leaf = ${leafShare};
      float behind = saturate(.25 - .75 * dot(geometryNormal, directLight.direction));
      float toward = pow4(saturate(dot(-geometryViewDir, directLight.direction)));
      reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vec3(1.5, 1.4, .45) * (leaf * woodLeaf * (.12 * behind + (.35 + .65 * behind) * 2.1 * toward) * RECIPROCAL_PI);
    }`;
/**
 * The sky's light on leaves and needles. They are flat and lie every way, so by their own direction a crown breaks up into dark
 * and bright streaks. They take it as if turned halfway up instead: half the angle to the light, so one that faces down gets as much as
 * a wall does. It is still darker below than on top. Wood keeps its own.
 */
export const leafSky = `{
				HemisphereLight above = hemisphereLights[ i ];
				float facing = dot( geometryNormal, above.direction );
				facing = mix( facing, ${turnedUp("facing")}, ${leafShare} );
				irradiance += mix( above.groundColor, above.skyColor, .5 + .5 * facing );
			}`;
const ownSky = "irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );";
/** The light of grass, which stands up: the Forge's own, with the sun's part also through leaves. */
export const bladeLighting = (() => {
  const light = inWood(forgeLighting), from = light.indexOf("getDirectionalLightInfo("), at = light.indexOf(";", light.indexOf("RE_Direct(", from)) + 1;
  return light.slice(0, at) + leafThrough + light.slice(at);
})();
/** The light every other plant is drawn with: the same, with the sky's part softer on leaves. */
export const leafLighting = (() => {
  if (bladeLighting.split(ownSky).length !== 2) throw Error("The light shader has changed.");
  return bladeLighting.replace(ownSky, leafSky);
})();
