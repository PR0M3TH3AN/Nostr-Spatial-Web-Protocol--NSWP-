// Draws a place with the light that was finished ahead of time (place-bake.ts, place-file.ts). Every lamp that hangs still is
// in it, with its shadows and what the walls throw back, wherever the visitor stands: there is no choice of nearest lamps
// here, no shadow that is drawn or fetched later, and nothing that depends on the eye. The page works out only what changes:
// a lamp that flickers, and the shadow of something that moves.
import * as T from "three";
import type { Blockout } from "./blockout.js";
import type { Workshop } from "./fx.js";
import { bodyPitch, placeLow, placeRooms, placeSpan } from "./place-bake.js";
import { type PlaceBook, type PlaceFile } from "./place-file.js";
import { roomStride } from "./room-depth.js";
import { without } from "./light-programs.js";

/** A colour of the picture as light: as `fgPlaceOpen` in the program. */
const placeOpen = (kept: number) => (2 ** (placeSpan * kept / 255) - 1) * placeLow;

/** Strong light is bent from here on, so that a wall beside a lamp keeps its colour. */
export const placeSoft = .62;
const wide = 256, slots = 256, bodies = 16, noSheet = 1e9;
/** The book's first line, for each room or body: min, max, cells, first, lamp, moves, body, half, beside. */
const tableWide = 16;

/** For each corner of what is drawn: the wall's part of the picture, the piece of furniture, or else the air it is in. */
export const placeVertex = `
uniform bool fgPlaceOn;
uniform highp usampler2D fgPlaceRows;
uniform highp sampler2D fgPlaceBook;
uniform ivec3 fgPlaceAt;
uniform vec4 fgPlaceMin[${placeRooms}],fgPlaceMax[${placeRooms}],fgPlaceHash;
flat varying int fgPlaceK,fgPlaceRoom;
flat varying vec4 fgPlaceA,fgPlaceB;
vec4 fgPlacePage(int i){return texelFetch(fgPlaceBook,ivec2(i%${wide},i/${wide}),0);}
int fgPlaceIn(vec3 p){
  for(int i=0;i<${placeRooms};i++)if(all(greaterThanEqual(p,fgPlaceMin[i].xyz))&&all(lessThanEqual(p,fgPlaceMax[i].xyz)))return i;
  return -1;
}
// What isn't in the picture takes the light of the air just in front of it. 6: a piece of furniture, 7: air.
void fgPlaceAir(vec3 p,vec3 n){
  fgPlaceA=fgPlaceB=vec4(0.);
  fgPlaceRoom=fgPlaceOn?fgPlaceIn(p+n*.06):-1;
  fgPlaceK=fgPlaceRoom<0?-1:7;
}
void fgPlanePlaced(vec3 p,vec3 n){
  fgPlaceAir(p,n);
  if(!fgPlaceOn)return;
  #ifdef USE_INSTANCING
  vec3 c=instanceMatrix[3].xyz;
  c+=n*dot(p-c,n);
  #else
  vec3 c=p;
  #endif
  // The room is that of the face's middle: all four corners have to agree.
  int room=fgPlaceIn(c+n*.01);
  if(room<0){fgPlaceK=-1;return;}
  fgPlaceRoom=room;fgPlaceK=7;
  vec3 a=abs(n);
  int k=a.x>.999?0:a.y>.999?1:a.z>.999?2:-1;
  if(k<0)return;
  vec4 from=fgPlaceMin[room],to=fgPlaceMax[room];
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
void fgPiecePlaced(vec3 origin,vec3 p,vec3 n){
  fgPlaceAir(p,n);
  if(!fgPlaceOn||origin.x>1e8)return;
  ivec3 cell=ivec3(floor(origin*20.+fgPlaceHash.x));
  int slot=((cell.x*73+cell.y*179+cell.z*283)*int(fgPlaceHash.y)>>int(fgPlaceHash.z))&${slots - 1};
  vec4 of=fgPlacePage(fgPlaceAt.z+2*slot);
  if(of.w==0.||distance(of.xyz,origin)>.004)return;
  fgPlaceK=6;fgPlaceA=fgPlacePage(fgPlaceAt.z+2*slot+1);
  fgPlaceRoom=int(of.w)-1;
}
// Few corners and many pixels: a wall's corners bring the numbers of their room's lamp along.
#ifdef FG_LAMPS
flat varying vec4 fgLampNow,fgLampBeside;
flat varying vec2 fgLampMoves;
void fgPlaceLamps(){
  fgLampNow=fgLampBeside=vec4(0.);fgLampMoves=vec2(0.);
  if(fgPlaceRoom<0)return;
  fgLampNow=texelFetch(fgPlaceBook,ivec2(${4 * tableWide}+fgPlaceRoom,0),0);
  fgLampMoves=texelFetch(fgPlaceBook,ivec2(${5 * tableWide}+fgPlaceRoom,0),0).xy;
  fgLampBeside=texelFetch(fgPlaceBook,ivec2(${8 * tableWide}+fgPlaceRoom,0),0);
}
#else
void fgPlaceLamps(){}
#endif
void fgSharePlane(vec3 p,vec3 n){fgPlanePlaced(p,n);fgPlaceLamps();}
void fgSharePiece(vec3 origin,vec3 p,vec3 n){fgPiecePlaced(origin,p,n);fgPlaceLamps();}
`;

