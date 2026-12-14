export function timing(samples, hz) {
  if (!samples.length) return null;
  const sorted = [...samples].sort((a,b) => a-b);
  const at = p => +sorted[Math.ceil(p * sorted.length) - 1].toFixed(2);
  const total = samples.reduce((a,b) => a+b, 0);
  const result = {samples:samples.length, medianMs:at(.5), p95Ms:at(.95), p99Ms:at(.99), worstMs:at(1)};
  if (hz !== undefined) {
    result.callbacksPerSecond = +(1000 * samples.length / total).toFixed(2);
    result.estimatedMissed = hz > 0 ?
      samples.reduce((n,ms) => n + Math.max(0, Math.round(ms * hz / 1000) - 1), 0) : null;
  }
  return result;
}

export function rendererHint(value) {
  if (!value) return 'undisclosed';
  if (/swiftshader|llvmpipe|softpipe|software rasterizer|lavapipe/i.test(value)) return 'software reported';
  if (/adreno/i.test(value)) return 'Adreno reported';
  return 'other or masked';
}
