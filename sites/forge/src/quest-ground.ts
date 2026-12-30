import { DoubleSide, type Material, type Mesh, type Object3D } from "three";
import type { Forge } from "./forge.js";
import type { QuestScene } from "./quest-stops.js";
import { newRecipe, normalize } from "./voxel/recipe.js";
import { studio } from "./voxel/studio.js";

/** The level ground our models and samples stand on, under a clear early afternoon with a real sun (Decision 525). The sun stands where the
 *  flat light of old stood, so that what was lit from the left still is. */
export const levelGround = () => normalize({
  ...newRecipe(1729), terrain: { heightMm: 0 },
  studio: { ...studio(), azimuth: 109, atmosphere: { minutes: 860, clouds: 20, scale: 65, speed: 20, haze: 12, shadows: true } },
});

/** Puts what a hall shows on its ground. `closed`: it is a solid body all round, also where its paint is drawn from both sides. */
export function exhibit(forge: Forge, root: Object3D, closed = false) {
  root.userData.hall = true;
  root.userData.closed = closed;
  forge.group.add(root);
}

/** Marks what is solid the way walls are (shade.ts), so that it never lies in its own shade: a flat side the sun only grazes, like a van's, was
 *  covered in fine stripes. Leaves and glass let light through, and keep theirs; so does anything thin that is drawn from both sides, unless
 *  whoever shows it says that it is a `closed` body. */
export function solid(m: Material, closed = false) {
  if (m.transparent || m.alphaTest > 0 || m.side === DoubleSide && !closed || !("isMeshStandardMaterial" in m || "isMeshLambertMaterial" in m || "isMeshPhongMaterial" in m)) return;
  if (m.defines && "FG_SOLID" in m.defines) return;
  m.defines = { ...m.defines, FG_SOLID: "" };
  m.needsUpdate = true;
}

/** What a hall shows stands in its sun: everything solid throws a shadow and takes one. A model can come late, or change its
 *  parts as one steps closer, so each picture asks whether anything is new or has moved, and only then is the sun's picture made again. */
export function inTheSun(scene: QuestScene): QuestScene {
  let look: (() => void) | undefined;
  return {
    ...scene,
    async enter(kit, forge) {
      // With the hall, not with the list of halls: this one changes three's own shaders when it is read.
      const { castsWhole } = await import("./shadow-edge.js");
      let last = "";
      look = () => {
        let now = "";
        const visit = (o: Object3D, closed: boolean) => {
          if (!o.visible) return;
          const mesh = o as Mesh;
          const made = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          if (mesh.isMesh && !made.every((m) => m.transparent)) {
            if (!mesh.castShadow) castsWhole(mesh);
            made.forEach((m) => solid(m, closed));
            mesh.receiveShadow = true;
            now += mesh.geometry.id + ";";
          }
          for (const child of o.children) visit(child, closed);
        };
        for (const o of forge.group.children) if (o.userData.hall) {
          now += [...o.position.toArray(), o.rotation.y, o.scale.x].join() + ":";
          visit(o, !!o.userData.closed);
        }
        if (now !== last) { last = now; forge.blockout.atmosphere.invalidate(); }
      };
      await scene.enter?.(kit, forge);
      look();
    },
    frame(dt) { scene.frame?.(dt); look?.(); },
  };
}
