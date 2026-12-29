// A made-up folder of theirs at BitLogin, for tests: what `worldSigner().own` answers, over what a test puts into it.
import type { OwnVersion } from "@nswp/core";
import type { OwnFilePut, OwnFiles } from "nswp-sdk/three";
import type { Folder } from "../src/stream-own.js";
import { hashOf, type Written } from "../src/stream-pack.js";

type World = { name: string; versions: OwnVersion[]; newest?: string };
type Asked = "list" | `list:${string}` | `get:${string}` | `put:${string}` | `rename:${string}` | `remove:${string}` | "ask";
export function madeUpFolder() {
  let n = 0;
  const f = {
    /** Whether they said yes. */ yes: false,
    worlds: new Map<string, World>(), files: new Map<string, Uint8Array>(), asked: [] as Asked[],
    /** What it answers instead, where a test says so; and a wait before any answer. */
    instead: (_what: Asked): object | undefined => undefined, wait: undefined as Promise<unknown> | undefined,
    /** What went into it from this page, and whether the record that names it reaches a relay. */
    puts: [] as (OwnFilePut & { bytes: Uint8Array })[], listed: true,
    /** What they say when the page asks, and what BitLogin tells of room and the day. */
    shows: true, says: "yes" as "yes" | "no" | "nothing", today: undefined as { used: number; of: number } | undefined, room: undefined as { used: number; of: number } | undefined,
    reset() { f.yes = false; f.puts.length = 0; f.listed = true; f.says = "yes"; f.shows = true; f.today = f.room = undefined; f.worlds.clear(); f.files.clear(); f.asked.length = 0; f.instead = () => undefined; f.wait = undefined; },
    /** Another device saved this version. `uses`: the files it needs, by their hashes, as a page would name them by their ids. */
    async put(world: string, name: string, v: { file: Uint8Array } & Pick<Written, "list">, more: Partial<OwnVersion> = {}) {
      const file = "file" + ++n, had = f.worlds.get(world) ?? { name, versions: [] }, idOf = (hash: string) => had.versions.find((v) => v.sha256 === hash)?.file ?? "gone" + hash.slice(0, 8);
      const it: OwnVersion = { file, sha256: await hashOf(v.file), size: v.file.length, at: Math.floor(Date.now() / 1000) - 1000 + n, listed: true, ...(v.list.files.length ? { uses: v.list.files.map(([hash]) => idOf(hash)) } : {}), ...(had.newest ? { base: had.newest } : {}), ...more };
      f.files.set(file, v.file);
      f.worlds.set(world, { name, versions: [it, ...had.versions], newest: file });
      return it;
    },
    own: {
      get allowed() { return f.yes; }, get canAsk() { return f.shows; },
      async ask() {
        f.asked.push("ask");
        if (f.says === "yes") f.yes = true;
        return (f.says === "yes" ? { is: "done" } : f.says === "no" ? { is: "refused", why: "not-allowed" } : { is: "unknown" }) as Awaited<ReturnType<OwnFiles["ask"]>>;
      },
      /** As BitLogin does it: the same bytes from the same version are there once, a version made from an older one is refused, and one that needs a file nobody has, too. */
      async put(v: OwnFilePut) {
        const what = `put:${v.key}` as const, bytes = (await v.bytes).slice(), sha256 = await hashOf(bytes);
        f.asked.push(what);
        await f.wait;
        const w = f.worlds.get(v.key), no = (why: string, more = {}) => ({ is: "refused", why, ...more }) as unknown as Awaited<ReturnType<OwnFiles["put"]>>;
        const saved = (it: OwnVersion, more = {}) => ({ is: "saved", file: it.file, sha256, size: it.size, at: it.at, listed: it.listed, servers: ["https://files.test"], ...more }) as Awaited<ReturnType<OwnFiles["put"]>>;
        const same = w?.versions.find((o) => o.sha256 === sha256 && o.base === v.base);
        // An answer that says it is saved, or gets lost, comes after it is.
        const other = f.instead(what) as { is: string; late?: true } | undefined;
        if (other && !other.late) return other as Awaited<ReturnType<OwnFiles["put"]>>;
        if (same) { same.listed ||= f.listed; return saved(same, { already: true }); }
        if (w?.newest !== v.base) return no("newer");
        if (v.uses?.some((id) => !f.files.has(id))) return no("missing");
        const it: OwnVersion = { file: "own" + ++n, sha256, size: bytes.length, at: Math.floor(Date.now() / 1000), listed: f.listed, ...(v.uses?.length ? { uses: [...v.uses] } : {}), ...(v.base ? { base: v.base } : {}) };
        f.puts.push({ ...v, bytes });
        f.files.set(it.file, bytes);
        f.worlds.set(v.key, { name: v.name, versions: [it, ...(w?.versions ?? [])], newest: it.file });
        if (f.today) f.today.used++;
        return other ? (({ late: _, ...rest }) => rest)(other) as Awaited<ReturnType<OwnFiles["put"]>> : saved(it);
      },
      async rename(file: string, name: string) {
        f.asked.push(`rename:${file}`);
        const it = [...f.worlds.values()].flatMap((w) => w.versions).find((o) => o.file === file);
        if (it) { if (name) it.checkpoint = name; else delete it.checkpoint; }
        return (f.instead(`rename:${file}`) ?? (it ? { is: "done", file } : { is: "refused", why: "not-found" })) as Awaited<ReturnType<OwnFiles["rename"]>>;
      },
      /** Off the list. Its bytes stay for a version that needs them. */
      async remove(file: string) {
        const other = f.instead(`remove:${file}`), w = [...f.worlds].find(([, w]) => w.versions.some((o) => o.file === file));
        f.asked.push(`remove:${file}`);
        if (other || !w) return (other ?? { is: "refused", why: "not-found" }) as Awaited<ReturnType<OwnFiles["remove"]>>;
        w[1].versions = w[1].versions.filter((o) => o.file !== file);
        if (w[1].newest === file) w[1].newest = w[1].versions[0]?.file;
        if (!w[1].versions.length) f.worlds.delete(w[0]);
        return { is: "done", file };
      },
      list: (async (key?: string) => {
        const what = (key ? "list:" + key : "list") as Asked;
        f.asked.push(what);
        await f.wait;
        const other = f.instead(what), w = key ? f.worlds.get(key) : undefined;
        if (other) return other;
        const tells = structuredClone({ ...(f.today ? { today: f.today } : {}), ...(f.room ? { room: f.room } : {}) });
        if (key) return w ? { is: "done", key, ...structuredClone(w), ...tells } : { is: "refused", why: "not-found" };
        return { is: "done", worlds: [...f.worlds].map(([key, w]) => ({ key, name: w.name, versions: w.versions.length, at: w.versions[0]!.at })), ...tells };
      }) as unknown as Folder["list"],
      async get(file: string) {
        f.asked.push(`get:${file}`);
        await f.wait;
        const bytes = f.files.get(file);
        return (f.instead(`get:${file}`) ?? (bytes ? { is: "done", name: "world", type: "application/octet-stream", bytes: bytes.slice() } : { is: "refused", why: "not-found" })) as Awaited<ReturnType<Folder["get"]>>;
      },
    } satisfies Folder & Pick<OwnFiles, "put" | "ask" | "rename" | "remove" | "canAsk">,
  };
  return f;
}
