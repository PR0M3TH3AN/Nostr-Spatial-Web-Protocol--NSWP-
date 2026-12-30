// Display only. The build tool and the inspection worker must stay out of the tour.
import * as T from "three";
import {mirrorThings} from "./mirror-light.js";
import {reflectionGLSL} from "./local-reflection.js";
import { fieldPartyAssets } from "./vehicle-tour-assets.js";

type Part = keyof typeof fieldPartyAssets;
type Spec = {filename:string; compressed:number; bytes:number; counts:readonly (readonly [number,number])[]};
export type FieldPartyLevel = "hidden" | "card" | "far" | "middle" | "near";
export type FieldPartyOptions = {
  /** Directory containing the two .bin files. Same origin only. */
  directory?: string | URL;
  /** Optional eager texture upload on the renderer that will draw the van. */
  renderer?: Pick<T.WebGLRenderer, "initTexture">;
};

// Only the two baked resources are reachable. Bound the incoming stream and
// the native inflater independently, even without a Content-Length header.
export async function readPack(directory: URL, spec: Spec, signal: AbortSignal) {
  const response = await fetch(new URL(spec.filename, directory), {
    credentials: "omit", mode: "same-origin", redirect: "error", signal,
  });
  signal.throwIfAborted();
  if (!response.ok || !response.body) throw Error("Van asset unavailable: " + spec.filename);
  let incoming = 0;
  const bounded = response.body.pipeThrough(new TransformStream<Uint8Array<ArrayBuffer>, BufferSource>({
    transform(chunk, writer) {
      incoming += chunk.byteLength;
      if (incoming > spec.compressed) throw Error("Oversized van asset");
      writer.enqueue(chunk);
    },
  }), { signal });
  const reader = bounded.pipeThrough(new DecompressionStream("gzip"), { signal }).getReader();
  const out = new ArrayBuffer(spec.bytes);
  const bytes = new Uint8Array(out);
  let at = 0;
  try {
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      if (at + value.length > bytes.length) throw Error("Oversized van buffers");
      bytes.set(value, at);
      at += value.length;
    }
    if (incoming !== spec.compressed || at !== spec.bytes) throw Error("Incomplete van asset");
    return out;
  } finally {
    reader.releaseLock();
  }
}

// One allocation per pack. Views of it belong to the meshes and mip levels.
// Array counts are baked into the module, never read from downloaded bytes.
export class Baked {
  readonly geometry: T.BufferGeometry[] = [];
  readonly textures: T.DataTexture[] = [];
  readonly materials: T.Material[] = [];
  readonly root = new T.Group();

  read(part: Part, bytes: ArrayBuffer, level?: Spec) {
    let offset = 0;
    const take = (length: number) => {
      const start = offset;
      offset += (length + 3) & ~3;
      return start;
    };
    for (const [vertices, triangles] of (level??fieldPartyAssets[part]).counts) {
      const positions = new Float32Array(bytes, take(vertices*12), vertices*3);
      const normals = new Int8Array(bytes, take(vertices*3), vertices*3);
      const uv = new Uint16Array(bytes, take(vertices*4), vertices*2);
      const index = new Uint16Array(bytes, take(triangles*6), triangles*3);
      for (let i=0; i<positions.length; i++)
        if (!(Math.abs(positions[i]) <= 3)) throw Error("Invalid van position");
      for (let i=0; i<index.length; i++)
        if (index[i] >= vertices) throw Error("Invalid van index");
      const g = new T.BufferGeometry();
      this.geometry.push(g);
      g.setAttribute("position", new T.BufferAttribute(positions, 3));
      g.setAttribute("normal", new T.BufferAttribute(normals, 3, true));
      g.setAttribute("uv", new T.BufferAttribute(uv, 2, true));
      g.setIndex(new T.BufferAttribute(index, 1));
      g.boundingSphere = new T.Sphere(new T.Vector3(0,1.16,0), 3);
    }
    const sheet = (width: number, height: number, colour = true) => {
      const mipmaps = [];
      for (;;) {
        const size = width*height*4;
        mipmaps.push({data: new Uint8Array(bytes, take(size), size), width, height});
        if (width === 1 && height === 1) break;
        width = Math.max(1,width>>1);
        height = Math.max(1,height>>1);
      }
      const base = mipmaps[0];
      const t = new T.DataTexture(base.data, base.width, base.height);
      this.textures.push(t);
      t.colorSpace = colour ? T.SRGBColorSpace : T.NoColorSpace;
      t.mipmaps = mipmaps;
      t.generateMipmaps = false;
      t.magFilter = T.LinearFilter;
      t.minFilter = T.LinearMipmapLinearFilter;
      t.needsUpdate = true;
      return t;
    };
    if (part === "far") {
      sheet(256,256);
      sheet(512,256);
    } else if(level){
      sheet(2048,2048);
    } else {
      sheet(1024,1024);
      sheet(512,512,false);
    }
    if (offset !== bytes.byteLength) throw Error("Stale van layout");
  }

