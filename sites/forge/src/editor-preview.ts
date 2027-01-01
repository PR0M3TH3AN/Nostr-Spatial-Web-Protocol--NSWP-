import * as T from "three";
import { TerrainMesh } from "./visibility.js";
import type { Water } from "./water.js";

export const previewModes = {
  game: "Game lighting",
  neutral: "Neutral lighting",
  wire: "LOD wireframe",
} as const;
export type PreviewMode = keyof typeof previewModes;
export const lightViews = {
  bounce:"Diffuse bounce", probes:"Light probes", resolution:"Light resolution",
  direct:"Direct only", indirect:"Bounce only", validity:"Probe validity",
} as const;
export type LightView = keyof typeof lightViews;
export const lightKeys=Object.keys(lightViews) as LightView[];
export const lightControls=["pitch","freeze","step"] as const;
export function lightLabel(p:EditorPreview,key:typeof lightControls[number]){
  if(key==="pitch")return p.lightPitch ? "Spacing · "+p.lightPitch+" m" : "Spacing · Auto";
  if(key==="freeze")return p.lightFrozen ? "Resume lighting" : "Freeze lighting";
  return "Step lighting";
}

// Increasing effective sample spacing. Vegetation and curved Studio models
// share near, middle and far colours with the corresponding terrain bands.
export const bands = [
  ["8 m · High", "#64f1cb"],
  ["16 m", "#62cbff"],
  ["32 m · Mid", "#ac9aff"],
  ["64 m", "#f194cd"],
  ["128 m · Low", "#ffbc73"],
  ["Other", "#a5adbd"],
] as const;

export function wireBand(mesh: T.Mesh) {
  if (mesh instanceof TerrainMesh) {
    // Smaller worlds can switch to a simplified index range without
    // changing patch size. Read the range selected by terrainDetail.
    const tier = mesh.userData.patchTier ?? 0;
    const g=mesh.geometry;
    return Math.min(4, tier + (g.drawRange.start === g.userData.horizon ? 2 : Number(g.drawRange.start > 0)));
  }
  const detail = mesh.userData.detail;
  return detail === 2 ? 0 : detail === 1 ? 2 : detail === 0 ? 4 : 5;
}

// Some render batches contain several active tiers. Reuse their packed
// index/instance version as the diagnostic invalidation signal. Never split
// a draw, change the index order, or maintain a tint buffer during play.
type PaintTiers = (paint: (slot:number, band:number)=>void) => void;
const mixed = new WeakMap<T.Mesh, PaintTiers>();
export function registerWireTiers(mesh:T.Mesh, paint:PaintTiers) {
  mixed.set(mesh,paint);
}
const tints = new WeakMap<T.BufferAttribute, { version:number, color:T.BufferAttribute }>();
const colors = bands.map(([,color])=>new T.Color(color));

function mixedColors(mesh:T.Mesh, paint:PaintTiers) {
  const instanced = mesh instanceof T.InstancedMesh;
  const source = instanced ? mesh.instanceMatrix : mesh.geometry.index!;
  const old = tints.get(source);
  if (old && old.version === source.version) return old.color;
  const count = instanced ? source.count : mesh.geometry.getAttribute("position").count;
  const color = old?.color ?? (instanced
    ? new T.InstancedBufferAttribute(new Uint8Array(count * 3), 3, true)
    : mesh instanceof TerrainMesh
      ? new T.BufferAttribute(new Float32Array(count * 3), 3) // match the single-tier uniform
      : new T.BufferAttribute(new Uint8Array(count * 3), 3, true));
  paint((slot,band)=>{
    const c = colors[band];
    color.setXYZ(slot,c.r,c.g,c.b);
  });
  color.needsUpdate = true;
  tints.set(source, {version:source.version, color});
  return color;
}

type WaterLight = Pick<Water,"sky"|"ambient"|"sunlight">;

// Only the editor colour pass changes. Pickers, shadow configuration,
// captures, authored materials and the next frame all see the original scene.
export class EditorPreview {
  mode: PreviewMode = "game";
  lighting: "off" | LightView="off";
  lightPitch=0;
  lightFrozen=false;
  lightStep=0;
  lightReadout="";
  choose(mode:PreviewMode,lighting:"off"|LightView="off"){
    this.mode=mode;
    this.lighting=lighting;
    if(lighting==="off"){
      this.lightPitch=0;
      this.lightFrozen=false;
      this.lightReadout="";
    }
  }
  adjust(key:typeof lightControls[number]){
    if(key==="pitch")this.lightPitch=this.lightPitch===8?0:this.lightPitch*2||1;
    if(key==="freeze")this.lightFrozen=!this.lightFrozen;
    if(key==="step")this.lightFrozen=true;
    this.lightStep++;
  }
  private active = false;
  private readonly gray = new T.Color(0x505050);
  private readonly dark = new T.Color(0x141921);
  private readonly fill = new T.AmbientLight(0xffffff, Math.PI);
  private readonly sky = new T.Color();
  private readonly ambient = new T.Color();
  private sun = 0;
  private background: T.Scene["background"] = null;
  private fog: T.Scene["fog"] = null;
  private readonly hidden: T.Object3D[] = [];
  private readonly meshes: T.Mesh[] = [];
  private readonly originals: T.Mesh["material"][] = [];
  private readonly keep = new Set<T.Object3D>();
  private wires?: T.MeshBasicMaterial[];
  private readonly tinted: T.Mesh[] = [];
  private readonly colors: T.BufferAttribute[] = [];
  private mixedWire?: T.MeshBasicMaterial;
  private instanceWire?: T.MeshBasicMaterial;

