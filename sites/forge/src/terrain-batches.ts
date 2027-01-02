import {streamBudget} from "./stream-budget.js";
// Render-only aggregation for adaptive terrain. Original chunks still serve
// collision, support, brush previews, editing and shadow refreshes.
import * as T from "three";
import { firstIndex, endIndex, bandIndices } from "./triangle-bands.js";
import { registerWireTiers, wireBand } from "./editor-preview.js";
import { TerrainMesh } from "./visibility.js";
import { terrainTrialsStats } from "./detail.js";
import { packetLimit,questBudget } from "./quest-budget.js";
import { renderDefaults } from "./render-defaults.js";
import { FarLand } from "./land-far.js";
import { parseKey } from "./voxel/field.js";
import type { Recipe } from "./voxel/recipe.js";
import type { MeshAnswer } from "./voxel/worker.js";

export function terrainMesh(key:string, data:NonNullable<MeshAnswer["mesh"]>, grid:Recipe["grid"], material:T.Material) {
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.BufferAttribute(data.positions, 3));
  g.setAttribute("normal", new T.BufferAttribute(data.normals, 3));
  g.setAttribute("exposureMask", new T.BufferAttribute(data.wear, 1, true));
  const paint=new T.InterleavedBuffer(data.paint,8);
  g.setAttribute("landWeights",new T.InterleavedBufferAttribute(paint,4,0,true));
  g.setAttribute("landLayers",new T.InterleavedBufferAttribute(paint,4,4,true));
  g.setIndex(new T.BufferAttribute(data.indices, 1));
  g.userData.fullCount=data.fullCount;
  g.userData.horizon=data.horizon;
  g.userData.errors=data.errors;
  if(data.reducedTerrain)g.userData.reducedTerrain=true;
  if(data.landTrial && data.cuts){
    g.userData.landTrial=data.landTrial;
    terrainTrialsStats.patches++;
    for(const k of Object.keys(data.cuts) as (keyof typeof data.cuts)[])terrainTrialsStats[k]+=data.cuts[k];
  }
  if(data.speedTerrain)g.userData.speedTerrain=true;
  g.userData.cutVertices=data.cutVertices;
  g.setDrawRange(0,data.fullCount);
  // Marching Cubes emits positions inside the chunk. Avoid a vertex scan on the XR thread.
  const tile=key.includes("/") ? key.split("/") : undefined;
  const { cx, cy, cz } = parseKey(tile?.[0] ?? key);
  const { chunkCells, cellMm } = grid;
  const span = Number(tile?.[1]) || (chunkCells * cellMm) / 1000;
  g.boundingSphere = new T.Sphere(new T.Vector3(cx + 0.5, cy + 0.5, cz + 0.5).multiplyScalar(span), (span * Math.sqrt(3)) / 2 + 0.001);
  // A list that came from a worker keeps its numbers as loose objects. Three reads its matrices with the same few lines as
  // `fromArray`, and after one such list V8 kept every matrix of the page that way too: each sum then made garbage. So no list
  // from a worker goes into a three.js `fromArray`.
  const b=data.bounds;
  if (b) g.boundingBox = new T.Box3(
    new T.Vector3(b[0], b[1], b[2]), new T.Vector3(b[3], b[4], b[5]),
  ).expandByScalar(.001);
  if(tile && g.boundingBox)g.boundingBox.getBoundingSphere(g.boundingSphere);
  const m = new TerrainMesh(g, material);
  m.castShadow=m.receiveShadow=true;
  m.userData.worn = data.worn;
  m.userData.patchTier = tile ? Math.log2(span / 8) : 0;
  // A shared world-space grid lets neighbouring source tiers coalesce.
  // Offset by half a cell so the spawn area doesn't split four ways.
  const cell=Math.max(64,span*2);
  m.userData.cluster=cell+":"+Math.round(cx*span/cell)+":"+Math.round(cz*span/cell);
  m.name = `chunk ${key}`;
  if (data.bands) trimGround(m,data.bands,data.fullCount);
  // What a bullet strikes here (packages/sdk/src/bullets.ts).
  m.userData.nswpMadeOf = "ground";
  return m;
}

