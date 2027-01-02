// Draws a place with the light that was finished ahead of time (place-bake.ts, place-file.ts). Every lamp that hangs still is
// in it, with its shadows and what the walls throw back, wherever the visitor stands: there is no choice of nearest lamps
// here, no shadow that is drawn or fetched later, and nothing that depends on the eye. The page works out only what changes:
// a lamp that flickers, and the shadow of something that moves.
import * as T from "three";
import { quality } from "./quality-trials.js";
import type { Blockout } from "./blockout.js";
import type { Workshop } from "./fx.js";
import { bodyPitch, cubePitch, facadeReach, placeLow, placeCapacity, placeRooms, placeSpan } from "./place-bake.js";
import { type PlaceBook, type PlaceFile } from "./place-file.js";
import { roomStride, type RoomXYZ } from "./room-depth.js";
import { glintOpening, maxPlanes } from "./place-glint.js";
import { boxTracer } from "./room-share-bake.js";
import { eveningMood } from "./place-moods.js";
import { daylight } from "./solar.js";
import { without } from "./light-programs.js";
import { pixelWork } from "./pixel-work.js";

/** A colour of the picture as light: as `fgPlaceOpen` in the program. */
const placeOpen = (kept: number) => (2 ** (placeSpan * kept / 255) - 1) * placeLow;

/** Strong light is bent from here on, so that a wall beside a lamp keeps its colour. */
export const placeSoft = .62;
/** Rooms this near to each other, in metres, have a wall between them and no open air. */
const gap = .7;
/** So far in front of a wall's face it is asked where that face is. Sideways it is more than the 6 cm a door's leaf stands back in its wall. */
const before = `vec3(${facadeReach},.06,${facadeReach})`;
/** A light that comes late: so long the live lamps go down, and as long it comes up, ms. */
const turning = 700;
const wide = 256, slots = 256, bodies = 16, noSheet = 1e9;
/** The book's first line, for each room or body: min, max, cells, first, lamp, moves, body, half, beside. */
const tableWide = placeRooms;
// Each bank has two rows. Room IDs never change when another room is seen.
const banksEnd = (book: PlaceBook) => 2 * wide * Math.max(1, Math.ceil(book.rooms.length / placeRooms));
const roomCell = (kind: number, i: number) => 2 * wide * (i >> 4) + kind * tableWide + (i & 15);
const roomRow = `vec4 fgPlaceRow(int kind,int i){return texelFetch(fgPlaceBook,ivec2(kind*${tableWide}+(i&15),2*(i>>4)),0);}`;
// The second line holds pairs of texels, up to eight fixed lamps for each room.
const gleams = wide / (2 * placeRooms);

