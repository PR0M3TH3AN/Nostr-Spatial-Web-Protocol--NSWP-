import { StudioKeeper, type Mine } from "./my-models.js";
import { writingModels } from "./library-switch.js";
import { precision } from "./ux-precision.js";
import { zoomed, type Steer } from "./view-steer.js";
import { selecting } from "./studio-select.js";
import { finishTitle, MIXED, studioChoice, studioNumber } from "./studio-controls.js";
import { StudioWrist } from "./studio-wrist.js";
import { repeatEnabled, RepeatTool } from "./studio-repeat.js";
import { sliderStep } from "./slider-steps.js";
import { assetId, type Asset } from "./studio-assets.js";
import { readVersions } from "./studio-limits.js";
import { furnitureTitle, furnitureUse } from "./furniture-labels.js";
import { MODEL_BUDGET } from "@nswp/core";
import { PartTransform } from "./studio-transform.js";
import { trialBench, type BenchHistory } from "./mesh-bench.js";
import { MeshEdit } from "./studio-edit.js";
import { coverPreview } from "./studio-action.js";
import { handlePoint, studioGrip } from "./studio-grip.js";
import { worldSigner, publishItem, fitToSize, heldModelOn, holdInHand, howHeld, palmOnGrip } from "nswp-sdk/three";
import { account, Cloud } from "./cloud.js";
import * as T from "three";
import type { Forge } from "./forge.js";
import type { WorldKit } from "../../shared/world.js";
import { cameraPose } from "./overview.js";
import { removeLastCopy } from "./fx-tools.js";
import { Parts } from "./studio-mesh.js";
import { operations } from "./studio-solid.js";
import { StudioSurface } from "./studio-surface.js";
import { decodeDraft, Draft, draftKey, dimensions, finishes, forms, limit, type Finish } from "./studio-model.js";
import { also, blank, choose, duplicate, erase, gather, NEW_MODEL, rename, rows, type Row } from "./studio-tree.js";
import { modelFileName, modelEnding, readModel, writeModel } from "./studio-file.js";
import { replaceModel } from "./studio-place.js";
import { cleanName, keepName, nameOf, NAME_FIRST } from "./studio-names.js";
import { clock } from "./standing.js";
import { publishes } from "./saving-test.js";
import type { UiAction } from "nswp-sdk/ui";

class Turntable {
  root = new T.Group();
  /** Tips the stand and what is on it towards the eye. Level in a headset, where a person walks round it. */
  pivot = new T.Group();
  parts = new Parts();
  surface=new StudioSurface();
  grip = new T.Mesh(new T.SphereGeometry(0.012, 10, 6), new T.MeshBasicMaterial({ color: 0x5af3eb, depthTest: false }));
  outline = new T.Box3Helper(new T.Box3(), 0xffe4ab);
  base = new T.Mesh(new T.CylinderGeometry(0.31, 0.32, 0.016, 64), new T.MeshStandardMaterial({ color: 0x27292e }));
  grid = new T.PolarGridHelper(0.3, 24, 6, 64, 0x585858, 0x464646);
  xr = false;
  constructor() {
    this.root.name = "forge-studio";
    this.base.position.y = -0.009;
    const key = new T.DirectionalLight(0xffecd0, 2.6);
    key.position.set(-1, 1.3, 1);
    const rim = new T.DirectionalLight(0xc9eaff, 2.0);
    rim.position.set(1, 0.6, -0.9);
    key.target = rim.target = this.root;
    this.pivot.add(this.parts.group, this.base, this.grid);
    this.root.add(this.pivot, key, rim, new T.HemisphereLight(0xfff8ef, 0xebcab7, 1.25));
    this.grip.renderOrder = 10;
    this.grip.name = "forge-grip";
    this.parts.group.add(this.outline, this.grip);
  }
  dispose() {
    this.root.removeFromParent();
    this.grip.geometry.dispose();
    this.grip.material.dispose();
    this.outline.dispose();
    this.grid.dispose();
    this.base.geometry.dispose();
    this.base.material.dispose();
    this.surface.dispose();
    this.parts.dispose();
  }
}

const lean = .2;
export const NOT_KEPT = "Not kept yet", IN_BROWSER = "Kept in this browser", REPLACE_KEPT = "Replace the model kept here?";

