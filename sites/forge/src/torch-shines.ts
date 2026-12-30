// Words alone, in a file of their own: who only asks whether a flashlight shines doesn't bring its changes to three's shaders along.
/** For a shader: a flashlight shines, and its tile stands beside the sun's depth picture (flashlight-shader.ts). */
export const shining = "NUM_SPOT_LIGHTS > 0 && defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0 && defined( SHADOWMAP_TYPE_PCF )";
/**
 * What a program goes without while a flashlight shines. A wall at night, without the sun's depth picture, has sixteen others, and
 * the tile would be one too many. The mirror picture of the room somebody just left stays out: the new one then comes up by itself.
 */
export const beforeTorch = (part: string) => `
  #if !( ${shining} )
  ${part}
  #endif
`;
