import * as T from "three";
import { furnitureModels, type Furniture } from "./furniture-models.js";
import { furnitureTitle } from "./furniture-labels.js";
import { assetId } from "./studio-assets.js";
import { Parts } from "./studio-mesh.js";
import { feet } from "./studio-contact.js";

// Keep companions together as the visitor steps through the display.
// Only the selected recipe is built, even without a precomputed Store index.
const collections: { title: string; pieces: Furniture[] }[] = [
  { title: "the pub", pieces: ["bar","stool","bottles","tankard","bottle","barrel","trestle","bench","lantern","chandelier","sign"] },
  { title: "the cabin", pieces: ["chair","table","lamp","stove","firewood","armchair","bookshelf","bed","trunk","rug","clock","picture","coat","mug"] },
  { title: "the bunker", pieces: ["desk","radio","locker","bunk","crate"] },
  { title: "the village", pieces: ["stall","sack","loaf","cart","well","bucket","woodpile","ladder","fence","gate","streetlamp","signpost"] },
];
const order = collections.flatMap(c => c.pieces);

// Shade the top of the stand once from the model's actual feet. The map
// turns with the piece and is clipped by the stand, even for enlarged props.
const radius = .74;
function contactMap(parts: Parts, stock: T.Group) {
  const n = 96, pixels = new Uint8Array(n*n*4).fill(255);
  stock.updateMatrix();
  for (const foot of feet(parts)) {
    foot.premultiply(stock.matrix);
    const size = new T.Vector3().setFromMatrixScale(foot);
    const inverse = foot.invert().elements;
    const u = size.x / (.76 * size.x + .10), v = size.z / (.76 * size.z + .10);
    for (let j=0; j<n; j++) for (let i=0; i<n; i++) {
      const x = ((j+.5)*2/n-1)*radius, z = ((i+.5)*2/n-1)*radius;
      const a = u*(x*inverse[0]+z*inverse[8]+inverse[12]);
      const b = v*(x*inverse[2]+z*inverse[10]+inverse[14]);
      const k = 4*(j*n+i);
      const shade = 255 - 87*Math.max(0,1-a*a-b*b)**2;
      pixels[k] = pixels[k+1] = pixels[k+2] = Math.min(pixels[k],shade);
    }
  }
  const map = new T.DataTexture(pixels,n,n);
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function exhibit(id: Furniture) {
  const index = order.indexOf(id);
  if (index < 0) throw Error("Unknown gallery piece");
  const following = collections[(collections.findIndex(c => c.pieces.includes(id)) + 1) % collections.length];
  const model = furnitureModels[id]();
  const hash = assetId(model), title = furnitureTitle(hash);
  if (!title) throw Error("Unknown model version");

  const parts = new Parts();
  const group = new T.Group(), stock = new T.Group();
  let merged: T.Group | undefined;
  const plinth = new T.Mesh(new T.CylinderGeometry(radius,.66,.78,32), new T.MeshStandardMaterial({
    color: 0x495451, roughness: .92,
  }));
  function dispose() {
    group.removeFromParent();
    plinth.material.map?.dispose();
    for (const mesh of merged?.children ?? []) (mesh as T.Mesh).geometry.dispose();
    plinth.geometry.dispose();
    plinth.material.dispose();
    parts.dispose();
  }

  try {
    parts.draw(model);
    merged = parts.compact();
    const bounds = new T.Box3().setFromObject(merged, true);
    const size = bounds.getSize(new T.Vector3()), center = bounds.getCenter(new T.Vector3());
    // Fit every orientation onto the same plinth, keeping small details
    // visible at eye level. Give the real dimensions on the wrist.
    const scale = Math.min(4, 1.26 / Math.hypot(size.x,size.z), 1.16 / size.y);
    stock.scale.setScalar(scale);
    stock.position.set(-center.x * scale, .78 - bounds.min.y * scale, -center.z * scale);
    stock.add(merged);
    const {uv,normal} = plinth.geometry.attributes;
    for (let i=0;i<uv.count;i++) if (normal.getY(i)<.99) uv.setXY(i,0,0);
    plinth.material.map = contactMap(parts,stock);
    plinth.position.y = .39;
    group.name = "tour-furniture-" + hash;
    group.add(plinth,stock);
    group.rotation.y = -.34;
    group.traverse(o => { o.raycast = () => {}; });
    const dimensions = [size.x,size.y,size.z].map(n => Math.round(n*100)).join(" × ");
    return {
      id, group, dispose,
      caption: title + " · " + dimensions + " cm",
      previous: order[(index+order.length-1)%order.length], next: order[(index+1)%order.length],
      nextCollection: {title: following.title, first: following.pieces[0]},
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
