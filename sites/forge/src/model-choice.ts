// A model that stands in the world, pointed at with Select: that copy is chosen, and "Edit copy" takes it to the Studio. Marks
// (decals) hang on walls and ground only, so one that is aimed at a model says so and never lands on what is behind it.
import * as T from "three";
import type { Forge } from "./forge.js";
import type { Asset } from "./studio-assets.js";
import type { PlacedModels } from "./studio-instances.js";
import { nameOf } from "./studio-names.js";

type Copy = { hash: string; copy: number };
export const NO_MARKS = "Marks don't stick to models yet.";

export class ModelChoice {
  private picked?: Copy & { pose: string; name: string };
  private readonly caster = new T.Raycaster();
  private readonly proxy = new T.Mesh();
  private readonly hits: T.Intersection[] = [];
  private readonly box = new T.Box3();
  /** The frame around the chosen copy. */
  readonly frame = new T.LineSegments(
    new T.EdgesGeometry(new T.BoxGeometry()),
    new T.LineBasicMaterial({ color: 0xffbd62, depthTest: false, transparent: true }),
  );
  constructor(private readonly f: Forge, private readonly models: PlacedModels) {
    this.frame.visible = false;
    this.frame.matrixAutoUpdate = false;
    this.frame.renderOrder = 30;
    f.group.add(this.frame);
  }

  /** The nearest copy on this ray, in the world's own metres, that stands before `end`. */
  find(ray: T.Ray, end: T.Vector3 | null): Copy | undefined {
    let found: Copy | undefined, far = end ? ray.origin.distanceTo(end) : Infinity;
    this.caster.ray.copy(ray);
    this.models.paintCandidates(this.caster.ray, (hash, copy, matrix, part) => {
      this.proxy.geometry = part.geometry;
      this.proxy.matrixWorld.multiplyMatrices(matrix, part.matrix);
      this.caster.far = far;
      this.hits.length = 0;
      this.proxy.raycast(this.caster, this.hits);
      for (const h of this.hits) if (h.distance < far) { far = h.distance; found = { hash, copy }; }
    });
    return found;
  }

  /** A press on the view. True where it was a model's, so that nothing behind it is touched. */
  press(ray: T.Ray, end: T.Vector3 | null): boolean {
    const { f } = this, b = f.blockout;
    const marks = b.tool === "decal" && !f.stickers.erase;
    // Faces, edges and points are a building's. So is a dot of the chosen piece, also where it stands before a model.
    const selects = b.tool === "select" && !b.penFace.mode && !b.fitOpening && (b.handles.focus ?? "Object") === "Object" && !b.onDot(ray);
    if (!marks && !selects) return false;
    const at = this.find(ray, end), asset = at && b.state.models?.find((a) => a.hash === at.hash), pose = at && asset?.poses[at.copy];
    if (!marks) this.clear();
    if (!at || !asset || !pose) return false;
    if (marks) { f.refuse(NO_MARKS); return true; }
    b.pick = null;
    b.clearRoomFocus();
    this.picked = { ...at, pose: JSON.stringify(pose), name: nameOf(asset.model) || "Model" };
    f.chose(this.picked.name);
    return true;
  }

  clear() { this.picked = undefined; }

  /** The model that is chosen, as long as its copy stands where it was and nothing else is. */
  get asset(): Asset | undefined {
    const { picked, f } = this, b = f.blockout;
    if (!picked || b.tool !== "select" || b.pick || f.panel === "studio" || f.playing || f.exploring) return;
    const asset = b.state.models?.find((a) => a.hash === picked.hash);
    return asset && JSON.stringify(asset.poses[picked.copy]) === picked.pose ? asset : undefined;
  }
  get name() { return this.asset && this.picked!.name; }

  edit() {
    const { asset } = this;
    if (asset) this.f.editModel?.(asset);
    return !!asset;
  }

  update() {
    const asset = this.asset, matrix = asset && this.models.placement(asset.hash, this.picked!.copy);
    this.frame.visible = !!matrix && this.models.bounds(asset!.hash, this.box);
    if (!this.frame.visible) return;
    this.box.getCenter(this.frame.position);
    this.box.getSize(this.frame.scale).addScalar(0.02);
    this.frame.updateMatrix();
    this.frame.matrix.premultiply(matrix!);
    this.frame.matrixWorldNeedsUpdate = true;
  }
}

/** At a desk Select has a small sheet open, and that one closes the Studio when it goes. So it goes first. */
export function editAtDesk(f: Pick<Forge, "editModel" | "inXR" | "ready" | "studioShell" | "panel">, sheet: { dismiss(): void; open(): void }) {
  const edit = f.editModel;
  if (!edit) return;
  f.editModel = (asset) => {
    if (!f.inXR && f.ready) sheet.dismiss();
    edit(asset);
    // A phone has the Studio's rows in the sheet.
    if (!f.inXR && !f.studioShell && f.panel === "studio") queueMicrotask(() => sheet.open());
  };
}
