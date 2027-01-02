/** Physical distances in metres. The two hands have independent timers. */
export type HandHelp = "near" | "always" | "never" | "distance";
const inner = Math.cos(35 * Math.PI / 180);
const outer = Math.cos(50 * Math.PI / 180);

export function handGuide() {
  let dwell = 0, away = 0, weight = 0, armed = false, labels = false;
  function reset() {
    dwell = away = weight = 0;
    armed = labels = false;
  }
  return {
    reset,
    get labels() { return labels; },
    step(distance: number, cosine: number, delta: number, mode: HandHelp, motion: boolean) {
      if (mode === "never" || !Number.isFinite(distance + cosine)) {
        reset();
        return 0;
      }
      const dt = Math.min(0.05, Math.max(0, delta));
      dwell = distance <= 0.4 && cosine >= inner ? dwell + dt : 0;
      away = cosine < outer ? away + dt : 0;
      if (distance >= 0.52 || away >= 0.08) armed = false;
      else if (dwell >= 0.1 - 1e-8) armed = true;
      const x = Math.min(1, Math.max(0, (distance - 0.28) / 0.24));
      const target = mode === "always" ? 1 : armed || mode === "distance" ? 1 - x * x * (3 - 2 * x) : 0;
      weight += (target - weight) * (motion ? -Math.expm1(-dt / 0.065) : 1);
      if (Math.abs(weight - target) < 0.002) weight = target;
      labels = cosine >= outer && (labels ? distance < 0.43 && weight >= 0.3 : distance <= 0.34 && weight >= 0.6);
      return weight;
    },
  };
}
