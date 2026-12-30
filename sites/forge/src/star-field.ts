import * as T from "three";

// Hardware selects the face and cell with one nearest fetch. XYZ points at
// the source, its length encodes temperature, and A is linear intensity.
// No sRGB conversion, interpolation, mip chain or per-eye state.
const side = 84;
let shared: T.CubeTexture<T.DataTexture> | undefined;
let pending: Generator<void> | undefined;

function* catalog() {
  const faces = Array.from({length:6},()=>new T.DataTexture(
    new Uint16Array(side*side*4),side,side,T.RGBAFormat,T.HalfFloatType));
  let seed = 321357;
  const random = () => (seed = (Math.imul(1664525,seed)+1013904223)>>>0) / 4294967296;
  const half = T.DataUtils.toHalfFloat;
  // Work directly in cube coordinates so the fragment program can
  // sample the ray without a projection warp. Inverse GLES face order.
  const span=2/side;
  let flux=0;
  function put(face:number,i:number,j:number) {
    const u=(i+.5)*span-1,v=(j+.5)*span-1;
    const len=Math.sqrt(1+u*u+v*v);
    // A tilted band of faint stars, broken into patches. Use sky
    // directions so the band continues across faces. The brightest
    // stars remain scattered over the whole sphere.
    const x0=face===0?1:face===1?-1:face===5?-u:u;
    const y0=face===2?1:face===3?-1:-v;
    const z0=face===0?-u:face===1?u:face===2?v:face===3?-v:face===4?1:-1;
    const rank=random();
    const band=Math.abs(.58*x0+.47*y0+.665*z0)/len;
    const gathering=rank>.65?1:.66+Math.max(0,1-2.5*band)*
      (1.7+.85*Math.sin((16*x0-10*y0+8*z0)/len));
    // Solid angle falls off toward the corners as the inverse cube.
    if(random()*len*len*len > 7200/(Math.PI*side*side)*gathering)return;
    // Keep the core clear of every cell edge even in a 390-high view.
    const guard=.0105*len;
    const x=u+(random()-.5)*Math.max(0,span-guard*Math.sqrt(1+u*u));
    const y=v+(random()-.5)*Math.max(0,span-guard*Math.sqrt(1+v*v));
    const scale = (.5+(random()+random())*.5)/Math.sqrt(1+x*x+y*y);
    // Inverse of the GLES cube lookup, +X -X +Y -Y +Z -Z.
    const a = half(scale*(face===0?1:face===1?-1:face===5?-x:x));
    const b = half(scale*(face===2?1:face===3?-1:-y));
    const c = half(scale*(face===0?-x:face===1?x:face===2?y:face===3?-y:face===4?1:-1));
    // A small bright tail carries most of the integrated light.
    const data=faces[face].image.data!,k=4*(j*side+i);
    data[k]=a; data[k+1]=b; data[k+2]=c;
    const light=.003+.26*rank**2.5+.5*rank**5+16*rank**12;
    data[k+3]=half(light);
    flux+=light;
  }
  for(let f=0;f<6;f++){
    flux=0;
    for(let j=0;j<side;j++){
      for(let i=0;i<side;i++)put(f,i,j);
      if((j&7)===7)yield;
    }
    // A few rare bright stars now dominate the total. Keep equal light
    // per sixth of the sky while leaving the groups and dark gaps intact.
    // 1680 per face matches the integrated live atlas at Stars 70.
    const data=faces[f].image.data!,gain=1680/flux;
    for(let k=3;k<data.length;k+=4)if(data[k])data[k]=half(T.DataUtils.fromHalfFloat(data[k])*gain);
  }
  const map = new T.CubeTexture(faces);
  map.type = T.HalfFloatType;
  map.minFilter = map.magFilter = T.NearestFilter;
  map.generateMipmaps = false;
  map.needsUpdate = true;
  shared = map;
}

// The landing screen can schedule rows between frames. A live sky edit
// can finish the same job immediately, even halfway through preparation.
export function* prepareStars() {
  if (!shared) {
    const job = pending ??= catalog();
    // The landing screen flushes a frame at every yield. Batch cheap rows.
    let until = performance.now()+1.5;
    while (!job.next().done) {
      if (performance.now() < until) continue;
      yield;
      until = performance.now()+1.5;
    }
    pending = undefined;
  }
}
export function starField() {
  if (!shared) for (const _ of prepareStars()) { /* finish on first use */ }
  return shared!;
}
