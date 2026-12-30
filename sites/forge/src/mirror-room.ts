// The plane is drawn in Forge metres before the scene. Read the same incident
// light as a wall, never the image of the wall on the visitor's screen.
import * as T from "three";
import type {Blockout} from "./blockout.js";
import {placeVertex} from "./place-light.js";
import {roomLightPars} from "./room-light.js";
import {roomRadiancePars} from "./room-radiance.js";
import {skinPars,skinVertex} from "./skin-draw.js";

type Way="finished"|"live";
export type Receiver="wall"|"slab"|"piece";

export class MirrorRoom {
  readonly points={value:new T.Matrix4()};
  readonly colors={value:new T.Matrix4()};
  prepare(b:Blockout,model:T.Group):Way{
    if(b.coatings.shade.rooms.uniforms.fgPlaceOn.value)return "finished";
    // Columns in the same order as the four actual point lights. Undo
    // the table's scale and include Lambert's 1/pi once per lamp.
    const scale=model.scale.x,p=this.points.value.elements,c=this.colors.value.elements;
    p.fill(0);
    b.roomLamps.forEach((lamp,i)=>{
      if(!lamp.visible||!lamp.intensity)return;
      lamp.position.toArray(p,4*i);
      p[4*i+3]=lamp.intensity/(Math.PI*scale*scale);
      lamp.color.toArray(c,4*i);
      c[4*i+3]=lamp.distance/scale;
    });
    return "live";
  }
  bind(b:Blockout,model:T.Group){
    return {...b.coatings.shade.rooms.uniforms,...b.skins.uniforms,
      roomShade:{value:b.coatings.shade.amount},mirrorGlow:{value:new T.Color()},
      waterRoom:b.water.lamps.uniforms.waterRoom,waterRoof:b.water.lamps.uniforms.waterRoof,
      mirrorPoints:this.points,mirrorColors:this.colors,mirrorModel:{value:model.matrixWorld}};
  }
}

// The plane and the air fallback use the very same row and side selection
// as placeWalls. The lamp's part alone flickers and takes moving shadows.
const finished=`
  fgPlaceHere(mirrorAt,N);
  fgPlaceRead(mirrorAt,N);
  if(fgPlaceHit&&fgPlaceK<8){
    vec4 lamp=fgPlaceLamp(fgPlaceRoom);
    float now=lamp.w;
    ivec2 list=ivec2(fgPlaceMoves(fgPlaceRoom));
    if(list.y>0&&fgPlacePart>.004)now*=fgPlaceMoving(lamp.xyz,mirrorAt,list);
    vec3 direct=mirrorInk*fgPlaceLight*mix(1.,now,fgPlacePart);
    fgRoomFill(c,direct,mirrorInk,mirrorAt,N,1.,1.);
    c+=direct;
  }`;

const live=`
  if(mirrorAt.y<=waterRoof.y+.01&&all(greaterThanEqual(mirrorAt.xz,waterRoom.xy-.01))&&all(lessThanEqual(mirrorAt.xz,waterRoom.zw+.01))){
    vec3 direct=vec3(0.);
    for(int i=0;i<4;i++){
      vec4 bulb=mirrorPoints[i],tint=mirrorColors[i];
      vec3 to=bulb.xyz-mirrorAt;
      float d2=max(dot(to,to),.00001),nl=dot(N,to)*inversesqrt(d2);
      if(bulb.w<=0.||nl<=0.||d2>=tint.w*tint.w)continue;
      float seen=1.;
      if(fgRoomOn){
        vec3 receiver=(mirrorModel*vec4(mirrorAt,1.)).xyz;
        vec3 source=(mirrorModel*vec4(bulb.xyz,1.)).xyz;
        seen=mix(1.,fgRoomLamp(mirrorAt,receiver,source,N),fgRoomFade);
      }
      float reach=d2/(tint.w*tint.w),fall=1.-reach*reach;
      direct+=mirrorInk*tint.rgb*(bulb.w*nl*seen*fall*fall/max(.01,d2));
    }
    float sky=1.-roomShade.x;
    c*=mix(roomShade.z,1.,sky*sky);
    fgRoomFill(c,direct,mirrorInk,mirrorAt,N,1.,1.);
    c+=direct;
  }`;

const sharePiece=`
  #ifdef USE_INSTANCING
  fgSharePiece((modelMatrix*instanceMatrix[3]).xyz,place,n);
  #else
  fgSharePiece(vec3(1e9),place,n);
  #endif
`;
const vary="varying vec3 mirrorAt,mirrorN,mirrorInk,mirrorEmit;\n";
export function roomShader(way:Way,receiver:Receiver,finish:boolean,skins:boolean){
  const baked=way==="finished",box=receiver==="wall";
  const share=box?"fgSharePlane(place,n);":receiver==="piece"?sharePiece:"fgShareSlab(place,n);";
  return {
    vertexPars:vary+"uniform vec3 mirrorGlow;\n"+(finish?"attribute float finishKind;\n":"")+
      (skins?skinPars(box):"")+(baked?placeVertex:""),
    vertex:`
      mirrorAt=place;mirrorN=n;mirrorEmit=mirrorGlow;
      ${finish?`
      float surfaceKind=finishKind;
      ${skins?`vec3 coord=place,axis=abs(n),vColor=ink;
      ${skinVertex(box)}
      ink=vColor;`:""}
      if(abs(mod(abs(surfaceKind),8.)-2.)<.5)mirrorEmit+=ink*.85;`:""}
      mirrorInk=ink;
      ${baked?share:""}`,
    // fgRoomLamp converts view-space deltas back to the model. We hand it
    // world positions directly, so neither eye's reflection enters the lookup.
    fragmentPars:vary+"uniform vec3 roomShade;\n"+(baked?roomLightPars(way):
      "uniform mat4 mirrorPoints,mirrorColors,mirrorModel; uniform vec4 waterRoom; uniform vec2 waterRoof;\n"+
      roomLightPars(way).replaceAll("viewMatrix","mat4(1.)"))+roomRadiancePars(way,false),
    fragment:`vec3 N=normalize(mirrorN);
      ${baked?finished:live}
      c+=mirrorEmit;`,
  };
}
