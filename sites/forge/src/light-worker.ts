import type { Solve } from "./probe-grid.js";
import { solve } from "./probe-solve.js";
import type { RoomJob } from "./room-depth.js";
import { RoomRaster } from "./room-raster.js";

let roomRaster: RoomRaster | undefined;
self.onmessage = ({data}:MessageEvent<Solve | RoomJob>) => {
  if ("room" in data) {
    const result = (roomRaster ??= new RoomRaster()).draw(data);
    self.postMessage(result,{transfer:[result.pixels.buffer]});
    return;
  }
  const result=solve(data);
  self.postMessage(result,{transfer:[result.data.buffer]});
};