const clip = new T.Matrix4(), view = new T.Frustum();
// Chunks already use world coordinates. Three renders a whole eye at a
// time, so most consecutive draws have exactly the same clip planes.
const projection=new T.Matrix4(), inverse=new T.Matrix4(), world=new T.Matrix4();
let coordinateSystem:T.Camera["coordinateSystem"]|undefined, reversedDepth=false;
function groundPlanes(camera:T.Camera,mesh:T.Mesh){
  if(coordinateSystem!==camera.coordinateSystem || reversedDepth!==camera.reversedDepth ||
      !projection.equals(camera.projectionMatrix) || !inverse.equals(camera.matrixWorldInverse) ||
      !world.equals(mesh.matrixWorld)){
    coordinateSystem=camera.coordinateSystem;
    reversedDepth=camera.reversedDepth;
    projection.copy(camera.projectionMatrix);
    inverse.copy(camera.matrixWorldInverse);
    world.copy(mesh.matrixWorld);
    clip.multiplyMatrices(inverse,world).premultiply(projection);
    view.setFromProjectionMatrix(clip,camera.coordinateSystem,camera.reversedDepth);
  }
  return view.planes;
}
function trimGround(mesh: TerrainMesh, boxes: Float32Array, full: number) {
  const g=mesh.geometry, index=g.index!, position=g.attributes.position as T.BufferAttribute;
  let original=0;
  mesh.onBeforeRender = (renderer,scene,camera,geometry,material) => {
    // Full, unedited terrain only. Leave alternate levels, bake passes,
    // wire overlays and auxiliary cameras with their original ranges.
    const offsets:Uint16Array|undefined=geometry.userData.bandOffsets;
    if ((geometry!==g && !offsets) || g.drawRange.start || g.drawRange.count!==full ||
        index!==g.index || index.version || position!==g.attributes.position || position.version ||
        scene.overrideMaterial || "isArrayCamera" in camera || !("isPerspectiveCamera" in camera) ||
        ("wireframe" in material && material.wireframe) || ("displacementMap" in material && material.displacementMap)) return;
    const target=renderer.getRenderTarget?.();
    if (target && !("isXRRenderTarget" in target && target.isXRRenderTarget)) return;
    const planes=groundPlanes(camera,mesh);
    const start=firstIndex(planes,boxes,full);
    const end=start===full ? full : endIndex(planes,boxes,full);
    if (start || end!==full) {
      original=geometry.drawRange.count;
      if(offsets){
        const from=offsets[Math.ceil(start/bandIndices)];
        geometry.setDrawRange(from,offsets[Math.ceil(end/bandIndices)]-from);
      }else geometry.setDrawRange(start,end-start);
    }
  };
  mesh.onAfterRender = (_renderer,_scene,_camera,geometry) => {
    if (original) geometry.setDrawRange(0,original);
    original=0;
  };
}

type Member = { mesh:T.Mesh; source:T.BufferGeometry; index:T.BufferAttribute; version:number; start:number; count:number; band:number; base:number };
type Packet = { mesh:T.Mesh; active:T.Mesh[]; index:T.BufferAttribute; indices:Uint16Array; version:number; ready:boolean; reset:boolean; selected:number; bytes:number };
type Cluster = { members:Member[]; packet?:Packet; bound:number; scratch:number };
const maxPatches = 24; // one bit per patch

const perFrame = 512 * 1024;

// First-use order is deterministic within each patch. Replay it on a
// visibility change instead of retaining a second copy of every index.
function writeIndices({mesh,start,count,base}:Member, remap:Uint16Array, indices:Uint16Array, at:number) {
  const g=mesh.geometry, source=g.index!.array;
  remap.fill(65535,0,g.getAttribute("position").count);
  for (let i=start;i<start+count;i++) {
    const v=source[i];
    if (remap[v]===65535) remap[v]=base++;
    indices[at++]=remap[v];
  }
  return base;
}

