/**
 * The CHIMERA engine's door (moved from nswp-agents' `src/chimera-engine.ts`): its pinned WebAssembly, asked in JSON
 * for a line's plan. Planning stays off the audio thread; the sound is made on it (`chimera-worklet.ts`). The engine
 * is given nothing to reach: a build of it that asks for anything from the page is refused.
 */
type EngineExports = {
  memory: WebAssembly.Memory;
  chimera_alloc: (n: number) => number;
  chimera_free: (p: number, n: number) => void;
  chimera_call: (p: number, n: number) => number;
  chimera_result_ptr: () => number;
  chimera_result_len: () => number;
};
export interface SpeechPlan {
  gestures: unknown[];
  segments: unknown[];
  end: number;
}
export interface ChimeraPlanner {
  module: WebAssembly.Module;
  call<T>(fn: string, args?: Record<string, unknown>): T;
  plan(
    text: string,
    options?: {
      rate?: number;
      pitch?: number;
      /**
       * The speaker's body (D183): 0 to 1 toward a woman's, and toward a
       * child's. Given, the pitch may range wider (80 to 320 Hz), as such
       * a body's does; left out, a man's body and 100 to 190, as ever.
       */
      body?: { female: number; child: number };
    },
  ): SpeechPlan;
}
export async function instantiateChimera(
  bytes: BufferSource,
): Promise<ChimeraPlanner> {
  const module = await WebAssembly.compile(bytes);
  if (WebAssembly.Module.imports(module).length)
    throw new Error("CHIMERA must not import external capabilities.");
  const x = (await WebAssembly.instantiate(module, {}))
    .exports as unknown as EngineExports;
  for (const name of [
    "chimera_alloc",
    "chimera_free",
    "chimera_call",
    "chimera_result_ptr",
    "chimera_result_len",
  ])
    if (typeof x[name as keyof EngineExports] !== "function")
      throw new Error("CHIMERA ABI is incompatible.");
  const encode = new TextEncoder(),
    decode = new TextDecoder();
  const call = <T>(fn: string, args: Record<string, unknown> = {}): T => {
    const input = encode.encode(JSON.stringify({ fn, ...args }));
    const p = x.chimera_alloc(input.length);
    let status: number;
    try {
      new Uint8Array(x.memory.buffer, p, input.length).set(input);
      status = x.chimera_call(p, input.length);
    } finally {
      x.chimera_free(p, input.length);
    }
    const length = x.chimera_result_len();
    if (length < 1 || length > 10_000_000)
      throw new Error("Invalid CHIMERA response.");
    const result = JSON.parse(
      decode.decode(
        new Uint8Array(x.memory.buffer, x.chimera_result_ptr(), length),
      ),
    );
    if (status !== 0) throw new Error(`CHIMERA ${fn}: ${result.error}`);
    return result as T;
  };
  return {
    module,
    call,
    plan(text, options = {}) {
      const rate = Math.max(0.85, Math.min(1.35, options.rate ?? 1.12));
      const body = options.body
        ? {
            female: Math.max(0, Math.min(1, options.body.female)),
            child: Math.max(0, Math.min(1, options.body.child)),
          }
        : { female: 0, child: 0 };
      const [lo, hi] = options.body ? [80, 320] : [100, 190];
      const f0 = Math.max(lo, Math.min(hi, options.pitch ?? 130));
      const phrases = call<unknown[]>("g2pPhrases", { text });
      const plan = call<SpeechPlan>("planPhrases", {
        phrases,
        options: { body, t0: 0, rate, f0 },
      });
      if (
        !Array.isArray(plan.gestures) ||
        plan.gestures.length > 4000 ||
        !Array.isArray(plan.segments) ||
        !Number.isFinite(plan.end) ||
        plan.end <= 0 ||
        plan.end > 120
      )
        throw new Error("CHIMERA could not plan this speech phrase safely.");
      return plan;
    },
  };
}
/** The engine and its pronunciation dictionary, from where the world serves them (`base`, ending in "/"). */
export async function loadChimera(base: string): Promise<ChimeraPlanner> {
  const response = await fetch(`${base}chimera.wasm`);
  if (!response.ok)
    throw new Error(`CHIMERA engine could not load (HTTP ${response.status}).`);
  const planner = await instantiateChimera(await response.arrayBuffer());
  const dictionary = await fetch(`${base}cmudict.txt.gz`);
  if (!dictionary.ok)
    throw new Error("CHIMERA pronunciation dictionary could not load.");
  const bytes = new Uint8Array(await dictionary.arrayBuffer());
  const text =
    bytes[0] === 0x1f && bytes[1] === 0x8b
      ? await new Response(
          new Blob([bytes])
            .stream()
            .pipeThrough(new DecompressionStream("gzip")),
        ).text()
      : new TextDecoder().decode(bytes);
  planner.call("g2pLoad", { text });
  return planner;
}
