import * as T from "three";

// Brass cap, dark cage, honey glass and a bent carrying loop. One unlit draw and no extra lamp.
export function lanternMarker() {
  const xyz: number[] = [], rgb: number[] = [];
  type Point = [number, number, number];
  function quad(a: Point,b: Point,c: Point,d: Point,tint: number) {
    const color = new T.Color(tint);
    for (const p of [a,b,c,a,c,d]) { xyz.push(...p); rgb.push(color.r,color.g,color.b); }
  }
  function ring(y: number,r: number,i: number): Point {
    return [r*Math.cos(i*Math.PI/4),y,r*Math.sin(i*Math.PI/4)];
  }
  const bands = [[-.13,.055],[-.11,.083],[-.09,.083],[-.08,.062],[.066,.062],[.071,.095],[.09,.09],[.122,.033],[.137,.033]];
  for (let i=0;i<8;i++) {
    for (let j=0;j<bands.length-1;j++) {
      const [y,r]=bands[j], [top,w]=bands[j+1];
      quad(ring(y,r,i),ring(top,w,i),ring(top,w,i+1),ring(y,r,i+1),
        j===3 ? (i%2 ? 0xffdb78 : 0xfff4bd) : [0x724021,0xe2ae54,0x38281d,0,0x533118,0xc58b43,i%2 ? 0x714126:0x965c30,0x30231e][j]);
    }
    if (i%2===0) quad(ring(-.085,.068,i-.1),ring(.07,.068,i-.1),ring(.07,.068,i+.1),ring(-.085,.068,i+.1),0x38281d);
    const loop = (a:number,r:number):Point => [r*Math.cos(a*Math.PI/8),.125+r*Math.sin(a*Math.PI/8),0];
    quad(loop(i,.04),loop(i,.055),loop(i+1,.055),loop(i+1,.04),0x513322);
  }
  return new T.BufferGeometry().setAttribute("position",new T.Float32BufferAttribute(xyz,3))
    .setAttribute("color",new T.Float32BufferAttribute(rgb,3));
}

// Keep both the name and the handle clear of the rim. Move the marker only, never the view.
export function keepInView(camera: () => T.Camera | null) {
  const v = new T.Vector3();
  return (space:T.Object3D,p:T.Vector3,width:number,height:number) => {
    const c = camera();
    if (!c) return;
    v.copy(p).applyMatrix4(space.matrixWorld).applyMatrix4(c.matrixWorldInverse);
    if (v.z >= -.1) return;
    const scale = space.matrixWorld.getMaxScaleOnAxis() / -v.z;
    const x = Math.max(.05,.88 - width * .5 * scale * c.projectionMatrix.elements[0]);
    const y = Math.max(.05,.84 - height * scale * c.projectionMatrix.elements[5]);
    v.applyMatrix4(c.projectionMatrix);
    if (Math.abs(v.x)<=x && v.y<=y && v.y>=-.76) return;
    v.x=T.MathUtils.clamp(v.x,-x,x);
    v.y=T.MathUtils.clamp(v.y,-.76,y);
    p.copy(space.worldToLocal(v.unproject(c)));
  };
}
