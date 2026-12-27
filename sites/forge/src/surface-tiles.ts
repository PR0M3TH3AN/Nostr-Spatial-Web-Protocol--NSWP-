// Four sheets shared by buildings and model finishes. Distances below are
// in texels (1.95 mm at the default half metre, larger on plain plaster).
export const side = 256;
const mask = side - 1, area = side * side;
const tau = Math.PI * 2;
const at = (x: number, y: number) => (y & mask) * side + (x & mask);
const byte = (s: number) => Math.max(0, Math.min(255, Math.round(128 + 127 * s)));
const smooth = (x:number) => x*x*(3-2*x);
const mix = (a:number,b:number,t:number) => a+(b-a)*t;

export function fineTiles() {
  const pixels = new Uint8Array(area * 4 * 4);
  const height = new Float32Array(area);
  let seed = 0x471506;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const field=Float32Array.from({length:area},()=>random()-.5);
  // Periodic, smooth wear at a few physical sizes. Never evaluated per frame.
  function wear(x:number,y:number,n:number) {
    x*=n/side; y*=n/side;
    const i=Math.floor(x),j=Math.floor(y),u=smooth(x-i),v=smooth(y-j);
    const a=i&(n-1),b=(i+1)&(n-1),c=(j&(n-1))*side,d=((j+1)&(n-1))*side;
    return mix(mix(field[a+c],field[b+c],u),mix(field[a+d],field[b+d],u),v);
  }

  // RG are signed slopes. Include a wider baseline to catch side light on
  // the shoulders of a knot or a trowel mark. B is pigment, A is polish.
  function pack(layer: number, relief: number, polish: number) {
    let mean = 0;
    for (const h of height) mean += h / area;
    for (let y = 0; y < side; ++y) for (let x = 0; x < side; ++x) {
      const i = at(x, y), p = 4*(layer*area+i), h = height[i]-mean;
      const slope=(dx:number,dy:number) =>
        (height[at(x+dx,y+dy)]-height[at(x-dx,y-dy)]) +
        .38*(height[at(x+3*dx,y+3*dy)]-height[at(x-3*dx,y-3*dy)]);
      pixels[p] = byte(slope(1,0)*relief);
      pixels[p+1] = byte(slope(0,1)*relief);
      pixels[p+2] = byte(h);
      pixels[p+3] = byte(h*polish + .17*wear(x,y,8));
    }
  }

  // Continuous stock for both furniture and boards. Place the occasional
  // knot in board coordinates, independently of these repeating fibres.
  const rows = Float32Array.from({length:side}, (_,i) => .7*field[i]+.3*field[(i+1)&mask]);
  for (let y = 0; y < side; ++y) for (let x = 0; x < side; ++x) {
    const u=tau*x/side,v=tau*y/side;
    const t=y + 2.4*Math.sin(u+Math.sin(2*v)) + .6*Math.sin(4*u+v) + 3*wear(x,y,4);
    const j=Math.floor(t), fibre=mix(rows[j&mask],rows[(j+1)&mask],t-j);
    const ring=.5+.5*Math.cos(t*tau*14/side+.8*Math.sin(v*4+u));
    height[at(x,y)]=.34*fibre - .36*ring**3 + .34*wear(x,y,8);
  }
  pack(0,1.28,1.06);

  // Mineral. Dragged plaster leaves short crescents with a raised lip.
  // Larger irregular chips break up small pits in the same filtered sample.
  for (let y=0;y<side;y++) for(let x=0;x<side;x++) {
    height[at(x,y)]=.42*wear(x,y,8)+.30*wear(x,y,16)+.16*wear(x,y,32)+.08*(random()-.5)
      - .53*Math.max(0,wear(x*2,y,4)+.28*wear(x,y,16));
  }
  // Work in the blade's frame, then wrap back onto the sheet.
  for(let i=0;i<4;i++){
    const cx=Math.floor(random()*side),cy=Math.floor(random()*side),span=36+random()*29;
    const angle=tau*random(),c=Math.cos(angle),s=Math.sin(angle),bend=4+random()*12;
    const reach=Math.ceil(span+8);
    for(let y=-reach;y<=reach;y++)for(let x=-reach;x<=reach;x++){
      const t=(x*c+y*s)/span, a=y*c-x*s-bend*t*t;
      if(Math.abs(t)>=1 || Math.abs(a)>11)continue;
      height[at(cx+x,cy+y)]+=(1-t*t)**2*(.15*Math.exp(-a*a/6)-.11*Math.exp(-((a-3)**2)/15));
    }
  }
  // Torn, slanted cavities. A few deep chips among shallow aggregate.
  for(let i=0;i<370;i++){
    const cx=random()*side,cy=random()*side,r=i<12?3+random()*5:.8+1.9*random();
    const shear=random()*1.6-.8, aspect=.32+.6*random(), depth=.1+.52*random()**4;
    for(let y=Math.floor(cy-r);y<=cy+r;y++)for(let x=Math.floor(cx-2*r);x<=cx+2*r;x++){
      const u=(x-cx+shear*(y-cy))/r,v=(y-cy)/(r*aspect);
      const q=Math.abs(u)+Math.abs(v)+.46*field[at(x,y)];
      if(q<1)height[at(x,y)]-=depth*smooth(Math.min(1,(1-q)*1.6));
    }
  }
  pack(1,1.45,1.18);

  seed=895253151; // Keep brush marks and weave independent of the mineral recipe.
  // Painted steel. Discoloured runs taper down from a nick in the paint.
  // Interrupted scoring crosses fine directional brush strokes.
  for(let y=0;y<side;y++)for(let x=0;x<side;x++)
    height[at(x,y)]=.19*rows[y]+.48*wear(x,y,4)+.31*wear(x,y,16)+.045*(random()-.5);
  for(let i=0;i<14;i++){
    const cx=Math.floor(random()*side),cy=Math.floor(random()*side),len=14+random()*81;
    for(let j=0;j<len;j++)for(let k=-6;k<=6;k++){
      const x=k+.8*Math.sin(j*.14),w=1.2+3*(1-j/len);
      height[at(cx+k,cy-j)]-=Math.max(0,1-Math.abs(x)/w)*(.34+.36*Math.exp(-j*.4))*(1-j/len);
    }
  }
  for (let i=0; i<260; i++) {
    const x=Math.floor(random()*side),y=random()*side;
    const length=8+Math.floor(83*random()),slope=(random()-.5)*(i%9 ? .055 : .64);
    for(let j=0;j<length;j++){
      const t=y+slope*j,k=Math.floor(t),f=t-k;
      const cut=.48*Math.sin(Math.PI*j/length);
      height[at(x+j,k)]-=(1-f)*cut;
      height[at(x+j,k+1)]-=f*cut;
    }
  }
  pack(2,1.36,1.42);

  // Cloth. Shallow puckers pull the crossing threads along with them.
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
    const fold=wear(x,y,8),u=tau*(x+1.8*fold)/8,v=tau*(y+fold)/8;
    height[at(x,y)]=.44*fold+.12*(Math.cos(2*u)+Math.cos(2*v))
      +.24*Math.cos(u)*Math.cos(v)*(Math.cos(2*u)-Math.cos(2*v))+.045*(random()-.5);
  }
  pack(3,.93,1.07);
  return pixels;
}