/** For each corner of what is drawn: the wall's part of the picture, the piece of furniture, or else the air it is in. */
export const placeVertex = `
uniform bool fgPlaceOn;
uniform highp usampler2D fgPlaceRows;
uniform highp sampler2D fgPlaceBook;
uniform ivec3 fgPlaceAt;
// From this one on they are the open air around a building. There the picture holds the lamps alone, and the rest is lit as ever.
uniform int fgPlaceInner;
uniform vec4 fgPlaceMin[${placeRooms}],fgPlaceMax[${placeRooms}],fgPlaceHash;
flat varying int fgPlaceKs,fgPlaceRooms;
flat varying vec4 fgPlaceA,fgPlaceB;
int fgPlaceK=-2,fgPlaceRoom=-2,fgPlacePast=-2;
vec4 fgPlacePage(int i){return texelFetch(fgPlaceBook,ivec2(i%${wide},i/${wide}),0);}
${roomRow}
// Up to 16 rooms, keep the direct uniform lookup. Beyond that each slot
// bounds a short run in the book. Each vertex selects by position, so two
// rooms visible through one another can use the same slot in the same draw.
vec4 fgPlaceBound(int side,int i){
  if(fgPlaceMin[0].w<0.)return fgPlaceRow(side,i);
  return side==0?fgPlaceMin[i]:fgPlaceMax[i];
}
// -1: under the open sky, for certain. -2: in a room whose light isn't in the picture, or perhaps in one.
int fgPlaceIn(vec3 p){
  int none=fgPlaceHash.w>0.?-1:-2;
  // Between two rooms, as in a doorway, is indoors too.
  bvec3 before=bvec3(false),after=bvec3(false);
  for(int slot=0;slot<${placeRooms};slot++){
    vec4 a=fgPlaceMin[slot],b=fgPlaceMax[slot];
    bool group=a.w<0.;
    // A single room has the same doorway margin as a group. Beyond
    // it the room can neither contain p nor contribute a doorway side.
    if(any(greaterThan(max(a.xyz-p,p-b.xyz),vec3(${gap}))))continue;
    int first=group?int(-a.w)-1:slot,end=group?int(b.w):slot+1;
    for(int i=first;i<end;i++){
      vec4 lo=group?fgPlaceRow(0,i):a,hi=group?fgPlaceRow(1,i):b;
      vec3 under=lo.xyz-p,over=p-hi.xyz;
      bvec3 out3=greaterThan(max(under,over),vec3(0.));
      if(!any(out3)){
        if(hi.w<=0.)none=-3;
        else if(none>-3||i<fgPlaceInner)return i;
      }else if(i<fgPlaceInner&&int(out3.x)+int(out3.y)+int(out3.z)==1){
        for(int k=0;k<3;k++)if(out3[k]&&max(under[k],over[k])<${gap}){if(over[k]>0.)before[k]=true;else after[k]=true;}
      }
    }
  }
  return none==-1&&(before.x&&after.x||before.y&&after.y||before.z&&after.z)?-2:max(none,-2);
}
// What isn't in the picture takes the light of the air just in front of it. 6: a piece of furniture, 7: air.
void fgPlaceAir(vec3 p,vec3 n){
  fgPlaceA=fgPlaceB=vec4(0.);
  fgPlaceRoom=fgPlaceOn?fgPlaceIn(p+n*.06):-2;
  fgPlaceK=fgPlaceRoom<0?fgPlaceRoom:7;
}
void fgPlanePlaced(vec3 p,vec3 n){
  // The face lookup supplies its own room. Only an unresolved face
  // still needs the corner's air room for its lamp and split-face state.
  fgPlaceA=fgPlaceB=vec4(0.);
  if(!fgPlaceOn){fgPlaceK=fgPlaceRoom=-2;return;}
  #ifdef USE_INSTANCING
  vec3 c=instanceMatrix[3].xyz;
  c+=n*dot(p-c,n);
  #else
  vec3 c=p;
  #endif
  // The room is that of the face's middle: all four corners have to agree.
  int room=fgPlaceIn(c+n*.01);
  #ifdef USE_INSTANCING
  // A wall that goes on past its room, into the open or into the next one, or a door's outer side: what is there, too. Every corner
  // looks at the same places in the same order. Each pixel then takes its own side (fgPlaceHere).
  vec3 reach=abs(p-c);
  for(int i=0;i<7&&fgPlacePast==-2;i++){
    if(i==0&&abs(n.y)>.5)continue;
    vec3 e=c+n*${before};
    if(i>0){int k=(i-1)/2;if(reach[k]<.1)continue;e[k]+=(i%2==0?1.:-1.)*(reach[k]-.05);}
    int at=fgPlaceIn(e);
    // Straight ahead only the open air counts: a cupboard's back is close to the next room, too.
    if(i==0&&at>=0&&at<fgPlaceInner)continue;
    // Directly outside a recessed face: look up its outdoor sheet, not the coarse air.
    // If the ends disagree, the split-face check below still chooses per pixel.
    if(i==0&&room>=0&&room<fgPlaceInner&&at>=fgPlaceInner){room=at;continue;}
    if(at!=room&&at!=-2&&room!=-2&&!((at<0||at>=fgPlaceInner)&&(room<0||room>=fgPlaceInner)))fgPlacePast=at;
  }
  // The room is the one whose box is asked, whichever of the two the middle lies in.
  if(fgPlacePast>=0&&fgPlacePast<fgPlaceInner&&(room<0||room>=fgPlaceInner)){
    fgPlaceRoom=fgPlacePast;fgPlaceK=7;fgPlacePast=room;
    return;
  }
  #endif
  if(room<0){fgPlaceRoom=fgPlaceIn(p+n*.06);fgPlaceK=room;return;}
  fgPlaceRoom=room;fgPlaceK=7;
  vec3 a=abs(n);
  int k=a.x>.999?0:a.y>.999?1:a.z>.999?2:-1;
  if(k<0)return;
  vec4 from=fgPlaceBound(0,room),to=fgPlaceBound(1,room);
  int row=int(from.w)+(2*k+(n[k]>0.?0:1))*int(to.w)+int(round((c[k]-from[k])*100.));
  uvec4 list=texelFetch(fgPlaceRows,ivec2(row%512,row/512),0);
  vec2 q=k==0?c.yz:k==1?c.zx:c.xy;
  float near=.004;
  for(uint i=0u;i<list.y;i++){
    vec4 entry=fgPlacePage(fgPlaceAt.y+int(list.x+i));
    float off=abs(entry.y-c[k]);
    if(off>=near)continue;
    int id=fgPlaceAt.x+2*int(entry.x);
    vec4 at=fgPlacePage(id),of=fgPlacePage(id+1);
    vec2 t=(entry.z>0.?q.yx:q)*at.w-of.xy;
    if(any(lessThan(t,vec2(.4)))||any(greaterThan(t,of.zw-.4)))continue;
    near=off;fgPlaceK=k+(entry.z>0.?3:0);fgPlaceA=at;fgPlaceB=of;
  }
}
// A baked piece already knows its room. Resolve by origin first so
// its vertices only search the room bounds if the page cannot be used.
bool fgPiecePlaced(vec3 origin){
  if(!fgPlaceOn||origin.x>1e8)return false;
  ivec3 cell=ivec3(floor(origin*20.+fgPlaceHash.x));
  int slot=((cell.x*73+cell.y*179+cell.z*283)*int(fgPlaceHash.y)>>int(fgPlaceHash.z))&${slots - 1};
  vec4 of=fgPlacePage(fgPlaceAt.z+2*slot);
  int home=(int(of.w)&127)-1;
  if(home<0||distance(of.xyz,origin)>.004||fgPlaceBound(1,home).w<=0.)return false;
  fgPlaceK=6;fgPlaceA=fgPlacePage(fgPlaceAt.z+2*slot+1);
  fgPlaceRoom=home;fgPlaceB=vec4(float(int(of.w)>>7),0.,0.,0.);
  // A negative depth tags a piece with a shorter list. Restore its true
  // depth even in the comparison shader. Spanning pieces keep their range.
  ${quality.lights ? `// A second range of tags carries the address of per-room bounds.
  if(fgPlaceA.w<=-8388608.){
    int bits=int(-fgPlaceA.w)-8388608;
    fgPlaceA.w=float(bits&255);
    fgPlaceB.y=float(fgPlaceAt.z+${2*slots}+(bits>>8));
  }else ` : ""}if(fgPlaceA.w<0.){
    int bits=int(-fgPlaceA.w);
    fgPlaceA.w=float(bits&255);
    fgPlaceB=vec4(-float((bits&~255)|(int(of.w)>>7)),of.xyz);
  }
  return true;
}
// Few corners and many pixels: a wall's corners bring the numbers of their room's lamp along.
#ifdef FG_LAMPS
flat varying vec4 fgLampNow,fgLampBeside;
flat varying vec2 fgLampMoves;
void fgPlaceLamps(){
  fgLampNow=fgLampBeside=vec4(0.);fgLampMoves=vec2(0.);
  if(fgPlaceRoom<0)return;
  fgLampNow=fgPlaceRow(4,fgPlaceRoom);
  fgLampMoves=fgPlaceRow(5,fgPlaceRoom).xy;
  fgLampBeside=fgPlaceRow(8,fgPlaceRoom);
}
#else
void fgPlaceLamps(){}
#endif
void fgPlaceAround(){
  if(fgPlaceK>=0&&fgPlaceRoom>=fgPlaceInner)fgPlaceK+=8;
  fgPlaceKs=fgPlaceK;fgPlaceRooms=fgPlaceRoom;
  if(fgPlacePast==-2||fgPlaceK<0)return;
  fgPlaceKs|=(fgPlacePast<0?1:fgPlacePast<fgPlaceInner?9:17)<<5;fgPlaceRooms|=(fgPlacePast+2)<<6;
}
void fgSharePlane(vec3 p,vec3 n){fgPlanePlaced(p,n);fgPlaceLamps();fgPlaceAround();}
void fgSharePiece(vec3 origin,vec3 p,vec3 n){if(!fgPiecePlaced(origin))fgPlaceAir(p,n);fgPlaceLamps();fgPlaceAround();}
// A sketch extends to the outer edge of its walls. Even all three corners
// of a floor or ceiling triangle can be outside its room. Carry both sides
// just as for a long wall, so the outdoor strip still gets outdoor light.
void fgShareSlab(vec3 p,vec3 n){
  fgPlaceAir(p,n);
  if(abs(n.y)>.999&&(fgPlaceRoom==-1||fgPlaceRoom>=fgPlaceInner)){
    int room=-1;
    float near=.251; // Half of the thickest wall plus a millimetre.
    for(int i=0;i<fgPlaceInner;i++){
      vec4 lo=fgPlaceBound(0,i),hi=fgPlaceBound(1,i);
      if(hi.w<=0.||abs(p.y-(n.y>0.?lo.y:hi.y))>.001)continue;
      vec2 edge=max(lo.xz-p.xz,p.xz-hi.xz);
      float away=max(edge.x,edge.y);
      if(away<near){room=i;near=away;}
    }
    if(room>=0){fgPlacePast=fgPlaceRoom;fgPlaceRoom=room;fgPlaceK=7;}
  }
  fgPlaceLamps();fgPlaceAround();
}
`;

