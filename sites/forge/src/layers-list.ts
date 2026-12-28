export const layerNames = ["Ground","Sculpting","Water","Plants","Buildings","Game"] as const;
export type LayerName = typeof layerNames[number];

export function suggested(id:string,soil=false) {
  return soil || id.startsWith("plant:") ? "follow" : "stay";
}

// Bind dedicated parent groups, never the editor's objects or a saved
// recipe. Child visibility (culling, a closed door, a hidden helper) stays
// with its owner. A group streamed in later gets the current eye setting.
export function layerEyes() {
  type Group = {visible:boolean};
  const bindings = new Map<Group,LayerName>();
  let hidden = new Set<LayerName>();
  function attach(layer:LayerName, group:Group) {
    bindings.set(group,layer);
    group.visible=!hidden.has(layer);
    return () => { bindings.delete(group); };
  }
  function show(next:ReadonlySet<LayerName>) {
    hidden=new Set(next);
    for (const [group,layer] of bindings) group.visible=!hidden.has(layer);
  }
  return {attach,show};
}
