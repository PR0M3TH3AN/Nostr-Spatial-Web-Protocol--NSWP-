// Each sample holds the high water marks since the square opened.
// Renderer submission and worker generation stay separate from page work.
export function slowest(v) {
  const steps = [
    { ...v.slowestStep, work: "Town update · " + (v.slowestStep?.work ?? "unknown"), ms: v.longestUpdateMs },
    { work: "Live picture copy · " + v.copySource, ms: v.longestCopyMs },
    v.upload,
  ];
  return steps.reduce((a,b)=>b && b.ms>a.ms ? b : a);
}
export function farBudget(v) {
  const step = slowest(v);
  if (!(v.longestUpdateMs <= 8 && v.longestCopyMs <= 8 && (!v.upload || v.upload.ms <= 8)))
    return step.work + " over 8 ms at " + v.name + " (" + step.ms + " ms)";
  if (!(Math.max(2*v.bytes,v.peakPixelBytes ?? 0) <= 16e6)) return "Live pictures over 16 MB at " + v.name;
}
