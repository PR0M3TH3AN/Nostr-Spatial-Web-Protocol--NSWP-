// What stands where round the Studio's view: menus, modes, tool shelf, object
// list and properties. It only arranges the actions that the wrist, the keys
// and an agent run too (studio-bench.ts). It draws nothing itself.
import type { UiItemView } from "nswp-sdk/ui";
import type { Draft } from "./studio-model.js";
import { furniture } from "./studio-limits.js";
import { chosenKey, rows, type Row } from "./studio-tree.js";

export type Tool = { id: string; label: string; icon: string; key?: string; item?: UiItemView; why?: string };
/** `tiles`: small pictures side by side, for tools whose picture says it all. */
export type Group = { title: string; tools: Tool[]; tiles?: boolean };
export type Fold = { key: string; title: string; items: UiItemView[]; open?: boolean };
export type Menu = { title: string; parts: Tool[][] };
export type Mode = { id: string; label: string; key: string; on: boolean; off: boolean };

const id = (key: string) => "fg-studio-" + key;
export const modes = [["Object", "Object"], ["Face", "Face"], ["Edge", "Edge"], ["Vertex", "Point"]] as const;

export const ONLY_BOXES = "Only boxes and planes open for this so far.";

type Plan = [key: string, label: string, icon: string, why?: string, press?: string];
const shapes: Plan[] = [
  ["new-Box", "Box", "box"], ["new-Cylinder", "Cylinder", "cylinder"], ["new-Sphere", "Sphere", "sphere"], ["new-Capsule", "Capsule", "capsule"],
  ["new-Cone", "Cone", "cone"], ["new-Shade", "Cut cone", "shade"], ["new-Ring", "Ring", "ring"], ["new-Plane", "Plane", "plane"],
];
const several = "Pick two or more in the list or the view with Ctrl.";
const pair = "Pick the cutting box, then Ctrl-click the box to keep. Straight boxes only for now.";
const objects: Plan[] = [
  ["copy", "Duplicate", "copy", "Pick a part or a group first.", "Shift D"],
  ["group-make", "Group", "group", several, "Ctrl G"],
  ["group-split", "Ungroup", "ungroup", "Pick a group first.", "Ctrl Shift G"],
  ["delete", "Delete", "delete", "A model keeps at least one part.", "X"],
];
const combine: Plan[] = [
  ["solid-Union", "Join", "join", pair], ["solid-Subtract", "Cut out", "subtract", pair], ["solid-Intersect", "Keep overlap", "overlap", pair],
];
const face = "Pick one face first.", edge = "Pick one edge first.", points = "Pick two or more points with Ctrl.";
const mesh: Plan[] = [
  ["mesh-Extrude", "Extrude", "extrude", face, "E"], ["mesh-Inset", "Inset", "inset", face, "I"], ["mesh-Bevel", "Bevel", "bevel", face, "B"],
  ["mesh-cut", "Loop cut", "cut", edge, "K"], ["mesh-merge", "Merge", "merge", points, "Shift M"], ["mesh-last", "Merge at last", "mergelast", points],
  // Only in a build that has it: a tool that can never light up isn't shown.
  ...(furniture ? [["mesh-chamfer", "Bevel all edges", "bevelall", "Only a box without other changes."] as Plan] : []),
  ["mesh-flip", "Flip", "flip", face, "N"], ["mesh-delete", "Delete face", "delete", face, "X"],
  ["mesh-reset", "Reset mesh", "reset", "Nothing was changed yet."],
];
/** The keys that run a shelf tool, for the page (studio-keys.ts) and for the words beside the tool. */
export const pressed: [press: string, ids: string[]][] = [...objects, ...mesh].reduce<[string, string[]][]>((list, [key, , , , press]) => {
  if (!press) return list;
  const known = list.find(([p]) => p === press);
  if (known) known[1].push(id(key));
  else list.push([press, [id(key)]]);
  return list;
}, []);

// Everything a menu, the shelf or the list already does, and every row that
// steps a move, a turn or a size. The wrist keeps them.
const elsewhere = /^(new|new-.+|copy|delete|add|shape|finish|grid|version|prev|next|selected|pick-part|pick-shape|title|ruler|zoom|orbit|recenter|look-.+|adjust-uniform|file-.+|world-save|place|save|load|sync|open|export|public|cancel|yaw-snap|move|group-.+|solid-(tool|info|Union|Subtract|Intersect)|mesh-(box|plane|Object|Face|Edge|Vertex|next|multi|single|merge|last|axis|plus|minus|snap|direction|offset|chamfer|reset|Extrude|Inset|Bevel|cut|flip|delete))$/;
const folds: [key: string, title: string, rows: RegExp][] = [
  ["selection", "Selection", /^mesh-select-(status|separate)$/],
  // How far the next tool goes, and then how far the one just used went. Moving, turning and scaling have their widgets on the model.
  ["tool", "Tool", /^mesh-(tool|step)$/],
  ["solid", "Combined shape", /^solid-/],
  ["name", "Name", /^(name|rename)$/],
  ["transform", "Transform", /^(adjust-|pick-grid$|mesh-(at-|grid$|turn$|scale$))/],
  ["finish", "Finish", /^(pick-finish|surface-)/],
  ["repeat", "Repeat", /^group-repeat-/],
  ["grip", "Hold in the hand", /^(held|handle|grip|action-.+)$/],
  ["world", "In the world", /^(physics|scale|turn|pick-version|recall|remove-last)$/],
  ["share", "Notes on saving", /^(private|review|cost|glb-note|terms)$/],
];