// Compact only vertices referenced by the chosen LOD. Keep the shader's
// packed masks and normals byte-for-byte. No welded vertices across seams.
function pack(members:Member[], remap:Uint16Array) {
  let count = 0;
  for (const member of members) count += member.count;
  const indices = new Uint16Array(count);
  let vertices = 0, at = 0;
  for (const member of members) {
    member.base=vertices;
    vertices=writeIndices(member,remap,indices,at);
    at+=member.count;
  }
  const pos=new Float32Array(3*vertices), normals=new Float32Array(3*vertices);
  const wear=new Uint8Array(vertices), paint=new Uint8Array(8*vertices);
  at=0;
  let next=0;
  for(const {mesh,start,count} of members) {
    const g=mesh.geometry, source=g.index!.array;
    const p=g.getAttribute("position").array, n=g.getAttribute("normal").array;
    const w=g.getAttribute("exposureMask").array, b=g.getAttribute("landWeights").array;
    for(let i=start;i<start+count;i++) {
      // Remapped indices are assigned monotonically at first use.
      if(indices[at++] !== next) continue;
      const v=source[i];
      wear[next]=w[v];
      for(let j=0;j<3;j++){
        pos[3*next+j]=p[3*v+j];
        normals[3*next+j]=n[3*v+j];
      }
      for(let j=0;j<8;j++) paint[8*next+j]=b[8*v+j];
      next++;
    }
  }
  const weights=new T.InterleavedBuffer(paint,8);
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.BufferAttribute(pos,3));
  g.setAttribute("normal",new T.BufferAttribute(normals,3));
  g.setAttribute("exposureMask",new T.BufferAttribute(wear,1,true));
  g.setAttribute("landWeights",new T.InterleavedBufferAttribute(weights,4,0,true));
  g.setAttribute("landLayers",new T.InterleavedBufferAttribute(weights,4,4,true));
  g.setIndex(new T.BufferAttribute(indices,1).setUsage(T.DynamicDrawUsage));
  g.setDrawRange(0,count);
  // Three sorts opaque draws using the centre even if culling is disabled.
  // Reuse the worker bounds to avoid scanning the packet during rendering.
  g.boundingBox=new T.Box3();
  for(const {mesh} of members)g.boundingBox.union(mesh.geometry.boundingBox!);
  g.boundingSphere=g.boundingBox.getBoundingSphere(new T.Sphere());
  const mesh=new TerrainMesh(g,members[0].mesh.material);
  mesh.userData.patchTier=members[0].band;
  // Packet vertices stay in contiguous member ranges even when visibility
  // rewrites the index. Only wire preview needs a colour for those ranges.
  if(members.some(m=>m.band!==members[0].band))registerWireTiers(mesh,paint=>{
    for(let i=0;i<members.length;i++){
      const {base,band}=members[i], end=members[i+1]?.base??vertices;
      for(let v=base;v<end;v++)paint(v,band);
    }
  });
  mesh.name="forge-terrain-batch";
  // RoomView tests these patches against doorways. Only a patch with
  // submitted indices can keep the packet visible through an opening.
  const active=members.map(m=>m.mesh);
  mesh.userData.members=active;
  mesh.visible=false;
  mesh.raycast=()=>{};
  mesh.receiveShadow=true;
  mesh.frustumCulled=false; // individual boxes tested against both eyes below
  mesh.matrixAutoUpdate=false;
  mesh.matrixWorldAutoUpdate=false;
  const index=g.index!;
  const packet={mesh,active,index,indices,version:index.version,ready:false,reset:false,selected:(1<<members.length)-1,bytes:vertices*33+indices.byteLength};
  // Three clears ranges after bufferSubData, but not after the first
  // bufferData (including a restored context). Both acknowledge the data.
  index.onUpload(()=>{index.clearUpdateRanges();packet.ready=true;});
  return packet;
}

