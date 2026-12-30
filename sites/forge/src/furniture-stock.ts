import { cage, type Op } from "./studio-cage.js";
import { Draft, type Model, type Part } from "./studio-model.js";

export type Finish = Part["finish"];
type Size = [x: number, y: number, z: number, width: number, height: number, depth: number];
export const sides = [-1, 1];

// Stock dimensions and centres in millimetres, floor at zero, front towards +Z.
// One Studio change per model. No render geometry or preview-only details.
export function make(build: (stock: ReturnType<typeof tools>) => void) {
  const draft = new Draft(true);
  draft.change(m => {
    m.parts = [];
    m.next = 1;
    build(tools(m));
    return 0;
  });
  return draft.model;
}

export function tools(m: Model) {
  let group = m.next++;
  function part(name: string, finish: Finish, shape: Part["shape"], x: number, y: number, z: number,
                width: number, height: number, depth: number, yaw = 0) {
    const p: Part = { id: m.next++, path: [group], name, shape, finish, x, y, z, width, height, depth, yaw };
    m.parts.push(p);
    return p;
  }
  function box(name: string, finish: Finish, bevel: number, ...size: Size) {
    const p = part(name, finish, "Box", ...size);
    if (bevel) p.edits = [["Chamfer", bevel, p.width, p.height, p.depth]];
    return p;
  }
  function round(name: string, finish: Finish, x: number, y: number, z: number, diameter: number, h: number) {
    return part(name, finish, "Cylinder", x, y, z, diameter, h, diameter);
  }
  return { part, box, round, glaze: (layer: Model["glaze"]) => { m.glaze = layer; }, group: () => { group = m.next++; } };
}

// A rake or splay is a selection of vertices moved together in the Studio.
export function rake(p: Part, dx: number, dz: number, end = 1) {
  const ids = cage(p.shape, p.edits).points.flatMap(([, y], i) => y * end > 0 ? [i] : []);
  (p.edits ??= []).push(["Move", Math.round(dx * 1000 / p.width), 0, Math.round(dz * 1000 / p.depth), ...ids]);
}

// Studio's expanded Mesh operation, with a ring of editable quads at each
// change of diameter. Open neck, like a real lamp chimney. The burner seats it.
export function turned(n: number, profile: [height: number, radius: number][]): Op {
  const points: number[] = [], faces: number[] = [];
  for (const [j, [y, r]] of profile.entries()) for (let i = 0; i < n; i++) {
    const a = i * 2 * Math.PI / n, k = n * j + i, next = n * j + (i + 1) % n;
    points.push(Math.round(r * Math.cos(a)), y, Math.round(r * Math.sin(a)));
    if (j) faces.push(k - n, k, next, next - n);
  }
  return ["Mesh", points.length / 3, ...points, ...faces];
}

// A bent wire loop in the XY plane. The wall of the wire and its path
// have independent resolutions, keeping the small handles inexpensive.
export function loop(n: number, sides: number, thickness: number, half?: "right" | "top"): Op {
  const points: number[] = [], faces: number[] = [];
  const rows=half ? n/2+1 : n;
  for (let i=0;i<rows;i++) for (let j=0;j<sides;j++) {
    const a = i*2*Math.PI/n-(half==="right"?Math.PI/2:0), b = j*2*Math.PI/sides;
    const r = 500 - thickness*(1-Math.cos(b));
    points.push(Math.round(r*Math.cos(a)), Math.round(r*Math.sin(a)), Math.round(500*Math.sin(b)));
    const next = (i+1)%n, k = (j+1)%sides;
    if(!half||i+1<rows) faces.push(i*sides+j, next*sides+j, next*sides+k, i*sides+k);
  }
  return ["Mesh",rows*sides,...points,...faces];
}

// Turn a profile towards +Z for a clock face, end of a log or medallion.
export function facing(n: number, profile: [number,number][]): Op {
  const op = turned(n,profile);
  if (op[0] === "Mesh") for (let i=3;i<2+3*op[1];i+=3)
    [op[i],op[i+1]] = [-Number(op[i+1]),op[i]];
  return op;
}

// Rotate the editable stock in the picture plane, around its centre.
export function tilt(p: Part, angle: number) {
  const {points,faces} = cage("Box");
  const a = angle*Math.PI/180, c = Math.cos(a), s = Math.sin(a);
  const {width:w,height:h} = p;
  p.width = Math.round(Math.abs(c)*w + Math.abs(s)*h);
  p.height = Math.round(Math.abs(s)*w + Math.abs(c)*h);
  const rotated = points.flatMap(([x,y,z]) =>
    [Math.round((x*c*w-y*s*h)/p.width), Math.round((y*c*h+x*s*w)/p.height), z]);
  p.edits = [["Mesh",points.length,...rotated,...faces.flat()]];
}

// Rectangular timber between two marks. The eight corners remain editable.
export function beam(stock:ReturnType<typeof tools>,name:string,finish:Finish,
                     a:[number,number,number],b:[number,number,number],w:number,d=w) {
  const [dx,dy,dz]=b.map((n,i)=>n-a[i]);
  const len=Math.hypot(dx,dy,dz), run=Math.hypot(dx,dz);
  const right=run?[dz/run,0,-dx/run]:[1,0,0];
  const up=[dx/len,dy/len,dz/len];
  const front=[-right[2]*up[1], right[2]*up[0]-right[0]*up[2],right[0]*up[1]];
  const centre=b.map((v,i)=>Math.round((a[i]+v)/2));
  const size=b.map((v,i)=>Math.ceil(Math.abs(v-a[i])+Math.abs(right[i]*w)+Math.abs(front[i]*d)));
  const p=stock.box(name,finish,0,centre[0],centre[1],centre[2],size[0],size[1],size[2]);
  const {points,faces}=cage("Box");
  p.edits=[["Mesh",8,...points.flatMap(([x,y,z])=>size.map((s,i)=>
    Math.round((x*right[i]*w+y*up[i]*len+z*front[i]*d)/s))),...faces.flat()]];
  return p;
}

// Join two grids of editable quads along all four seams.
export function sewn(p: Part, n: number, rows: number, sample: (i: number, j: number, outer: boolean) => number[]) {
  const points: number[] = [], faces: number[] = [], count = n * rows;
  const seam = (a: number,b: number) => faces.push(b,a,count+a,count+b);
  for (const outer of [false,true]) for (let j=0;j<rows;j++) for (let i=0;i<n;i++) {
    points.push(...sample(i,j,outer).map(Math.round));
    if (outer) continue;
    const k = j*n + i;
    if (i && j) faces.push(k-n-1,k-n,k,k-1, count+k-1,count+k,count+k-n,count+k-n-1);
    if (i && !j) seam(k-1,k);
    if (i && j === rows-1) seam(k,k-1);
    if (j && !i) seam(k,k-n);
    if (j && i === n-1) seam(k-n,k);
  }
  p.edits = [["Mesh",count*2,...points,...faces]];
}
