// A made-up folder of theirs at BitLogin, for tests: what `worldSigner().own` answers, over what a test puts into it.
import type { OwnVersion } from "@nswp/core";
import type { Folder } from "../src/stream-own.js";
import { hashOf, type Written } from "../src/stream-pack.js";

type World = { name: string; versions: OwnVersion[]; newest?: string };
type Asked = "list" | `list:${string}` | `get:${string}`;
export function madeUpFolder() {
  let n = 0;
  const f = {
    /** Whether they said yes. */ yes: false,
    worlds: new Map<string, World>(), files: new Map<string, Uint8Array>(), asked: [] as Asked[],
    /** What it answers instead, where a test says so; and a wait before any answer. */
    instead: (_what: Asked): object | undefined => undefined, wait: undefined as Promise<unknown> | undefined,
    reset() { f.yes = false; f.worlds.clear(); f.files.clear(); f.asked.length = 0; f.instead = () => undefined; f.wait = undefined; },
    /** Another device saved this version. `uses`: the files it needs, by their hashes, as a page would name them by their ids. */
    async put(world: string, name: string, v: { file: Uint8Array } & Pick<Written, "list">, more: Partial<OwnVersion> = {}) {
      const file = "file" + ++n, had = f.worlds.get(world) ?? { name, versions: [] }, idOf = (hash: string) => had.versions.find((v) => v.sha256 === hash)?.file ?? "gone" + hash.slice(0, 8);
      const it: OwnVersion = { file, sha256: await hashOf(v.file), size: v.file.length, at: Math.floor(Date.now() / 1000) - 1000 + n, listed: true, ...(v.list.files.length ? { uses: v.list.files.map(([hash]) => idOf(hash)) } : {}), ...(had.newest ? { base: had.newest } : {}), ...more };
      f.files.set(file, v.file);
      f.worlds.set(world, { name, versions: [it, ...had.versions], newest: file });
      return it;
    },
    own: {
      get allowed() { return f.yes; },
      list: (async (key?: string) => {
        const what = (key ? "list:" + key : "list") as Asked;
        f.asked.push(what);
        await f.wait;
        const other = f.instead(what), w = key ? f.worlds.get(key) : undefined;
        if (other) return other;
        if (key) return w ? { is: "done", key, ...structuredClone(w) } : { is: "refused", why: "not-found" };
        return { is: "done", worlds: [...f.worlds].map(([key, w]) => ({ key, name: w.name, versions: w.versions.length, at: w.versions[0]!.at })) };
      }) as unknown as Folder["list"],
      async get(file: string) {
        f.asked.push(`get:${file}`);
        await f.wait;
        const bytes = f.files.get(file);
        return (f.instead(`get:${file}`) ?? (bytes ? { is: "done", name: "world", type: "application/octet-stream", bytes: bytes.slice() } : { is: "refused", why: "not-found" })) as Awaited<ReturnType<Folder["get"]>>;
      },
    } satisfies Folder,
  };
  return f;
}
