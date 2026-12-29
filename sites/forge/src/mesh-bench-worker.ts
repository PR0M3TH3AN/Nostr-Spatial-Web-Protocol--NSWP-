// This lazy ESM entry is its own same-origin, hash-named worker URL in the
// Forge split build. Only the worker loads the kernel and study recipes.
import type { Job } from "./mesh-bench-session.js";

export const start = () => new Worker(import.meta.url, { type: "module" });

if (typeof document === "undefined") {
  const session = import("./mesh-bench-session.js").then(({ BenchSession }) => new BenchSession());
  self.onmessage = async ({ data: { id, job } }: MessageEvent<{ id: number; job: Job }>) => {
    try {
      const result = (await session).request(job);
      const transfer: Transferable[] = [];
      if ("picture" in result) {
        for (const group of [result.picture.skin, result.picture.wire]) {
          for (const view of Object.values(group)) if (ArrayBuffer.isView(view)) transfer.push(view.buffer as ArrayBuffer);
        }
      }
      self.postMessage({ id, result }, { transfer });
    } catch (error) {
      self.postMessage({ id, error: (error as Error).message });
    }
  };
}