  private hide(o: T.Object3D) {
    this.hidden.push(o);
    o.visible = false;
  }

  private visit(o: T.Object3D) {
    if (!o.visible || this.keep.has(o)) return;
    if (o instanceof T.Light || o.name === "forge-skybox") return this.hide(o);
    if (this.mode === "wire") {
      // These are shader-expanded billboards. Their source triangles have
      // no position in the world and would cover the mesh under inspection.
      if (o.name === "forge-particles" || o.name === "forge-heat" || o.name === "forge-spray") return this.hide(o);
      if (o instanceof T.Mesh && (Array.isArray(o.material) || o.material.visible)) {
        this.meshes.push(o);
        this.originals.push(o.material);
        const paint = mixed.get(o);
        if (!paint) o.material = this.wires![wireBand(o)];
        else {
          this.tinted.push(o);
          if (o instanceof T.InstancedMesh) {
            this.colors.push(o.instanceColor!);
            o.instanceColor = mixedColors(o,paint) as T.InstancedBufferAttribute;
            o.material = this.instanceWire ??= new T.MeshBasicMaterial({wireframe:true,toneMapped:false});
          } else {
            this.colors.push(o.geometry.getAttribute("color"));
            o.geometry.setAttribute("color",mixedColors(o,paint));
            o.material = this.mixedWire ??= new T.MeshBasicMaterial({wireframe:true,toneMapped:false,vertexColors:true});
          }
        }
      }
    }
    for (const child of o.children) this.visit(child);
  }

  begin(scene: T.Scene, group: T.Group, water: WaterLight, overlays: T.Object3D[]) {
    this.active = true;
    this.background = scene.background;
    this.fog = scene.fog;
    scene.background = this.mode === "wire" ? this.dark : this.gray;
    scene.fog = null;
    this.sky.copy(water.sky);
    this.ambient.copy(water.ambient);
    this.sun = water.sunlight.w;
    water.sky.copy(this.gray);
    water.ambient.setRGB(1,1,1);
    water.sunlight.w = -1;
    for (const o of scene.children) if (o.visible &&
      (o instanceof T.Light || o.name === "forge-daylight" || o.name === "forge-weather")) this.hide(o);
    if (this.mode === "wire") {
      this.wires ??= bands.map(([,color]) => {
        const m = new T.MeshBasicMaterial({ color, wireframe:true, toneMapped:false });
        // Plant batches supply per-instance tints even with vertexColors
        // disabled. Keep the diagnostic colour identical across species.
        m.onBeforeCompile = shader => {
          shader.fragmentShader = shader.fragmentShader.replace("#include <color_fragment>", "");
        };
        return m;
      });
      for (const o of overlays) this.keep.add(o);
    }
    this.visit(group);
    if (!this.fill.parent) scene.add(this.fill);
    this.fill.visible = true;
  }

  end(scene: T.Scene, water: WaterLight) {
    if (!this.active) return;
    this.active = false;
    scene.background = this.background;
    scene.fog = this.fog;
    this.background = this.fog = null;
    water.sky.copy(this.sky);
    water.ambient.copy(this.ambient);
    water.sunlight.w = this.sun;
    for (const o of this.hidden) o.visible = true;
    this.fill.visible = false;
    for (let i = 0; i < this.meshes.length; i++) this.meshes[i].material = this.originals[i];
    this.meshes.length = this.originals.length = this.hidden.length = 0;
    for (let i = 0; i < this.tinted.length; i++) {
      const mesh = this.tinted[i];
      if (mesh instanceof T.InstancedMesh) mesh.instanceColor = this.colors[i] as T.InstancedBufferAttribute;
      else if(this.colors[i])mesh.geometry.setAttribute("color",this.colors[i]);
      else mesh.geometry.deleteAttribute("color");
    }
    this.tinted.length = this.colors.length = 0;
    this.keep.clear();
  }
}
