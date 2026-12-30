import type { UiAction } from "nswp-sdk/ui";
import type { Forge } from "./forge.js";
import { libraryEnabled } from "./library-switch.js";
import { chosen } from "./delete-chosen.js";
import { noRoom, titleOf } from "./library-models.js";
import { inHandWords, ModelInHand } from "./model-in-hand.js";

/** The same rows serve the toolbar, shortcut and wrist. */
export function duplicateAction(f:Forge){
  const it=chosen(f);
  if(it?.row==="fg-cast-remove")return "fg-cast-copy";
  if(libraryEnabled&&it?.name==="model"&&f.blockout.selectedCopy)return "forge-duplicate";
}
export const canDuplicate = (f:Forge) => !!duplicateAction(f);

/** The chosen model once more: as large and turned as it stands, in hand like one from the Library. Each press puts one down. */
export function duplicateRow(f: Forge, say: (words: string) => void): UiAction {
  const b = f.blockout;
  return {
    id: "forge-duplicate", section: "forge", label: "Duplicate model",
    hidden: () => duplicateAction(f)!=="forge-duplicate",
    act() {
      const at = b.selectedCopy && b.copy, asset = at && b.state.models?.find((a) => a.hash === at.hash), pose = asset?.poses[at!.copy];
      if (!asset || !pose || f.transitioning || f.busyDrawing) return;
      const full = noRoom(b.state.models, asset.model, b.halfExtent);
      if (full) { f.refuse(full); return; }
      const loose = !!b.state.effects?.some((e) => e.studioBody?.hash === at!.hash && e.studioBody.copy === at!.copy);
      const hand = f.modelInHand ?? new ModelInHand(f);
      if (hand.again(asset.model, pose, loose)) say(inHandWords(f, titleOf(asset.model)));
    },
  };
}