/** A row nobody gave a place still shows, so a new tool can't get lost. */
const other = { test: (k: string) => !folds.some(([, , match]) => match.test(k)) };

export type Layout = {
  modes: Mode[]; shelf: Group[]; menus: Menu[]; tree: Row[]; chosen: string; picked: Set<number>;
  title: string; size: string; folds: Fold[];
};

/** `items`: the Studio's rows that can be used now, from the shared controls. */
export function layout(items: readonly UiItemView[], d: Draft, size: string): Layout {
  const now = new Map(items.map(i => [i.id, i]));
  const tool = ([key, label, icon, why, press]: Plan): Tool => {
    const item = now.get(id(key));
    return { id: id(key), label, icon, ...(press ? { key: press } : {}), ...(item ? { item } : why ? { why } : {}) };
  };
  const has = (t: Tool) => !!t.item;
  const item = (key: string, icon = "", label?: string): Tool => {
    const row = now.get(id(key));
    return { id: id(key), label: label ?? row?.label ?? "", icon, ...(row ? { item: row } : {}) };
  };
  const state = (key: string) => now.get(id("mesh-" + key));
  const usable = !!state("Object"), editing = usable && !state("Object")!.on;
  const list = rows(d.model, d.name), chosen = chosenKey(d);
  const members = d.members, row = list.find(r => r.key === chosen);
  // The tool just used, else the tools that wait for a distance.
  const distance = now.get(id("mesh-tool"))?.label.split(" · ")[0] ??
    (["Extrude", "Inset", "Bevel"].filter(k => state(k)).join(", ") || (state("chamfer") ? "Bevel all edges" : undefined));
  const many = d.selection.extra.length > 0 && members.length > 1;
  return {
    modes: modes.map(([key, label], i) => ({ id: id("mesh-" + key), label, key: String(i + 1),
      on: usable ? !!state(key)?.on : key === "Object", off: !usable && key !== "Object" })),
    shelf: editing ? [{ title: "Mesh", tools: mesh.map(tool) }] :
      [{ title: "Add", tools: shapes.map(tool), tiles: true }, { title: "Edit", tools: objects.map(tool) }, { title: "Combine", tools: combine.map(tool) }],
    menus: [
      { title: "File", parts: [
        [item("sync", "", "Save to my account"), item("save"), item("file-save")],
        [item("new"), item("open", "", "Open from my account"), item("load", "", "Open what this browser keeps"), item("file-open")],
        [item("place"), item("world-save")],
        [item("export"), item("public"), item("cancel")],
      ].map(part => part.filter(has)).filter(part => part.length) },
      { title: "View", parts: [[item("look-front"), item("look-right"), item("look-top"), item("recenter", "", "Fit the model"),item("mesh-select-wire"),item("mesh-select-through")]].map(p => p.filter(has)) },
      ...(state("select-box") ? [{ title:"Select", parts:[
        ["box","loop","ring"],["grow","shrink","linked"],["all","none","invert"],["hide","show","lock","unlock"]
      ].map(group=>group.map(k=>item("mesh-select-"+k)).filter(has)).filter(g=>g.length) }] : []),
    ],
    tree: list, chosen, picked: new Set(members.map(p => p.id)),
    title: editing ? modes.find(([m]) => state(m)?.on)![1] + " of " + (row?.label ?? "") : many ? members.length + " parts" : row?.kind === "part" ? row.part!.name : row?.label ?? "", size,
    folds: [...folds, ["more", "More", other] as const].flatMap(([key, title, match]) => {
      const inside = items.filter(i => {
        const k = i.id.slice(10);
        if (!i.id.startsWith("fg-studio-") || !match.test(k) || /-step-(down|up)$/.test(k)) return false;
        // Faces and points have their own few settings, and a place in the world belongs to the whole model.
        if (editing && !["selection", "tool", "transform", "finish", "more"].includes(key)) return false;
        // The place and size of the whole part wait in the object mode.
        if (editing && k.startsWith("adjust-")) return false;
        if (key === "tool" && !distance) return false;
        if (key === "world" || key === "share") { if (row?.kind !== "model") return false; }
        // The name of the model belongs to the model, the name of a part to the part.
        if (key === "name") return k === (row?.kind === "model" ? "name" : "rename") && !many;
        if (key === "repeat") return true;
        return !elsewhere.test(k) && (!k.startsWith("mesh-select-") || key==="selection");
      });
      if (!inside.length) return [];
      if (key === "finish") {
        // For how many parts stands in the title. The list under it needs no second one.
        const list = now.get(id("pick-finish"));
        return [{ key, title: list?.label ?? title, items: inside.map(i => i === list ? { ...i, label: title } : i) }];
      }
      return [{ key, title: key === "tool" ? distance! : title, items: inside, ...(key === "tool" || key === "selection" ? { open: true } : {}) }];
    }),
  };
}
