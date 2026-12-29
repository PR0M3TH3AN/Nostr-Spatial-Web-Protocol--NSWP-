import { child } from "./figure-child.js";
import { robot } from "./figure-robot.js";
import { spirit } from "./figure-spirit.js";
import { makeMan, makeHound, tobin, wolf } from "./figure-variants.js";
import { maraHead, maraBody } from "./figure-mara.js";
import { spider } from "./figure-spider.js";

import { Pattern, type Tier } from "./figure-tools.js";
import { head } from "./figure-head.js";
export function recipe(id: string, tier: Tier) {
  const p = new Pattern(tier);
  if (id === "head") head(p);
  if (id === "villager" || id === "tobin") return makeMan(tier, id === "tobin" ? tobin : {});
  if (id === "dog" || id === "wolf") return makeHound(tier, id === "wolf" ? wolf : {});
  if (id === "child") child(p);
  if (id === "robot") robot(p);
  if (id === "spirit") spirit(p);
  if (id === "spider") spider(p);
  if (id === "mara" || id === "portrait") maraHead(p);
  if (id === "mara") maraBody(p);
  return p.steps;
}