/** Stands in for the live rooms' own names in shade.ts, and reads the picture. */
export const placePars = `
#define FG_PLACE
uniform mat4 fgRoomInverse;
uniform bool fgRoomOn,fgRoomIndirect;
// The sun is in the picture.
const bool fgRoomDay=false;
${without("noMirrors","const bool fgRoomCapture=false;","uniform bool fgRoomCapture;")}uniform float fgRoomFade;
flat varying int fgPlaceKs,fgPlaceRooms;
int fgPlaceK=-2,fgPlaceRoom=-2;
flat varying vec4 fgPlaceA,fgPlaceB;
// A model is lit from its own part or from the air. The walls' picture would be one of the sixteen a headset has, for nothing.
#ifndef FG_LOOSE
uniform mediump sampler2DArray fgPlaceWalls;
#endif
uniform mediump sampler3D fgPlacePieces,fgPlaceSky;
uniform vec3 fgPlaceWide,fgPlacePiece,fgPlaceDeep;
// The rooms' numbers, in the first line of the book. As uniforms they took 128 of the 224 vectors a headset has for a whole fragment
// program, and the walls' programs were refused there.
uniform highp sampler2D fgPlaceBook;
${roomRow}
// First of all in every pixel: which room this is. Only a wall that goes on past its room has to ask.
void fgPlaceHere(vec3 p,vec3 n){
  fgPlaceK=fgPlaceKs;fgPlaceRoom=fgPlaceRooms;
  if(fgPlaceRooms<64)return;
  fgPlaceK&=31;fgPlaceRoom&=63;p+=n*${before};
  if(all(greaterThanEqual(p,fgPlaceRow(0,fgPlaceRoom).xyz))&&all(lessThanEqual(p,fgPlaceRow(1,fgPlaceRoom).xyz)))return;
  fgPlaceK=(fgPlaceKs>>5)-2;fgPlaceRoom=(fgPlaceRooms>>6)-2;
}
// The room's main lamp, and how bright it is just now. Beside it the strongest of the others.
#ifdef FG_LAMPS
flat varying vec4 fgLampNow,fgLampBeside;
flat varying vec2 fgLampMoves;
vec4 fgPlaceLamp(int room){return room==(fgPlaceRooms&63)?fgLampNow:fgPlaceRow(4,room);}
vec4 fgPlaceBeside(int room){return room==(fgPlaceRooms&63)?fgLampBeside:fgPlaceRow(8,room);}
vec3 fgPlaceMoves(int room){return room==(fgPlaceRooms&63)?vec3(fgLampMoves,${gleams}.):fgPlaceRow(5,room).xyz;}
#else
vec4 fgPlaceLamp(int room){return fgPlaceRow(4,room);}
vec4 fgPlaceBeside(int room){return fgPlaceRow(8,room);}
vec3 fgPlaceMoves(int room){return fgPlaceRow(5,room).xyz;}
#endif
const float fgRoomSlab=0.;
const int fgPaneCount=0;
const vec3 fgRoomAxis=vec3(0.,1.,0.);
bool fgRoomUnder(vec3 p){return fgPlaceK>=0&&fgPlaceK<8;}
float fgRoomSun(vec3 p){return 0.;}
vec3 fgTransmitted(vec3 p,vec3 way,float far){return vec3(1.);}
bool fgPlaceHit=false;
vec3 fgPlaceLight=vec3(0.);
float fgPlacePart=0.;
vec3 fgPlaceOpen(vec3 kept){return (exp2(${placeSpan.toFixed(1)}*kept)-1.)*${placeLow.toFixed(8)};}
void fgPlaceRead(vec3 p,vec3 n){
  if(!fgRoomOn||fgPlaceK<0)return;
  fgPlaceHit=true;
  vec4 seen;
  int lies=fgPlaceK&7;
#ifndef FG_LOOSE
  if(lies<6){
    vec2 t=lies%3==0?p.yz:lies%3==1?p.zx:p.xy;
    t=(lies>2?t.yx:t)*fgPlaceA.w-fgPlaceB.xy;
    if(all(greaterThan(t,vec2(-.5)))&&all(lessThan(t,fgPlaceB.zw+.5))){
      seen=textureLod(fgPlaceWalls,vec3((fgPlaceA.xy+clamp(t,vec2(.5),fgPlaceB.zw-.5))/fgPlaceWide.xy,fgPlaceA.z),0.);
      fgPlaceLight=fgPlaceOpen(seen.rgb)*fgRoomFade;fgPlacePart=seen.a;
      return;
    }
  }
#endif
  bool small=lies==6&&fgPlaceA.w>0.;
  if(lies==6&&!small){
    // One sample out from the face, where the picture was taken for just this face.
    vec3 a=abs(n),q=p*${(1 / bodyPitch).toFixed(1)}+n/max(a.x,max(a.y,a.z))+fgPlaceA.xyz;
    seen=textureLod(fgPlacePieces,q/fgPlacePiece,0.);
    fgPlaceLight=fgPlaceOpen(seen.rgb)*fgRoomFade;fgPlacePart=seen.a;
    return;
  }
  // From six sides: of a small thing its own, or else the air's.
  vec3 q,axes=n*n;
  float part=0.,deep=fgPlaceA.w;
  if(small)q=p*${(1 / cubePitch).toFixed(6)}+fgPlaceA.xyz;
  else{
    vec4 cells=fgPlaceRow(2,fgPlaceRoom),first=fgPlaceRow(3,fgPlaceRoom);
    vec3 low=fgPlaceRow(0,fgPlaceRoom).xyz;
    q=clamp((p+n*.12-low)/(fgPlaceRow(1,fgPlaceRoom).xyz-low)*cells.xyz,vec3(.5),cells.xyz-.5)+first.xyz;
    deep=cells.z;
  }
  for(int k=0;k<3;k++){
    if(axes[k]<.001)continue;
    vec3 at=q+vec3(0.,0.,(float(2*k)+(n[k]>0.?0.:1.))*deep);
    seen=small?textureLod(fgPlacePieces,at/fgPlacePiece,0.):textureLod(fgPlaceSky,at/fgPlaceDeep,0.);
    vec3 one=fgPlaceOpen(seen.rgb)*(axes[k]*fgRoomFade);
    fgPlaceLight+=one;part+=seen.a*one.g;
  }
  fgPlacePart=part/max(fgPlaceLight.g,1e-5);
}
// The line from the lamp to this point against each thing that moves in the room. Separating axes, so the edge has a true
// distance: sharp where the thing stands, softer the further away it is.
float fgPlaceMoving(vec3 bulb,vec3 p,ivec2 list){
  float light=1.;
  for(int i=list.x;i<list.x+list.y;i++){
    vec4 box=fgPlaceRow(6,i),extent=fgPlaceRow(7,i);
    vec3 h=extent.xyz,o=bulb-box.xyz,d=p-bulb;
    ${quality.lights===2 ? `// The entire segment misses the rotated box, including its soft edge.
    vec2 axes=abs(vec2(box.w,extent.w));
    vec3 limits=vec3(dot(axes,h.xz),h.y,dot(axes,h.zx));
    if(any(greaterThan(abs(o+.5*d)-.5*abs(d),limits+.051)))continue;
    ` : ""}mat2 turn=mat2(box.w,extent.w,-extent.w,box.w);
    o.xz=turn*o.xz;d.xz=turn*d.xz;
    vec3 a=abs(d),endGap=abs(o+.5*d)-.5*a-h;
    float end=max(endGap.x,max(endGap.y,endGap.z));
    if(end>=-.001)continue;
    vec3 gap=abs(cross(o,d))-h.yzx*a.zxy-h.zxy*a.yzx,scale=a.yzx*a.yzx+a.zxy*a.zxy;
    gap=mix(vec3(-1.),gap*inversesqrt(max(scale,vec3(1e-8))),greaterThan(scale,vec3(1e-8)));
    float dist=max(gap.x,max(gap.y,gap.z)),r=min(.05,.012+.03*length(max(abs(o+d)-h,vec3(0.))));
    light*=max(smoothstep(-r,r,dist),smoothstep(-.018,-.001,end));
  }
  return light;
}
`;

