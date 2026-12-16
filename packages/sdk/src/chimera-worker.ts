import { synthesizer, SAMPLE_RATE } from "./chimera-render.js";
import type { SpeechLine } from "./chimera-profile.js";

async function load() {
  const files = await Promise.all(
    ["chimera.wasm", "cmudict.txt.gz"].map(async (file) => {
      const res = await fetch(new URL(file, self.location.href), { mode: "same-origin", redirect: "error" });
      if (!res.ok) throw Error("Voice file unavailable");
      return res;
    }),
  );
  const [wasm, dict] = await Promise.all([
    files[0].arrayBuffer(),
    new Response(files[1].body!.pipeThrough(new DecompressionStream("gzip"))).text(),
  ]);
  return synthesizer(wasm, dict);
}
let ready: ReturnType<typeof load> | undefined;
self.onmessage = async ({ data }: { data: SpeechLine }) => {
  try {
    const render = await (ready ??= load());
    const samples = render(data);
    self.postMessage({ samples, rate: SAMPLE_RATE }, { transfer: [samples.buffer] });
  } catch {
    self.postMessage({ error: true });
  }
};
