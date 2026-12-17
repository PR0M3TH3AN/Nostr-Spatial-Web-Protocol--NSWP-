// Three ships the simplifier alongside its decoder, without TS declarations.
declare module "three/examples/jsm/libs/meshopt_simplifier.module.js" {
  export const MeshoptSimplifier: {
    supported: boolean;
    ready: Promise<void>;
    simplifyWithAttributes<T extends Uint16Array | Uint32Array>(
      indices: T,
      positions: Float32Array,
      stride: number,
      attributes: Float32Array,
      attributeStride: number,
      weights: number[],
      lock: Uint8Array,
      target: number,
      error: number,
      flags: ("LockBorder" | "ErrorAbsolute")[],
    ): [T, number];
  };
}
