// Runs the Forge's own TypeScript in plain Node with nothing installed: ".js" imports read their ".ts", and the three
// packages that aren't here get small stand-ins (only for this harness).
import { registerHooks } from "node:module";
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
const stub = (code) => "data:text/javascript," + encodeURIComponent(code);
const stubs = {
  "three": stub("export class Vector3{};export class Matrix4{};export class Quaternion{};export class Box3{};export class Euler{};export class Color{};export const MathUtils={};export class Object3D{};export class Ray{}"),
  "three/examples/jsm/math/OBB.js": stub("export class OBB{}"),
  "@noble/hashes/sha2.js": stub("import {createHash} from 'node:crypto';export const sha256=(b)=>new Uint8Array(createHash('sha256').update(b).digest())"),
  "@noble/hashes/utils.js": stub("export const bytesToHex=(b)=>Buffer.from(b).toString('hex')"),
  "@nswp/core": stub("export const ITEM_LIMITS={title:60};export const cleanLine=(s,n)=>typeof s==='string'?s.replace(/\\s+/g,' ').trim().slice(0,n):''"),
};
registerHooks({
  resolve(spec, ctx, next) {
    if (stubs[spec]) return { url: stubs[spec], shortCircuit: true };
    if (spec.startsWith(".") && spec.endsWith(".js") && ctx.parentURL?.startsWith("file:")) {
      const ts = fileURLToPath(new URL(spec.slice(0, -3) + ".ts", ctx.parentURL));
      if (existsSync(ts)) return { url: pathToFileURL(ts).href, shortCircuit: true };
    }
    return next(spec, ctx);
  },
});
