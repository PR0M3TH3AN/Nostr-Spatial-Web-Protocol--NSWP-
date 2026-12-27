// Shared between the page, the light worker and the two shader projections.
// A row is centre, half size and the cosine and sine of the turn about Y.
export const roomStride = 8, roomSide = 384, roomSpan = 16, roomFace = roomSide / 6, roomSlots = 4;
export const roomRows = roomSide + roomFace * roomSlots;
export type RoomXYZ = [number, number, number];
export type RoomSun = { u: RoomXYZ; v: RoomXYZ; axis: RoomXYZ; centre: RoomXYZ };
export type RoomLamp = [...RoomXYZ, number];
export type RoomJob = {
  room: number;
  boxes?: Float32Array;
  colors?: Uint32Array;
  bounce?: RoomBounce;
  gates: number[];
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

export const roomPitch=.8;
export type RoomBounce = { centre:RoomXYZ; sun:RoomXYZ; bulbs:RoomXYZ[] };
