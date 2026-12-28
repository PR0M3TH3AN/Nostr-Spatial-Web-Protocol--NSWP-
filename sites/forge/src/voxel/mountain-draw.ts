import { alpineGLSL, maskSize, MountainSurface } from "./mountain-surface.js";
import type { Range } from "./mountain-range.js";
import * as T from "three";
import { MountainSheet, width, texels } from "./mountain-sheet.js";
import type { Stroke, Recipe } from "./recipe.js";
import type { Tile } from "./residency.js";

// Two pages of one vertex sampler. Keep the last released gesture visible
// while the next starts, even when both affect the same piece of ground.
// The last rows describe the mixed-resolution edges of the displayed map.
const pages = 2;
const header = width*pages;
const rows = header+maskSize;
const glsl = `
uniform highp sampler2D peakMap;
varying float vAlpine;
uniform float peakFoot;
float peakCover(vec2 p) {
  if(peakFoot==0.)return 0.;
  vec2 grid=clamp(p*peakFoot+63.5,0.,127.);
  ivec2 k=ivec2(min(floor(grid),vec2(126.)));
  vec2 f=grid-vec2(k);
  k+=ivec2(128,${header});
  float a=mix(texelFetch(peakMap,k,0).r,texelFetch(peakMap,k+ivec2(1,0),0).r,f.x);
  float b=mix(texelFetch(peakMap,k+ivec2(0,1),0).r,texelFetch(peakMap,k+ivec2(1),0).r,f.x);
  return mix(a,b,f.y);
}
uniform vec4 peakBox[${pages}], peakScale[${pages}];
float peakSample(ivec2 at, int page, float y, vec4 settings) {
  vec2 h = texelFetch(peakMap, (at & ivec2(255)) + ivec2(0,page*256), 0).rg;
  if (settings.w == 0.) return floor((h.x+h.y)*settings.z*1000.+.5)*.001;
  return h.x*settings.z*(1.-smoothstep(.5,1.,abs(y-h.y)*abs(settings.w)));
}
vec4 peakSurface(vec3 p) {
  vec4 result = vec4(0.);
  for (int page=0;page<${pages};page++) {
    vec4 scale = peakScale[page], box = peakBox[page];
    vec2 grid = p.xz*scale.xy;
    if(scale.z==0. || any(lessThan(grid,box.xy)) || any(greaterThanEqual(grid,box.zw))) continue;
    ivec2 a = ivec2(floor(grid));
    vec2 f = fract(grid);
    float h = peakSample(a,page,p.y,scale);
    float east = peakSample(a+ivec2(1,0),page,p.y,scale);
    float south = peakSample(a+ivec2(0,1),page,p.y,scale);
    float farCorner = peakSample(a+ivec2(1,1),page,p.y,scale);
    vec2 slope = vec2(mix(east-h,farCorner-south,f.y),mix(south-h,farCorner-east,f.x));
    if(f.x==0. && f.y==0.) {
      slope.x = .5*(east-peakSample(a-ivec2(1,0),page,p.y,scale));
      slope.y = .5*(south-peakSample(a-ivec2(0,1),page,p.y,scale));
    }
    float shift = mix(mix(h,east,f.x),mix(south,farCorner,f.x),f.y);
    result += vec4(shift, slope*scale.xy, scale.w<0. ? -shift*1250./255. : 0.);
  }
  return result;
}
// As in residency.border, interpolate *between the coarse endpoints*.
// Sampling the extra vertex on a finer neighbour directly opens a crack.
vec4 peakAt(vec3 p) {
  if(peakScale[0].z==0. && peakScale[1].z==0.) return vec4(0.);
  vec2 cell = p.xz*.125;
  if (cell.x==floor(cell.x) || cell.y==floor(cell.y)) {
    ivec2 key = clamp(ivec2(floor(cell))+ivec2(40),ivec2(0),ivec2(80));
    vec2 seam = texelFetch(peakMap,key+ivec2(0,${header}),0).rg;
    bool vertical = cell.x==floor(cell.x) && seam.x>0.;
    float spacing = vertical ? seam.x : cell.y==floor(cell.y) ? seam.y : 0.;
    if (spacing>0.) {
      vec3 line = vertical ? vec3(0.,0.,spacing) : vec3(spacing,0.,0.);
      float t = fract((vertical ? p.z : p.x)/spacing);
      if(t>0.) return mix(peakSurface(p-line*t),peakSurface(p+line*(1.-t)),t);
    }
  }
  return peakSurface(p);
}
`;

