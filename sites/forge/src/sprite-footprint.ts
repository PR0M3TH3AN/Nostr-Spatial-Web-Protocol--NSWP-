import * as T from "three";

// The eight tangent lines enclose the entire circular mask. Clip the
// transparent corners before rasterization, retaining one instanced draw.
export function spriteFootprint(g: T.InstancedBufferGeometry) {
  const r = .5, k = r * (Math.SQRT2 - 1);
  g.setAttribute("position", new T.Float32BufferAttribute([
    -k,-r,0,  k,-r,0,  r,-k,0,  r,k,0,
     k, r,0, -k, r,0, -r, k,0, -r,-k,0,
  ],3));
  g.setIndex([0,1,2, 0,2,3, 0,3,4, 0,4,5, 0,5,6, 0,6,7]);
}