// Rebuild the index prefix only when a whole patch enters or leaves view.
// Reuse all upload buffers when the visible bit set stays the same.
function updateIndices(packet:Packet, members:Member[], remap:Uint16Array, prefix:number, start:number, end:number) {
  const {index}=packet;
  let to=0;
  for(let i=0;i<members.length;i++){
    if(packet.selected & (1<<i)) {
      if(to>=prefix)writeIndices(members[i],remap,packet.indices,to);
      to+=members[i].count;
    }
  }
  index.clearUpdateRanges();
  index.addUpdateRange(start,end-start);
  index.needsUpdate=true;
  packet.version=index.version;
}

export class TerrainBatches {
  // Mixed packets retain more vertices. Keep small shared caches available
  // for back-face cuts on the original terrain budget.
  mixTiers=questBudget;
  suffix=questBudget || renderDefaults.terrainSuffix;
  // Requested bytes, not driver timings. Each quartile counts changes
  // by the unchanged fraction of the new visible index stream.
  readonly uploads={changes:0,quartiles:[0,0,0,0],prefixBytes:0,rangeBytes:0,initialBytes:0};
  contextRestored(){
    for(const {packet} of this.groups.values())if(packet){
      packet.ready=false;
      packet.reset=true;
    }
  }
  readonly far=new FarLand();
  private readonly hidden:T.Mesh[]=[];
  private readonly drawn:T.Mesh[]=[];
  private remap=new Uint16Array(0);
  private groups=new Map<string,Cluster>();
  private limit=0;
  private pressure=false;
  readonly stats={groups:0,savedCalls:0,bytes:0};
  dirty=true;

  private drop(cluster:Cluster){
    const packet=cluster.packet;
    if(!packet)return;
    this.stats.bytes-=packet.bytes+this.far.forget(packet.mesh);
    packet.mesh.removeFromParent();
    packet.mesh.geometry.dispose();
    cluster.packet=undefined;
  }