/** Stands in for the live rooms' own names in shade.ts, and reads the picture. */
export const placePars = `
#define FG_PLACE
uniform mat4 fgRoomInverse;
uniform bool fgRoomOn,fgRoomIndirect;
// The sun is in the picture.
const bool fgRoomDay=false;
${without("noMirrors","const bool fgRoomCapture=false;","uniform bool fgRoomCapture;")}uniform float fgRoomFade;
flat varying int fgPlaceK,fgPlaceRoom;
flat varying vec4 fgPlaceA,fgPlaceB;
uniform mediump sampler2DArray fgPlaceWalls;
uniform mediump sampler3D fgPlacePieces,fgPlaceSky;
uniform vec3 fgPlaceWide,fgPlacePiece,fgPlaceDeep;
// The rooms' numbers, in the first line of the book. As uniforms they took 128 of the 224 vectors a headset has for a whole fragment
// program, and the walls' programs were refused there.
uniform highp sampler2D fgPlaceBook;
vec4 fgPlaceRow(int kind,int i){return texelFetch(fgPlaceBook,ivec2(kind*${tableWide}+i,0),0);}
// The room's main lamp, and how bright it is just now. Beside it the strongest of the others.
#ifdef FG_LAMPS
flat varying vec4 fgLampNow,fgLampBeside;
flat varying vec2 fgLampMoves;
vec4 fgPlaceLamp(int room){return fgLampNow;}
vec4 fgPlaceBeside(int room){return fgLampBeside;}
vec2 fgPlaceMoves(int room){return fgLampMoves;}
#else
vec4 fgPlaceLamp(int room){return fgPlaceRow(4,room);}
vec4 fgPlaceBeside(int room){return fgPlaceRow(8,room);}
vec2 fgPlaceMoves(int room){return fgPlaceRow(5,room).xy;}
#endif
const float fgRoomSlab=0.;
const int fgPaneCount=0;
const vec3 fgRoomAxis=vec3(0.,1.,0.);
bool fgRoomUnder(vec3 p){return fgPlaceK>=0;}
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
  if(fgPlaceK<6){
    vec2 t=fgPlaceK%3==0?p.yz:fgPlaceK%3==1?p.zx:p.xy;
    t=(fgPlaceK>2?t.yx:t)*fgPlaceA.w-fgPlaceB.xy;
    if(all(greaterThan(t,vec2(-.5)))&&all(lessThan(t,fgPlaceB.zw+.5))){
      seen=textureLod(fgPlaceWalls,vec3((fgPlaceA.xy+clamp(t,vec2(.5),fgPlaceB.zw-.5))/fgPlaceWide.xy,fgPlaceA.z),0.);
      fgPlaceLight=fgPlaceOpen(seen.rgb);fgPlacePart=seen.a;
      return;
    }
  }else if(fgPlaceK==6){
    // One sample out from the face, where the picture was taken for just this face.
    vec3 a=abs(n),q=p*${(1 / bodyPitch).toFixed(1)}+n/max(a.x,max(a.y,a.z))+fgPlaceA.xyz;
    seen=textureLod(fgPlacePieces,q/fgPlacePiece,0.);
    fgPlaceLight=fgPlaceOpen(seen.rgb);fgPlacePart=seen.a;
    return;
  }
  vec4 cells=fgPlaceRow(2,fgPlaceRoom),first=fgPlaceRow(3,fgPlaceRoom);
  vec3 low=fgPlaceRow(0,fgPlaceRoom).xyz,q=clamp((p+n*.12-low)/(fgPlaceRow(1,fgPlaceRoom).xyz-low)*cells.xyz,vec3(.5),cells.xyz-.5)+first.xyz,axes=n*n;
  float part=0.;
  for(int k=0;k<3;k++){
    if(axes[k]<.001)continue;
    seen=textureLod(fgPlaceSky,(q+vec3(0.,0.,(float(2*k)+(n[k]>0.?0.:1.))*cells.z))/fgPlaceDeep,0.);
    vec3 one=fgPlaceOpen(seen.rgb)*axes[k];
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
    mat2 turn=mat2(box.w,extent.w,-extent.w,box.w);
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
const placeWalls = `
if(fgPlaceHit){
  vec4 lamp=fgPlaceLamp(fgPlaceRoom);
  vec3 way=lamp.xyz-fgRoomP;
  way/=max(length(way),.001);
  vec3 seenWay=normalize((viewMatrix*vec4(transpose(mat3(fgRoomInverse))*way,0.)).xyz);
  float facing=dot(way,fgRoomN),bent=dot(geometryNormal,seenWay);
  /*lean*/
  // Grooves and planks turn the light a little. Of the main lamp's part all of it, of the rest half.
  float relief=clamp(1.+(bent-facing)/max(facing,.35),.35,1.7),part=fgPlacePart;
  float now=lamp.w;
  ivec2 list=ivec2(fgPlaceMoves(fgPlaceRoom));
  if(list.y>0&&part>.004)now*=fgPlaceMoving(lamp.xyz,fgRoomP,list);
  vec3 light=fgPlaceLight*(part*now*relief+(1.-part)*(.5+.5*relief));
  #ifdef STANDARD
  if(bent>0.&&part>.01)reflectedLight.directSpecular+=fgPlaceLight*(part*now*PI)*BRDF_GGX(seenWay,geometryViewDir,geometryNormal,material);
  #endif
  reflectedLight.directDiffuse+=light*material.diffuseColor;
}
`;
export const placeChunk = (lights: string) => "fgPlaceRead(fgRoomP,fgRoomN);\n" + lights + placeWalls;

export const placeFill = `
// The probes' part goes out with the rest of the ambient light, below.
vec3 fgSpill=vec3(0.);
void fgRoomFill(inout vec3 ambient,inout vec3 direct,vec3 albedo,vec3 p,vec3 n,float inside,float openness) {
  if(!fgPlaceHit)return;
  // The sky's part, and what the walls throw back, are in the picture.
  ambient=vec3(0.);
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

type Mood = { book: PlaceBook; walls: T.DataArrayTexture; pieces: T.Data3DTexture; sky: T.Data3DTexture; rows: T.DataTexture; index: T.DataTexture; at: [number, number, number]; hash: [number, number, number]; base: number[]; span: number[] };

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
  const entries = [...lists.values()].reduce((n, l) => n + l.length, 0), sheets = wide, first = sheets + 2 * book.sheets.length, last = first + entries;
  const pages = new Float32Array(4 * wide * Math.ceil((last + 2 * slots) / wide)), index = new Uint16Array(2 * 512 * Math.ceil(rows / 512));
  book.sheets.forEach((s, i) => pages.set([s.x, s.y, s.layer, 1 / book.rooms[s.room]!.pitch, s.u0, s.v0, s.w, s.h], 4 * (sheets + 2 * i)));
  let n = 0;
  for (const [row, list] of lists) { index[2 * row] = n; index[2 * row + 1] = list.length; for (const [id, o] of list) pages.set([id, o, book.sheets[id]!.turned ? 1 : 0, 0], 4 * (first + n++)); }
  const sort = sortPieces(book.pieces.map(p => p.origin));
  if (sort) for (const p of book.pieces) {
    const room = Math.max(0, book.rooms.findIndex(r => p.min.every((v, k) => v + p.size[k]! * bodyPitch / 2 >= r.min[k]! && v + p.size[k]! * bodyPitch / 2 <= r.max[k]!)));
    pages.set([...p.origin, room + 1, ...p.min.map((v, k) => p.at[k]! - v / bodyPitch), 0], 4 * (last + 2 * slotOf(p.origin, sort.shift, sort.salt, sort.down)));
  }
  return { base, span, rows: index, pages, at: [sheets, first, last] as [number, number, number], hash: sort ? [sort.shift, sort.salt, sort.down] as [number, number, number] : [0, 1, 0] as [number, number, number], entries };
}

