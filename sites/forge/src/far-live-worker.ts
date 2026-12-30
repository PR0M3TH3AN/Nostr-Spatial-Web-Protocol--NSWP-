import { capture } from "./far-capture.js";
import type { Capture } from "./far-layout.js";

// One request in flight across both kinds. All modelling, skinning and
// supersampling run off the page. Only packed, unlit pixels travel back.
self.onmessage = ({data}: MessageEvent<Capture>) => {
  try {
    const task = capture(data);
    let result = task.next();
    while (!result.done) result = task.next();
    const { pixels, frame } = result.value;
    self.postMessage(result.value, { transfer: frame.walk ? [pixels.buffer,frame.walk.buffer] : [pixels.buffer] });
  } catch (error) {
    self.postMessage({error:String(error)});
  }
};
