// Scale study. A stable spatial partition only for rendering. Bounds
// include wind and other material displacement supplied by the caller.
import { Box3, Sphere, type Frustum, type FrustumArray } from "three";

export type Specimen = {
  id: number; bounds: Sphere; model: string; material: string;
  landmark?: boolean;
};
type Cell = { box: Box3; items: Specimen[]; children?: Cell[] };
function partition(items:Specimen[], span:number): Cell {
  const box=new Box3(), bins=new Map<string,Specimen[]>();
  for (const item of items) {
    box.union(item.bounds.getBoundingBox(new Box3()));
    if (span<=8 || items.length<=16) continue;
    const {x,z}=item.bounds.center;
    const k=Math.floor(x/span)+","+Math.floor(z/span);
    if (!bins.has(k)) bins.set(k,[]);
    bins.get(k)!.push(item);
  }
  return bins.size ? {box,items:[],children:Array.from(bins.values(),b=>partition(b,span/2))} : {box,items};
}

export function forestIndex(items: Specimen[]) {
  const root=partition(items,64);
  // Rebuild after movement, never use this for physics or simulation.
  return (view: Pick<Frustum | FrustumArray,"intersectsBox"|"intersectsSphere">, eye: Sphere) => {
    const groups = new Map<string,number[]>();
    let cellTests=0, itemTests=0, selected=0;
    function visit(cell:Cell) {
      cellTests++;
      if (!view.intersectsBox(cell.box)) return;
      if (cell.children) return cell.children.forEach(visit);
      for (const item of cell.items) {
        itemTests++;
        if (!view.intersectsSphere(item.bounds)) continue;
        selected++;
        // Eye radius covers the stereo baseline. Preserve landmarks.
        const d=item.bounds.distanceToPoint(eye.center)-eye.radius;
        const lod=item.landmark || d<16 ? 0 : d<40 ? 1 : 2;
        const key=JSON.stringify([item.model,item.material,lod]);
        if (!groups.has(key)) groups.set(key,[]);
        groups.get(key)!.push(item.id);
      }
    }
    visit(root);
    return {groups,cellTests,itemTests,selected};
  };
}