  rebuild(chunks:ReadonlyMap<string,T.Mesh>, adaptive:boolean) {
    this.dirty=false;
    const before=this.far.bytes;
    this.far.rebuild(chunks,adaptive);
    this.stats.bytes+=this.far.bytes-before;
    const old=this.groups, groups=new Map<string,Cluster>();
    const parts=new Map<string,number>();
    let sourceBytes=0, horizonBytes=0;
    if(adaptive)for(const [key,mesh] of chunks){
      const g=mesh.geometry, vertices=g.getAttribute("position").count;
      const indices=g.index!.array;
      // Same packed layout as terrainMesh. Charge the new outer LOD to
      // the same allowance as the batches, even when a chunk draws alone.
      const horizon=g.userData.horizon ?? indices.length;
      sourceBytes+=vertices*33+horizon*indices.BYTES_PER_ELEMENT;
      horizonBytes+=(indices.length-horizon)*indices.BYTES_PER_ELEMENT;
      if(g.userData.exactPaint || Array.isArray(mesh.material) || !g.boundingBox ||
         vertices>65535 || g.drawRange.count>60000 || !g.drawRange.count)continue;
      if(mesh.userData.cluster===undefined){
        const [cx,,cz]=key.split("/",1)[0].split(",").map(Number);
        mesh.userData.cluster=Math.floor(cx/4)*128+Math.floor(cz/4);
      }
      // Upper bound on a compacted packet, including its mutable index.
      // Keep a single oversized chunk on the existing renderer path.
      const start=g.drawRange.start;
      const cut=start===horizon ? 1 : start===g.userData.fullCount ? 0 : -1;
      const known=cut>=0 && g.drawRange.count===(cut ? indices.length : horizon)-start
        ? g.userData.cutVertices?.[cut] : undefined;
      const bound=(known || Math.min(vertices,g.drawRange.count))*33+g.drawRange.count*2;
      if(bound>perFrame)continue;
      // A packet can hold maxPatches of these. A large neighbor streamed
      // between two small patches shouldn't force them into separate draws.
      const band=wireBand(mesh);
      const mixed=this.mixTiers && !mesh.material.transparent && mesh.material.depthTest && mesh.material.depthWrite &&
        (mesh.material.blending===T.NormalBlending || mesh.material.blending===T.NoBlending);
      const cell=mesh.material.id+","+mesh.userData.cluster+","+(mixed?"mixed":band)+","+(bound*maxPatches<=perFrame);
      let part=parts.get(cell)??0;
      let group=groups.get(cell+"/"+part);
      if(group && (group.members.length>=maxPatches || group.bound+bound>perFrame)){
        parts.set(cell,++part);
        group=undefined;
      }
      if(!group)groups.set(cell+"/"+part,group={members:[],bound:0,scratch:0});
      group.bound+=bound;
      group.scratch=Math.max(group.scratch,vertices);
      group.members.push({mesh,source:g,index:g.index!,version:g.index!.version,start:g.drawRange.start,count:g.drawRange.count,band,base:0});
    }
    this.limit=packetLimit(sourceBytes,horizonBytes);
    let scratch=0;
    for(const [key,group] of groups){
      if(group.members.length<2 || group.bound+group.scratch*2>this.limit){
        groups.delete(key);
        continue;
      }
      scratch=Math.max(scratch,group.scratch);
      const prior=old.get(key);
      if(!prior?.packet || prior.members.length!==group.members.length)continue;
      if(prior.members.every(({mesh,source,index,version,start,count,band},i)=>group.members[i].mesh===mesh&&group.members[i].band===band&&
        mesh.geometry===source&&source.index===index&&index.version===version&&group.members[i].start===start&&group.members[i].count===count)){
        groups.set(key,prior);
        old.delete(key);
      }
    }
    for(const cluster of old.values())this.drop(cluster);
    if(scratch!==this.remap.length){
      this.stats.bytes+=2*scratch-this.remap.byteLength;
      this.remap=new Uint16Array(scratch);
    }
    // Prefer the most calls saved per byte. Sort only on terrain changes,
    // and retire expensive cached packets first as the landscape shrinks.
    const ranked=[...groups].sort(([,a],[,b])=>a.bound*(b.members.length-1)-b.bound*(a.members.length-1));
    this.groups=new Map(ranked);
    for(let i=ranked.length-1;i>=0 && this.stats.bytes-this.far.bytes>this.limit;i--){
      this.drop(ranked[i][1]);
    }
    this.stats.bytes-=this.far.fit(this.limit-(this.stats.bytes-this.far.bytes));
  }