const four = () => Array.from({ length: placeRooms }, () => new T.Vector4());
export class PlaceLight {
  /** Each room's strongest lamp beside its main one, for relief (close-lamps.ts): where it is and what it gives a metre away. */
  readonly beside = four();
  readonly uniforms = {
    fgPlaceOn: { value: false },
    fgPlaceRows: { value: null as T.DataTexture | null }, fgPlaceBook: { value: null as T.DataTexture | null }, fgPlaceAt: { value: new T.Vector3() }, fgPlaceHash: { value: new T.Vector4() },
    fgPlaceWalls: { value: null as T.DataArrayTexture | null }, fgPlacePieces: { value: null as T.Data3DTexture | null }, fgPlaceSky: { value: null as T.Data3DTexture | null },
    fgPlaceWide: { value: new T.Vector3(1, 1, 1) }, fgPlacePiece: { value: new T.Vector3(1, 1, 1) }, fgPlaceDeep: { value: new T.Vector3(1, 1, 1) },
    fgPlaceMin: { value: four() }, fgPlaceMax: { value: four() }, fgPlaceCells: { value: four() }, fgPlaceFirst: { value: four() }, fgPlaceLamp: { value: four() },
    fgPlaceMoves: { value: new Int32Array(2 * placeRooms) },
    fgPlaceBody: { value: Array.from({ length: bodies }, () => new T.Vector4()) }, fgPlaceHalf: { value: Array.from({ length: bodies }, () => new T.Vector4()) },
  };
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
  get ready() { return !!this.shown; }
  get mood() { return this.shown?.book.mood ?? ""; }
  has(mood: string) { return this.moods.has(mood); }
  /** What of it is on the graphics chip, in bytes. */
  get bytes() { return [...this.moods.values()].reduce((n, m) => n + [m.walls, m.pieces, m.sky, m.rows, m.index].reduce((s, t) => s + (t.image.data as Uint8Array).byteLength, 0), 0); }