export class Workbench {
  readonly draft = new Draft();
  private mine?: StudioKeeper;
  readonly mesh?: ReturnType<typeof trialBench>;
  get importedHistory(): BenchHistory | undefined { return this.mesh; }
  private readonly wrist = new StudioWrist(this.draft, () => this.kit.controls.add());
  private readonly repeat = repeatEnabled() ? new RepeatTool(this.draft) : undefined;
  private readonly original = this.draft.model;
  get gestureActive(){return !!this.drag;}
  get holdingTool(){
    return this.gestureActive || this.edit.dragging || this.transform.active || !!this.mesh?.holding;
  }
  get safeToRefresh() {
    return !this.mesh?.dirty && !this.saving && !this.edit.dragging && !this.transform.active &&
      (this.draft.model === this.original || this.inBrowser || this.inAccount);
  }
  private get inBrowser() {
    if(this.mine)return this.mine.saved;
    const last = localStorage.getItem(draftKey), { model } = this.draft;
    return !!last && (last === JSON.stringify(model) || last === this.saved?.raw && this.saved.model === model);
  }
  /** The account's copy as this page last wrote or read it. */
  private onAccount?: { model: Draft["model"]; raw: string; name: string; who: string; words: string };
  private get inAccount() {
    const o = this.onAccount, d = this.draft;
    return !!o && o.name === d.name && (o.model === d.model || o.raw === JSON.stringify(d.model)) && o.who === account(worldSigner());
  }
  /**
   * Whether this very model is kept, and where. "" for the sample nobody has changed. Another device may have replaced the
   * account's copy since, so the words for it say what was done and not what is there now.
   */
  /** What "Add part" adds, of `forms`. */
  private shape = 0;
  get nextShape() { return forms[this.shape]; }
  get kept(): string {
    if (this.mesh) return "";
    if(this.mine?.saved)return "Kept in Mine";
    if (this.inAccount) return this.onAccount!.words;
    try { if (this.inBrowser) return IN_BROWSER; } catch { /* This browser keeps nothing. */ }
    if (this.draft.model === this.original) return "";
    const placed = this.f.blockout.state.models;
    return placed?.length && placed.some(a => a.hash === assetId(this.draft.model)) ? "In this world" : NOT_KEPT;
  }
  readonly transform = new PartTransform();
  moving=false;
  stamp?:import("./fx-data.js").Burst;
  private lastPick?:{key:string;time:number};
  private waitForRelease=false;
  readonly edit = new MeshEdit(this.draft,()=>this.update(),text=>this.f.warning(text));
  view?: Turntable;
  private looked = false;
  private screen: string | number = "";
  /** What this page last wrote to this browser or opened from it. `line`: the model it was, so that another one never takes its place unasked. */
  private saved?: { raw: string; model: Draft["model"]; line: number };
  private replace = false;
  private pending = "";
  private asked = 0;
  /** The next press on Keep replaces another model, and its row says so. */
  get replaces() { return this.replace; }
  yaw = 28;
  pitch = 0;
  zoom = 1;
  private fit = 1;
  private gridStep = 50;
  private sample?: string;
  notice = "";
  saving = false;
  private review?:{model:Draft["model"];name:string;who:string;made:Awaited<ReturnType<typeof import("./studio-export.js").prepareModel>>};
  private previous = true;
  protected drag?: { id: number; x: number; y:number; yaw: number; pitch: number; pan:boolean; offset:T.Vector2; away?:boolean };
  private offset=new T.Vector2();
  private dimensions="";
  get selectionSize() {
    if (this.edit.selectionLabel) return this.edit.selectionLabel;
    const h = this.mesh?.hands;
    return h?.committed ? h.name + " · " + h.committed.skin.index.length / 3 + " triangles" : this.dimensions;
  }
  constructor(
    private f: Forge,
    private kit: WorldKit,
  ) {
    this.mesh = trialBench(kit);
    // The starter lantern has a body, two guard assemblies and a cap.
    // Assign paths only on this workbench copy, preserving old world hashes.
    for(const p of this.draft.model.parts) {
      if(p.id>=8&&p.id<=15)p.path=[8,p.id<12?9:13];
      else if(p.id===7||p.id===16||p.id===17)p.path=[8];
      else if(p.id===1||p.id>=18&&p.id!==23)p.path=[1];
      else p.path=[2];
    }
    this.draft.selection.depth=0;
    this.draft.name=nameOf(this.draft.model);
    if(writingModels&&!this.mesh)this.mine=new StudioKeeper(this.draft,words=>this.f.warning(words));
  }
  /** Whether the press on the button that publishes has to ask for a name first. */
  get unnamed() { return !this.draft.name; }
  call(words: string) {
    const name=cleanName(words);
    if(!name){this.f.warning(NAME_FIRST);return false;}
    this.draft.rename(name);
    this.mine?.observe();
    keepName(this.draft.model,name);
    // What is being looked over goes out under the name it was looked over with.
    this.review=undefined;
    this.kit.controls.add();
    return true;
  }
  get active() {
    return this.f.panel === "studio" && !this.f.playing && this.f.view.active;
  }
  private preview?: { side: "left" | "right"; controller: T.Object3D; follow(): void; release(): void };
  private action?: ReturnType<typeof coverPreview>;
  private stopPreview() {
    if (this.action) {
      this.action.dispose();
      this.action = undefined;
      if (this.view) this.view.pivot.visible = true;
    }
    this.preview?.release();
    this.preview = undefined;
  }
  private tryHand(side: "left" | "right") {
    const v = this.view, current = this.preview?.side;
    this.stopPreview();
    if (current === side || !v?.xr || !this.draft.model.grip) return;
    const controller = this.f.studioController(side);
    if (!controller) throw Error("Wake the " + side + " controller first.");
    const object = v.parts.compact();
    const fallback = palmOnGrip(side);
    let placed: T.Object3D | undefined;
    const release = () => {
      placed?.removeFromParent();
      fallback.removeFromParent();
      for (const m of object.children) (m as T.Mesh).geometry.dispose();
      v.parts.group.visible = true;
    };
    try {
      const bounds = new T.Box3().setFromObject(object).getSize(new T.Vector3());
      const size = bounds.toArray().map(x => Math.max(0.001, Math.round(x * 1000) / 1000)) as [number, number, number];
      const grip = studioGrip(this.draft.model, object, size)!;
      placed = fitToSize(object, size);
      placed.name = "forge-grip-test";
      controller.add(fallback);
      const how = howHeld({ size, colliders: [], aim: null, grips: [grip], carry: "side" });
      const forward = new T.Vector3(), orientation = new T.Quaternion();
      const follow = () => {
        // Match the Bag's side carry, even if a tracked wrist rolls or the hand mesh arrives late.
        const ray = this.f.studioController(side, true) ?? controller;
        forward.set(0, 0, -1).applyQuaternion(ray.getWorldQuaternion(orientation));
        holdInHand(placed!, heldModelOn(controller)?.palm ?? fallback, how, side, forward);
      };
      follow();
      v.parts.group.visible = false;
      this.preview = { side, controller, follow, release };
    } catch (error) {
      release();
      throw error;
    }
  }
  /** What stands round the view at a desk. It hears of every frame, also the one that closes the Studio. */
  shell?: () => void;
  private proposed: { line: number; was: string; hash: string; copies: number }[] = [];
  frame() {
    // A co-op proposal has no local history callback. Wait for the host's
    // result, including any edits to the same list that went in ahead of it.
    if (this.proposed.length && (!this.f.team?.active || !this.f.team.waits)) {
      const list = this.f.blockout.state.models ?? [];
      if (this.f.team?.active) for (const {line,was,hash,copies} of this.proposed) {
        if (!list.some(a => a.hash === was) && list.some(a => a.hash === hash && a.poses.length >= copies))
          this.draft.relink(line,was,hash);
      }
      this.proposed.length = 0;
      this.kit.controls.add();
    }
    if(this.mine&&!this.holdingTool)this.mine.observe();
    this.shell?.();
    const camera = this.f.editorCamera;
    this.wrist.frame(this.f.inXR && this.active && camera && !this.kit.crossingActive?.() ? this.f.headset : undefined);
    if (!this.active || !camera || this.kit.crossingActive?.()) {
      this.review=undefined;
      this.stopPreview();
      if (this.view) {
        this.replace = false;
        this.stamp=undefined;
        this.mesh?.detach();
        this.edit.dispose();
        this.transform.finish(this.draft,true);
        this.repeat?.dispose();
        this.view.dispose();
        this.view = undefined;
        this.f.group.visible = this.previous;
        this.drag = undefined;
      }
      return;
    }
    if (this.repeat?.active && this.f.inXR && this.f.wrist.at !== "groups") this.update();
    if (this.preview && this.f.studioController(this.preview.side) !== this.preview.controller) {
      this.stopPreview();
      this.kit.controls.add();
    }
    if (this.action) {
      if (this.f.inXR || !this.kit.playerHands?.enabled) {
        this.stopPreview();
        this.kit.controls.add();
      } else this.action.frame(this.yaw, this.pitch, this.zoom);
    }
    this.preview?.follow();
    if (!this.preview)this.view?.surface.tick(this.f.blockout.state.paint?.effects);
    const screen = this.f.inXR ? "xr" : camera.projectionMatrix.elements[0];
    if (this.view?.xr === this.f.inXR && this.screen === screen) return;
    if (this.view && this.view.xr !== this.f.inXR) {this.zoom = 1;this.offset.set(0,0);}
    this.screen = screen;
    if (!this.view) {
      this.waitForRelease=false;
      this.view = new Turntable();
      this.view.parts.group.add(this.edit.root);
      this.kit.scene.add(this.view.root);
      this.previous = this.f.group.visible;
      this.f.group.visible = false;
      if (!this.looked && this.f.studioShell && !this.f.inXR) this.look("corner");
      this.looked = true;
    }
    const v = this.view,
      m = v.root;
    v.xr = this.f.inXR;
    cameraPose(camera, m.position, m.quaternion);
    const forward = new T.Vector3(0, 0, -1).applyQuaternion(m.quaternion);
    if (v.xr) {
      forward.y = 0;
      if (forward.lengthSq() < 0.01) forward.set(0, 0, -1);
      m.position.copy(this.kit.head).addScaledVector(forward.normalize(), 0.85);
      m.position.y -= 0.43;
      m.quaternion.setFromAxisAngle(new T.Vector3(0, 1, 0), Math.atan2(-forward.x, -forward.z));
      m.scale.setScalar(1);
    } else {
      const p = camera.projectionMatrix.elements;
      const scale = 3.95 / Math.max(p[5], p[0] * 1.4);
      m.position.addScaledVector(forward, 2);
      m.translateX(-0.16 / p[0]);
      m.rotateX(lean);
      m.translateY(-0.215 * scale);
      m.scale.setScalar(scale);
    }
    if (this.mesh) {
      v.parts.group.visible = false;
      this.mesh.attach(v.root, v.xr);
    } else this.draw();
    this.kit.controls.add();
  }
  private pose() {
    const v = this.view;
    if (!v) return;
    v.parts.group.rotation.y = (this.yaw * Math.PI) / 180;
    v.parts.group.scale.setScalar(this.zoom * this.fit);
    // Turn about the middle of the view, not about the floor.
    v.pivot.position.set(this.offset.x, .22 + this.offset.y, 0);
    v.pivot.rotation.x = v.xr ? 0 : this.pitch;
    v.parts.group.position.y = -this.zoom * .22;
    const grid = this.zoom * this.fit * this.gridStep / 50;
    v.grid.scale.setScalar(grid);
    v.base.scale.set(grid,1,grid);
    v.grid.position.y = v.parts.group.position.y;
    v.base.position.y = v.grid.position.y - 0.009;
  }
  // Reset to the dimensions and anchor position at selection time. Draft
  // edits replace the part object, so the original remains immutable.
  /** Looks at the model from one side. A drag goes on from there. */
  look(from: "front" | "right" | "top" | "corner") {
    // At a desk X comes forward on the right and Z on the left, so that all three arrows stand apart.
    const desk = this.f.studioShell && !this.f.inXR;
    this.yaw = from === "corner" ? desk ? 318 : 28 : from === "right" ? 270 : 0;
    // The stand itself already leans towards the eye.
    this.pitch = from === "corner" ? desk ? .3 : 0 : from === "top" ? Math.PI / 2 - lean : -lean;
    this.offset.set(0, 0);
    this.zoom = 1;
    this.pose();
  }
  private selectionStart = this.draft.part;
  private selectionKey = this.draft.partKey;
  private selectionDepth = -1;
  private draw() {
    if (this.mesh) return;
    const d = this.draft;
    if (this.selectionKey !== d.partKey || this.selectionDepth !== d.selection.depth) {
      this.selectionStart = d.part;
      this.selectionKey = d.partKey;
      this.selectionDepth = d.selection.depth;
    }
    const v = this.view;
    if (!v) return;
    if(this.transform.active){
      this.transform.finish(this.draft,true);
      this.waitForRelease=true;
    }
    v.parts.draw(this.draft.model);
    this.sample = furnitureTitle(assetId(this.draft.model));
    // Only the view shrinks. Keep the original scale and framing for the lantern.
    const box = new T.Box3(), bounds = new T.Box3();
    for (const m of v.parts.meshes) {
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      box.union(bounds.copy(m.geometry.boundingBox!).applyMatrix4(m.matrix));
    }
    this.repeat?.draw(v.parts.group, v.parts.meshes, box);
    const radius = Math.hypot(Math.max(-box.min.x, box.max.x), Math.max(-box.min.z, box.max.z));
    this.fit = Math.min(1, 0.29 / radius, 0.5 / Math.max(0.5, box.max.y));
    this.gridStep = 50 * Math.max(1, Math.ceil(radius / .3));
    const handle = this.draft.model.parts.find(p => p.id === this.draft.model.grip);
    v.grip.visible = !!handle;
    if (handle) v.grip.position.copy(handlePoint(handle));
    this.pose();
    const m = v.parts.meshes[this.draft.index];
    this.edit.draw(m);
    if(this.edit.editing)this.stamp=undefined;
    v.outline.visible=!this.edit.editing;
    this.outline(v);
    v.surface.attach(v.parts,this.f.blockout.state,this.draft.model);
  }
  private outline(v:Turntable){
    v.outline.box.makeEmpty();
    const bounds=new T.Box3();
    for(const p of this.draft.members){
      const m=v.parts.meshes[this.draft.model.parts.indexOf(p)];
      if(!m.geometry.boundingBox)m.geometry.computeBoundingBox();
      v.outline.box.union(bounds.copy(m.geometry.boundingBox!).applyMatrix4(m.matrix));
    }
    const size=v.outline.box.getSize(new T.Vector3()).multiplyScalar(1000);
    this.dimensions=size.toArray().map(Math.round).join(" × ")+" mm";
    v.outline.box.expandByScalar(.001);
  }
  update() {
    if(this.mine&&!this.holdingTool)this.mine.observe();
    this.repeat?.clear();
    this.stopPreview();
    this.review=undefined;
    this.notice = "";
    this.replace = false;
    this.draw();
    this.kit.controls.add();
  }
  get canTransform(){
    return !!this.view && !this.saving && !this.preview && !this.action && !this.edit.editing && !this.stamp && !this.drag && !this.transform.active;
  }
  /** The arrows stand on a face, an edge or a point as they do on a part. */
  get canHandle(){
    if (this.edit.choosing) return false;
    return this.canTransform || !!this.view && !this.mesh && this.edit.editing && !this.edit.dragging && !this.saving && !this.preview && !this.drag;
  }
  handleSubject():import("./transform-handles.js").Subject|undefined{
    if(!this.view||!this.canHandle)return;
    if (!this.mesh && this.edit.editing) return this.edit.subject(this.view.parts.group,this.view.parts.meshes[this.draft.index]);
    if (this.mesh) return this.mesh.handleSubject();
    const d=this.draft,p=d.part,v=this.view;
    const pose=(op:import("./transform-handles.js").Operation,value:number)=>{
      const {x,y,z,width,height,depth,yaw}=p;
      const next={x,y,z,width,height,depth,yaw};
      if(op==="turn")next.yaw=(yaw+value+360)%360;
      else if(op==="size")for(const k of ["width","height","depth"] as const)next[k]=Math.max(1,Math.round(p[k]*value));
      else next[op]+=value;
      return next;
    };
    return {parent:v.parts.group,center:v.outline.box.getCenter(new T.Vector3()),extent:v.outline.box.getSize(new T.Vector3()),
      axes:"xyzrs",step:this.transform.snap,angle:this.transform.rotateSnap?15:1,yaw:0,
      preview:(op,value)=>this.showTransform(pose(op,value)),
      restore:()=>{if(this.view===v)this.draw();},
      commit:(op,value)=>{
        try{if(this.view===v&&p===d.part&&this.canTransform)d.transform(pose(op,value));}
        catch(e){this.f.refuse((e as Error).message);}
        this.update();
      }};
  }
  private previewNumber(pose: Draft["part"] | null) {
    if (!this.view || this.transform.active || this.edit.editing || this.preview || this.action || this.repeat?.active) return;
    this.showTransform(pose ?? this.draft.part);
    if (!pose) this.view.grip.visible = !!this.draft.model.grip;
  }
  private showTransform(p:ReturnType<PartTransform["movePointer"]>){
    const v=this.view;
    if(!p||!v)return;
    const d=this.draft, preview=d.selection.transform(d.model,d.part,p);
    if(!preview)return;
    for(const item of preview){
      const m=v.parts.meshes[d.model.parts.findIndex(q=>q.id===item.id)];
      m.position.set(item.x,item.y,item.z).multiplyScalar(.001);
      m.rotation.y=item.yaw*Math.PI/180;
      m.scale.set(item.width,item.height,item.depth).multiplyScalar(.001);
      m.updateMatrix();
      if(item.id===d.model.grip)v.grip.visible=false;
    }
    this.outline(v);
  }
  finishTransform(cancel=false){
    if (cancel && this.mesh) return this.mesh.cancel();
    if(!this.transform.active)return;
    try{this.transform.finish(this.draft,cancel)}catch(error){this.f.warning((error as Error).message)}
    this.waitForRelease=cancel;
    this.update();
  }
  grab(a:T.Vector3|null,b:T.Vector3|null,fine:boolean,blocked:boolean){
    if (this.mesh) return this.mesh.grab(a, b, blocked);
    const held=!!(a||b);
    if(!held)this.waitForRelease=false;
    if(!this.view||this.preview||this.action||this.repeat?.active||this.edit.editing||blocked){
      if(held)this.waitForRelease=true;
      this.finishTransform(true);
      return false;
    }
    if(!held){this.finishTransform();return false}
    if(this.waitForRelease||this.transform.mouse!==undefined)return false;
    this.showTransform(this.transform.hands(this.draft.part,this.view.parts.group,a,b,fine));
    return true;
  }
  movePart(id:number,ray:T.Ray,fine:boolean){
    this.showTransform(this.transform.movePointer(id,ray,fine));
  }
  // Leave mesh mode while the history snapshot can still see the old part.
  pickRow(row: Row, extend=false) {
    if (row.part && !this.draft.hasPart(row.part)) return;
    if (this.edit.dragging || this.transform.active) return;
    this.edit.leaveMesh();
    (extend ? also : choose)(this.draft,row);
    this.update();
  }
  /** The last press met no part. */
  private missed=false;
  pick(ray: T.Raycaster, id: number, extend=false, fine=false, enter=false) {
    this.missed=false;
    if (this.mesh || this.preview || this.action || !this.view || this.edit.dragging || this.transform.active) return;
    this.view.parts.group.updateWorldMatrix(true,true);
    const parts = this.view.parts.meshes;
    if (selecting && this.edit.editing) {
      const mesh=parts[this.draft.index];
      if (this.edit.beginBox(id,ray.ray,mesh,parts,extend,id>=0?this.f.editorCamera??undefined:undefined)) return true;
      const hit=this.edit.hit(ray,mesh,parts);
      if (!hit) return;
      // Picking does not change the document. Keep the current part buffers,
      // fitted view and surface instead of rebuilding the entire stand.
      this.edit.beginPick(id,ray.ray,hit,mesh,extend,parts);
      this.kit.controls.add();
      return true;
    }
    const hit = ray.intersectObjects(parts, false)[0];
    if (!hit) { this.missed=true; return; }
    const mesh = hit.object as (typeof parts)[number];
    const was = this.draft.index;
    this.draft.index = parts.indexOf(mesh);
    const now=performance.now();
    const twice=this.lastPick?.key===this.draft.partKey&&now-this.lastPick.time<380;
    this.lastPick={key:this.draft.partKey,time:now};
    if((enter||twice)&&!extend&&!this.stamp&&!this.edit.editing)this.draft.selection.enter(this.draft.part);
    if(this.stamp&&hit.face&&!this.edit.editing){
      const point=mesh.worldToLocal(hit.point.clone()).multiplyScalar(1000);
      const n=hit.face.normal.clone().divide(mesh.scale).normalize();
      if(n.y<-.001){this.f.warning("Stamp a top or side face.");return true;}
      const angle=n.y>.5?-1:(Math.round(Math.atan2(n.x,n.z)*1800/Math.PI)+3600)%3600;
      try{
        this.draft.selection.depth=9;
        this.draft.change((_,p)=>{p.stamp=[this.stamp!,Math.round(point.x),Math.round(point.y),Math.round(point.z),angle];});
        this.update();
      }catch(error){this.f.warning((error as Error).message);}
      return true;
    }
    // A/X adds to a part selection just as Ctrl does in the list. From
    // the whole model, keep the trigger shortcut for marking a cutter.
    if(extend&&!this.edit.editing&&(this.f.inXR ? this.draft.selection.depth : this.f.studioShell)){
      const id=this.draft.part.id;
      this.draft.index=was;
      const row=rows(this.draft.model).find(r=>r.part?.id===id)!;
      also(this.draft,row);
      this.update();
      return true;
    }
    if(!extend&&this.draft.selection.extra.length&&!this.draft.selection.extra.includes(this.draft.part.id))this.draft.selection.extra=[];
    if(extend&&!this.edit.editing){
      this.draft.selection.depth=9;
      this.draft.selection.marked=[this.draft.part.id];
      this.update();
      return true;
    }
    const toggled=this.edit.select(mesh,hit,extend);
    this.update();
    if((this.moving||this.draft.members.length>1)&&!this.edit.editing&&id>=0){
      this.transform.startPointer(id,this.draft.part,this.view.parts.group,ray.ray,hit.point,fine);
      return true;
    }
    if(!toggled)this.edit.start(id,ray.ray,hit,mesh);
    return toggled;
  }
  down(e: PointerEvent, ray: T.Raycaster, pan=e.button===1) {
    if (this.mesh) return this.mesh.down(e, ray.ray, pan);
    if (!pan&&e.button === 0 && this.pick(ray,e.pointerId,e.ctrlKey||e.metaKey||(selecting&&this.edit.editing&&e.shiftKey),e.shiftKey,e.detail===2)) return;
    if(this.edit.dragging)return;
    this.drag = { id: e.pointerId, x: e.clientX, y:e.clientY,yaw: this.yaw,pitch:this.pitch,pan,offset:this.offset.clone(),
      away:!pan&&e.button===0&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&this.missed };
  }
  move(e: PointerEvent) {
    if (this.mesh) return this.mesh.move(e);
    if (this.drag?.id === e.pointerId) {
      if(Math.hypot(e.clientX-this.drag.x,e.clientY-this.drag.y)>4)this.drag.away=false;
      if(this.drag.pan){
        const unit=1/(Math.max(1,Math.min(window.innerWidth,window.innerHeight))*1.9);
        this.offset.set(this.drag.offset.x+(e.clientX-this.drag.x)*unit,this.drag.offset.y-(e.clientY-this.drag.y)*unit);
      }else {
        this.yaw = (this.drag.yaw + (Math.round((e.clientX - this.drag.x) * 0.5) % 360) + 360) % 360;
        this.pitch = T.MathUtils.clamp(this.drag.pitch + (e.clientY - this.drag.y) * .008, -Math.PI / 2 - lean, Math.PI / 2 - lean);
      }
      this.pose();
    }
  }
  release(id: number, cancel=false) {
    if (this.mesh) return this.mesh.release(id, cancel);
    if(this.transform.mouse===id)this.finishTransform(cancel);
    this.edit.end(id,cancel);
    if (this.drag?.id === id) {
      const away=this.drag.away&&!cancel;
      this.drag = undefined;
      if(away)this.letGo();
      this.kit.controls.add();
    }
  }
  escape() {
    if (this.importedHistory || this.holdingTool || this.preview || this.saving) return false;
    if (this.edit.editing) {
      this.edit.leaveMesh();
      this.update();
      return true;
    }
    return this.letGo();
  }
  /** A press on empty space or Escape returns to the whole model. */
  private letGo() {
    const s=this.draft.selection;
    if(this.edit.editing||this.stamp||this.repeat?.active||!s.depth)return false;
    s.depth=0;
    s.extra=[];
    this.lastPick=undefined;
    this.update();
    return true;
  }
  private turned = 0;
  /** From the buttons in the corner and a touchpad: as a drag of the mouse does it. */
  steer(kind: Steer, dx: number, dy: number) {
    if (this.mesh) return this.mesh.steer(kind, dx, dy);
    if (this.transform.active || this.edit.dragging || this.drag) return;
    if (kind === "zoom") this.zoom = T.MathUtils.clamp(this.zoom * zoomed(dx, dy), .2, 5);
    else if (kind === "move") {
      const unit = 1 / (Math.max(1, Math.min(window.innerWidth, window.innerHeight)) * 1.9);
      this.offset.x += dx * unit;
      this.offset.y -= dy * unit;
    } else {
      // Whole degrees: what is left over goes to the next step.
      const all = this.turned + dx * .5, whole = Math.trunc(all);
      this.turned = all - whole;
      this.yaw = ((this.yaw + whole) % 360 + 360) % 360;
      this.pitch = T.MathUtils.clamp(this.pitch + dy * .008, -Math.PI / 2 - lean, Math.PI / 2 - lean);
    }
    this.pose();
    this.kit.controls.add();
  }
  wheel(delta: number) {
    if (this.mesh) return this.mesh.wheel(delta);
    if(this.transform.active||this.edit.dragging)return;
    this.zoom = T.MathUtils.clamp(this.zoom * Math.exp(-delta * 0.001), 0.2, 5);
    this.pose();
    this.kit.controls.add();
  }
  /** A model of the world on the stand, to work on. What was there comes back with one Undo. */
  editCopy(asset: Asset & { mine?:Mine }) {
    if (this.importedHistory) return this.f.refuse("Finish with the model that is open first.");
    this.draft.restore(JSON.stringify(asset.model), asset.mine?.name??nameOf(asset.model), asset.mine?"":asset.hash);
    if(asset.mine)this.mine?.editing(asset.mine);
    this.selectionDepth = -1;
  }
  actions(register: (row: UiAction) => void) {
    const add = (row: UiAction) => register(this.wrist.wrap(row));
    if (this.mesh) return this.mesh.actions(register);
    const d = this.draft,
      c = this.kit.controls;
    let sync = false,
      owner = "",
      head: string | null = null;
    let status = "Private · BitLogin";
    let scale = 100,
      yaw = 0,
      version = 0;
    const transfer = async (save: boolean) => {
      if (sync) return;
      const signer = worldSigner(),
        who = account(signer);
      if (!who) {
        c.say("Sign in with BitLogin in My Worlds to use private drafts.");
        return;
      }
      if (owner !== who) {
        owner = who;
        head = null;
      }
      const cloud = new Cloud(signer);
      sync = true;
      const snapshot = d.model, name = d.name;
      status = save ? "Saving private copy…" : "Opening private copy…";
      c.add();
      try {
        const result = save ? await cloud.studioSave(snapshot, head, name) : await cloud.studioRead();
        if (!result) throw Error("No private model saved to this account yet.");
        if (who !== account(signer) || !this.active) throw Error("Studio or account changed. Open the draft again.");
        if (!save) {
          if (d.model !== snapshot) throw Error("Model changed during download. Open again.");
          const called = result.name || nameOf(result.model);
          d.restore(JSON.stringify(result.model), called);
          this.selectionDepth = -1;
          this.update();
        }
        keepName(result.model, result.name);
        const model = save ? snapshot : d.model;
        this.onAccount = { model, raw: JSON.stringify(model), name: save ? name : d.name, who, words: save ? "Saved to your account at " + clock(Date.now()) : "Opened from your account" };
        head = result.id;
        status = (save ? "Saved" : "Opened") + " · " + result.hash.slice(0, 8);
        c.say(status + (save && snapshot !== d.model ? " · New edits are still unsaved" : ""));
      } catch (error) {
        status = (error as Error).message;
        this.f.warning(status);
      } finally {
        sync = false;
        c.add();
      }
    };
    const button = (id: string, label: UiAction["label"], action: () => void, hidden?: () => boolean) =>
      add({
        id: "fg-studio-" + id,
        label,
        hidden: () => (!!this.repeat?.active && id.startsWith("group-")) || !!hidden?.(),
        act: () => {
          try {
            action();
            this.update();
          } catch (e) {
            this.f.warning((e as Error).message);
          }
        },
      });
    const line = (id: string, label: () => string) => add({ id: "fg-studio-" + id, label, kind: "line", act() {} });
    line(
      "title",
      () =>
        (d.name || NEW_MODEL) + " · " + (this.f.inXR && this.kept ? this.kept + " · " : "") +
        d.model.parts.length +
        "/" +
        limit +
        " parts · " +
        (this.view?.parts.triangles ?? 0) +
        " / " + MODEL_BUDGET.triangles + " triangles · " + new Set(d.model.parts.map(p=>p.finish)).size + " export draws",
    );
    add({ id: "fg-studio-terms", kind: "line", hidden: () => !this.sample,
      label: () => this.sample + " · " + furnitureUse, act() {} });
    const selection=d.selection;
    const wrist = () => this.f.inXR;
    const root=()=>selection.depth===0;
    const leaf=()=>selection.depth>(d.part.path?.length??0);
    const scope=()=>root()?"Model":leaf()?d.part.name+" #"+d.part.id:"Group "+d.part.path![selection.depth-1];
    line("ruler",()=>scope()+" · "+this.dimensions+" · grid "+this.gridStep+" mm");
    line("group-trail",()=>["Model",...(d.part.path??[]).slice(0,selection.depth).map(id=>"Group "+id),...(leaf()?[d.part.name]:[])].join(" › "));
    line("group-tip",()=>this.f.inXR?"Pick a part. Hold A or X and pick another, then Group. Grip to move. Two grips to turn and size.":this.f.studioShell?"Double-click to enter. Right drag to turn. Space + drag to pan.":"Double-tap to enter. Drag beside it to turn.");
    button("group-root","Select whole model",()=>{selection.depth=0;selection.extra=[];},()=>root()||this.edit.editing);
    button("group-up","Up one level",()=>selection.up(d.part),()=>root()||this.edit.editing);
    button("group-enter",()=>"Enter "+scope(),()=>selection.enter(d.part),()=>leaf()||this.edit.editing);
    button("group-part","Edit picked part",()=>{selection.depth=9;selection.extra=[];},()=>leaf()||this.edit.editing);
    this.repeat?.actions(add,()=>this.edit.editing || !!this.preview || !!this.action || !!this.stamp || this.transform.active,
      ()=>{this.draw();c.add();},()=>this.update());
    button("group-mark",()=>"Mark "+scope(),()=>{selection.marked=d.members.map(p=>p.id);},()=>root()||this.edit.editing);
    button("group-join",()=>"Group with marked ("+selection.marked.length+")",()=>gather(d,[...selection.marked,...d.members.map(p=>p.id)]),()=>!selection.marked.length||this.edit.editing);
    button("group-make","Group",()=>gather(d,d.members.map(p=>p.id)),()=>root()||d.members.length<2||this.edit.editing);
    button("group-split","Ungroup",()=>d.change((m,p)=>selection.ungroup(m,p)),()=>root()||leaf()||this.edit.editing);
    button("group-clear","Clear mark",()=>{selection.marked=[];},()=>!selection.marked.length);
    button("recenter","Center view",()=>this.look("corner"));
    for(const from of ["front","right","top"] as const)button("look-"+from,from==="right"?"Side view":from[0].toUpperCase()+from.slice(1)+" view",()=>this.look(from),wrist);
    add({id:"fg-studio-zoom",label:"View zoom",kind:"slider",
      slider:{max:()=>480,value:()=>Math.round(this.zoom*100)-20,text:()=>Math.round(this.zoom*100)+"%"},
      act:value=>{const n=Number(value);if(Number.isInteger(n)&&n>=0&&n<=480){this.zoom=(n+20)/100;this.pose();c.add();}}});
    const scaled = (ratio: number) => {
      const p = d.part;
      const size = (mm: number) => Math.max(1, Math.round(mm * ratio));
      return { ...p, width:size(p.width), depth:size(p.depth), height:size(p.height) };
    };
    const transform = (pose: typeof d.part) => {
      try { d.transform(pose); this.update(); }
      catch (error) { this.f.warning((error as Error).message); }
    };
    // The wrist and inspector share the relative Scale by field.
    if(!precision.enabled)for(const ratio of [.9,1.1])button("group-scale-"+(ratio<1?"down":"up"),()=>scope()+(ratio<1?" −10%":" +10%"),
      ()=>d.transform(scaled(ratio)),()=>this.edit.editing);
    add(studioNumber({id:"fg-studio-adjust-uniform",label:"Scale by",hidden:()=>this.edit.editing || !!this.repeat?.active},
      10,400,"%",()=>100,n=>transform(scaled(n/100)),{ relative:true, target:()=>d.selectionKey,
        preview:n=>this.previewNumber(n===null ? null : scaled(n/100)) }));
    line("solid-info",()=>d.part.recipe?"Live "+d.part.recipe[0]+" · Expand to edit faces":"Mark a cutter. Select another closed, axis-aligned box mesh.");
    button("solid-tool",()=>"Use #"+d.part.id+" as cutter",()=>{selection.depth=9;selection.marked=[d.part.id];},()=>d.part.shape!=="Box"||!!d.part.recipe||this.edit.editing);
    // The part picked last stays and is cut. The other one is the tool.
    const tool=()=>selection.marked.length===1?selection.marked[0]:leaf()&&d.members.length===2?d.members.find(p=>p.id!==d.part.id)?.id:undefined;
    for(const operation of operations)button("solid-"+operation,()=>operation+" with #"+tool(),()=>d.combine(operation,tool()!),
      ()=>!tool()||d.part.shape!=="Box"||!!d.part.recipe||this.edit.editing||tool()===d.part.id);
    for(const kind of operations)button("solid-change-"+kind,()=>"Change to "+kind,()=>d.recombine(kind),
      ()=>!d.part.recipe||d.part.recipe[0]===kind);
    button("solid-bake","Expand to editable mesh",()=>d.change((_,p)=>{delete p.recipe;}),()=>!d.part.recipe);
    button("solid-separate","Restore original operands",()=>d.separate(),()=>!d.part.recipe);
    StudioSurface.actions(add,d,this.f,()=>this.update());
    this.edit.actions(add,()=>c.add(), wrist);
    add({id:"fg-studio-move",label:"Drag part",hidden:()=>this.f.inXR||this.edit.editing||d.members.length>1,
      on:()=>this.moving,act:()=>{this.moving=!this.moving;this.update()}});
    button("grid",()=>"Move snap · "+this.transform.snap+" mm",()=>{
      this.transform.snap=this.transform.snap===1?5:this.transform.snap===5?10:1;
    },()=>this.edit.editing);
    button("yaw-snap",()=>this.transform.rotateSnap?"Rotation · 15°":"Rotation · 1°",()=>{
      this.transform.rotateSnap=!this.transform.rotateSnap;
    },()=>!this.f.inXR||this.edit.editing);
    const snaps = [1,5,10];
    add(studioChoice({id:"fg-studio-pick-grid",label:"Snap",hidden:()=>wrist() || this.edit.editing},
      snaps.map(n=>n+" mm"),()=>snaps.indexOf(this.transform.snap),i=>{this.transform.snap=snaps[i]; c.add();},true));
    const stored = () => this.f.blockout.state.models ?? [];
    let loose = false;
    button("physics", () => loose ? "Placement · Loose prop" : "Placement · Fixed", () => { loose = !loose; });
    button("place", "Place in world", () => { keepName(d.model, d.name); d.source = assetId(d.model); this.f.placeModel(d.model, yaw, scale, loose); if (this.f.studioShell) this.f.closeStudio(); });
    // Saving into the world: every copy of the version this one was opened from takes the change.
    const standing = () => stored().find(a => a.hash === d.source)?.poses.length ?? 0;
    button("world-save", () => "Save over " + (standing() === 1 ? "the copy" : standing() + " copies") + " in the world", () => {
      const model = d.model, next = replaceModel(this.f.blockout.state, d.source, model), was = d.source;
      if (next === this.f.blockout.state) { c.say("The world already has this version."); return; }
      keepName(model, d.name);
      const line = d.line, hash = assetId(model);
      const team = this.f.team?.active && this.f.team;
      // A refusal resolves too. Only the world's accepted edit and its
      // Undo/Redo know when the copies actually changed.
      let applied = false;
      void this.f.change(next, redo => {
        d.relink(line, redo ? was : hash, redo ? hash : was);
        applied = redo;
        c.add();
      }).then(() => {
        if (applied) c.say("Saved into the world.");
        else if (team && team.active && team === this.f.team && !team.outside) {
          const copies = next.models!.find(a => a.hash === hash)!.poses.length;
          this.proposed.push({line,was,hash,copies});
        }
        c.add();
      }).catch((e) => this.f.refuse(e.message));
    }, () => !standing() || d.source === assetId(d.model));
    for (const [key,label,lo,hi] of [["scale","Size",25,400],["turn","Heading",0,359]] as const) {
      const current = () => key==="scale" ? scale : yaw;
      add({
        id:"fg-studio-"+key, kind:"slider", label,
        slider:{value:()=>current()-lo,max:()=>hi-lo,text:()=>current()+(key==="scale"?"%":"°")},
        act(value) {
          const n=Number(value)+lo;
          if(!Number.isInteger(n)||n<lo||n>hi)return;
          if(key==="scale")scale=n;
          else yaw=n;
          c.add();
        }
      });
    }
    const asset = () => stored()[version % stored().length];
    button(
      "version",
      () => "World version · " + (asset()?.hash.slice(0, 8) ?? "") + " ›",
      () => {
        version++;
      },
      () => stored().length < 2,
    );
    button(
      "recall",
      () => "Edit copy · " + (furnitureTitle(asset()?.hash) ?? asset()?.hash.slice(0, 8) ?? ""),
      () => this.editCopy(asset()),
      () => !asset(),
    );
    button(
      "remove-last",
      "Remove last copy of this version",
      () => {
        const next = removeLastCopy(this.f.blockout.state, asset());
        void this.f.change(next).catch((e) => this.f.refuse(e.message));
      },
      () => !asset(),
    );
    add(studioNumber({id:"fg-studio-pick-version",label:"Model",hidden:()=>wrist() || !stored().length},
      0, readVersions - 1, "", () => version % Math.max(1, stored().length),
      i => { if (i < stored().length) { version = i; c.add(); } },
      {choices:()=>stored().map((a,i)=>(nameOf(a.model)||"Model "+(i+1))+" · "+a.poses.length+(a.poses.length===1?" copy":" copies"))}));
    // A model file of its own. The same saved form as the private draft on the account.
    add({id:"fg-studio-file-save",label:"Download model file",hidden:wrist,act:()=>{
      try {
        const url=URL.createObjectURL(new Blob([writeModel(d.model,d.name)],{type:"application/json"})), a=document.createElement("a");
        a.href=url;
        a.download=modelFileName(d.name);
        a.click();
        setTimeout(()=>URL.revokeObjectURL(url),30000);
        keepName(d.model,d.name);
        c.say("Saved as "+a.download);
      } catch(e) { this.f.warning((e as Error).message); }
    }});
    add({id:"fg-studio-file-open",kind:"file",label:"Open model file",hidden:wrist,act:async(_,file)=>{
      try {
        if(!file)return;
        const before=d.model;
        if(/\.glb$/i.test((file as File).name??""))throw Error("That is a GLB. The Studio opens its own files, which end in "+modelEnding+".");
        const {model,name}=readModel(await file.text());
        if(!this.active||d.model!==before)throw Error("The model changed while the file was opening. Open it again.");
        d.restore(JSON.stringify(model),name);
        keepName(model,name);
        this.selectionDepth=-1;
        this.update();
      } catch(e) { this.f.warning((e as Error).message); }
    }});
    button("new","New model",()=>{ d.restore(JSON.stringify(blank())); this.selectionDepth=-1; });
    for(const form of forms)button("new-"+form,form,()=>d.add(form),()=>wrist()||d.model.parts.length>=limit);
    add({id:"fg-studio-rename",kind:"field",holds:()=>d.part.name,does:"Rename it",label:()=>"Name of this part",hidden:()=>!leaf()||wrist(),
      act:v=>{ try { rename(d,v??""); this.update(); } catch(e) { this.f.warning((e as Error).message); } }});
    line("selected", () => "Active part · "+d.part.name + " #" + d.part.id + " · " + d.part.shape);
    const switchPart=(index:number)=>{
      if (index>=d.model.parts.length || this.edit.dragging) return;
      if (selecting) this.edit.leaveMesh();
      selection.depth=9;
      selection.extra=[];
      d.index=index;
    };
    add(studioNumber({id:"fg-studio-pick-part",label:"Part",hidden:wrist},
      0,limit-1,"",()=>d.index,i=>{
        switchPart(i);
        this.update();
      },{choices:()=>d.model.parts.map(p=>p.name+" #"+p.id+" · "+p.shape)}));
    for (const direction of [-1, 1])
      button(direction < 0 ? "prev" : "next", direction < 0 ? "Previous" : "Next", () => {
        switchPart((d.index + direction + d.model.parts.length) % d.model.parts.length);
      }, wrist); // In a headset one points at a part.
    const finish = (i: number) => d.coat(finishes[i]);
    button("finish", () => "Finish · " + (d.finish || MIXED),
      () => finish((finishes.indexOf(d.finish as Finish) + 1) % finishes.length), wrist);
    // In a headset all of them at once, on a page of their own (wrist.ts). It stays open: one looks at the part and tries the next.
    for (const [i, name] of finishes.entries()) add({ id: "fg-studio-finish-" + i, label: name, hidden: () => !wrist(),
      on: () => d.finish === name, act: () => { finish(i); this.update(); } });
    add(studioChoice({id:"fg-studio-pick-finish", label:()=>
      // Faces have no finish of their own yet.
      this.edit.editing ? "Finish of the whole " + d.part.shape.toLowerCase() : finishTitle(d.members.length), hidden:wrist},
      finishes, () => finishes.indexOf(d.finish as Finish), i => { finish(i); this.update(); }));
    add(studioChoice({id:"fg-studio-pick-shape", label:"Shape", hidden:wrist},
      forms, () => this.shape, i => { this.shape = i; c.add(); }));
    add({
      id: "fg-studio-orbit",
      kind: "slider",
      label: "Turntable",
      slider: { max: () => 359, value: () => this.yaw, text: () => this.yaw + "°" },
      act: (v) => {
        const n = Number(v);
        if (Number.isInteger(n) && n >= 0 && n < 360) {
          this.yaw = n;
          this.pose();
          c.add();
        }
      },
    });
    button(
      "copy",
      "Duplicate",
      () => duplicate(d),
      () => root()||d.model.parts.length + d.members.length > limit,
    );
    const cannotRemove = () => (selecting && this.edit.editing) || root() || d.model.parts.length === d.members.length;
    button("delete", "Remove", () => { if (!cannotRemove()) erase(d); }, cannotRemove);
    button(
      "shape",
      () => "Shape · " + this.nextShape,
      () => {
        this.shape = (this.shape + 1) % forms.length;
      },
      wrist,
    );
    // The shape of the next part. Chosen, it goes back to the page with "Add part".
    for (const [i, name] of forms.entries()) add({ id: "fg-studio-shape-" + i, label: name, hidden: () => !wrist(),
      on: () => this.shape === i, act: () => { this.shape = i; c.add(); } });
    button(
      "add",
      "Add part",
      () => d.add(this.nextShape),
      () => d.model.parts.length >= limit,
    );
    // A step remains a millimetre even when the whole track spans four metres.
    sliderStep.set("fg-studio-mesh-step", 1);
    for (const k of Object.keys(dimensions) as (keyof typeof dimensions)[]) {
      const [lo, hi] = dimensions[k];
      sliderStep.set("fg-studio-adjust-" + k, 1);
      add(studioNumber({
        id: "fg-studio-adjust-" + k,
        label: k.length === 1 ? "Position " + k.toUpperCase() : k[0].toUpperCase() + k.slice(1),
        hidden: () => (k.length>1&&k!=="yaw"&&!leaf())||k === "depth" && d.part.shape === "Plane",
      }, lo, hi, k === "yaw" ? "°" : " mm", () => d.part[k], n => transform({...d.part,[k]:n}), {
        target: () => d.selectionKey,
        reset: () => this.selectionStart[k],
        preview: n => this.previewNumber(n === null ? null : {...d.part,[k]:n}),
      }));
    }

    add({
      id: "fg-studio-save",
      label: () => this.mine?"Keep in Mine":(this.replace ? REPLACE_KEPT : "Keep in this browser"),
      act: () => {
        if(this.mine)return this.mine.save().then(ok=>{if(ok)c.say("Kept in Mine");c.add();});
        try {
          const last = localStorage.getItem(draftKey) ?? "",
            raw = JSON.stringify(d.model);
          const own = last === this.saved?.raw && this.saved.line === d.line;
          if (last && !own && last !== raw && !(this.replace && last === this.pending)) {
            this.replace = true;
            this.pending = last;
            this.asked = performance.now();
            c.say("This browser keeps one model, and it has another one already. Press \u201c" + REPLACE_KEPT + "\u201d to put this one in its place.");
          } else if (this.replace && performance.now() - this.asked < 700) {
            // The second half of a double press: nobody has read the new words yet.
            return;
          } else {
            localStorage.setItem(draftKey, raw);
            keepName(d.model, d.name);
            this.saved = { raw, model: d.model, line: d.line };
            this.replace = false;
            this.notice = IN_BROWSER;
            c.say(this.notice);
          }
          c.add();
        } catch {
          this.f.warning("This browser couldn't keep it. Save it to your account, or download the model file.");
        }
      },
    });
    line("private", () => status);
    button(
      "sync",
      "Save to my account",
      () => {
        if(!this.mine)return void transfer(true);
        void this.mine.save(true).then(ok=>{if(ok)c.say("Saved to your account");}).catch(e=>this.f.warning(e.message));
      },
      () => sync,
    );
    button(
      "open",
      this.mine?"Open earlier account draft":"Open from my account",
      () => void transfer(false),
      () => sync,
    );
    button("load", this.mine?"Open earlier browser draft":"Open what this browser keeps", () => {
      const raw = localStorage.getItem(draftKey);
      if (!raw) throw Error("No model saved here yet.");
      const depth=d.selection.depth,id=d.part.id;
      d.restore(raw, nameOf(decodeDraft(raw)));
      this.selectionDepth = -1;
      const selected=d.model.parts.findIndex(p=>p.id===id);
      if(selected>=0){d.index=selected;d.selection.depth=depth;}
      this.saved = { raw, model: d.model, line: d.line };
    });
    add({id:"fg-studio-glb-note",kind:"line",hidden:()=>!d.model.parts.some(p=>p.stamp),
      label:"Particle stamps stay in Forge drafts and placements. GLB contains geometry and materials only.",act(){}});
    button("held", () => d.model.grip ? "Item · Handheld + place" : "Item · Place only", () => {
      d.change((model, part) => {
        if (model.grip) delete model.grip;
        else model.grip = (model.parts.find(p => p.name === "Bail" && p.shape === "Ring") ?? part).id;
      });
    });
    button("handle", "Grip selected part", () => d.change((model, part) => {
      model.grip = part.id;
    }), () => !d.model.grip || d.model.grip === d.part.id);
    add({ id: "fg-studio-grip", kind: "line", hidden: () => !d.model.grip,
      label: () => {
        const handle = d.model.parts.find(p => p.id === d.model.grip);
        return "Grip · " + handle?.name + (handle?.shape === "Ring" ? " · top" : " · centre");
      }, act() {} });
    const inactive = () => !this.action;
    const refresh = () => c.add();
    add({
      id: "fg-studio-action-open",
      label: () => this.action ? "End cover preview" : "Preview open cover · " + d.part.name,
      hidden: () => this.f.inXR || !this.kit.playerHands || !d.model.grip || this.edit.editing,
      act: () => {
        if (this.action) this.stopPreview();
        else {
          if (!this.kit.playerHands?.enabled) return c.say("Turn on First-person hands to preview.");
          if (!this.view || !this.f.editorCamera || !this.canTransform || this.repeat?.active) return c.say("Finish the current edit first.");
          try {
            this.action = coverPreview(d.model, d.part.id, this.view.parts.meshes, this.f.editorCamera, this.kit.playerHands);
            this.view.pivot.visible = false;
            this.action.frame(this.yaw, this.pitch, this.zoom);
          } catch (e) { this.f.warning((e as Error).message); }
        }
        refresh();
      },
    });
    add({id:"fg-studio-action-note",kind:"line",label:"Preview only · The selected part hinges at its back edge. Scrub to check the front lip.",hidden:inactive,act(){}});
    add(studioNumber({id:"fg-studio-action-phase",label:"Action phase",hidden:inactive},0,100,"%",
      ()=>this.action?.phase ?? 0,n=>{ this.action?.seek(n); refresh(); },
      {preview:n=>this.action?.preview(n ?? undefined)}));
    add(studioNumber({id:"fg-studio-action-shift",label:"Contact across lip",hidden:inactive},-100,100," mm",
      ()=>this.action?.shift ?? 0,n=>{ this.action?.move(n); refresh(); },
      {preview:n=>this.action?.preview(undefined,n ?? undefined)}));
    add({id:"fg-studio-action-side",label:()=>"Leading hand · "+this.action?.held.side,hidden:inactive,act:()=>{this.action?.swap();refresh();}});
    add({id:"fg-studio-action-clip",label:"Move cover",hidden:inactive,on:()=>!!this.action?.clip,act:()=>{this.action?.toggleClip();refresh();}});
    add({id:"fg-studio-action-contact",label:"Follow contact",hidden:inactive,on:()=>!!this.action?.contact,act:()=>{this.action?.toggleContact();refresh();}});
    add({id:"fg-studio-action-fit",label:"Measure hand fit",hidden:inactive,act:()=>{if(this.action)c.say(this.action.measure());}});
    for (const side of ["right", "left"] as const) add({
      id: "fg-studio-try-" + side,
      label: () => this.preview?.side === side ? "Return to stand" : "Try " + side + " hand",
      hidden: () => !this.f.inXR || !d.model.grip,
      act: () => {
        try { this.tryHand(side); }
        catch (e) { this.f.warning((e as Error).message); }
        c.add();
      },
    });
    add({
      id: "fg-studio-export",
      label: () => (this.saving ? "Checking model…" : "Download GLB"),
      hidden: () => this.f.inXR,
      act: async () => {
        if (this.saving) return;
        this.saving = true;
        c.add();
        const model = d.model;
        try {
          const result = await (await import("./studio-export.js")).exportModel(model, d.name);
          if (model === d.model) this.notice = result;
          c.say(result);
        } catch (e) {
          c.say((e as Error).message);
        } finally {
          this.saving = false;
          c.add();
        }
      },
    });
    const publish = async () => {
        if(!this.active||this.saving)return;
        if(this.unnamed){this.f.warning(NAME_FIRST);return;}
        const model=d.model,name=d.name,signer=worldSigner(),who=account(signer),review=this.review;
        this.review=undefined;
        if(!who){this.f.warning("Sign in with BitLogin to publish a public item.");c.add();return;}
        this.saving=true;
        try{
          if(!review){
            const made=await (await import("./studio-export.js")).prepareModel(model,name);
            if(this.active&&model===d.model&&name===d.name&&account(signer)===who)this.review={model,name,who,made};
          }else{
            if(who!==review.who||model!==review.model||name!==review.name)throw Error("Account or model changed. Review the item again.");
            publishes();
            const result=await publishItem(signer,review.made);
            if(!result.ok)throw Error(result.words);
            keepName(model,name);
            this.notice="Public item · "+result.event.id.slice(0,12);
            c.say(this.notice);
          }
        }catch(e){this.f.warning((e as Error).message);}
        finally{this.saving=false;c.add();}
    };
    // At a desk the field shows the name; in a headset a row that holds one says that it changes it.
    add({id:"fg-studio-name",kind:"field",holds:()=>d.name,does:"Name it",
      label:()=>this.f.inXR&&d.name?"Change the name · "+d.name:"What is it called?",
      act:v=>{this.call(v??"");}});
    // Without a name, the same press in a headset opens the keyboard for it, and what was asked for goes on from there.
    // The keyboard shows the row's words over what is typed, so they say what it waits for.
    add({id:"fg-studio-public-name",kind:"field",holds:()=>"",does:"Name it",label:"Publish: give it a name first",
      hidden:()=>!this.f.inXR||!this.unnamed,
      act:v=>{if(this.call(v??""))void publish();}});
    add({id:"fg-studio-public",hidden:()=>this.f.inXR&&this.unnamed,
      label:()=>this.saving?"Working…":this.review?"Publish "+this.review.name:"Make public …",
      act:publish});
    add({id:"fg-studio-review",kind:"line",hidden:()=>!this.review,
      label:()=>"Public · "+this.review?.name+" · "+(this.review?.model.grip ? "Held + placed" : "Placed item")+" · "+Math.ceil((this.review?.made.files.model.bytes.length??0)/1000)+" KB. Anyone can use the model.",act(){}});
    add({id:"fg-studio-cancel",label:"Cancel publishing",hidden:()=>!this.review,act:()=>{this.review=undefined;c.add();}});
    line("cost", () => this.notice || "Local draft · Visible to anyone using this browser");
  }
}