export class MountainDraw {
  private readonly surface=new MountainSurface();
  private readonly live:(Stroke|undefined)[]=[undefined,undefined];
  private readonly data = new Float32Array(width*rows*2);
  readonly texture = new T.DataTexture(this.data,width,rows,T.RGFormat,T.FloatType);
  private readonly boxes = [new T.Vector4(),new T.Vector4()];
  private readonly scales = [new T.Vector4(0,0,0,0),new T.Vector4(0,0,0,0)];
  private readonly installed = new WeakSet<T.Material>();
  private readonly sheets = [0,1].map(i => new MountainSheet(this.data.subarray(2*i*texels,2*(i+1)*texels)));
  private readonly ids = [0,0];
  private order = 0;
  private tiles?: ReadonlyMap<string,Tile>;
  private saved = new Map<T.BufferGeometry,[number,number]>();
  private dirty = false;
  constructor() {
    this.texture.needsUpdate = true;
  }

  bind(material: T.Material) {
    if (this.installed.has(material)) return;
    this.installed.add(material);
    const setup = material.onBeforeCompile.bind(material), key = material.customProgramCacheKey();
    material.customProgramCacheKey = () => key + "-mountain-v2";
    material.onBeforeCompile = (shader,renderer) => {
      setup(shader,renderer);
      Object.assign(shader.uniforms,{
        peakMap:{value:this.texture},peakFoot:this.surface.uniform,peakScale:{value:this.scales},peakBox:{value:this.boxes},
      });
      shader.vertexShader = glsl + shader.vertexShader
        .replace("#include <beginnormal_vertex>",`#include <beginnormal_vertex>
          vAlpine = peakCover(position.xz);
          vec4 hill = peakAt(position);
          if (hill.y!=0. || hill.z!=0.) objectNormal = normalize(objectNormal - objectNormal.y*vec3(hill.y,0.,hill.z));`)
        .replace("#include <begin_vertex>","#include <begin_vertex>\ntransformed.y += hill.x;")
        .replace("vLand = vec4(position,", "vLand = vec4(transformed,")
        .replace("transformed, exposureMask);", "transformed, clamp(exposureMask+hill.w,0.,1.));")
        .replace("vUp = normal.y;", "vUp = objectNormal.y;")
        .replace("axis=abs(normal);", "axis=abs(objectNormal);")
        .replace("coord=position;", "coord=transformed;");
      // Insert before the existing snow line, regional overrides and paint.
      const snow="if(forgeKinds.x>=0. && forgeClimate.x<25.)";
      shader.fragmentShader="varying float vAlpine;\n"+shader.fragmentShader
        .replace("if(forgeBakeOn&&","if(vAlpine<=.025&&vLand.w==0.&&forgeBakeOn&&")
        .replace(snow,alpineGLSL+snow);
    };
    material.needsUpdate = true;
  }

  private borders(tiles?: ReadonlyMap<string,Tile>) {
    if (tiles === this.tiles) return;
    this.tiles = tiles;
    for(let j=header;j<header+81;j++)this.data.fill(0,j*width*2,(j*width+81)*2);
    if (tiles) for (const t of tiles.values()) {
      const x = t.x/8+40, z = t.z/8+40, span = t.span/8;
      for (let d = 0; d < span; d++) {
        const a = 2*((header+z+d)*width+x), b = 2*((header+z)*width+x+d)+1;
        this.data[a] = t.edges[0];
        this.data[a+2*span] = t.edges[1];
        this.data[b] = t.edges[2];
        this.data[b+2*span*width] = t.edges[3];
      }
    }
    this.texture.needsUpdate = true;
  }

