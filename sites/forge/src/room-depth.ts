// Shared between the page, the light worker and the two shader projections.
// A row is centre, half size and the cosine and sine of the turn about Y.
export const roomStride = 8, roomSide = 384, roomSpan = 16, roomFace = roomSide / 6, roomSlots = 4;
export const roomRows = roomSide + roomFace * roomSlots;
export type RoomXYZ = [number, number, number];
export type RoomSun = { u: RoomXYZ; v: RoomXYZ; axis: RoomXYZ; centre: RoomXYZ };
export type RoomLamp = [...RoomXYZ, number];
export type RoomJob = {
  room: number;
  host?:number;
  staticRoom?:boolean;
  interior?:RoomBounds;
  captureAt?:RoomXYZ;
  focus?:number;
  fit?:RoomFit;
  structureCount?:number;
  boxes?: Float32Array;
  colors?: Uint32Array;
  bounce?: RoomBounce;
  glass?:import("./room-glass.js").RoomGlass;
  gates: number[];
  holdField?:boolean;
  sun?: RoomSun;
  lamps: RoomLamp[];
  owners?: number[];
};

export function roomDot(a: RoomXYZ, b: RoomXYZ) {
  return a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
}

// Snap in light space. An eye moving within a patch leaves all three
// coordinates alone. Across a join the same ray goes through each texel.
export function roomSun(axis: RoomXYZ, eye: RoomXYZ, prior?: RoomSun): RoomSun {
  if (prior && Math.abs(axis[0]-prior.axis[0])<1e-8 &&
      Math.abs(axis[1]-prior.axis[1])<1e-8 && Math.abs(axis[2]-prior.axis[2])<1e-8 &&
      Math.abs(roomDot(prior.u,eye)-prior.centre[0])<4 &&
      Math.abs(roomDot(prior.v,eye)-prior.centre[1])<4 &&
      Math.abs(roomDot(prior.axis,eye)-prior.centre[2])<4) return prior;
  const [x,y,z] = axis, length = Math.hypot(x,z);
  const u: RoomXYZ = length < 1e-8 ? [1,0,0] : [z/length,0,-x/length];
  const v: RoomXYZ = [y*u[2], z*u[0]-x*u[2], -y*u[0]];
  const anchor = (a: RoomXYZ, i: number) => {
    const t = roomDot(a,eye);
    if (prior && Math.abs(t-prior.centre[i]) < 4) return prior.centre[i];
    return Math.round(t/4)*4;
  };
  return {u,v,axis:[...axis],centre:[anchor(u,0),anchor(v,1),anchor(axis,2)]};
}

export const roomPitch=.76;
export type RoomSky = { horizon:RoomXYZ; zenith:RoomXYZ; soil:RoomXYZ };
export type RoomBounce = { sky?:RoomSky; centre:RoomXYZ; sun:RoomXYZ; bulbs:RoomXYZ[] };

// In detail mode one texel in two on the finest lamp face lands
// exactly on the coarser sampling lattice, including at the edges.
export const roomCoarse=48,roomFine=2*roomCoarse-1;
export const roomWide=208,roomNear=320;
export type RoomFit={u:number;v:number;width:number;height:number};
export type RoomBounds={centre:RoomXYZ;half:RoomXYZ;cos:number;sin:number};

export function roomLayout(slot:number,focus?:number){
  const size=focus===undefined?roomFace:slot===focus?roomFine:roomCoarse;
  const start=roomSide**2+6*(slot*(focus===undefined?roomFace:roomCoarse)**2+
    (focus!==undefined&&focus>=0&&slot>focus?roomFine**2-roomCoarse**2:0));
  return {size,start};
}

export function roomFit(sun:RoomSun,r:RoomBounds){
  const {half:h,cos:c,sin:s}=r;
  const span=(a:RoomXYZ)=>2*(Math.abs(a[0]*c+a[2]*s)*h[0]+Math.abs(a[1])*h[1]+
    Math.abs(-a[0]*s+a[2]*c)*h[2]+.18);
  const width=span(sun.u),height=span(sun.v);
  if(Math.max(width,height)>roomSpan)return;
  return {u:roomDot(sun.u,r.centre),v:roomDot(sun.v,r.centre),width,height};
}


export function roomContains(room:RoomBounds|undefined,x:number,y:number,z:number){
  if(!room)return false;
  const dx=x-room.centre[0],dz=z-room.centre[2];
  return Math.abs(dx*room.cos+dz*room.sin)<=room.half[0] &&
    Math.abs(dz*room.cos-dx*room.sin)<=room.half[2] &&
    Math.abs(y-room.centre[1])<=room.half[1];
}
