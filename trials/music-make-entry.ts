// The page of trials/music-make.mjs: a work's parts made on this device by the archive's own render library and its
// Chimera notes engine, served from the page's own site at music/kit/ (packages/sdk/assets/music/), and the work's
// files at music/<work>/ (as `nswp music add` writes them), by the kit's own `makeSingerParts`; or, where the world serves
// them made (`nswp music make`, trials/music-served.mjs), fetched in their place.
import { makeSingerParts, type MakeProgress } from "../packages/sdk/src/music.js";

const parts: { id: string; frames: number; rate: number; peak: number; at: number }[] = [];
let progress: MakeProgress | null = null;
let failed: string | null = null;
let begun = 0;

declare global {
  interface Window {
    makeTrial: { begin(work: string, o?: { served?: boolean }): void; state(): { parts: typeof parts; progress: MakeProgress | null; failed: string | null; seconds: number } };
  }
}

window.makeTrial = {
  begin(work, o = {}) {
    begun = performance.now();
    makeSingerParts(
      { library: "/music/kit/render/renderer.js", engineBase: "/music/kit/engine/", workBase: `/music/${work}/`, workers: 2, ...o },
      (id, samples, rate) => {
        let peak = 0;
        for (let i = 0; i < samples.length; i += 97) peak = Math.max(peak, Math.abs(samples[i]!));
        parts.push({ id, frames: samples.length, rate, peak: +peak.toFixed(3), at: Math.round((performance.now() - begun) / 100) / 10 });
      },
      (p) => (progress = p),
    ).catch((e: unknown) => (failed = e instanceof Error ? e.message : String(e)));
  },
  state() {
    return { parts, progress, failed, seconds: Math.round((performance.now() - begun) / 1000) };
  },
};
document.title = "ready";