  add({ book, walls, furniture, air }: PlaceFile) {
    if (book.rooms.length > placeRooms) throw Error("This place has too many rooms for one picture.");
    const soft = <M extends T.DataArrayTexture | T.Data3DTexture>(map: M) => { map.minFilter = map.magFilter = T.LinearFilter; map.needsUpdate = true; return map; };
    const { base, span, rows, pages, at, hash } = placeTables(book);
    const list = new T.DataTexture(rows, 512, rows.length / 1024, T.RGIntegerFormat, T.UnsignedShortType), index = new T.DataTexture(pages, wide, pages.length / 4 / wide, T.RGBAFormat, T.FloatType);
    list.internalFormat = "RG16UI"; list.needsUpdate = index.needsUpdate = true;
    index.onUpdate = () => this.uploaded.add(index);
    this.drop(this.moods.get(book.mood));
    this.moods.set(book.mood, { book, base, span, at, hash, rows: list, index, walls: soft(new T.DataArrayTexture(walls as Uint8Array<ArrayBuffer>, ...book.walls)), pieces: soft(new T.Data3DTexture(furniture as Uint8Array<ArrayBuffer>, ...book.furniture)), sky: soft(new T.Data3DTexture(air as Uint8Array<ArrayBuffer>, ...book.air)) });
  }
  /** All at once, between two frames. */
  show(name: string) {
    const mood = this.moods.get(name), u = this.uniforms;
    if (!mood || mood === this.shown) return !!mood;
    const { book } = mood;
    this.shown = mood;
    u.fgPlaceRows.value = mood.rows; u.fgPlaceBook.value = mood.index; u.fgPlaceWalls.value = mood.walls; u.fgPlacePieces.value = mood.pieces; u.fgPlaceSky.value = mood.sky;
    u.fgPlaceAt.value.set(...mood.at); u.fgPlaceHash.value.set(...mood.hash, 0);
    u.fgPlaceWide.value.set(...book.walls); u.fgPlacePiece.value.set(...book.furniture); u.fgPlaceDeep.value.set(...book.air);
    for (let i = 0; i < placeRooms; i++) {
      const r = book.rooms[i];
      // A room that isn't there holds no point.
      if (!r) { u.fgPlaceMin.value[i]!.set(noSheet, noSheet, noSheet, 0); u.fgPlaceMax.value[i]!.set(-noSheet, -noSheet, -noSheet, 0); continue; }
      u.fgPlaceMin.value[i]!.set(...r.min, mood.base[i]!); u.fgPlaceMax.value[i]!.set(...r.max, mood.span[i]!);
      u.fgPlaceCells.value[i]!.set(...r.air, 0); u.fgPlaceFirst.value[i]!.set(...r.airAt, 0);
      u.fgPlaceLamp.value[i]!.set(...r.lamp, 1);
    }
    u.fgPlaceOn.value = true;
    this.send();
    return true;
  }
  /** Whether the rooms that stand here are those of the picture. That it is up to date in full is for the build to say (place-light.test.ts). */
  fits(b: Pick<Blockout, "state">) {
    const now = b.state.blocks.filter(r => r.type === "room" && !r.sketch);
    return [...this.moods.values()].every(({ book }) => book.rooms.length === now.length && book.rooms.every((r, i) => { const q = now[i]!; return [q.x, q.y, q.z].every((v, k) => Math.abs(v / 1000 - r.min[k]!) < .001) && [q.w, q.h, q.d].every((v, k) => Math.abs(v / 1000 - r.max[k]! + r.min[k]!) < .001); }));
  }

