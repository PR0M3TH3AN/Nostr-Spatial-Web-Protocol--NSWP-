import { roomBounce, roomBoxes } from "./room-bounce.js";
import type { Solve } from "./probe-grid.js";
import { solve } from "./probe-solve.js";
import type { RoomJob } from "./room-depth.js";
import { RoomRaster } from "./room-raster.js";
import { bakeMask, type MaskJob } from "./room-mask-bake.js";

let roomRaster: RoomRaster | undefined;
let roomShapes: ReturnType<typeof roomBoxes> = [];
self.onmessage = ({data}:MessageEvent<Solve | RoomJob | MaskJob>) => {
  if ("mask" in data) {
    const result = bakeMask(data);
    self.postMessage(result,{transfer:[result.data.buffer]});
    return;
  }
  if ("room" in data) {
    const result = (roomRaster ??= new RoomRaster()).draw(data);
    if(data.boxes)roomShapes=roomBoxes(data.boxes,data.colors);
    const bounce=data.bounce?roomBounce(data,roomShapes):undefined;
    self.postMessage({...result,bounce},{transfer:bounce?[result.pixels.buffer,bounce.buffer]:[result.pixels.buffer]});
    return;
  }
  const result=solve(data);
  self.postMessage(result,{transfer:[result.data.buffer]});
};
