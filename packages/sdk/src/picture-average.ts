// A picture's far-room colour, in a module of its own so the engine script takes it without the Three.js page code.
/**
 * The average colour of a picture's middle band (the far room: not its sky, not its floor), in linear light, 0 to 1 each
 * (docs/plans/door-glow-from-its-picture.md): drawn down to 32x16 and the middle eight rows read. Once, as a picture is
 * decoded, never each frame. Null where the page has no canvas to read it with.
 */
export function pictureAverage(image: CanvasImageSource): [number, number, number] | null {
  try {
    const canvas: OffscreenCanvas | HTMLCanvasElement | null = typeof OffscreenCanvas === "function" ? new OffscreenCanvas(32, 16) : typeof document !== "undefined" ? Object.assign(document.createElement("canvas"), { width: 32, height: 16 }) : null;
    const g = canvas?.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null | undefined;
    if (!g || typeof g.getImageData !== "function") return null;
    g.drawImage(image, 0, 0, 32, 16);
    const px = g.getImageData(0, 4, 32, 8).data;
    const linear = (c: number) => {
      const v = c / 255;
      return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    let r = 0;
    let gr = 0;
    let b = 0;
    const n = px.length / 4;
    if (!n) return null;
    for (let i = 0; i < px.length; i += 4) {
      r += linear(px[i]!);
      gr += linear(px[i + 1]!);
      b += linear(px[i + 2]!);
    }
    return [r / n, gr / n, b / n];
  } catch {
    return null;
  }
}