  /**
   * The light of the air at a point of the place, for things its own programs don't draw (sdk item-light.ts): six colours,
   * +x, -x, +y, -y, +z, -z, as they are now, and the part of them that comes from the room's main lamp. The same numbers
   * the walls' programs read, mixed between the eight cells around the point. The room it is in, or -1.
   */
  air(at: { x: number; y: number; z: number }, light: Float32Array, lamp: Float32Array) {
    const m = this.shown, p = [at.x, at.y, at.z];
    const room = m ? m.book.rooms.findIndex(r => p.every((v, k) => v >= r.min[k]! && v <= r.max[k]!)) : -1;
    if (!m || room < 0) return -1;
    const r = m.book.rooms[room]!, [W, H] = m.book.air, data = m.sky.image.data as unknown as Uint8Array, now = this.uniforms.fgPlaceLamp.value[room]!.w;
    const q = p.map((v, k) => Math.min(r.air[k]! - 1, Math.max(0, (v - r.min[k]!) / (r.max[k]! - r.min[k]!) * r.air[k]! - .5)));
    light.fill(0); lamp.fill(0);
    for (let corner = 0; corner < 8; corner++) {
      let share = 1;
      const cell = q.map((v, k) => { const low = Math.floor(v), on = corner >> k & 1; share *= on ? v - low : 1 - v + low; return r.airAt[k]! + low + on; });
      if (share <= 0) continue;
      for (let way = 0; way < 6; way++) {
        const o = 4 * (cell[0]! + W * (cell[1]! + H * (cell[2]! + way * r.air[2]!))), part = data[o + 3]! / 255;
        for (let c = 0; c < 3; c++) {
          const v = share * placeOpen(data[o + c]!);
          lamp[3 * way + c]! += v * part * now;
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
  send() {
    const book = this.shown?.index;
    if (!book) return;
    const u = this.uniforms, data = book.image.data as unknown as Float32Array, moves = u.fgPlaceMoves.value;
    let first = 4 * wide, last = -1;
    const put = (at: number, v: number) => {
      const n = Math.fround(v);
      if (data[at] !== n) { data[at] = n; first = Math.min(first, at); last = Math.max(last, at); }
    };
    [u.fgPlaceMin.value, u.fgPlaceMax.value, u.fgPlaceCells.value, u.fgPlaceFirst.value, u.fgPlaceLamp.value, undefined, u.fgPlaceBody.value, u.fgPlaceHalf.value, this.beside].forEach((list, row) => list?.forEach((v, i) => {
      const at = 4 * (row * tableWide + i);
      put(at, v.x); put(at + 1, v.y); put(at + 2, v.z); put(at + 3, v.w);
    }));
    for (let i = 0; i < placeRooms; i++) { const at = 4 * (5 * tableWide + i); put(at, moves[2 * i]!); put(at + 1, moves[2 * i + 1]!); }
    if (last < 0) return;
    // Only the first row moves. Merge pending writes until Three consumes
    // them, rounding out to whole RGBA texels for texSubImage2D.
    if (this.canvas && this.uploaded.has(book)) {
      const pending = book.updateRanges[0];
      if (pending) {
        first = Math.min(first, pending.start);
        last = Math.max(last, pending.start + pending.count - 1);
        book.clearUpdateRanges();
      }
      const start = first & ~3;
      book.addUpdateRange(start, (last | 3) + 1 - start);
    }
    book.needsUpdate = true;
  }

  private readonly rowsNow: number[] = [];
  private readonly restNow: number[] = [];
  /** Once a frame: what moves, room by room. Nothing here looks at where the visitor is. */
  frame(_b: Blockout, fx: Pick<Workshop, "fixtures" | "list" | "models">) {
    if (!this.shown) return;
    const u = this.uniforms, rows = this.rowsNow, rest = this.restNow, { rooms } = this.shown.book;
    rows.length = rest.length = 0;
    for (const [id, m] of fx.fixtures) {
      const site = fx.list[id];
      if (m.visible && site?.kind === "Crate" && !site.studioBody) rows.push(m.position.x, m.position.y, m.position.z, m.scale.x / 2, m.scale.y / 2, m.scale.z / 2, Math.cos(m.rotation.y), Math.sin(m.rotation.y));
    }
    fx.models?.roomCasters(rows, rest);
    let n = 0;
    for (let i = 0; i < rooms.length; i++) {
      const r = rooms[i]!, from = n;
      if (r.main >= 0) for (let at = 0; at < rows.length && n < bodies; at += roomStride) {
        // Furniture at rest is in the picture.
        if (rest.includes(at) || [0, 1, 2].some(k => rows[at + k]! < r.min[k]! || rows[at + k]! > r.max[k]!)) continue;
        u.fgPlaceBody.value[n]!.set(rows[at]!, rows[at + 1]!, rows[at + 2]!, rows[at + 6]!);
        u.fgPlaceHalf.value[n++]!.set(rows[at + 3]!, rows[at + 4]!, rows[at + 5]!, rows[at + 7]!);
      }
      u.fgPlaceMoves.value[2 * i] = from; u.fgPlaceMoves.value[2 * i + 1] = n - from;
    }
    this.send();
  }
  private drop(m?: Mood) { if (m) for (const map of [m.walls, m.pieces, m.sky, m.rows, m.index]) map.dispose(); }
  dispose() {
    this.watch(undefined);
    for (const m of this.moods.values()) this.drop(m);
    this.moods.clear(); this.shown = undefined; this.uniforms.fgPlaceOn.value = false;
  }
}
