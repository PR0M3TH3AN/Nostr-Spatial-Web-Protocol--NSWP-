import type { Plane } from "three";

// Local bounds for consecutive triangles. Keep the original draw order and
// never rebuild an index buffer as the camera turns.
export const bandIndices = 64 * 3;
export function triangleBands(position: ArrayLike<number>, index: ArrayLike<number>,
  start=0, count=index.length, wall?: ArrayLike<number>, lift?: ArrayLike<number>) {
  const boxes = new Float32Array(6 * Math.ceil(count / bandIndices));
  for (let k=0, b=0; k<count; k+=bandIndices,b+=6) {
    const end = Math.min(k+bandIndices,count);
    let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
    for (let i=k; i<end; i++) {
      const v=index[start+i]!, j=3*v;
      const x=position[j]!, y=position[j+1]!, z=position[j+2]!;
      x0=Math.min(x0,x); y0=Math.min(y0,y); z0=Math.min(z0,z);
      x1=Math.max(x1,x); y1=Math.max(y1,y); z1=Math.max(z1,z);
      if (wall && lift) {
        const h=lift[v]!, u=x+h*wall[j]!, t=y+h*wall[j+1]!, w=z+h*wall[j+2]!;
        x0=Math.min(x0,u); y0=Math.min(y0,t); z0=Math.min(z0,w);
        x1=Math.max(x1,u); y1=Math.max(y1,t); z1=Math.max(z1,w);
      }
    }
    boxes[b]=x0-.005; boxes[b+1]=y0-.005; boxes[b+2]=z0-.005;
    boxes[b+3]=x1+.005; boxes[b+4]=y1+.005; boxes[b+5]=z1+.005;
  }
  return boxes;
}

// Only the side planes. A shader may bias clip Z.
function outside(planes: readonly Plane[], boxes: Float32Array, b: number) {
  for (let i=0; i<4; i++) {
    const {normal:n,constant:d}=planes[i]!;
    if (n.x*boxes[b+(n.x>0?3:0)]! + n.y*boxes[b+(n.y>0?4:1)]! +
        n.z*boxes[b+(n.z>0?5:2)]! + d < 0) return true;
  }
  return false;
}
export function firstIndex(planes: readonly Plane[], boxes: Float32Array, count: number) {
  let b=0;
  while (b<boxes.length && outside(planes,boxes,b)) b+=6;
  return Math.min(count,b/6*bandIndices);
}
export function endIndex(planes: readonly Plane[], boxes: Float32Array, count: number) {
  let b=boxes.length;
  while (b && outside(planes,boxes,b-6)) b-=6;
  return Math.min(count,b/6*bandIndices);
}
