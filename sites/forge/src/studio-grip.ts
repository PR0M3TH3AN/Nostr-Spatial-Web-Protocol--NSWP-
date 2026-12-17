import { cage } from "./studio-cage.js";
import type { ItemGrip } from "@nswp/core";
import * as T from "three";
import type { Model, Part } from "./studio-model.js";

// Rings are hollow. Grip the centreline of their upper arc, never the hole.
export function handlePoint(p: Part) {
  if(p.edits){
    const bounds=new T.Box3();
    for(const pt of cage(p.shape,p.edits).points)bounds.expandByPoint(new T.Vector3(...pt));
    return bounds.getCenter(new T.Vector3()).multiply(new T.Vector3(p.width,p.height,p.depth)).multiplyScalar(.001)
      .applyAxisAngle(new T.Vector3(0,1,0),p.yaw*Math.PI/180).add(new T.Vector3(p.x,p.y,p.z)).multiplyScalar(.001);
  }
  return new T.Vector3(p.x, p.y + (p.shape === "Ring" ? 0.475 * p.height : 0), p.z).multiplyScalar(0.001);
}

export function studioGrip(model: Model, object: T.Object3D, size: ItemGrip["at"]): ItemGrip | undefined {
  const p = model.parts.find(part => part.id === model.grip);
  if (!p) return;
  // Match SDK fitToSize, including its floor pivot and rounded published dimensions.
  const box = new T.Box3().setFromObject(object);
  const has = box.getSize(new T.Vector3());
  const factor = Math.min(size[0] / (has.x || 1), size[1] / (has.y || 1), size[2] / (has.z || 1));
  const origin = box.getCenter(new T.Vector3());
  origin.y = box.min.y;
  const position = handlePoint(p).sub(origin).multiplyScalar(factor);
  const round = (x: number) => Math.round(x * 1000) / 1000 || 0;
  const yaw = p.yaw * Math.PI / 180, s = Math.sin(yaw), c = Math.cos(yaw);
  return {
    at: [round(position.x), round(position.y), round(position.z)],
    palm: p.shape === "Ring" ? [0, -1, 0] : [round(-c), 0, round(s)],
    fingers: [round(-s), 0, round(-c)],
    close: "wrap", closed: 0.7,
  };
}