  get free() { return this.sheets[this.ids.indexOf(0)]; }

  show(id: number, r: Recipe, s: Stroke,range?:Range) {
    let page = this.ids.indexOf(id);
    if (page < 0) {
      page = this.ids.indexOf(0);
      if (page < 0) page = this.order;
      this.ids[page] = id;
      this.order = 1-page;
    }
    this.live[page]=s.profile?.form==="mountain"?s:undefined;
    const g = this.sheets[page];
    if (g.update(r,s,range)) {
      this.texture.needsUpdate = true;
      this.boxes[page].set(g.x,g.z,g.x+g.nx,g.z+g.nz);
      this.dirty = true;
    }
    const p = s.profile!;
    this.scales[page].set(1000/g.dx,1000/g.dz,s.flow ? 1 : p.height/1000,p.pitchMm ? 0 : (s.flow && !s.shapeOnly ? -1000 : 1000)/s.radiusMm);
  }
  hide(id: number) {
    const i = this.ids.indexOf(id);
    if (i < 0) return;
    this.ids[i] = 0;
    this.live[i]=undefined;
    this.scales[i].z = 0;
    this.restoreBounds();
    this.dirty = true;
  }
  sample(x: number, y: number, z: number) {
    const at = (u:number,v:number) => this.sheets.reduce((h,s,i) => this.ids[i] ? h+s.lift(u,y,v) : h,0);
    const a = Math.floor(x/8)+40, b = Math.floor(z/8)+40, k = 2*((header+b)*width+a);
    const vertical = x%8===0 && this.data[k]>0;
    const step = vertical ? this.data[k] : z%8===0 ? this.data[k+1] : 0;
    if (!step) return at(x,z);
    const start = Math.floor((vertical?z:x)/step)*step;
    const t = ((vertical?z:x)-start)/step;
    const along = (u:number) => vertical ? at(x,u) : at(u,z);
    return t ? (1-t)*along(start)+t*along(start+step) : at(x,z);
  }

  private restoreBounds() {
    for (const [g,[lo,hi]] of this.saved) {
      if (!g.boundingBox) continue;
      g.boundingBox.min.y = lo;
      g.boundingBox.max.y = hi;
    }
    this.saved.clear();
  }

  /** A flat chunk may have had its entire interior simplified away. Draw
   * its existing full indices while lifting. Widen only its culling box.
   * Neither positions, the picking mesh nor collision ever move on cancel. */
  frame(meshes: ReadonlyMap<string,T.Mesh>, tiles?: ReadonlyMap<string,Tile>, recipe?:Recipe) {
    if(recipe && this.surface.update(recipe,this.live,this.data,header))this.texture.needsUpdate=true;
    let changed = this.surface.expose(meshes,tiles);
    if (!this.dirty && !this.saved.size && !this.ids.some(Boolean)) return changed;
    this.borders(tiles);
    if (this.dirty) {
      this.restoreBounds();
      this.dirty = false;
    }
    for (const m of meshes.values()) {
      const g = m.geometry, box = g.boundingBox;
      if (!box) continue;
      let rise = 0;
      for (let i = 0; i < pages; i++) {
        if (!this.ids[i]) continue;
        const b = this.boxes[i], k = this.scales[i];
        if (box.max.x*k.x<b.x || box.min.x*k.x>b.z || box.max.z*k.y<b.y || box.min.z*k.y>b.w) continue;
        if (!this.saved.has(g)) {
          this.saved.set(g,[box.min.y,box.max.y]);
          box.min.y -= 2;
          box.max.y += 2;
        }
        // A vertical pull rescales the page. Allow for millimetre rounding.
        rise += k.z*this.sheets[i].riseScale+.001;
        box.max.y = Math.max(box.max.y,this.saved.get(g)![1]+rise);
        if (g.drawRange.start && g.userData.fullCount) {
          g.setDrawRange(0,g.userData.fullCount);
          changed = true;
        }
      }
    }
    return changed;
  }
}
