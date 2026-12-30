import { roomBounce, roomBoxes } from "./room-bounce.js";
import type { ProbeJob } from "./probe-field.js";
import { ProbeSolver } from "./probe-solve.js";
import type { RoomJob } from "./room-depth.js";
import { RoomRaster } from "./room-raster.js";
import { bakeMask, type MaskJob } from "./room-mask-bake.js";
import { composeLight, type LitJob } from "./room-lit-bake.js";
import type { ShareKeep } from "./room-share-bake.js";

let probes: ProbeSolver | undefined;
let roomRaster: RoomRaster | undefined;
let roomShapes: ReturnType<typeof roomBoxes> = [];
let shares: ShareKeep | undefined;
self.onmessage = ({data}:MessageEvent<ProbeJob | RoomJob | MaskJob | LitJob>) => {
  if ("lit" in data) {
    if (!shares) throw Error("Nothing was baked to light.");
    const result = composeLight(shares, data);
    self.postMessage(result,{transfer:[result.data.buffer]});
    return;
  }
  if ("mask" in data) {
    const {keep, ...result} = bakeMask(data);
    shares=keep;
    self.postMessage(result,{transfer:result.shares?[result.data.buffer,result.shares.data.buffer]:[result.data.buffer]});
    return;
  }
  if ("room" in data) {
    const result = (roomRaster ??= new RoomRaster()).draw(data);
    if(data.boxes)roomShapes=roomBoxes(data.boxes,data.colors);
    const bounce=data.bounce?roomBounce(data,roomShapes):undefined;
    self.postMessage({...result,bounce},{transfer:bounce?[result.pixels.buffer,bounce.buffer]:[result.pixels.buffer]});
    return;
  }
  const result=(probes ??= new ProbeSolver()).solve(data);
  self.postMessage(result,{transfer:[result.data.buffer]});
};
