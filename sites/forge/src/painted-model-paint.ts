import * as T from "three";

type Geometry = T.BufferGeometry;
const at = (g: Geometry, i: number) => g.index ? g.index.getX(i) : i;

// A split normal or UV seam creates duplicate render vertices. Join positions
// for shape edits. For paint require a shared edge with matching UVs too.
export function components(g: Geometry, paint = false) {
  const { position, uv } = g.attributes;
  const count = (g.index?.count ?? position.count) / 3;
  const parent = Int32Array.from({ length: count }, (_,i) => i);
  const corners = Array.from({ length: position.count }, (_,i) => {
    const point = [position.getX(i), position.getY(i), position.getZ(i)];
    if (paint) {
      const u = uv.getX(i), v = uv.getY(i);
      if (!(u >= 0 && u <= 1 && v >= 0 && v <= 1)) throw Error("Unwrap repeated paint into separate patches first.");
      point.push(u,v);
    }
    return point.join(",");
  });
  const root = (i: number) => {
    while (i !== parent[i]) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  const first = new Map<string,number>();
  for (let f=0; f<count; f++) for (let j=0; j<3; j++) {
    const a = corners[at(g,3*f+j)], b = corners[at(g,3*f+(j+1)%3)];
    const key = paint ? (a < b ? a+"|"+b : b+"|"+a) : a;
    const other = first.get(key);
    if (other === undefined) first.set(key,f);
    else parent[root(f)] = root(other);
  }
  return parent.map(root);
}

export function vertices(g: Geometry, parts: Int32Array, face: number) {
  const ids = new Set<number>();
  parts.forEach((part,i) => {
    if (part === parts[face]) for (let k=0;k<3;k++) ids.add(at(g,3*i+k));
  });
  return Uint32Array.from(ids);
}

// Compute only the small section underneath the brush. A shared/mirrored
// texel cannot represent independent paint. Refuse the dab before writing.
export function brushMask(g: Geometry, islands: Int32Array, face: number, w: number, h: number,
  hit: T.Vector2, radius: number, candidates?:number[]) {
  const uv = g.attributes.uv;
  const cx = Math.min(w-1,Math.floor(hit.x*w)), cy = Math.min(h-1,Math.floor(hit.y*h));
  const x = Math.max(0,cx-radius), y = Math.max(0,cy-radius);
  const width = Math.min(w,cx+radius+1)-x, height = Math.min(h,cy+radius+1)-y;
  const mask = new Uint8Array(width*height);
  for (let slot=0; slot<(candidates?.length??islands.length); slot++) {
    const f=candidates?.[slot]??slot;
    const a=at(g,3*f), b=at(g,3*f+1), c=at(g,3*f+2);
    const ax=uv.getX(a)*w, bx=uv.getX(b)*w, px=uv.getX(c)*w;
    const ay=uv.getY(a)*h, by=uv.getY(b)*h, py=uv.getY(c)*h;
    const left=Math.max(x,Math.floor(Math.min(ax,bx,px))), right=Math.min(x+width-1,Math.floor(Math.max(ax,bx,px)));
    const top=Math.max(y,Math.floor(Math.min(ay,by,py))), bottom=Math.min(y+height-1,Math.floor(Math.max(ay,by,py)));
    const d=(bx-ax)*(py-ay)-(by-ay)*(px-ax);
    if (left>right || top>bottom || Math.abs(d)<1e-10) continue;
    for (let j=top; j<=bottom; j++) for (let i=left; i<=right; i++) {
      if ((i-cx)**2+(j-cy)**2 > radius**2) continue;
      const s=i+.5-ax,t=j+.5-ay;
      const u=(s*(py-ay)-t*(px-ax))/d, v=(t*(bx-ax)-s*(by-ay))/d;
      if (u < -1e-7 || v < -1e-7 || u+v > 1+1e-7) continue;
      const index=(j-y)*width+i-x;
      const own = islands[face]===islands[f];
      if (own && Math.min(u,v,1-u-v)>1e-7) {
        if (mask[index]&4) throw Error("Overlapping paint. Separate the patches first.");
        mask[index]|=4;
      }
      mask[index]|=own?1:2;
    }
  }
  if (mask.some(value=>(value&3)===3)) throw Error("Shared paint. Separate the patches first.");
  if (!mask.some(value=>value&1)) throw Error("Pick a larger area of the paint.");
  return { x,y,width,height,mask };
}

export class Sheet {
  private readonly canvas = document.createElement("canvas");
  private readonly ctx: CanvasRenderingContext2D;
  private readonly islands: Int32Array;
  private readonly original: T.Texture;
  private readonly painted: T.Texture;
  private edits = 0;
  private readonly bins=new Map<number,number[]>();
  private readonly wide:number[]=[];
  // 32-pixel cells. Large faces share a short fallback list rather than
  // multiplying the number of entries by the entire size of the atlas.
  private index() {
    const g=this.mesh.geometry, uv=g.attributes.uv;
    const w=this.canvas.width/32,h=this.canvas.height/32;
    for(let f=0;f<this.islands.length;f++){
      const ids=[at(g,3*f),at(g,3*f+1),at(g,3*f+2)];
      const u=ids.map(i=>Math.floor(uv.getX(i)*w)),v=ids.map(i=>Math.floor(uv.getY(i)*h));
      const x0=Math.min(...u),x1=Math.max(...u),y0=Math.min(...v),y1=Math.max(...v);
      if((x1-x0+1)*(y1-y0+1)>16){this.wide.push(f);continue;}
      for(let y=y0;y<=y1;y++) for(let x=x0;x<=x1;x++){
        const key=y*64+x,list=this.bins.get(key)??[];
        list.push(f);this.bins.set(key,list);
      }
    }
  }
  private candidates(uv:T.Vector2,radius:number){
    const {width:w,height:h}=this.canvas;
    const x=Math.min(w-1,Math.floor(uv.x*w)),y=Math.min(h-1,Math.floor(uv.y*h));
    const found=new Set(this.wide);
    for(let j=Math.max(0,(y-radius)>>5);j<=(y+radius)>>5;j++)
      for(let i=Math.max(0,(x-radius)>>5);i<=(x+radius)>>5;i++)
        for(const f of this.bins.get(j*64+i)??[])found.add(f);
    return [...found];
  }
  same(a:number,b:number){return this.islands[a]===this.islands[b];}
  distance(a:T.Vector2,b:T.Vector2) {
    return Math.hypot((a.x-b.x)*this.canvas.width,(a.y-b.y)*this.canvas.height);
  }
  constructor(private mesh: T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>) {
    const map = mesh.material.map;
    if (!map || map.flipY || !mesh.geometry.attributes.uv) throw Error("Choose a model with a color image and UVs.");
    this.original = map;
    this.islands = components(mesh.geometry,true);
    const image = map.image as HTMLImageElement;
    this.canvas.width = image.width;
    this.canvas.height = image.height;
    this.index();
    this.ctx = this.canvas.getContext("2d",{willReadFrequently:true})!;
    this.ctx.drawImage(image,0,0);
    this.painted = map.clone();
    // Texture.clone shares its Source. A separate one keeps the original intact.
    this.painted.source = new T.TextureSource(this.canvas);
  }
  dab(face: number, uv: T.Vector2, hex: number, radius: number) {
    const {x,y,width,height,mask} = brushMask(this.mesh.geometry,this.islands,face,this.canvas.width,this.canvas.height,uv,radius,this.candidates(uv,radius));
    const before = this.ctx.getImageData(x,y,width,height), after = this.ctx.getImageData(x,y,width,height);
    mask.forEach((value,i) => {
      if (value&1) {
        after.data[4*i] = (hex>>16)&255;
        after.data[4*i+1] = (hex>>8)&255;
        after.data[4*i+2] = hex&255;
      }
    });
    const apply = (image: ImageData, delta: number) => {
      this.edits += delta;
      this.ctx.putImageData(image,x,y);
      this.painted.needsUpdate=true;
      this.mesh.material.map=this.edits ? this.painted : this.original;
    };
    return { redo:()=>apply(after,1), undo:()=>apply(before,-1), bytes:8*width*height };
  }
  async png() {
    if (!this.edits) return;
    const blob = await new Promise<Blob|null>(done=>this.canvas.toBlob(done,"image/png"));
    if (!blob) throw Error("Could not encode the paint.");
    return new Uint8Array(await blob.arrayBuffer());
  }
  dispose() {
    this.mesh.material.map=this.original;
    this.painted.dispose();
  }
}