/** After three's own lights, of which none is left indoors but the sky's: the picture, along the surface's own relief. */
const placeWalls = (save: boolean) => `
if(fgPlaceK>7&&fgPlaceHit)reflectedLight.directDiffuse+=fgPlaceLight*material.diffuseColor;
else if(fgPlaceHit){
  vec4 lamp=fgPlaceLamp(fgPlaceRoom);
  vec3 way=lamp.xyz-fgRoomP;
  way/=max(length(way),.001);
  vec3 seenWay=normalize((viewMatrix*vec4(transpose(mat3(fgRoomInverse))*way,0.)).xyz);
  float facing=dot(way,fgRoomN),bent=dot(geometryNormal,seenWay);
  /*lean*/
  // Grooves and planks turn the light a little. Of the main lamp's part all of it, of the rest half.
  float relief=clamp(1.+(bent-facing)/max(facing,.35),.35,1.7),part=fgPlacePart;
  float now=lamp.w;
  ivec3 info=ivec3(fgPlaceMoves(fgPlaceRoom));
  ivec2 list=info.xy;
  if(list.y>0&&part>.004)now*=fgPlaceMoving(lamp.xyz,fgRoomP,list);
  vec3 light=fgPlaceLight*(part*now*relief+(1.-part)*(.5+.5*relief));
  #ifdef STANDARD
  // A share of the total diffuse light (including bounce) isn't a specular source.
  // Use the same point at the middle of a tube as getPointLightInfo, even on a
  // piece spanning rooms. The picture bounds what can shine in shadow.
  float energy=PI*dot(fgPlaceLight,vec3(.3,.5,.2));
  // The diffuse picture belongs to the piece. Its glints belong to the
  // room at this point (the flood stretches into both adjoining rooms).
  int here=fgPlaceRoom;
  if(fgPlaceK==6&&fgPlaceB.x>0.){
    int candidates=int(fgPlaceB.x);
    for(int i=candidates&127;i<(candidates>>7);i++){
      if(i==fgPlaceRoom)continue;
      vec4 hi=fgPlaceRow(1,i);
      if(hi.w>0.&&all(lessThanEqual(fgRoomP,hi.xyz))&&all(greaterThanEqual(fgRoomP,fgPlaceRow(0,i).xyz))){here=i;break;}
    }
  }
  if(here!=fgPlaceRoom){info=ivec3(fgPlaceMoves(here));list=info.xy;}
  ${save ? `int fgGleams=255;
  ${quality.lights ? `if(fgPlaceK==6 && fgPlaceB.x>=0. && fgPlaceB.y>0.){
    int offset=here==fgPlaceRoom?0:1+here-(int(fgPlaceB.x)&127);
    int page=int(fgPlaceB.y)+2*offset;
    vec4 low=texelFetch(fgPlaceBook,ivec2(page%256,page/256),0);
    vec3 high=texelFetch(fgPlaceBook,ivec2((page+1)%256,(page+1)/256),0).xyz;
    if(all(greaterThanEqual(fgRoomP,low.xyz))&&all(lessThanEqual(fgRoomP,high)))fgGleams=int(low.w);
  }else ` : ""}if(fgPlaceK==6 && fgPlaceB.x<0.){
    int bits=int(-fgPlaceB.x);
    vec3 extent=vec3((ivec3(bits)>>ivec3(8,13,18))&ivec3(31))*.125;
    // The same origin can turn under us or belong to a different mesh.
    if(all(lessThanEqual(abs(fgRoomP-fgPlaceB.yzw),extent)))fgGleams=bits&255;
  }
  for(int k=0;k<info.z;k++){
    if((fgGleams&(1<<k))==0)continue;` : `for(int k=0;k<${gleams};k++){`}
    int row=1+2*(here>>4),column=(here&15)*${2 * gleams}+2*k;
    vec4 bulb=texelFetch(fgPlaceBook,ivec2(column,row),0);
    if(bulb.w<=0.)break;
    vec3 delta=bulb.xyz-fgRoomP;
    float d2=dot(delta,delta);
    if(d2>=bulb.w*bulb.w||d2<1e-8)continue;
    vec3 dir=normalize(mat3(viewMatrix)*transpose(mat3(fgRoomInverse))*delta);
    float nl=dot(geometryNormal,dir);
    if(nl<=0.)continue;
    vec4 source=texelFetch(fgPlaceBook,ivec2(column+1,row),0);
    if(source.w<0.){
      if(any(lessThan(fgRoomP,fgPlaceRow(0,here).xyz))||any(greaterThan(fgRoomP,fgPlaceRow(1,here).xyz)))continue;
      int path=int(-source.w);
      bool clearPath=true;
      for(int j=0;j<(path&15);j++){
        int at=(path>>4)+j;
        vec4 plane=texelFetch(fgPlaceBook,ivec2(at%256,at/256),0);
        if(dot(-delta,plane.xyz)>plane.w){clearPath=false;break;}
      }
      if(!clearPath)continue;
    }
    vec3 incoming=source.rgb*(nl*getDistanceAttenuation(sqrt(d2),bulb.w,2.));
    bool mainHere=source.w>0.&&here==fgPlaceRoom;
    float limit=energy*(mainHere?part:1.-part);
    float visible=min(fgRoomFade,limit/max(.0001,dot(incoming,vec3(.3,.5,.2))));
    if(mainHere)visible*=now;
    else{
      if(source.w>0.)visible*=fgPlaceLamp(here).w;
      if(list.y>0)visible*=fgPlaceMoving(bulb.xyz,fgRoomP,list);
    }
    ${save ? "if(visible==0.)continue;" : ""}
    reflectedLight.directSpecular+=incoming*visible*BRDF_GGX(dir,geometryViewDir,geometryNormal,material);
  }
  #endif
  reflectedLight.directDiffuse+=light*material.diffuseColor;
}
`;
/** A lamp that is in the picture falls off by this power and not by 2: nothing one could see, and the shaders know it by that. A fire or a flashlight isn't, and shines as ever. */
export const pictured = 2.001;
export const placeChunk = (lights: string) => {
  const lamp = "if (any(notEqual(pointLight.color,vec3(0.))) &&";
  if (!lights.includes(lamp)) throw Error("The lamp shader has changed.");
  return "fgPlaceRead(fgRoomP,fgRoomN);\n" + lights.replace(lamp, "if (!(fgPlaceHit && pointLight.decay>2.0005) && any(notEqual(pointLight.color,vec3(0.))) &&") + placeWalls(pixelWork.lightSavings);
};

/** Before anything else in a pixel, for whichever chunk asks first. `at`: the place on the surface, and which way it faces. */
export const placeFirst = (fragment: string, at: string) => {
  if (!fragment.includes("void main() {")) throw Error("The shader's start has changed.");
  return fragment.replace("void main() {", "void main() {\n  fgPlaceHere(" + at + ");");
};

export const placeFill = `
// The probes' part goes out with the rest of the ambient light, below.
vec3 fgSpill=vec3(0.);
void fgRoomFill(inout vec3 ambient,inout vec3 direct,vec3 albedo,vec3 p,vec3 n,float inside,float openness) {
  if(!fgPlaceHit||fgPlaceK>7)return;
  // The sky's part, and what the walls throw back, are in the picture. While that comes up, a room has what it had without.
  ambient=fgRoomFade<1.?max(ambient,albedo*vec3(.097,.088,.078)*(roomShade.x*inside*(1.+.23*n.y)))*(1.-fgRoomFade):vec3(0.);
  if(n.y<-.5){
    vec3 energy=direct/max(albedo,vec3(.08));
    float peak=max(energy.r,max(energy.g,energy.b)),excess=max(0.,peak-.43);
    direct*=mix(1.,(.43+excess/(1.+excess/.44))/max(.43,peak),smoothstep(.5,.95,-n.y));
  }else{
    // One gain for all three colours keeps the paint's own, and bends only what is brighter than this.
    float peak=max(direct.r,max(direct.g,direct.b)),excess=max(0.,peak-${placeSoft});
    direct*=(${placeSoft}+excess/(1.+excess/${(1 - placeSoft).toFixed(2)}))/max(${placeSoft},peak);
  }
}
`;

const cellOf = (v: number, shift: number) => Math.floor(Math.fround(v) * 20 + shift);
const slotOf = (origin: readonly number[], shift: number, salt: number, down: number) => {
  const [x, y, z] = origin.map(v => cellOf(v, shift)) as [number, number, number];
  return Math.imul(x * 73 + y * 179 + z * 283, salt) >> down & slots - 1;
};
/** A way of sorting the furniture into slots so that no two share one, and none sits so near a cell's edge that a rounding error would move it. */
export function sortPieces(origins: readonly (readonly number[])[]) {
  for (let salt = 1; salt < 4000; salt += 2) for (const down of [0, 3, 5]) for (const shift of [.5, .37, .13, .71]) {
    const seen = new Set<number>();
    if (origins.every(o => o.every(v => { const f = v * 20 + shift - Math.floor(v * 20 + shift); return f > .06 && f < .94; }) && !seen.has(slotOf(o, shift, salt, down)) && !!seen.add(slotOf(o, shift, salt, down)))) return { shift, salt, down };
  }
  return undefined;
}

type Mood = { book: PlaceBook; walls: T.DataArrayTexture; pieces: T.Data3DTexture; sky: T.Data3DTexture; rows: T.DataTexture; index: T.DataTexture; at: [number, number, number]; hash: [number, number, number]; base: number[]; span: number[]; lampsSet?: boolean; sun?: T.Vector3 };

/** Once per picture, independent of the visitor and the live slots. Prefer lamps
 * inside, then those visible through an opening from low in the room. A single
 * Studio mesh (e.g. the flood) may extend through that opening. */
function setGleams({ book, index, at: table, hash }: Mood, b?: Blockout, fixed?: Blockout["roomFixtures"]) {
  const data = index.image.data as unknown as Float32Array;
  const boxes = (b?.coatings.shade.contacts.sources ?? []).map(({ p, half, cos, sin }) =>
    ({ x: p.x, y: p.y, z: p.z, w: half.x, h: half.y, d: half.z, c: cos, s: sin }));
  const blocked = boxTracer(boxes);
  let next = banksEnd(book);
  const lamps = (fixed ?? b!.roomFixtures).flatMap((l, i) => {
    const point = b?.roomPoints[i];
    if (!l.power || (point ? !point.visible : l.aboveSoil !== undefined)) return [];
    const at: RoomXYZ = point ? point.position.toArray() : [l.x / 1000, l.y / 1000, l.z / 1000];
    const range = l.range / 1000;
    const power = l.power * (book.mood === eveningMood.name ? eveningMood.dim(at, false) : 1);
    return [{ at, range, rgb: new T.Color(l.color).multiplyScalar(power), i }];
  });
  book.rooms.forEach(({ min, max, main, around }, room) => {
    if (around) return;
    const x = (min[0] + max[0]) / 2, y = min[1] + (max[1] - min[1]) / 4, z = (min[2] + max[2]) / 2;
    const list = lamps.flatMap(({ at, range, rgb, i }) => {
      const local = at.every((v, k) => v >= min[k]! && v <= max[k]!);
      const u = at[0] - x, v = at[1] - y, w = at[2] - z, d = Math.hypot(u, v, w);
      // A partially loaded street cannot prove an opening. Bellwater has
      // no such external paths in its complete drawing either.
      if (!local && (!b || d >= range || blocked(at[0], at[1], at[2], -u / d, -v / d, -w / d, d - .02))) return [];
      const score = (.3 * rgb.r + .5 * rgb.g + .2 * rgb.b) / (1 + d * d);
      return [{ at, range, rgb, local, own: i === main, rank: i === main ? 2 : local ? 1 : 0, score }];
    });
    list.sort((a, b) => b.rank - a.rank || b.score - a.score);
    let k = 0;
    for (const { at, range, rgb, own, local } of list) {
      let path = Number(own);
      if (!local) {
        const planes = glintOpening(boxes, at, min, max, [x-at[0], y-at[1], z-at[2]]);
        if (!planes) continue;
        path = -(next * 16 + planes.length);
        for (const plane of planes) data.set(plane, 4 * next++);
      }
      data.set([...at, range, rgb.r, rgb.g, rgb.b, path], 4 * (wide * (1 + 2 * (room >> 4)) + 2 * gleams * (room & 15) + 2 * k));
      if (++k === gleams) break;
    }
    // Spare lane next to the moving casters. Loose things already fetch it.
    data[4 * roomCell(5, room) + 2] = k;
  });
  const extra: number[] = [];
  for (const piece of book.pieces) {
    const entry = 4 * (table[2] + 2 * slotOf(piece.origin, ...hash));
    const code = data[entry + 3]!, home = code & 127;
    if (!home) continue;
    const spanning = code > placeCapacity;
    const extent = pieceExtent(data, entry, piece);
    if (spanning || extent.some(n => n > 31)) {
      if (quality.lights && (piece.deep ?? 0) <= 255) {
        // Keep the original room search. Store the home bound first, then
        // one for every possible result of the search (including gaps).
        const first = code >> 7 & 127, end = code >> 14;
        const start = extra.length / 4;
        if (start >= 32768) continue;
        let saves = false;
        for (let i = first - 1; i < end; i++) {
          const room = i < first ? home - 1 : i, r = book.rooms[room]!;
          const lo = piece.min.map((v,k) => Math.fround(Math.max(v,r.min[k]!)));
          const hi = piece.min.map((v,k) => Math.fround(Math.min(2*middle(piece,k)-v,r.max[k]!)));
          const count = data[4*roomCell(5,room)+2]!;
          const at = 4 * (wide * (1 + 2 * (room >> 4)) + 2 * gleams * (room & 15));
          const mask = gleamMask(data,at,count,lo.map((v,k)=>(v+hi[k]!)/2),hi.map((v,k)=>(v-lo[k]!)/2));
          saves ||= mask !== (1<<count)-1;
          extra.push(...lo,mask,...hi,0);
        }
        if (saves) data[entry+7] = -(8388608 + start*256 + (piece.deep ?? 0));
        else extra.length = start*4;
      }
      continue;
    }
    const count = data[4 * roomCell(5, home - 1) + 2]!;
    if (!count) continue;
    const first = 4 * (wide * (1 + 2 * ((home - 1) >> 4)) + 2 * gleams * ((home - 1) & 15));
    trimGleams(data, entry, piece, first, count, extent);
  }
  if (extra.length) {
    const start = table[2]+2*slots;
    const pages = new Float32Array(4*wide*Math.ceil((start+extra.length/4)/wide));
    pages.set(data);
    pages.set(extra,4*start);
    // Late-arriving lamps may replace an already uploaded, smaller book.
    index.dispose();
    index.image = { data: pages, width: wide, height: pages.length/(4*wide) };
  }
  index.needsUpdate = true;
}

/** The middle of a piece's block of samples. */
const middle = (p: PlaceBook["pieces"][number], k: number) => p.min[k]! + (k === 2 && p.deep || p.size[k]!) * (p.deep ? cubePitch : bodyPitch) / 2;

/** Prove zero over the entire box, independent of the eye, normals and
 * finish. Use the very same rounded bulbs and opening planes as the GPU.
 * A positive contribution below one display step can still round a pixel up. */
function pieceExtent(data: Float32Array, entry: number, p: PlaceBook["pieces"][number]) {
  return p.min.map((lo, i) => {
    const center = data[entry + i]!;
    return Math.ceil(8 * Math.max(center - lo, 2 * middle(p, i) - lo - center));
  });
}
export function gleamMask(data: Float32Array, first: number, count: number, center: number[], half: number[]) {
  if (half.some(v => v < 0)) return 255;
  let mask = 0;
  for (let i = 0; i < count; i++) {
    const at = first + 8 * i, distance = center.map((v, j) => v - data[at + j]!);
    const nearest = distance.map((d,j) => Math.max(0, Math.abs(d) - half[j]!));
    // A millimeter of slack keeps the cutoff and grazing edges in the full loop.
    if (Math.hypot(...nearest) > data[at + 3]! + .001) continue;
    const path = -data[at + 7]!;
    let blocked = false;
    for (let j = 0; j < (path & 15) && path > 0; j++) {
      const q = 4 * ((path >> 4) + j);
      const least = distance.reduce((v, d, axis) => {
        const n = data[q + axis]!;
        return v + n * d - Math.abs(n) * half[axis]!;
      }, 0);
      if (least > data[q + 3]! + .001) { blocked = true; break; }
    }
    if (!blocked) mask |= 1 << i;
  }
  return mask;
}
function trimGleams(data: Float32Array, entry: number, p: PlaceBook["pieces"][number], first: number, count: number, extent: number[]) {
  if (!extent.every(n => n > 0 && n <= 31) || (p.deep ?? 0) > 255) return;
  const mask = gleamMask(data,first,count,Array.from(data.subarray(entry,entry+3)),extent.map(n=>n/8));
  if (mask === (1 << count) - 1) return;
  // Reuse the absent neighbor range for the mask. Three five-bit half
  // extents in eighths of a meter plus eight bits of depth fit in a float.
  data[entry + 3] += 128 * mask;
  data[entry + 7] = -((p.deep ?? 0) | extent[0]! << 8 | extent[1]! << 13 | extent[2]! << 18);
}

/** The tables in which the shader finds its way: which walls lie in each centimetre of a room, where each is in the picture, and the furniture. */
export function placeTables(book: PlaceBook) {
  const base: number[] = [], span: number[] = [];
  let rows = 0;
  for (const r of book.rooms) { const n = Math.ceil(Math.max(...r.max.map((v, k) => v - r.min[k]!)) * 100) + 3; base.push(rows); span.push(n); rows += 6 * n; }
  const lists = new Map<number, [sheet: number, offset: number][]>();
  book.sheets.forEach((s, id) => {
    const k = s.dir >> 1, room = book.rooms[s.room]!;
    for (const o of new Set(s.offsets)) {
      const q = (o - room.min[k]!) * 100;
      for (const row of new Set([Math.round(q - .3), Math.round(q + .3)])) if (row >= 0 && row < span[s.room]!) { const at = base[s.room]! + s.dir * span[s.room]! + row; let l = lists.get(at); if (!l) lists.set(at, l = []); l.push([id, o]); }
    }
  });
  const entries = [...lists.values()].reduce((n, l) => n + l.length, 0), sheets = banksEnd(book) + maxPlanes * gleams * book.rooms.length, first = sheets + 2 * book.sheets.length, last = first + entries;
  const pages = new Float32Array(4 * wide * Math.ceil((last + 2 * slots) / wide)), index = new Uint16Array(2 * 512 * Math.ceil(rows / 512));
  book.sheets.forEach((s, i) => pages.set([s.x, s.y, s.layer, 1 / book.rooms[s.room]!.pitch, s.u0, s.v0, s.w, s.h], 4 * (sheets + 2 * i)));
  let n = 0;
  for (const [row, list] of lists) { index[2 * row] = n; index[2 * row + 1] = list.length; for (const [id, o] of list) pages.set([id, o, book.sheets[id]!.turned ? 1 : 0, 0], 4 * (first + n++)); }
  const sort = sortPieces(book.pieces.map(p => p.origin));
  if (sort) for (const p of book.pieces) {
    const room = Math.max(0, book.rooms.findIndex(r => p.min.every((_, k) => middle(p, k) >= r.min[k]! && middle(p, k) <= r.max[k]!)));
    // Pack the home room and the range of other rooms the piece can
    // reach into 21 exact bits. Only a spanning piece needs that search.
    let low = placeCapacity, high = 0;
    book.rooms.forEach((r, i) => {
      if (!r.around && i !== room && p.min.every((v,k) => v < r.max[k]! && 2 * middle(p,k) - v > r.min[k]!)) {
        low = Math.min(low, i); high = i + 1;
      }
    });
    pages.set([...p.origin, room + 1 + (high ? 128 * (low + 128 * high) : 0), ...p.min.map((v, k) => p.at[k]! - v / (p.deep ? cubePitch : bodyPitch)), p.deep ?? 0], 4 * (last + 2 * slotOf(p.origin, sort.shift, sort.salt, sort.down)));
  }
  return { base, span, rows: index, pages, at: [sheets, first, last] as [number, number, number], hash: sort ? [sort.shift, sort.salt, sort.down] as [number, number, number] : [0, 1, 0] as [number, number, number], entries };
}

const four = (length = placeRooms) => Array.from({ length }, () => new T.Vector4());
export class PlaceLight {
  /** Each room's strongest lamp beside its main one, for relief (close-lamps.ts): where it is and what it gives a metre away. */
  readonly beside = four();
  readonly uniforms = {
    fgPlaceOn: { value: false },
    fgPlaceRows: { value: null as T.DataTexture | null }, fgPlaceBook: { value: null as T.DataTexture | null }, fgPlaceAt: { value: new T.Vector3() }, fgPlaceInner: { value: placeRooms }, fgPlaceHash: { value: new T.Vector4() },
    fgPlaceWalls: { value: null as T.DataArrayTexture | null }, fgPlacePieces: { value: null as T.Data3DTexture | null }, fgPlaceSky: { value: null as T.Data3DTexture | null },
    fgPlaceWide: { value: new T.Vector3(1, 1, 1) }, fgPlacePiece: { value: new T.Vector3(1, 1, 1) }, fgPlaceDeep: { value: new T.Vector3(1, 1, 1) },
    fgPlaceMin: { value: four() }, fgPlaceMax: { value: four() }, fgPlaceCells: { value: four() }, fgPlaceFirst: { value: four() }, fgPlaceLamp: { value: four() },
    fgPlaceMoves: { value: new Int32Array(2 * placeRooms) },
    fgPlaceBody: { value: Array.from({ length: bodies }, () => new T.Vector4()) }, fgPlaceHalf: { value: Array.from({ length: bodies }, () => new T.Vector4()) },
  };
  // Three flattens Vector4 arrays for every material upload. Only show
  // and leave change these slots. Keep the original doubles for CPU lighting.
  readonly shaderUniforms = {
    ...this.uniforms,
    fgPlaceMin: { value: new Float32Array(4 * placeRooms) },
    fgPlaceMax: { value: new Float32Array(4 * placeRooms) },
  };
  private packBounds() {
    for (let i = 0; i < placeRooms; i++) {
      this.uniforms.fgPlaceMin.value[i]!.toArray(this.shaderUniforms.fgPlaceMin.value, 4 * i);
      this.uniforms.fgPlaceMax.value[i]!.toArray(this.shaderUniforms.fgPlaceMax.value, 4 * i);
    }
  }
  private lows = this.uniforms.fgPlaceMin.value;
  private highs = this.uniforms.fgPlaceMax.value;
  private readonly moods = new Map<string, Mood>();
  private canvas?: EventTarget;
  private readonly uploaded = new WeakSet<T.DataTexture>();
  private readonly resetUploads = () => {
    for (const {index} of this.moods.values()) {
      this.uploaded.delete(index);
      index.clearUpdateRanges();
    }
  };
  /** A restored context needs each mood's entire book again, even mid-flicker. */
  watch(canvas?: EventTarget) {
    this.canvas?.removeEventListener("webglcontextrestored", this.resetUploads);
    this.resetUploads();
    this.canvas = canvas;
    canvas?.addEventListener("webglcontextrestored", this.resetUploads);
  }
  private shown?: Mood;
  /** Why the lamps are drawn as elsewhere, if they are. */
  why = "";
  get ready() { return !!this.shown && !this.coming; }
  /** A light that came late, when somebody was there already: its pictures are in place, and it waits for the walls' programs and for the live lamps to go down. */
  coming = false;
  /** How much the live lamps still give while that happens, 1 to 0. */
  live = 1;
  private turned = 0;
  arrive(name: string) {
    if (!this.show(name)) return;
    this.coming = true; this.live = 1; this.turned = 0;
    this.uniforms.fgPlaceOn.value = false;
  }
  /** Once a picture when the programs are ready: the lamps go down, and then it says yes. What the walls throw back and the sky stay, so it is never dark. */
  sunk(now = performance.now()) {
    this.turned ||= now;
    this.live = 1 - Math.min(1, (now - this.turned) / turning);
    return !this.live;
  }
  come(now = performance.now()) { this.coming = false; this.live = 1; this.turned = now; this.uniforms.fgPlaceOn.value = true; }
  /** How far it has come up, 0 to 1. */
  risen(now = performance.now()) {
    const t = this.turned && Math.min(1, (now - this.turned) / turning);
    if (t === 1) this.turned = 0;
    return this.turned ? t * t * (3 - 2 * t) : 1;
  }
  get hasOutsideLight() { return !!this.shown?.book.rooms.some(r=>r.around); }
  finishedAt(p:T.Vector3) {
    const rooms=this.shown?.book.rooms;
    if(!rooms)return false;
    for(let i=0;i<rooms.length;i++){
      const r=rooms[i]!;
      if(!r.around && this.highs[i]!.w && p.x>=r.min[0] && p.y>=r.min[1] && p.z>=r.min[2] &&
        p.x<=r.max[0] && p.y<=r.max[1] && p.z<=r.max[2])return true;
    }
    return false;
  }
  get mood() { return this.shown?.book.mood ?? ""; }
  has(mood: string) { return this.moods.has(mood); }
  /** What of it is on the graphics chip, in bytes. */
  get bytes() { return [...this.moods.values()].reduce((n, m) => n + [m.walls, m.pieces, m.sky, m.rows, m.index].reduce((s, t) => s + (t.image.data as Uint8Array).byteLength, 0), 0); }

  private readonly axis = new T.Vector3();
  /** The shadow camera follows the visitor. Only its direction matters. */
  wrongSun(b: Blockout) {
    const expected = this.shown?.sun;
    if (!expected) return false;
    const { position, target } = b.roomSun;
    return !(this.axis.subVectors(position, target.position).normalize().distanceToSquared(expected) < 1e-10);
  }

  add({ book, walls, furniture, air }: PlaceFile, s?: Blockout["state"], fixed?: Blockout["roomFixtures"]) {
    if (book.rooms.length > placeCapacity) throw Error("This place has too many rooms for one picture.");
    const soft = <M extends T.DataArrayTexture | T.Data3DTexture>(map: M) => { map.minFilter = map.magFilter = T.LinearFilter; map.needsUpdate = true; return map; };
    const { base, span, rows, pages, at, hash } = placeTables(book);
    const list = new T.DataTexture(rows, 512, rows.length / 1024, T.RGIntegerFormat, T.UnsignedShortType), index = new T.DataTexture(pages, wide, pages.length / 4 / wide, T.RGBAFormat, T.FloatType);
    list.internalFormat = "RG16UI"; list.needsUpdate = index.needsUpdate = true;
    index.onUpdate = () => this.uploaded.add(index);
    this.drop(this.moods.get(book.mood));
    // The checked drawing includes the sky. The guard's second lamp setting has the same drawing.
    const sun = s ? (s.atmosphere ? daylight(s.atmosphere.minutes, s.azimuth).sun :
      new T.Vector3().setFromSphericalCoords(1, (90 - s.elevation) * Math.PI / 180, s.azimuth * Math.PI / 180))
      : this.shown?.book.from === book.from ? this.shown?.sun : undefined;
    const mood: Mood = { book, sun, base, span, at, hash, rows: list, index, walls: soft(new T.DataArrayTexture(walls as Uint8Array<ArrayBuffer>, ...book.walls)), pieces: soft(new T.Data3DTexture(furniture as Uint8Array<ArrayBuffer>, ...book.furniture)), sky: soft(new T.Data3DTexture(air as Uint8Array<ArrayBuffer>, ...book.air)) };
    if (fixed) { setGleams(mood, undefined, fixed); mood.lampsSet = true; }
    this.moods.set(book.mood, mood);
  }
  /** All at once, between two frames. */
  show(name: string) {
    const mood = this.moods.get(name), u = this.uniforms;
    if (!mood || mood === this.shown) return !!mood;
    const { book } = mood;
    this.shown = mood;
    this.rowsValid=false;
    u.fgPlaceRows.value = mood.rows; u.fgPlaceBook.value = mood.index; u.fgPlaceWalls.value = mood.walls; u.fgPlacePieces.value = mood.pieces; u.fgPlaceSky.value = mood.sky;
    u.fgPlaceAt.value.set(...mood.at); u.fgPlaceHash.value.set(...mood.hash, 1);
    this.revision = -1; this.roofs = undefined;
    u.fgPlaceWide.value.set(...book.walls); u.fgPlacePiece.value.set(...book.furniture); u.fgPlaceDeep.value.set(...book.air);
    const count = Math.max(placeRooms, book.rooms.length), group = Math.ceil(count / placeRooms);
    this.lows = group === 1 ? u.fgPlaceMin.value : four(count);
    this.highs = group === 1 ? u.fgPlaceMax.value : four(count);
    if (u.fgPlaceLamp.value.length !== count) {
      u.fgPlaceCells.value = four(count); u.fgPlaceFirst.value = four(count);
      u.fgPlaceLamp.value = four(count); u.fgPlaceMoves.value = new Int32Array(2 * count);
    }
    for (let i = 0; i < count; i++) {
      const r = book.rooms[i];
      // A room that isn't there holds no point.
      if (!r) { this.lows[i]!.set(noSheet, noSheet, noSheet, 0); this.highs[i]!.set(-noSheet, -noSheet, -noSheet, 0); continue; }
      this.lows[i]!.set(...r.min, mood.base[i]!); this.highs[i]!.set(...r.max, mood.span[i]!);
      u.fgPlaceCells.value[i]!.set(...r.air, 0); u.fgPlaceFirst.value[i]!.set(...r.airAt, 0);
      u.fgPlaceLamp.value[i]!.set(...r.lamp, 1);
    }
    if (group > 1) for (let slot = 0; slot < placeRooms; slot++) {
      const first = slot * group, end = Math.min(count, first + group);
      const lo = u.fgPlaceMin.value[slot]!.set(noSheet, noSheet, noSheet, 0);
      const hi = u.fgPlaceMax.value[slot]!.set(-noSheet, -noSheet, -noSheet, 0);
      if (first >= end) continue;
      for (let i = first; i < end; i++) { lo.min(this.lows[i]!); hi.max(this.highs[i]!); }
      lo.w = -1 - first; hi.w = end;
    }
    this.packBounds();
    const inner = book.rooms.findIndex((r) => r.around);
    u.fgPlaceInner.value = inner < 0 ? count : inner;
    u.fgPlaceOn.value = true;
    this.left = 0;
    this.send();
    return true;
  }
  /** How many of its rooms have the live lamps again. */
  left = 0;
  /** A room whose walls or lamps are no longer those of its picture. The live lamps shine in it, and in the others the picture stays. */
  leave(room: number) {
    const max = this.highs[room];
    if (!this.shown?.book.rooms[room] || !max?.w) return;
    // Its box stays, so that what lies in it is still known to be indoors.
    max.w = 0;
    this.packBounds();
    this.left++;
    this.why = `${this.left} of ${this.shown.book.rooms.length} rooms have changed since their light was made.`;
    this.send();
  }

  // One exact decode per possible byte instead of up to 144 powers per sprite.
  private static readonly airLight = Float64Array.from({ length: 256 }, (_, byte) => placeOpen(byte));
  /**
   * The light of the air at a point of the place, for things its own programs don't draw (sdk item-light.ts): six colours,
   * +x, -x, +y, -y, +z, -z, as they are now, and optionally the part of them that comes from the room's main lamp.
   * The room it is in, or -1. Finished rooms exclude exterior lamp-only volumes and rooms returned to live lighting.
   */
  air(at: { x: number; y: number; z: number }, light: Float32Array, lamp?: Float32Array, finishedOnly = false) {
    const m = this.shown;
    if (!m) return -1;
    const { x, y, z } = at, rooms = m.book.rooms;
    let room = 0;
    for (; room < rooms.length; room++) {
      const r = rooms[room]!;
      if (x >= r.min[0] && x <= r.max[0] && y >= r.min[1] && y <= r.max[1] && z >= r.min[2] && z <= r.max[2]) break;
    }
    const r = rooms[room];
    if (!r || (finishedOnly && (r.around || !this.highs[room]!.w))) return -1;
    const W = m.book.air[0], H = m.book.air[1], data = m.sky.image.data as unknown as Uint8Array;
    const now = this.uniforms.fgPlaceLamp.value[room]!.w, decode = PlaceLight.airLight;
    const qx = Math.min(r.air[0] - 1, Math.max(0, (x - r.min[0]) / (r.max[0] - r.min[0]) * r.air[0] - .5));
    const qy = Math.min(r.air[1] - 1, Math.max(0, (y - r.min[1]) / (r.max[1] - r.min[1]) * r.air[1] - .5));
    const qz = Math.min(r.air[2] - 1, Math.max(0, (z - r.min[2]) / (r.max[2] - r.min[2]) * r.air[2] - .5));
    const ix = Math.floor(qx), iy = Math.floor(qy), iz = Math.floor(qz);
    const first = r.airAt[0] + ix + W * (r.airAt[1] + iy + H * (r.airAt[2] + iz)), stride = W * H * r.air[2];
    light.fill(0); lamp?.fill(0);
    for (let corner = 0; corner < 8; corner++) {
      const share = (corner & 1 ? qx - ix : 1 - qx + ix) * (corner & 2 ? qy - iy : 1 - qy + iy) * (corner & 4 ? qz - iz : 1 - qz + iz);
      if (share <= 0) continue;
      const cell = first + (corner & 1) + W * ((corner >> 1 & 1) + H * (corner >> 2));
      for (let way = 0; way < 6; way++) {
        const o = 4 * (cell + way * stride), part = data[o + 3]! / 255;
        for (let c = 0; c < 3; c++) {
          const v = share * decode[data[o + c]!]!;
          if (lamp) lamp[3 * way + c]! += v * part * now;
          light[3 * way + c]! += v * (part * now + 1 - part);
        }
      }
    }
    return room;
  }
  /** Where a room's main lamp is, in the place. */
  lampOf(room: number) { return this.uniforms.fgPlaceLamp.value[room]!; }

  /** How bright the lamp that hangs at a place is now, 1 as baked. Its light and its part of what comes back from the walls both follow, on everything. */
  level(at: { x: number; y: number; z: number }, bright: number) {
    this.shown?.book.rooms.forEach((r, i) => { if (r.main >= 0 && Math.hypot(r.lamp[0] - at.x, r.lamp[1] - at.y, r.lamp[2] - at.z) < .3) this.uniforms.fgPlaceLamp.value[i]!.w = bright; });
  }

  /** The rooms' numbers as the walls' programs read them. Goes to the graphics chip only when one has changed. */
  send(mode:"all"|"moving"|"steady"="all") {
    const book = this.shown?.index;
    if (!book) return;
    const u = this.uniforms, data = book.image.data as unknown as Float32Array, moves = u.fgPlaceMoves.value;
    const banks = quality.lights && this.lows.length>placeRooms && this.canvas && this.uploaded.has(book);
    const starts=this.starts, ends=this.ends;
    if(banks){starts.fill(data.length);ends.fill(-1);}
    let first = data.length, last = -1;
    const put = (at: number, v: number) => {
      const n = Math.fround(v);
      if (data[at] === n) return;
      data[at] = n; first = Math.min(first, at); last = Math.max(last, at);
      if(banks){
        const bank=at>>11; // two 256-wide rows, RGBA
        starts[bank]=Math.min(starts[bank]!,at);
        ends[bank]=Math.max(ends[bank]!,at);
      }
    };
    const row=(kind:number, list:readonly T.Vector4[])=>{
      for(let i=0;i<list.length;i++){
        const at=4*roomCell(kind,i), v=list[i]!;
        put(at,v.x);put(at+1,v.y);put(at+2,v.z);put(at+3,v.w);
      }
    };
    if(mode==="all"){
      row(0,this.lows);row(1,this.highs);row(2,u.fgPlaceCells.value);row(3,u.fgPlaceFirst.value);
      row(8,this.beside);
    }
    // Flickering lamps are independent of caster motion. Their public
    // vectors can also be edited directly by lampOf().
    row(4,u.fgPlaceLamp.value);
    if(mode!=="steady"){
      row(6,u.fgPlaceBody.value);row(7,u.fgPlaceHalf.value);
    }
    if(mode!=="steady")for (let i = 0; i < this.lows.length; i++) { const at = 4 * roomCell(5, i); put(at, moves[2 * i]!); put(at + 1, moves[2 * i + 1]!); }
    if (last < 0) return;
    // Only one row per bank moves. Merge pending writes until Three consumes
    // them, rounding out to whole RGBA texels for texSubImage2D.
    if(banks){
      for(const range of book.updateRanges){
        const bank=range.start>>11;
        starts[bank]=Math.min(starts[bank]!,range.start);
        ends[bank]=Math.max(ends[bank]!,range.start+range.count-1);
      }
      book.clearUpdateRanges();
      for(let i=0;i<ends.length;i++)if(ends[i]!>=0){
        const start=starts[i]!&~3;
        book.addUpdateRange(start,(ends[i]!|3)+1-start);
      }
    }else if (this.canvas && this.uploaded.has(book) && this.lows.length <= placeRooms) {
      const pending = book.updateRanges[0];
      if (pending) {
        first = Math.min(first, pending.start);
        last = Math.max(last, pending.start + pending.count - 1);
        book.clearUpdateRanges();
      }
      const start = first & ~3;
      book.addUpdateRange(start, (last | 3) + 1 - start);
    }
    this.scanStats.updates++;
    book.needsUpdate = true;
  }

  readonly scanStats={frames:0,ms:0,fixtureChecks:0,modelScans:0,roomScans:0,steady:0,updates:0};
  private readonly starts=new Int32Array(placeCapacity/placeRooms);
  private readonly ends=new Int32Array(placeCapacity/placeRooms);
  private readonly rowsNow: number[] = [];
  private readonly modelRows: number[] = [];
  private lastModels?:Workshop["models"];
  private modelRevision?:number;
  private readonly lastRows: number[] = [];
  private rowsValid=false;
  private revision = -1;
  private roofs?: string;
  /** Outside the picture's rooms is the open air, as long as nobody has put up another roof since. */
  private outdoors(b: Blockout) {
    if (this.revision === b.structureRevision) return;
    this.revision = b.structureRevision;
    const now = b.state.blocks.filter(r => r.type === "room" && r.roof).map(r => [r.x, r.y, r.z, r.w, r.h, r.d, JSON.stringify(r.frame ?? 0)].join()).join(";");
    this.uniforms.fgPlaceHash.value.w = now === (this.roofs ??= now) ? 1 : 0;
  }
  /** Once a frame: what moves, room by room. Nothing here looks at where the visitor is. */
  frame(b: Blockout, fx: Pick<Workshop, "fixtures" | "list" | "models"> & Partial<Pick<Workshop,"lightCrates">>) {
    if (!this.shown) return;
    const began=performance.now(), stats=this.scanStats;
    stats.frames++;
    if (!this.shown.lampsSet && b.roomFixtures?.length) {
      // A late arrival can have uploaded a blank second line before the first frame.
      this.uploaded.delete(this.shown.index);
      this.shown.index.clearUpdateRanges();
      setGleams(this.shown, b);
      this.shown.lampsSet = true;
    }
    this.outdoors(b);
    const u = this.uniforms, rows = this.rowsNow, { rooms } = this.shown.book;
    rows.length = 0;
    const crate=(m:T.Object3D,id:number)=>{
      stats.fixtureChecks++;
      const site=fx.list[id];
      if (m.visible && site?.kind === "Crate" && !site.studioBody) rows.push(m.position.x, m.position.y, m.position.z, m.scale.x / 2, m.scale.y / 2, m.scale.z / 2, Math.cos(m.rotation.y), Math.sin(m.rotation.y));
    };
    if(quality.lights && fx.lightCrates){
      for(const m of fx.lightCrates)crate(m,m.userData.crate);
    }else for(const [id,m] of fx.fixtures)crate(m,id);
    const models=fx.models;
    if(quality.lights && models && models.roomCasterRevision!==undefined){
      if(this.lastModels!==models || this.modelRevision!==models.roomCasterRevision){
        this.modelRows.length=0;
        models.roomCasters(this.modelRows,"moving");
        this.lastModels=models;this.modelRevision=models.roomCasterRevision;
        stats.modelScans++;
      }
      for(const v of this.modelRows)rows.push(v);
    }else if(models){
      models.roomCasters(rows,"moving");
      stats.modelScans++;
    }
    if(quality.lights){
      const old=this.lastRows;
      if(this.rowsValid && old.length===rows.length && rows.every((v,i)=>v===old[i])){
        this.send("steady");
        stats.steady++;stats.ms+=performance.now()-began;
        return;
      }
      old.length=rows.length;
      for(let i=0;i<rows.length;i++)old[i]=rows[i]!;
      this.rowsValid=true;
    }
    stats.roomScans++;
    let n = 0;
    for (let i = 0; i < rooms.length; i++) {
      const r = rooms[i]!, from = n;
      if (r.main >= 0) for (let at = 0; at < rows.length && n < bodies; at += roomStride) {
        if ([0, 1, 2].some(k => rows[at + k]! < r.min[k]! || rows[at + k]! > r.max[k]!)) continue;
        u.fgPlaceBody.value[n]!.set(rows[at]!, rows[at + 1]!, rows[at + 2]!, rows[at + 6]!);
        u.fgPlaceHalf.value[n++]!.set(rows[at + 3]!, rows[at + 4]!, rows[at + 5]!, rows[at + 7]!);
      }
      u.fgPlaceMoves.value[2 * i] = from; u.fgPlaceMoves.value[2 * i + 1] = n - from;
    }
    this.send(quality.lights ? "moving" : "all");
    stats.ms+=performance.now()-began;
  }
  private drop(m?: Mood) { if (m) for (const map of [m.walls, m.pieces, m.sky, m.rows, m.index]) map.dispose(); }
  dispose() {
    this.watch(undefined);
    for (const m of this.moods.values()) this.drop(m);
    this.lastModels=undefined;this.rowsValid=false;
    this.moods.clear(); this.shown = undefined; this.uniforms.fgPlaceOn.value = false;
    this.coming = false; this.live = 1; this.turned = 0;
  }
}
