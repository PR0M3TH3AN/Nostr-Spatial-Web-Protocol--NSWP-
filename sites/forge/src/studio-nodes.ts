// A model as a tree for a file: each moving part a node of its own at its pivot,
// under the one it moves with, joined by finish only inside itself. Clips keep
// their names. Points come along as empty nodes, front toward -z and +y up.
import * as T from "three";
import type { Parts } from "./studio-mesh.js";
import type { Model } from "./studio-model.js";
import { clipAt } from "./studio-motion.js";

const metres = (v: readonly number[]) => new T.Vector3(v[0], v[1], v[2]).multiplyScalar(.0001);
/** Steps of a move that isn't a straight one, in ms. */
const beat = 1000 / 30;

/** `parts` has drawn the model already. */
export function modelNodes(parts: Parts, model: Model) {
  const moves = model.moves;
  if (!moves?.length) return { object: parts.compact(), clips: [] as T.AnimationClip[] };
  const byGroup = new Map(moves.map(m => [m.group, m]));
  const chain = (path: number[] | undefined) => (path ?? []).filter(id => byGroup.has(id));
  const object = new T.Group(), nodes = new Map<number, { node: T.Object3D; rest: T.Vector3; pivot: T.Vector3 }>();
  const above = new Map(moves.map(m => { const c = chain(model.parts.find(p => p.path?.includes(m.group))!.path); return [m.group, c[c.indexOf(m.group) - 1]] as const; }));
  const node = (id: number | undefined): { node: T.Object3D; pivot: T.Vector3 } => {
    if (id === undefined) return { node: object, pivot: new T.Vector3() };
    const known = nodes.get(id);
    if (known) return known;
    const m = byGroup.get(id)!, parent = node(above.get(id)), pivot = metres(m.pivot), made = new T.Group();
    made.name = m.name;
    made.position.copy(pivot).sub(parent.pivot);
    // A file can't hide a node, so one that is hidden has no size.
    if (m.hidden) made.scale.setScalar(0);
    parent.node.add(made);
    const entry = { node: made, rest: made.position.clone(), pivot };
    nodes.set(id, entry);
    return entry;
  };
  const owner = new Map(model.parts.map(p => [p.id, chain(p.path).at(-1)]));
  for (const id of [undefined, ...moves.map(m => m.group)]) {
    const mine = node(id), made = parts.compact(2, part => owner.get(part) === id);
    for (const mesh of [...made.children] as T.Mesh[]) {
      mesh.geometry.translate(-mine.pivot.x, -mine.pivot.y, -mine.pivot.z);
      mesh.name = (id === undefined ? "body" : byGroup.get(id)!.name) + " " + (mesh.material as T.Material).name;
      mine.node.add(mesh);
    }
  }
  for (const p of model.points ?? []) {
    const on = node(p.move), made = new T.Object3D();
    made.name = p.name;
    made.position.copy(metres(p.at)).sub(on.pivot);
    const back = new T.Vector3(...p.forward).normalize().negate(), side = new T.Vector3(...p.up).cross(back).normalize();
    made.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(side, back.clone().cross(side), back));
    made.userData = { kind: p.kind };
    on.node.add(made);
  }

  const clips = (model.clips ?? []).map(clip => {
    const tracks: T.KeyframeTrack[] = [];
    for (const { move, keys } of clip.rows) {
      const m = byGroup.get(move)!, { node: target, rest } = nodes.get(move)!;
      const at = new Set([0, clip.ms]);
      keys.forEach((k, i) => {
        at.add(k.at);
        const next = keys[i + 1];
        if (!next) return;
        // A step holds its place until just before the next key.
        if (k.ease === "Step") { if (next.at - k.at > 1) at.add(next.at - 1); }
        else if (!k.ease || k.along !== undefined || k.turn || next.turn) for (let t = k.at + beat; t < next.at - 1; t += beat) at.add(t);
      });
      // A pose that is one key long stays one key long.
      if (keys.length === 1) { at.clear(); at.add(0); }
      const list = [...at].sort((a, b) => a - b), stands = list.map(t => clipAt(m, clip, t)), seconds = list.map(t => t / 1000);
      const track = (name: string) => target.uuid + "." + name;
      if (keys.some(k => k.place || m.slide || m.path)) tracks.push(new T.VectorKeyframeTrack(track("position"), seconds, stands.flatMap(s => rest.clone().addScaledVector(new T.Vector3(...s.place), .001).toArray())));
      if (keys.some(k => k.turn || m.swing || m.path)) tracks.push(new T.QuaternionKeyframeTrack(track("quaternion"), seconds, stands.flatMap(s => s.turn)));
      if (m.hidden || keys.some(k => k.hide)) {
        const shown = [...new Set([0, ...keys.map(k => k.at)])].sort((a, b) => a - b);
        tracks.push(new T.VectorKeyframeTrack(track("scale"), keys.length === 1 ? [0] : shown.map(t => t / 1000), (keys.length === 1 ? [0] : shown).flatMap(t => clipAt(m, clip, t).hidden ? [0, 0, 0] : [1, 1, 1]), T.InterpolateDiscrete));
      }
    }
    return new T.AnimationClip(clip.name, clip.ms / 1000, tracks);
  }).filter(c => c.tracks.length);
  return { object, clips };
}