  mount(part: Part) {
    const body = new T.MeshLambertMaterial({ map:this.textures[0], side:T.DoubleSide });
    this.materials.push(body);
    this.root.add(new T.Mesh(this.geometry[0],body));
    if (part === "far") {
      const card = new T.PlaneGeometry(5.6,5.6);
      this.geometry.push(card);
      const face = new T.MeshLambertMaterial({ map:this.textures[1], alphaTest:.38 });
      this.materials.push(face);
      this.textures[1].repeat.set(.25,.5);
      const picture = new T.Mesh(card,face);
      picture.position.y = 1.16;
      this.root.add(picture);
    } else {
      const panes = tourGlass(this.textures[1]);
      this.materials.push(panes);
      this.root.add(new T.Mesh(this.geometry[1],body),new T.Mesh(this.geometry[2],panes));
    }
    for (const child of this.root.children) child.visible = false;
  }

  dispose() {
    this.root.removeFromParent();
    this.root.clear();
    for (const g of this.geometry) g.dispose();
    for (const t of this.textures) t.dispose();
    for (const m of this.materials) m.dispose();
  }
}

// Sky approximation for the outdoor tour. One sidedness-independent draw,
// one sample. The eye and the glint are evaluated per XR view.
function tourGlass(impact: T.Texture) {
  const m = new T.ShaderMaterial({
    uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), impact:{value:impact} },
    side:T.DoubleSide, transparent:true, depthWrite:false, fog:true,
    vertexShader:`
      #include <fog_pars_vertex>
      varying vec3 eye, n, across;
      varying vec2 st;
      void main(){
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mvPosition;
        eye=-mvPosition.xyz;
        n=normalMatrix*normal;
        across=normalMatrix*cross(vec3(0.,1.,0.),normal);
        st=vec2(2.*uv.x,uv.y);
        #include <fog_vertex>
      }`,
    fragmentShader:(mirrorThings?reflectionGLSL:"")+`
      #include <fog_pars_fragment>
      uniform sampler2D impact;
      varying vec3 eye, n, across;
      varying vec2 st;
      void main(){
        vec4 f=texture2D(impact,st);
        if(st.x>1.5)f=vec4(.5,.5,.25,.33);
        vec3 v=normalize(eye),a=normalize(across),b=normalize(n);
        vec3 normal=normalize(b+1.75*((f.r-.5)*a+(f.g-.5)*cross(b,a)));
        vec3 r=(vec4(reflect(-v,normal),0.)*viewMatrix).xyz;
        float split=clamp(3.*(f.b-f.a),0.,1.);
        float rim=pow(1.-clamp(abs(dot(v,normal)),0.,1.),5.);
        float sky=smoothstep(-.08-f.a,.15+f.a,r.y);
        vec3 tint=mix(vec3(.035,.048,.039),vec3(.31,.41,.48),sky);
        ${mirrorThings?"tint=localReflection(eye,normal,f.a,tint);":""}float flash=pow(max(0.,dot(r,normalize(vec3(.45,.66,.6)))),48.);
        gl_FragColor=vec4(tint*(.52+.48*rim)+vec3(.4*split+flash*(1.-f.a)),
          min(.94,.19+.38*f.b+.33*split+.55*rim));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  if(mirrorThings)m.name="forge-van-glass";
  m.forceSinglePass = true;
  return m;
}

// Four panes, two triangles apiece. Reorder the small index attribute only
// when a pane overtakes another. Both eyes share the head-centre ordering.
class PaneOrder {
  private readonly order = [0,1,2,3];
  private readonly centres: T.Vector3[];
  private readonly distances = [0,0,0,0];
  private readonly source: Uint16Array;
  private last = -1;
  constructor(private readonly g: T.BufferGeometry) {
    this.source = new Uint16Array(g.index!.array);
    this.centres = this.order.map(i => {
      const p = g.getAttribute("position");
      return new T.Vector3().fromBufferAttribute(p,i*4)
        .lerp(new T.Vector3().fromBufferAttribute(p,i*4+3),.5);
    });
  }
  update(eye:T.Vector3) {
    for(let i=0;i<4;i++)this.distances[i]=eye.distanceToSquared(this.centres[i]);
    for(let i=1;i<4;i++){
      let j=i;
      const next=this.order[i];
      while(j>0&&this.distances[next]>this.distances[this.order[j-1]]){
        this.order[j]=this.order[j-1];
        j--;
      }
      this.order[j]=next;
    }
    const [a,b,c,d]=this.order;
    const code=a*64+b*16+c*4+d;
    if (code===this.last) return;
    this.last=code;
    const index=this.g.index!;
    for(let i=0;i<24;i++)index.array[i]=this.source[this.order[Math.floor(i/6)]*6+i%6];
    index.needsUpdate=true;
  }
}

/** Metres, Y up, nose along local +Z, origin on the ground. Call update once
 * per frame with the head centre in WORLD space, after moving the parent. */
export class FieldParty07 {
  readonly group = new T.Group();
  private readonly eye = new T.Vector3();
  private readonly directory: URL;
  private far?: Baked;
  private near?: Baked;
  private panes?: PaneOrder;
  private distantRequest?: Promise<boolean>;
  private detailRequest?: Promise<boolean>;
  private renderer?: FieldPartyOptions["renderer"];
  private abort?: AbortController;
  private automaticDetail?: AbortController;
  private stopped = false;
  private failure?: Error;
  private current: FieldPartyLevel = "hidden";
  private seen = false;

  constructor(options:FieldPartyOptions = {}) {
    const directory = new URL(options.directory ?? "./field-party-07/",document.baseURI);
    if (directory.origin!==location.origin || !/^https?:$/.test(directory.protocol) ||
        directory.username || directory.password || !directory.pathname.endsWith("/"))
      throw Error("Use a local van asset directory ending in /");
    this.directory=directory;
    this.renderer=options.renderer;
    this.group.name="Field Party 07";
  }
  get level() { return this.current; }
  get loading() { return !this.stopped && !!this.abort; }
  get error() { return this.failure; }

  private async load(part:Part, ctl=new AbortController()) {
    this.abort=ctl;
    const timer = setTimeout(()=>ctl.abort(),15000);
    const pack = new Baked();
    try {
      const bytes = await readPack(this.directory,fieldPartyAssets[part],ctl.signal);
      ctl.signal.throwIfAborted();
      pack.read(part,bytes);
      pack.mount(part);
      if (this.renderer) {
        for (const t of pack.textures) {
          // A timer also runs during immersive presentation, when the
          // window's ordinary animation callback may be suspended.
          await new Promise<void>(resolve=>setTimeout(resolve,0));
          ctl.signal.throwIfAborted();
          this.renderer.initTexture(t);
        }
      }
      ctl.signal.throwIfAborted();
      if(part==="near")this.panes=new PaneOrder(pack.geometry[2]);
      this[part]=pack;
      this.group.add(pack.root);
      if(this.seen&&!this.stopped)this.display();
    } catch (e) {
      pack.dispose();
      // A cancelled load may finish after a fresh approach has started.
      if (!this.stopped && this.abort===ctl) this.failure = e instanceof Error ? e : Error(String(e));
    } finally {
      clearTimeout(timer);
      ctl.abort();
      if(this.abort===ctl)this.abort=undefined;
      if(this.automaticDetail===ctl)this.automaticDetail=undefined;
    }
  }

  /** Optional prewarm. Requests are deduplicated for this instance.
   * A failed asset stays failed so update cannot start a retry loop. */
  preload(part:Part="near"):Promise<boolean> {
    if (this.stopped) return Promise.resolve(false);
    const far=this.distantRequest??=this.load("far").then(()=>!!this.far);
    if (part==="far") return far;
    // An explicit prewarm owns the request even if the head moves away.
    this.automaticDetail=undefined;
    return this.detailRequest??=this.startDetail(far, new AbortController());
  }

  private startDetail(far:Promise<boolean>, ctl:AbortController) {
    return far.then(async ready=>{
      if (!ready||this.stopped||ctl.signal.aborted) return false;
      await this.load("near",ctl);
      return !!this.near;
    });
  }

  update(worldEye:T.Vector3) {
    if(this.stopped)return;
    this.group.worldToLocal(this.eye.copy(worldEye));
    this.seen=true;
    this.display();
  }
  private display() {
    const {x,y,z}=this.eye;
    const distance=Math.hypot(x,y-1.16,z);
    if (!this.failure&&!this.stopped) {
      // The far pack calls display again when it arrives. Only then use
      // the latest eye to decide whether the detail download is needed.
      if (distance<72&&!this.distantRequest) void this.preload("far");
      if (distance<22&&this.far&&!this.detailRequest) {
        this.automaticDetail=new AbortController();
        this.detailRequest=this.startDetail(this.distantRequest!,this.automaticDetail);
      } else if (distance>33&&this.automaticDetail&&!this.near) {
        // Keep the far pack. Cancel speculative work on the way to the
        // billboard, leaving a wide gap from the 22 m approach threshold.
        const ctl=this.automaticDetail;
        this.automaticDetail=undefined;
        this.detailRequest=undefined;
        if(this.abort===ctl)this.abort=undefined;
        ctl.abort();
      }
    }
    if(!this.far)return;
    const last=this.current;
    // A small dead band around each switch prevents toggling with head sway.
    const card=distance>(last==="card"?30:33);
    const visible=distance<(last==="hidden"?64:68);
    const detail=this.near&&distance<((last==="near"||last==="middle")?17:15);
    const close=detail&&distance<(last==="near"?6:5);
    this.current=!visible?"hidden":card?"card":close?"near":detail?"middle":"far";
    const [body,picture]=this.far.root.children;
    body.visible=this.current==="far";
    picture.visible=this.current==="card";
    if(picture.visible){
      const angle=Math.atan2(x,z);
      const i=(8+Math.round(angle*4/Math.PI))%8;
      this.far.textures[1].offset.set((i%4)*.25,Math.floor(i/4)*.5);
      picture.rotation.y=angle;
    }
    if(this.near){
      const [fine,medium,glass]=this.near.root.children;
      fine.visible=this.current==="near";
      medium.visible=this.current==="middle";
      glass.visible=fine.visible||medium.visible;
      if(glass.visible)this.panes!.update(this.eye);
    }
  }

  dispose() {
    if(this.stopped)return;
    this.stopped=true;
    this.abort?.abort();
    this.renderer=undefined;
    this.group.removeFromParent();
    this.far?.dispose();this.near?.dispose();
    this.far=undefined;this.near=undefined;this.panes=undefined;
    this.current="hidden";
  }
}
