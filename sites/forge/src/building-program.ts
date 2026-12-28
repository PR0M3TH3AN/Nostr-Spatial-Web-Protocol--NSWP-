import * as T from "three";
import { carries } from "./light-programs.js";
import {surfaceTile} from "./finishes.js";
import {weatherTile} from "./weathering.js";

// Wall grain and brush patterns have identical storage, repeat and mip rules.
// Two slices preserve their independent filtering while sharing a texture unit.
let pair:T.DataArrayTexture|undefined;
export function buildingTiles(){
  if(pair)return pair;
  const {width,height,data}=surfaceTile().image;
  const second=weatherTile().image.data;
  if(!data||!second||second.length!==data.length)throw Error("Missing building texture data.");
  const bytes=new Uint8Array(2*data.length);
  bytes.set(data);
  bytes.set(second,data.length);
  pair=new T.DataArrayTexture(bytes,width,height,2);
  pair.wrapS=pair.wrapT=T.RepeatWrapping;
  pair.magFilter=T.LinearFilter;
  pair.minFilter=T.LinearMipmapLinearFilter;
  pair.generateMipmaps=pair.needsUpdate=true;
  return pair;
}

// The low nibble carries the existing finish (0–15). A spare bit marks
// the underside of a flight, including its landing and sloping stringers.
// This is a render lane only, populated before any skin overrides.
export const flightBit=16;
export function buildingProgram(material:T.Material){
  const compile=material.onBeforeCompile;
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer);
    if(shader.vertexShader.includes("attribute vec2 planCenter;")){
      const varying="varying float flightCeiling;\n";
      const rooms=carries(shader,"rooms");
      shader.vertexShader=(rooms?varying:"")+shader.vertexShader.replace("surfaceKind=finishKind;",`
        float flight=step(${flightBit}.,finishKind);
        ${rooms ? "flightCeiling=flight*step(normal.y,-.99);" : ""}
        surfaceKind=finishKind-${flightBit}.*flight;`);
      // Use the cap's downward normal and full indoor coverage in the
      // shared room receiver. The adjacent stair solids are not occluders
      // of their own underside. Keep real lamp and sunlight visibility.
      if(rooms)shader.fragmentShader=varying+shader.fragmentShader.replace("vec3 fgRoomDye=",`
        if(flightCeiling>.5 && (fgRoomOn||fgRoomIndirect)){
          fgRoomN=vec3(0.,-1.,0.);
          roomInside=1.;
          openness=1.;
        }
        vec3 fgRoomDye=`);
    }
    shader.uniforms.buildingTiles={value:buildingTiles()};
    shader.fragmentShader=shader.fragmentShader
      .replace("uniform sampler2D forgeTile;","uniform highp sampler2DArray buildingTiles;")
      .replace("uniform sampler2D coatTile,coatNoise;","uniform sampler2D coatTile;")
      .replaceAll(/texture2D\(forgeTile,([^)]*)\)/g,"texture(buildingTiles,vec3($1,0.))")
      .replaceAll(/texture2D\(coatNoise,([^)]*)\)/g,"texture(buildingTiles,vec3($1,1.))")
      .replaceAll(/textureGrad\(coatNoise,([^,]*),/g,"textureGrad(buildingTiles,vec3($1,1.),");
  };
}
