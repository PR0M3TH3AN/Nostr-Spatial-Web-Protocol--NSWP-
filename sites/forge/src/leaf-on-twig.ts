// @ts-expect-error Unmodified upstream JS.
import { foliageProfile } from "../vendor/tree-gen/src/foliage.js";
// @ts-expect-error Unmodified upstream JS.
import { gumSprayScale } from "../vendor/tree-gen/src/plants/gum-spray.js";

/** How long one leaf is on its twig's picture, as a share of the picture's height: the sums of the painter (gum-spray.js, paintBranchCard). */
export function leafOnTwig(p: { cardLeaves: number; cardSplits?: number; species: string }): number {
  const profile = foliageProfile(p) as { width?: number; branchlet?: unknown; spruce?: unknown; pine?: unknown; sprig?: unknown; twigs?: number; divided?: unknown; brush?: unknown };
  const gum = gumSprayScale(p, profile), needles = profile.branchlet || profile.spruce || profile.pine, count = p.cardLeaves;
  if (gum && !profile.twigs && !p.cardSplits) return Math.max(.13, Math.min(.32, Math.sqrt(.29 / (count * Math.max(.1, profile.width ?? .36)))));
  if ((profile.sprig || ((profile.twigs ?? 0) >= 2 && !profile.divided && !profile.brush)) && gum && !p.cardSplits)
    return Math.max(.05, Math.min(.62, .44 * Math.sqrt(17 / count)) / (profile.twigs ?? 3));
  const width = needles ? .42 : Math.min(.65, (profile.width ?? .36) * (gum ? 1.55 : 1));
  // A leaf there is .78 to 1.08 of its longest.
  return .93 * Math.min(.36, (gum || needles ? 1.43 : .93) / Math.sqrt(count)) * (width < .18 ? 1.12 : 1);
}
