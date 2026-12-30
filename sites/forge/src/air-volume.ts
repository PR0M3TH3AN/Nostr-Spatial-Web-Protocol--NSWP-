// One picture in three dimensions for all that is known of the air around walls: how close they stand (contact.ts) and what light comes
// back there (probe-field.ts). A headset's chip lets a program read sixteen pictures, and the walls of the fullest rooms use every one:
// so the bounced light takes none of its own. The contact field's 128 layers lie four deep in the four colours of the first 33, whose
// last repeats the first of the next colour, and the probes' slabs lie side by side in the sixteen behind.
import * as T from "three";
import { across, high, slabs } from "./probe-field.js";

export const wide = 128, tall = 64, deep = 128;
const share = deep / 4, front = share + 1, layers = front + across, tiles = wide / across, rows = high * Math.ceil(2 * slabs / tiles);

export const airPars = `
uniform highp sampler3D fgAir;
float fgContact(vec3 at){
  float z=clamp(at.z*${deep}.-.5,0.,${deep - 1}.),k=min(3.,floor(z/${share}.));
  vec4 v=textureLod(fgAir,vec3(at.xy,(z-${share}.*k+.5)/${layers}.),0.);
  return k<.5?v.r:k<1.5?v.g:k<2.5?v.b:v.a;
}
vec4 fgProbeAt(ivec3 p,int slab){return texelFetch(fgAir,p+ivec3((slab%${tiles})*${across},(slab/${tiles})*${high},${front}),0);}
// \`p\` in places, from the middle of the first one, and never past the last: a slab's neighbour is another slab.
vec4 fgProbeSmooth(vec3 p,int slab){return textureLod(fgAir,(p+.5+vec3((slab%${tiles})*${across},(slab/${tiles})*${high},${front}))/vec3(${wide}.,${tall}.,${layers}.),0.);}
`;

type Copier = Pick<T.WebGLRenderer, "copyTextureToTexture">;
export class AirVolume {
  private readonly data = new Uint8Array(4 * wide * tall * layers);
  readonly map = new T.Data3DTexture(this.data, wide, tall, layers);
  private readonly part = new T.Data3DTexture(new Uint8Array(4 * wide * rows * across), wide, rows, across);
  private readonly at = new T.Vector3(0, 0, front);
  constructor() { this.map.minFilter = this.map.magFilter = T.LinearFilter; this.map.needsUpdate = true; }

  /** The contact field, a byte a cell. */
  contacts(field: Uint8Array) {
    const layer = wide * tall, { data } = this;
    for (let k = 0; k < 4; k++) for (let z = 0; z < front; z++) {
      const from = layer * Math.min(deep - 1, share * k + z), to = 4 * layer * z + k;
      for (let i = 0; i < layer; i++) data[to + 4 * i] = field[from + i]!;
    }
    this.map.needsUpdate = true;
  }
  /** The probes' slabs, one behind the other. Only their own corner goes to the chip. */
  probes(slab: Uint8Array, renderer?: Copier) {
    const part = this.part.image.data as Uint8Array, row = 4 * across;
    for (let s = 0; s < 2 * slabs; s++) for (let z = 0; z < across; z++) for (let y = 0; y < high; y++) {
      const from = row * (y + high * (z + across * s)), line = slab.subarray(from, from + row), x = across * (s % tiles), v = y + high * Math.floor(s / tiles);
      part.set(line, 4 * (x + wide * (v + rows * z)));
      this.data.set(line, 4 * (x + wide * (v + tall * (front + z))));
    }
    if (renderer) renderer.copyTextureToTexture(this.part, this.map, null, this.at);
    else this.map.needsUpdate = true;
  }
}
