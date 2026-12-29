import { crc32, deflateSync } from "node:zlib";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { furnitureModels } from "../src/furniture-models.js";
import { furnitureUse } from "../src/furniture-labels.js";
import { nameOf } from "../src/studio-names.js";
import { prepareModel } from "../src/studio-export.js";
import { modelTriangles } from "../src/studio-assets.js";

// The exporter needs just putImageData and PNG encoding for Studio's RGBA tiles.
// Keep real pixels, geometry, GLTFExporter and the kit's item checks in this offline test.
function word(n: number) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}
function chunk(type: string, data: Buffer) {
  const body = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([word(data.length), body, word(crc32(body))]);
}

beforeAll(() => {
  vi.stubGlobal("FileReader", class {
    result?: ArrayBuffer;
    onloadend?: () => void;
    async readAsArrayBuffer(blob: Blob) {
      this.result = await blob.arrayBuffer();
      this.onloadend!();
    }
  });
  vi.stubGlobal("ImageData", class {
    constructor(readonly data: Uint8ClampedArray) {}
  });
  vi.stubGlobal("OffscreenCanvas", class {
    width = 1;
    height = 1;
    data!: Uint8ClampedArray;
    getContext() { return this; }
    putImageData(image: ImageData) { this.data = image.data; }
    async convertToBlob() {
      const { width, height, data } = this;
      expect(data.length).toBe(width * height * 4);
      const stride = width * 4;
      const rows = Buffer.alloc((stride + 1) * height);
      for (let y = 0; y < height; y++)
        rows.set(data.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
      const header = Buffer.concat([word(width), word(height), Buffer.from([8, 6, 0, 0, 0])]);
      return new Blob([Buffer.from("89504e470d0a1a0a", "hex"), chunk("IHDR", header),
        chunk("IDAT", deflateSync(rows)), chunk("IEND", Buffer.alloc(0))], { type: "image/png" });
    }
  });
});
afterAll(() => vi.unstubAllGlobals());

for (const [name, build] of Object.entries(furnitureModels)) {
  it("exports " + name + " as a checked placeable GLB", async () => {
    const model = build();
    const title = nameOf(model);
    expect(title.toLowerCase()).toContain(name);
    const made = await prepareModel(model, title);
    expect(made.item.fits).toEqual(["place"]);
    expect(made.item.summary).toBe(furnitureUse);
    expect(made.count.triangles).toBe(modelTriangles(model));
    expect(made.count.meshes).toBe(new Set(model.parts.map(p => p.finish)).size);
    expect(made.files.script).toBeUndefined();
    model.parts[0].x++;
    expect(nameOf(model)).toBe("");
    expect((await prepareModel(model, title)).item.summary).toBeUndefined();
  });
}