  begin(group:T.Group,view?:T.Frustum|T.FrustumArray,eyes?:T.ArrayCamera) {
    this.stats.groups=this.stats.savedCalls=0;
    const u=this.uploads;
    u.changes=u.prefixBytes=u.rangeBytes=u.initialBytes=0;
    u.quartiles.fill(0);
    if(this.dirty || !view)return;
    let created=0;
    const reclaim=this.pressure;
    this.pressure=false;
    const start=performance.now();
    const shared=!!eyes && streamBudget.active;
    for(const cluster of this.groups.values()){
      const {members}=cluster;
      let packet=cluster.packet;
      if(packet&&(packet.mesh.geometry.index!==packet.index||packet.index.array!==packet.indices||
          packet.index.version!==packet.version)){
        this.drop(cluster);
        packet=undefined;
      }
      if(!packet){
        if(this.stats.bytes-this.far.bytes+cluster.bound>this.limit){this.pressure=true;continue;}
        if(!shared && (created+cluster.bound>perFrame || (created && performance.now()-start>1)))continue;
      }
      let mask=0, visible=0, count=0;
      for(let i=0;i<members.length;i++){
        const m=members[i].mesh;
        if(m.visible && m.intersectsFrustum(view)){mask|=1<<i; visible++; count+=members[i].count;}
      }
      if(visible<2){
        // Reclaim unseen packets on the normal visibility pass so a turn
        // can't strand the entire allowance behind the viewer.
        if(reclaim && packet)this.drop(cluster);
        continue;
      }
      const fresh=!packet;
      let charge=0,at=0;
      if(!packet){
        if(shared){
          if(!streamBudget.admit("terrain",cluster.bound,cluster))continue;
          at=performance.now();
        }
        // Only an actual upload displaces distant cuts. A packet behind
        // the viewer or beyond this frame's upload budget claims nothing.
        this.stats.bytes-=this.far.fit(this.limit-(this.stats.bytes-this.far.bytes)-cluster.bound);
        packet=cluster.packet=pack(members,this.remap);
        group.add(packet.mesh);
        this.stats.bytes+=packet.bytes;
        created+=packet.bytes;
        charge=packet.bytes;
        u.initialBytes+=packet.bytes;
      }
      const changed=mask^packet.selected;
      // Charge a request on admission. A packet hidden downstream for
      // many frames must not consume the creation budget on every frame.
      if(changed||packet.reset){
        const pending=packet.index.updateRanges[0];
        // Members retain packing order. All selected bits before the
        // lowest change already occupy identical slots on the CPU.
        let prefix=0;
        for(let bits=mask&((changed&-changed)-1);bits;bits&=bits-1)
          prefix+=members[31-Math.clz32(bits&-bits)].count;
        const rewrite=changed!==0&&(!this.suffix||prefix<count);
        let lo=rewrite?(this.suffix?prefix:0):count,hi=count;
        if(this.suffix&&pending){
          lo=rewrite?Math.min(lo,pending.start):pending.start;
          hi=rewrite?Math.max(hi,pending.start+pending.count):pending.start+pending.count;
        }
        // Until a real upload initializes the buffer the whole allocation
        // is owed. Never admit a change, then discover it exceeds budget.
        const bytes=packet.reset?packet.bytes:!this.suffix?packet.indices.byteLength:
          packet.ready?(hi-lo)*2:packet.bytes;
        if(!fresh){
          if(!shared && (created+bytes>perFrame || (created && performance.now()-start>1)))continue;
          if(shared){
            if(!streamBudget.admit("terrain",bytes,cluster))continue;
            at=performance.now();
          }
          created+=bytes;
          charge=bytes;
          if(!packet.ready)u.initialBytes+=packet.bytes;
          else{
            u.rangeBytes+=(hi-lo)*2;
            u.prefixBytes+=count*2;
            if(changed){
              u.changes++;
              u.quartiles[Math.min(3,Math.floor(4*prefix/count))]++;
            }
          }
        }
        packet.reset=false;
        if(changed){
          packet.active.length=0;
          for(let i=0;i<members.length;i++)if(mask&(1<<i))packet.active.push(members[i].mesh);
        }
        packet.selected=mask;
        packet.mesh.geometry.setDrawRange(0,count);
        // Trimming the tail alone leaves any unsent range untouched.
        if(rewrite)updateIndices(packet,members,this.remap,prefix,lo,hi);
      }
      if(shared && charge)streamBudget.charge("terrain",charge,at);
      packet.mesh.matrixWorld.copy(group.matrixWorld);
      packet.mesh.visible=true;
      this.drawn.push(packet.mesh);
      for(const m of packet.active){
        this.hidden.push(m);
        m.visible=false;
      }
      this.stats.groups++;
      this.stats.savedCalls+=visible-1;
    }
    if(eyes){
      const before=this.far.bytes;
      const allowance=shared ? perFrame : perFrame-created;
      const at=shared?performance.now():0;
      this.far.begin(group,view,eyes,this.limit-this.stats.bytes,allowance,this.drawn,shared);
      if(shared)streamBudget.charge("terrain",0,at);
      this.stats.bytes+=this.far.bytes-before;
    }
  }
  end(){
    this.far.end();
    for(const mesh of this.drawn)mesh.visible=false;
    for(const mesh of this.hidden)mesh.visible=true;
    this.drawn.length=this.hidden.length=0;
  }
}
