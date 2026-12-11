/**
 * `Math.hypot` for two and for three sizes, the very same number to the last bit, without what V8's own allocates on
 * every call.
 *
 * V8's `Math.hypot` takes any number of arguments, and so puts their sizes in a new array on each call: garbage the
 * young collector must clear, and each collection is a pause in a frame. A world measures distances many times a
 * frame (each body, each figure, each hand), so it adds up: in nswp-agents, at 200 agents, it was 42 MB in 300 frames,
 * a sixth of all they made (D290, where `hypot` was first written).
 *
 * These are V8's own steps (`src/builtins/math.tq`, `MathHypot`), written out for two and three: the largest size;
 * Infinity before NaN; then each size over the largest, squared, summed with Kahan's compensation, and the root times
 * the largest. Every step is one IEEE operation in the same order, so the answer is the same bits:
 * `test/hypot.test.ts` holds both to `Math.hypot` on millions of numbers, the edges and every special value.
 */
export function hypot(a: number, b: number): number {
  const x = Math.abs(a),
    y = Math.abs(b);
  const xNaN = x !== x,
    yNaN = y !== y;
  let max = 0;
  if (!xNaN && x > max) max = x;
  if (!yNaN && y > max) max = y;
  if (max === Infinity) return Infinity;
  if (xNaN || yNaN) return NaN;
  if (max === 0) return 0;
  let sum = 0,
    compensation = 0;
  let n = x / max;
  let summand = n * n - compensation;
  let preliminary = sum + summand;
  compensation = preliminary - sum - summand;
  sum = preliminary;
  n = y / max;
  summand = n * n - compensation;
  preliminary = sum + summand;
  sum = preliminary;
  return Math.sqrt(sum) * max;
}

/** `Math.hypot(a, b, c)`, the same bits, without its allocation: as `hypot`, for three sizes. */
export function hypot3(a: number, b: number, c: number): number {
  const x = Math.abs(a),
    y = Math.abs(b),
    z = Math.abs(c);
  const xNaN = x !== x,
    yNaN = y !== y,
    zNaN = z !== z;
  let max = 0;
  if (!xNaN && x > max) max = x;
  if (!yNaN && y > max) max = y;
  if (!zNaN && z > max) max = z;
  if (max === Infinity) return Infinity;
  if (xNaN || yNaN || zNaN) return NaN;
  if (max === 0) return 0;
  let sum = 0,
    compensation = 0;
  let n = x / max;
  let summand = n * n - compensation;
  let preliminary = sum + summand;
  compensation = preliminary - sum - summand;
  sum = preliminary;
  n = y / max;
  summand = n * n - compensation;
  preliminary = sum + summand;
  compensation = preliminary - sum - summand;
  sum = preliminary;
  n = z / max;
  summand = n * n - compensation;
  preliminary = sum + summand;
  sum = preliminary;
  return Math.sqrt(sum) * max;
}
