import { MAX_BYTES, verify, type Revision } from "./library.js";
import { worldPreview } from "./world-preview.js";

// The thumbnail is optional. Never run a world, load dependencies or let a
// malformed local revision interfere with opening the saved-world list.
self.onmessage = async ({ data }: MessageEvent<{info:Revision; text:string}>) => {
  try {
    if (data.text.length > MAX_BYTES) throw Error("Oversized preview source.");
    const { recipe } = await verify(data.info, JSON.parse(data.text));
    const bitmap = worldPreview(recipe).transferToImageBitmap();
    self.postMessage(bitmap, { transfer: [bitmap] });
  } catch {
    self.postMessage(null);
  }
};
