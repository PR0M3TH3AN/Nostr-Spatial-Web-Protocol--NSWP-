// The page of trials/own-folder.mjs: a site with nothing of its own but the kit's signer and buttons to press.
import { sayWhetherInVr } from "../packages/sdk/src/in-vr.js";
import { createWorldSigner } from "../packages/sdk/src/signer.js";
import type { OwnPut } from "../packages/core/src/own-files.js";

const at = "https://bitlogin.network";
const signer = createWorldSigner({ at: { signer: `${at}/signer/`, window: `${at}/connect/` } });
const useFolder = () => signer.useOwnFiles({ name: "the Forge", saves: "worlds" });
// With `?own` the folder is asked for with the sign-in; without it, later.
if (new URLSearchParams(location.search).has("own")) useFolder();

/** Bytes that are the same for the same seed. */
const bytes = (seed: number, size: number) => {
  const out = new Uint8Array(size);
  let n = seed * 7919 + 1;
  for (let i = 0; i < size; i++) (n = (n * 48271) % 2147483647), (out[i] = n & 255);
  return out;
};
const KEY = "a1".repeat(12);
const trial = {
  signer,
  asked: null as unknown,
  saved: null as unknown,
  vr: (on: boolean) => (useFolder(), sayWhetherInVr(() => on)),
  how: () => ({ state: signer.state, guest: signer.guest, own: !!signer.own, allowed: signer.own?.allowed ?? null }),
  put: (seed: number, size: number, more: Partial<OwnPut> & { ask?: boolean } = {}) => signer.own!.put({ key: KEY, name: "Palm Bay", type: "application/gzip", bytes: bytes(seed, size), ...more }),
  list: () => signer.own!.list(KEY),
  /** Whether a file comes back as it was saved. */
  same: async (file: string, seed: number, size: number) => {
    const got = await signer.own!.get(file);
    return got.is === "done" && got.bytes.length === size && bytes(seed, size).every((b, i) => b === got.bytes[i]);
  },
};
Object.assign(window, { trial });
const button = (id: string, act: () => void) => {
  const b = document.createElement("button");
  b.id = b.textContent = id;
  b.onclick = act;
  document.body.append(b);
};
button("in", () => void signer.unlock());
button("phone", () => void signer.signInFromPhone());
button("allow", () => void (trial.asked = signer.own!.ask()));
button("save", () => void (trial.saved = trial.put(1, 900, { ask: true })));
