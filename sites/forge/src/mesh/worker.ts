// Optional module worker entry. The page owns the job ID and drops stale
// replies. Bundle separately, never import the worker from the page.
import { MeshSession, type Request } from "./session.js";
const session = new MeshSession();
self.onmessage = ({ data }: { data: { id: number; request: Request } }) => {
  const { id, request } = data;
  try {
    const result = session.request(request);
    const transfer: Transferable[] = [];
    if (result && typeof result === "object" && "buffers" in result) {
      for (const array of Object.values(result.buffers))
        if (ArrayBuffer.isView(array)) transfer.push(array.buffer as ArrayBuffer);
    }
    self.postMessage({ id, result }, { transfer });
  } catch (e) {
    self.postMessage({ id, error: (e as Error).message });
  }
};
