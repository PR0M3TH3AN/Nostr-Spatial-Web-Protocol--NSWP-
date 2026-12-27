import { dog } from "./figure-dog.js";
import { body } from "./figure-body.js";
import { Pattern, type Tier } from "./figure-tools.js";
import { head } from "./figure-head.js";
export function recipe(id: string, tier: Tier) {
  const p = new Pattern(tier);
  if (id === "head" || id === "villager") head(p);
  if (id === "villager") body(p);
  if (id === "dog") dog(p);
  return p.steps;
}
